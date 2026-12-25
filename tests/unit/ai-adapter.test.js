import { describe, expect, it } from "vitest";
import { getLlm } from "../../src/ai/llm/index.js";
import { openaiCompatible } from "../../src/ai/llm/openaiCompatible.js";
import { mockLlm } from "../../src/ai/llm/mock.js";
import { runAgent } from "../../src/ai/harness.js";
import { explanationCheck } from "../../src/ai/sensors.js";
import { explainerTask } from "../../src/ai/prompts.js";
import { readRules } from "../../src/ai/rules.js";
import { FACTS } from "./ai-fixtures.js";

describe("LLM adapter", () => {
  it("defaults to mock and pins temperature 0", () => {
    expect(getLlm({})).toMatchObject({ provider: "mock", model: "mock-1", temperature: 0 });
    expect(getLlm({ AI_MODE: "nonsense" }).provider).toBe("mock");
  });

  it("picks the provider and model from settings", () => {
    expect(getLlm({ AI_MODE: "groq", GROQ_API_KEY: "k", GROQ_MODEL: "m1" })).toMatchObject({
      provider: "groq",
      model: "m1",
    });
    expect(getLlm({ AI_MODE: "ollama" }).provider).toBe("ollama");
    expect(getLlm({ AI_MODE: "gemini", GEMINI_API_KEY: "k" }).provider).toBe("gemini");
  });

  it("a hosted mode without its key fails safely instead of calling out", async () => {
    await expect(getLlm({ AI_MODE: "groq" }).llm.chat({ messages: [], tools: [] })).rejects.toThrow(/GROQ_API_KEY/);
  });

  it("speaks the OpenAI chat format and normalizes tool calls", async () => {
    let sent;
    const fetchImpl = async (url, init) => {
      sent = { url, init, body: JSON.parse(init.body) };
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [{ id: "c1", function: { name: "get_vitals", arguments: '{"visit_id":"v1"}' } }],
              },
            },
          ],
        }),
      };
    };
    const llm = openaiCompatible({ baseUrl: "https://api.test/v1/", apiKey: "secret", model: "m", fetchImpl });
    const reply = await llm.chat({ messages: [{ role: "user", content: "hi" }], tools: [] });
    expect(sent.url).toBe("https://api.test/v1/chat/completions");
    expect(sent.init.headers.authorization).toBe("Bearer secret");
    expect(sent.body).toMatchObject({ model: "m", temperature: 0 });
    expect(reply.toolCalls).toEqual([{ id: "c1", name: "get_vitals", args: { visit_id: "v1" } }]);
  });

  describe("a final answer sent as a call to the json tool", () => {
    const data = { type: "function", function: { name: "get_vitals" } };
    const ask = async (model, tool_calls, tools = [data]) => {
      let sent;
      const fetchImpl = async (url, init) => {
        sent = JSON.parse(init.body);
        return { ok: true, json: async () => ({ choices: [{ message: { content: null, tool_calls } }] }) };
      };
      const reply = await openaiCompatible({ baseUrl: "https://api.test", model, fetchImpl }).chat({
        messages: [],
        tools,
      });
      return { reply, offered: (sent.tools ?? []).map((t) => t.function.name) };
    };
    const json = { id: "a", function: { name: "json", arguments: '{"reason":"Cough"}' } };
    const vitals = { id: "b", function: { name: "get_vitals", arguments: "{}" } };

    it("is read as the answer for gpt-oss", async () => {
      const { reply, offered } = await ask("openai/gpt-oss-120b", [json]);
      expect(offered).toEqual(["get_vitals", "json"]);
      expect(reply).toEqual({ content: '{"reason":"Cough"}', toolCalls: [] });
    });

    it("waits when the model also asks for data", async () => {
      const { reply } = await ask("openai/gpt-oss-120b", [json, vitals]);
      expect(reply).toEqual({ content: null, toolCalls: [{ id: "b", name: "get_vitals", args: {} }] });
    });

    it("is not offered to other models, or when there are no tools", async () => {
      const other = await ask("gemini-3.8-flash", [json]);
      expect(other.offered).toEqual(["get_vitals"]);
      expect(other.reply.toolCalls).toHaveLength(1);
      expect((await ask("openai/gpt-oss-120b", undefined, [])).offered).toEqual([]);
    });
  });

  it("marks a tool call the provider rejected, but no other 400", async () => {
    const chat = (code) =>
      openaiCompatible({
        baseUrl: "https://api.test",
        model: "m",
        fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { code } }) }),
      }).chat({ messages: [], tools: [] });
    await expect(chat("tool_use_failed")).rejects.toMatchObject({ invalidToolCall: true });
    await expect(chat("context_length_exceeded")).rejects.toMatchObject({ invalidToolCall: false });
  });

  it("an HTTP error becomes a thrown error the harness turns into provider_error", async () => {
    const llm = openaiCompatible({
      baseUrl: "https://api.test",
      model: "m",
      fetchImpl: async () => ({ ok: false, status: 429 }),
    });
    await expect(llm.chat({ messages: [], tools: [] })).rejects.toThrow(/429/);
  });
});

describe("AI-2 lab explainer in mock mode", () => {
  for (const result of FACTS.labResults) {
    it(`explains ${result.test_name} safely and ends with the doctor`, async () => {
      const tools = {
        definitions: [{ type: "function", function: { name: "get_lab_result", description: "", parameters: {} } }],
        execute: async () => ({ result }),
      };
      const r = await runAgent({
        feature: "lab_explainer",
        llm: mockLlm(),
        system: readRules("lab_explainer"),
        task: explainerTask(),
        tools,
        check: explanationCheck(result),
      });
      expect(r.status).toBe("ok");
      expect(r.output.in_range).toBe(!result.abnormal);
      expect(r.output.next_step).toMatch(/doctor/i);
    });
  }
});
