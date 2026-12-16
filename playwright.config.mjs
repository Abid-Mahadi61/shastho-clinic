import { defineConfig, devices } from "@playwright/test";

// Smoke tests for this repo's CI. The full suite lives in the shastho-clinic-tests repo.
const baseURL = process.env.BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Set PW_CHANNEL=chrome to use an installed Chrome instead of Playwright's Chromium.
    channel: process.env.PW_CHANNEL || undefined,
    // Set PW_EXECUTABLE to point at a preinstalled Chromium binary.
    launchOptions: process.env.PW_EXECUTABLE ? { executablePath: process.env.PW_EXECUTABLE } : {},
  },
  // The smoke tests read seeded counts, so they run before the feature tests add data.
  // The feature tests change the database: run `npm run seed` before a second local run.
  projects: [
    { name: "smoke", testMatch: "smoke.spec.js", use: { ...devices["Desktop Chrome"] } },
    { name: "chromium", testIgnore: "smoke.spec.js", dependencies: ["smoke"], use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : { command: "npm run start", url: `${baseURL}/api/health`, reuseExistingServer: true, timeout: 120_000 },
});
