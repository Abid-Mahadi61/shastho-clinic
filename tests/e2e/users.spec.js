import { expect, test } from "@playwright/test";
import { loginAs, signIn } from "./helpers.js";
import { auditRows, makeUser, q } from "./db.js";

test.describe("F2 users and permissions", () => {
  test("new user gets exactly the ticked permissions and must change the temp password", async ({ page, browser }) => {
    await signIn(page, "admin@shastho.demo");
    await page.goto("/users/new");
    const email = `nurse.${Date.now()}@test.shastho.demo`;
    await page.getByTestId("users-name-input").fill("Test Nurse");
    await page.getByTestId("users-email-input").fill(email);
    await page.getByTestId("users-department-select").selectOption("dep_med");
    await page.getByTestId("users-temp-password-input").fill("TempPass123");
    await page.getByTestId("users-template-select").selectOption("nurse");
    await expect(page.getByTestId("users-scope-select")).toHaveValue("DEPARTMENT");
    // Untick one template permission and tick one extra.
    await page.getByTestId("users-grid-vitals-edit").uncheck();
    await page.getByTestId("users-grid-appointments-create").check();
    await expect(page.getByTestId("users-grid-appointments-read")).toBeChecked();
    await page.getByTestId("users-save-button").click();
    await expect(page.getByTestId("users-created-message")).toBeVisible();

    const [user] = await q(`SELECT id, must_change_password, scope FROM users WHERE email = $1`, [email]);
    expect(user.must_change_password).toBe(true);
    expect(user.scope).toBe("DEPARTMENT");
    const perms = (await q(`SELECT permission FROM user_permissions WHERE user_id = $1 ORDER BY 1`, [user.id])).map(
      (r) => r.permission,
    );
    expect(perms).toEqual(
      [
        "appointments.create",
        "appointments.edit",
        "appointments.read",
        "lab_orders.read",
        "lab_results.read",
        "notes.read",
        "patients.read",
        "prescriptions.read",
        "vitals.create",
        "vitals.read",
      ].sort(),
    );
    const [audit] = await auditRows(`action = 'users.create' AND detail->>'targetUserId' = $1`, [user.id]);
    expect(audit.detail.after.permissions).toEqual(perms);

    const other = await browser.newPage();
    await loginAs(other, email, "TempPass123");
    await expect(other).toHaveURL(/\/change-password$/);
    await other.close();
  });

  test("unticking Read clears the row", async ({ page }) => {
    await signIn(page, "admin@shastho.demo");
    await page.goto("/users/new");
    await page.getByTestId("users-grid-patients-edit").check();
    await expect(page.getByTestId("users-grid-patients-read")).toBeChecked();
    await page.getByTestId("users-grid-patients-read").uncheck();
    await expect(page.getByTestId("users-grid-patients-edit")).not.toBeChecked();
  });

  test("a permission change applies on the user's next page load and is audited", async ({ page, browser }) => {
    const u = await makeUser({ template: "receptionist", scope: "ALL", permissions: ["patients.read"] });
    const userPage = await browser.newPage();
    await signIn(userPage, u.email);
    expect((await userPage.goto("/appointments")).status()).toBe(403);

    await signIn(page, "admin@shastho.demo");
    await page.goto(`/users/${u.id}`);
    await page.getByTestId("users-grid-appointments-read").check();
    await page.getByTestId("users-save-button").click();
    await expect(page.getByTestId("users-form-saved")).toBeVisible();

    // Same session, no logout: the next page load sees the new permission.
    expect((await userPage.goto("/appointments")).status()).toBe(200);
    await userPage.close();
    const [audit] = await auditRows(`action = 'users.permissions_change' AND detail->>'targetUserId' = $1`, [u.id]);
    expect(audit.detail.before.permissions).toEqual(["patients.read"]);
    expect(audit.detail.after.permissions).toEqual(["appointments.read", "patients.read"]);
  });

  test("guard rules: no removing your own Manage users, Patient login stays own-only", async ({ page }) => {
    await signIn(page, "admin2@shastho.demo");
    await page.goto("/users/usr_admin2");
    await page.getByTestId("users-special-users-manage").uncheck();
    await page.getByTestId("users-save-button").click();
    await expect(page.getByTestId("users-form-error")).toContainText("can't remove your own Manage users");
    const perms = await q(
      `SELECT 1 FROM user_permissions WHERE user_id = 'usr_admin2' AND permission = 'users.manage'`,
    );
    expect(perms).toHaveLength(1);

    await page.goto("/users/usr_patient1");
    await page.getByTestId("users-scope-select").selectOption("ALL");
    await page.getByTestId("users-save-button").click();
    await expect(page.getByTestId("users-form-error")).toContainText("own record");
  });

  test("a deactivated user can't sign in and their session ends", async ({ page, browser }) => {
    const u = await makeUser({ permissions: ["patients.read"] });
    const userPage = await browser.newPage();
    await signIn(userPage, u.email);

    await signIn(page, "admin@shastho.demo");
    await page.goto(`/users/${u.id}`);
    await page.getByTestId("users-deactivate-button").click();
    await expect(page.getByTestId("users-status-saved")).toBeVisible();

    await userPage.goto("/dashboard");
    await expect(userPage).toHaveURL(/\/login/);
    await loginAs(userPage, u.email);
    await expect(userPage.getByTestId("login-error-message")).toContainText("deactivated");
    await userPage.close();
  });

  test("users list filters by template and status", async ({ page }) => {
    await signIn(page, "admin@shastho.demo");
    await page.goto("/users?template=doctor&status=active");
    const emails = await page.getByTestId("users-row-email").allTextContents();
    expect(emails).toEqual(
      expect.arrayContaining(["doctor1@shastho.demo", "doctor2@shastho.demo", "doctor3@shastho.demo"]),
    );
    expect(emails.every((e) => !e.startsWith("nurse"))).toBe(true);
  });

  test("copy permissions from an existing user", async ({ page }) => {
    await signIn(page, "admin@shastho.demo");
    await page.goto("/users/new");
    await page.getByTestId("users-copy-select").selectOption("usr_lab1");
    await expect(page.getByTestId("users-copy-note")).toContainText("Copied");
    await expect(page.getByTestId("users-grid-lab_results-create")).toBeChecked();
    await expect(page.getByTestId("users-grid-notes-read")).not.toBeChecked();
  });
});
