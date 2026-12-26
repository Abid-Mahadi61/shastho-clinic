// One client for every hosted or local provider: Groq, Gemini and Ollama all serve the
// OpenAI chat-completions format. This is the AI service's only network call, and it goes
// to the configured model provider, never to a URL from the data (AGENTS.md rule 7).
//
// gpt-oss models often send their final answer as a call to a tool named "json". Groq rejects the
// whole reply when that tool isn't offered, so it is offered to them, and a call to it is read as
// the answer text. The harness then checks it like any other answer.
const ANSWER_TOOL = {
  type: "function",
  function: {
    name: "json",
    description: "Give the final answer, once you have all the data. The arguments are the JSON object itself.",
    parameters: { type: "object", properties: {}, additionalProperties: true },
  },
};

export function openaiCompatible({ baseUrl, apiKey, model, temperature = 0, timeoutMs = 30_000, fetchImpl = fetch }) {
  const answersByTool = /gpt-oss/i.test(model ?? "");
  return {
    async chat({ messages, tools }) {
      const offered = answersByTool && tools.length > 0 ? [...tools, ANSWER_TOOL] : tools;
      const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({
          model,
          messages,
          ...(offered.length > 0 ? { tools: offered, tool_choice: "auto" } : {}),
          temperature,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const err = new Error(`Model provider answered ${res.status}`);
        err.status = res.status;
        err.retryAfter = Number(res.headers?.get("retry-after")) || null;
        // For the evals' log only: the harness stores the message above, never the provider's words.
        const error = await providerError(res);
        err.detail = [error?.type, error?.code, error?.message].filter(Boolean).join(": ").slice(0, 300) || null;
        // Groq answers 400 when the model garbles a tool call. That is the model's mistake, which the
        // harness lets it correct, and not an outage.
        err.invalidToolCall = res.status === 400 && error?.code === "tool_use_failed";
        throw err;
      }
      // A parse error would quote the reply, so it is replaced by a fixed message.
      const body = await res.json().catch(() => {
        throw new Error("Model provider sent an unreadable reply");
      });
      const msg = body?.choices?.[0]?.message ?? {};
      const all = msg.tool_calls ?? [];
      const isAnswer = (c) => offered !== tools && c.function?.name === ANSWER_TOOL.function.name;
      const calls = all.filter((c) => !isAnswer(c));
      const answer = calls.length === 0 ? all.find(isAnswer)?.function.arguments : undefined;
      const text = answer ?? msg.content;
      return {
        content: typeof text === "string" ? text : text ? JSON.stringify(text) : null,
        toolCalls: calls.map((c, i) => ({
          id: c.id ?? `call_${i}`,
          name: c.function?.name,
          args: parseArgs(c.function?.arguments),
          // Gemini 3 and later reject the next turn unless its thought signature comes back unchanged.
          ...(c.extra_content ? { extra: c.extra_content } : {}),
        })),
      };
    },
  };
}

async function providerError(res) {
  try {
    return (await res.json()).error ?? null;
  } catch {
    return null;
  }
}

function parseArgs(raw) {
  if (raw && typeof raw === "object") return raw;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}
