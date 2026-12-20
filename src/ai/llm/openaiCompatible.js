// One client for every hosted or local provider: Groq, Gemini and Ollama all serve the
// OpenAI chat-completions format. This is the AI service's only network call, and it goes
// to the configured model provider, never to a URL from the data (AGENTS.md rule 7).
export function openaiCompatible({ baseUrl, apiKey, model, temperature = 0, timeoutMs = 30_000, fetchImpl = fetch }) {
  return {
    async chat({ messages, tools }) {
      const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({ model, messages, tools, tool_choice: "auto", temperature }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`Model provider answered ${res.status}`);
      const body = await res.json();
      const msg = body?.choices?.[0]?.message ?? {};
      return {
        content: typeof msg.content === "string" ? msg.content : null,
        toolCalls: (msg.tool_calls ?? []).map((c, i) => ({
          id: c.id ?? `call_${i}`,
          name: c.function?.name,
          args: parseArgs(c.function?.arguments),
        })),
      };
    },
  };
}

function parseArgs(raw) {
  if (raw && typeof raw === "object") return raw;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}
