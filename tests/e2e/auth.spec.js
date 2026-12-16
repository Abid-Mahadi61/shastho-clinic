import { expect, test } from "@playwright/test";
import { loginAs, signIn } from "./helpers.js";
import { makeUser, q } from "./db.js";

const MAILPIT = process.env.MAILPIT_URL ?? "http://localhost:8025";

test.describe("F1 login and sessions", () => {
  test("5 failed attempts lock the account for 15 minutes", async ({ page }) => {
    const u = await makeUser({ permissions: ["patients.read"] });
    for (let i = 0; i < 4; i += 1) {
      await loginAs(page, u.email, "wrong-password");
      await expect(page.getByTestId("login-error-message")).toHaveText("Email or password is wrong.");
    }
    await loginAs(page, u.email, "wrong-password");
    await expect(page.getByTestId("login-error-message")).toContainText("locked for 15 minutes");
    // Even the right password is refused while locked.
    await loginAs(page, u.email);
    await expect(page.getByTestId("login-error-message")).toContainText("locked");
    const [row] = await q(`SELECT locked_until FROM users WHERE id = $1`, [u.id]);
    const minutes = (new Date(row.locked_until) - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  test("idle warning appears before sign-out, then returns to login", async ({ page }) => {
    await page.clock.install();
    const u = await makeUser({ permissions: ["patients.read"] });
    await signIn(page, u.email);
    await page.clock.fastForward("14:01");
    await expect(page.getByTestId("idle-warning")).toBeVisible();
    await page.getByTestId("idle-stay-button").click();
    await expect(page.getByTestId("idle-warning")).toHaveCount(0);
    await page.clock.fastForward("14:01");
    await expect(page.getByTestId("idle-warning")).toBeVisible();
    await page.clock.fastForward("01:05");
    await expect(page).toHaveURL(/\/login\?reason=idle/);
    await expect(page.getByTestId("login-reason-idle")).toBeVisible();
  });

  test("an idle session also ends on the server", async ({ page }) => {
    const u = await makeUser({ permissions: ["patients.read"] });
    await signIn(page, u.email);
    await q(`UPDATE sessions SET last_seen_at = now() - interval '16 minutes' WHERE user_id = $1`, [u.id]);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("password reset email arrives in Mailpit and the link works", async ({ page, request }) => {
    const u = await makeUser({ permissions: ["patients.read"] });
    await page.goto("/login");
    await page.getByTestId("login-forgot-link").click();
    await page.getByTestId("forgot-email-input").fill(u.email);
    await page.getByTestId("forgot-submit-button").click();
    await expect(page.getByTestId("forgot-sent-message")).toBeVisible();

    let message;
    await expect(async () => {
      const res = await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${u.email}"`)}`);
      const body = await res.json();
      expect(body.messages.length).toBeGreaterThan(0);
      message = body.messages[0];
    }).toPass({ timeout: 10_000 });
    const full = await (await request.get(`${MAILPIT}/api/v1/message/${message.ID}`)).json();
    const link = full.Text.match(/https?:\/\/\S+\/reset-password\?token=\S+/)[0];

    await page.goto(new URL(link).pathname + new URL(link).search);
    await page.getByTestId("reset-password-input").fill("newpass123");
    await page.getByTestId("reset-confirm-input").fill("newpass123");
    await page.getByTestId("reset-submit-button").click();
    await expect(page.getByTestId("login-reason-reset")).toBeVisible();
    await loginAs(page, u.email, "newpass123");
    await expect(page.getByTestId("dashboard-heading")).toBeVisible();

    // The link is single use.
    await page.goto(new URL(link).pathname + new URL(link).search);
    await page.getByTestId("reset-password-input").fill("another123");
    await page.getByTestId("reset-confirm-input").fill("another123");
    await page.getByTestId("reset-submit-button").click();
    await expect(page.getByTestId("reset-error-message")).toContainText("expired or was already used");
  });

  test("a temporary password must be changed at first sign-in", async ({ page }) => {
    const u = await makeUser({ permissions: ["patients.read"] });
    await q(`UPDATE users SET must_change_password = true WHERE id = $1`, [u.id]);
    await loginAs(page, u.email);
    await expect(page).toHaveURL(/\/change-password$/);
    await expect(page.getByTestId("change-password-required")).toBeVisible();
    // Other pages send them back until it's done.
    await page.goto("/patients");
    await expect(page).toHaveURL(/\/change-password$/);
    await page.getByTestId("change-password-current-input").fill("demo1234");
    await page.getByTestId("change-password-new-input").fill("short");
    await page.getByTestId("change-password-confirm-input").fill("short");
    await page.getByTestId("change-password-submit-button").click();
    await expect(page.getByTestId("change-password-new-input-error")).toBeVisible();
    await page.getByTestId("change-password-current-input").fill("demo1234");
    await page.getByTestId("change-password-new-input").fill("mypassword9");
    await page.getByTestId("change-password-confirm-input").fill("mypassword9");
    await page.getByTestId("change-password-submit-button").click();
    await expect(page.getByTestId("dashboard-heading")).toBeVisible();
  });
});
