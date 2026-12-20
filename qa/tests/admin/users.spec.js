// Admin and permissions: creating users through the grid, templates, copying ticks,
// guard rules and deactivation. The database is the source of truth for every check.
import { test, expect } from "../../fixtures/index.js";
import { demoUsers } from "../../config/users.js";
import { LoginPage } from "../../pages/index.js";
import { auditMark, expectAudit } from "../../utils/audit.js";
import { createUserWithPermissions, getPermissions } from "../../utils/factory.js";
import { letters } from "../../utils/ids.js";
import { one, q } from "../../utils/db.js";

const newEmail = (prefix) => `${prefix}.${letters(8)}@test.shastho.demo`;

test.describe("Admin: users and the permission grid", () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn(demoUsers.admin.email);
  });

  test("a new user gets exactly the ticked permissions, audited with the after state", async ({ po }) => {
    const email = newEmail("grid");
    await po.users.gotoNew();
    await po.users.fillNew({ name: "Grid Nurse", email, departmentId: "dep_med", template: "nurse" });
    await expect(po.users.scope).toHaveValue("DEPARTMENT");
    await po.users.grid.untick("vitals.edit");
    await po.users.grid.tick("appointments.create", "notes.sign");
    const mark = await auditMark();
    await po.users.save.click();
    await expect(po.users.created).toBeVisible();

    const user = await one(`SELECT id, scope, must_change_password FROM users WHERE email = $1`, [email]);
    expect(user).toMatchObject({ scope: "DEPARTMENT", must_change_password: true });
    const saved = await getPermissions(user.id);
    expect(saved).toEqual(
      [
        "appointments.create",
        "appointments.edit",
        "appointments.read",
        "lab_orders.read",
        "lab_results.read",
        "notes.read",
        "notes.sign",
        "patients.read",
        "prescriptions.read",
        "vitals.create",
        "vitals.read",
      ].sort(),
    );
    const [audit] = await expectAudit(mark, { action: "users.create", user_id: demoUsers.admin.id });
    expect(audit.detail.after.permissions).toEqual(saved);
  });

  test("ticking Create, Edit or Delete ticks Read; unticking Read clears the row", async ({ po }) => {
    await po.users.gotoNew();
    const { grid } = po.users;
    for (const action of ["create", "edit", "delete"]) {
      await grid.tick(`prescriptions.${action}`);
      await expect(grid.cell("prescriptions", "read")).toBeChecked();
    }
    await grid.untick("prescriptions.read");
    for (const action of ["create", "edit", "delete"]) {
      await expect(grid.cell("prescriptions", action)).not.toBeChecked();
    }
  });

  test("each template pre-fills its own ticks and scope", async ({ po }) => {
    await po.users.gotoNew();
    const { grid } = po.users;
    await po.users.template.selectOption("labtech");
    await expect(grid.cell("lab_results", "create")).toBeChecked();
    await expect(grid.cell("patients", "read")).not.toBeChecked();
    await expect(po.users.scope).toHaveValue("ALL");
    await po.users.template.selectOption("doctor");
    await expect(grid.special("notes.sign")).toBeChecked();
    await expect(grid.special("break_glass")).toBeChecked();
    await expect(po.users.scope).toHaveValue("ASSIGNED");
    await po.users.template.selectOption("blank");
    await expect(grid.root.locator("input[type=checkbox]:checked")).toHaveCount(0);
  });

  test("copy permissions from an existing user", async ({ po }) => {
    await po.users.gotoNew();
    await po.users.copyFrom.selectOption(demoUsers.lab1.id);
    await expect(po.users.copyNote).toContainText("Copied");
    await expect(po.users.grid.cell("lab_results", "create")).toBeChecked();
    await expect(po.users.grid.cell("notes", "read")).not.toBeChecked();
  });

  test("editing ticks is audited with before and after", async ({ po }) => {
    const user = await createUserWithPermissions({ permissions: ["patients.read"], scope: "ALL" });
    await po.users.gotoUser(user.id);
    await po.users.grid.tick("appointments.read");
    const mark = await auditMark();
    await po.users.save.click();
    await expect(po.users.saved).toBeVisible();
    const [audit] = await expectAudit(mark, { action: "users.permissions_change" });
    expect(audit.detail.before.permissions).toEqual(["patients.read"]);
    expect(audit.detail.after.permissions).toEqual(["appointments.read", "patients.read"]);
  });

  test("validation: name, email and temporary password are required, email must be unique", async ({ po }) => {
    await po.users.gotoNew();
    await po.users.save.click();
    await expect(po.users.byTestId("users-name-input-error")).toBeVisible();
    await expect(po.users.byTestId("users-email-input-error")).toBeVisible();
    await po.users.fillNew({ name: "Duplicate", email: demoUsers.doctor1.email, template: "doctor" });
    await po.users.save.click();
    await expect(po.users.byTestId("users-email-input-error")).toContainText("already exists");
  });

  test("users list filters by template and status", async ({ po }) => {
    await po.users.gotoList("?template=doctor&status=active");
    for (const doctor of [demoUsers.doctor1, demoUsers.doctor2, demoUsers.doctor3]) {
      await expect(po.users.rowEmails.filter({ hasText: doctor.email })).toHaveCount(1);
    }
    await expect(po.users.rowEmails.filter({ hasText: /^nurse/ })).toHaveCount(0);
  });
});

test.describe("Admin: guard rules", () => {
  test("an admin can't remove their own Manage users", async ({ signIn, po }) => {
    const admin = await createUserWithPermissions({
      permissions: ["users.manage", "users.edit", "users.read"],
      scope: "ALL",
      template: "admin",
    });
    await signIn(admin.email);
    await po.users.gotoUser(admin.id);
    await po.users.grid.untick("users.manage");
    await po.users.save.click();
    await expect(po.users.formError).toContainText("can't remove your own Manage users");
    expect(await getPermissions(admin.id)).toContain("users.manage");
  });

  test("a Patient login can't be widened beyond its own record", async ({ signIn, po }) => {
    await signIn(demoUsers.admin.email);
    await po.users.gotoUser(demoUsers.patient1.id);
    await po.users.scope.selectOption("ALL");
    await po.users.save.click();
    await expect(po.users.formError).toContainText("own record");
    expect((await one(`SELECT scope FROM users WHERE id = $1`, [demoUsers.patient1.id])).scope).toBe("OWN");
  });

  test("a deactivated user is signed out and can't sign in again", async ({ signIn, asUser, po }) => {
    const user = await createUserWithPermissions({ permissions: ["patients.read"], scope: "ALL" });
    const userPage = await asUser(user.email);

    await signIn(demoUsers.admin.email);
    await po.users.gotoUser(user.id);
    await po.users.deactivate.click();
    await expect(po.users.statusSaved).toBeVisible();
    const open = await q(`SELECT 1 FROM sessions WHERE user_id = $1 AND revoked_at IS NULL`, [user.id]);
    expect(open).toHaveLength(0);

    await userPage.goto("/dashboard");
    await expect(userPage).toHaveURL(/\/login/);
    const login = new LoginPage(userPage);
    await login.login(user.email);
    await expect(login.error).toContainText("deactivated");
  });
});
