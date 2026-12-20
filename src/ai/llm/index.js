import { mockLlm, MOCK_MODEL } from "./mock.js";
import { openaiCompatible } from "./openaiCompatible.js";

// The LLM adapter. AI_MODE picks the provider; mock is the default and needs no network.
// Model names are settings, so a provider retiring a model needs no code change.
// Temperature is pinned to 0 and recorded in every trace (docs/PLAN.md, non-determinism).
export const TEMPERATURE = 0;

export const PROVIDERS = {
  mock: () => ({ model: MOCK_MODEL, client: mockLlm() }),
  ollama: (env) => ({
    model: env.OLLAMA_MODEL || "qwen2.5:7b",
    baseUrl: `${(env.OLLAMA_URL || "http://localhost:11434").replace(/\/$/, "")}/v1`,
  }),
  groq: (env) => ({
    model: env.GROQ_MODEL || "llama-3.3-70b-versatile",
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: env.GROQ_API_KEY,
    needsKey: "GROQ_API_KEY",
  }),
  gemini: (env) => ({
    model: env.GEMINI_MODEL || "gemini-2.5-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: env.GEMINI_API_KEY,
    needsKey: "GEMINI_API_KEY",
  }),
};

/** Returns { provider, model, temperature, llm }. An unknown mode falls back to mock. */
export function getLlm(env = process.env) {
  const provider = PROVIDERS[env.AI_MODE] ? env.AI_MODE : "mock";
  const cfg = PROVIDERS[provider](env);
  if (cfg.client) return { provider, model: cfg.model, temperature: TEMPERATURE, llm: cfg.client };
  if (cfg.needsKey && !cfg.apiKey) {
    const llm = {
      async chat() {
        throw new Error(`${cfg.needsKey} is not set`);
      },
    };
    return { provider, model: cfg.model, temperature: TEMPERATURE, llm };
  }
  const llm = openaiCompatible({
    baseUrl: cfg.baseUrl,
    apiKey: cfg.apiKey,
    model: cfg.model,
    temperature: TEMPERATURE,
  });
  return { provider, model: cfg.model, temperature: TEMPERATURE, llm };
}
