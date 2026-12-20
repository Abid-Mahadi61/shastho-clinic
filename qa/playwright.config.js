import { defineConfig, devices } from "@playwright/test";
import { env } from "./config/env.js";

// Projects map to the test layers in the plan. `setup` creates the permission-set users
// in the database and saves one signed-in session per user, so the suites start fast.
const chrome = {
  ...devices["Desktop Chrome"],
  channel: env.channel,
  launchOptions: env.executablePath ? { executablePath: env.executablePath } : {},
};
const after = { dependencies: ["setup"], use: chrome };

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: env.isCI,
  retries: env.isCI ? 1 : 0,
  workers: env.isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: env.isCI
    ? [["list"], ["html", { open: "never" }], ["junit", { outputFile: "test-results/junit.xml" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: env.baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Videos need ffmpeg, which Playwright installs in CI; set PW_VIDEO=off where it is missing.
    video: process.env.PW_VIDEO === "off" ? "off" : "retain-on-failure",
  },
  projects: [
    { name: "setup", testDir: "tests/setup", testMatch: /.*\.setup\.js/, use: chrome },
    { name: "admin", testDir: "tests/admin", ...after },
    { name: "rbac", testDir: "tests/rbac", ...after },
    { name: "validation", testDir: "tests/validation", ...after },
    { name: "db", testDir: "tests/db", ...after },
    { name: "ui", testDir: "tests/ui", ...after },
    { name: "a11y", testDir: "tests/a11y", ...after },
  ],
});
