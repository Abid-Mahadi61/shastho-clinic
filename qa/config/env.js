// One place for every environment setting. Values come from environment variables
// (or a local .env file); the defaults match the app's Docker Compose and .env.example.
import "dotenv/config";

export const env = {
  baseURL: process.env.BASE_URL ?? "http://localhost:3000",
  databaseUrl: process.env.DATABASE_URL ?? "postgresql://shastho:shastho@localhost:5432/shastho",
  mailpitUrl: process.env.MAILPIT_URL ?? "http://localhost:8025",
  // AI mode the app under test runs in: mock (default), local (Ollama), groq or gemini. Used by the AI suites (phase 4+).
  aiMode: process.env.AI_MODE ?? "mock",
  // Set PW_EXECUTABLE to use a preinstalled Chromium, or PW_CHANNEL=chrome for an installed Chrome.
  executablePath: process.env.PW_EXECUTABLE || undefined,
  channel: process.env.PW_CHANNEL || undefined,
  isCI: Boolean(process.env.CI),
};
