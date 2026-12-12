import { expect, test } from "@playwright/test";
import { loginAs, signIn } from "./helpers.js";

test("login page lists one demo account per role", async ({ page }) => {
  await page.goto("/login");
  for (const key of ["doctor", "nurse", "receptionist", "labtech", "admin", "patient"]) {
    await expect(page.getByTestId(`login-demo-account-${key}`)).toBeVisible();
  }
  await expect(page.getByTestId("login-demo-banner")).toBeVisible();
});

test("valid demo login reaches the dashboard", async ({ page }) => {
  await loginAs(page, "doctor1@shastho.demo");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard-heading")).toContainText("Dr. Nadia Rahman");
  await expect(page.getByTestId("app-user-role")).toContainText("Doctor");
});

test("demo account button fills the form", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("login-demo-account-nurse").click();
  await expect(page.getByTestId("login-email-input")).toHaveValue("nurse1@shastho.demo");
  await page.getByTestId("login-submit-button").click();
  await expect(page.getByTestId("app-user-role")).toContainText("Nurse");
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await loginAs(page, "doctor1@shastho.demo", "not-the-password");
  await expect(page.getByTestId("login-error-message")).toHaveText("Email or password is wrong.");
  await expect(page).toHaveURL(/\/login/);
});

test("logout ends the session on the server", async ({ page, context }) => {
  await loginAs(page, "reception1@shastho.demo");
  await expect(page).toHaveURL(/\/dashboard$/);
  const cookie = (await context.cookies()).find((c) => c.name === "shastho_session");
  expect(cookie?.httpOnly).toBe(true);

  await page.getByTestId("app-logout-button").click();
  await expect(page).toHaveURL(/\/login/);

  // Replaying the old cookie must not work: the server revoked the session.
  await context.addCookies([cookie]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("a page without permission returns 403 and shows Access denied", async ({ page }) => {
  await loginAs(page, "doctor1@shastho.demo");
  await expect(page).toHaveURL(/\/dashboard$/);
  const response = await page.goto("/users");
  expect(response.status()).toBe(403);
  await expect(page.getByTestId("access-denied")).toBeVisible();
  await expect(page.getByTestId("nav-users")).toHaveCount(0);
});

test("admin can open the users page", async ({ page }) => {
  await signIn(page, "admin@shastho.demo");
  const users = await page.goto("/users");
  expect(users.status()).toBe(200);
  await expect(page.getByTestId("users-table")).toBeVisible();
});

test("a signed-out visitor is sent to login", async ({ page }) => {
  await page.goto("/patients");
  await expect(page).toHaveURL(/\/login\?next=%2Fpatients/);
});

test("doctor sees only care-team patients; receptionist sees all", async ({ page }) => {
  await signIn(page, "doctor2@shastho.demo");
  await page.goto("/patients");
  await expect(page.getByTestId("patients-table")).toBeVisible();
  const doctorSummary = await page.getByTestId("patients-pagination-summary").textContent();
  await page.getByTestId("app-logout-button").click();
  await expect(page).toHaveURL(/\/login/);

  await signIn(page, "reception1@shastho.demo");
  await page.goto("/patients");
  await expect(page.getByTestId("patients-pagination-summary")).toContainText("of 200");
  expect(doctorSummary).not.toContain("of 200");
});
