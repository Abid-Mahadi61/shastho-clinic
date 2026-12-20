// A permission change applies on the user's next page load, with no sign-out.
import { test, expect } from "../../fixtures/index.js";
import { demoUsers } from "../../config/users.js";
import { PatientPage, UsersPage } from "../../pages/index.js";
import { createUserWithPermissions, getPermissions, makePatient } from "../../utils/factory.js";

test("admin unticks Edit and the user's Edit button is gone on their next page load", async ({ asUser }) => {
  const patient = await makePatient({ careTeam: [] });
  const user = await createUserWithPermissions({ permissions: ["patients.read", "patients.edit"], scope: "ALL" });

  const userPage = await asUser(user.email);
  const record = new PatientPage(userPage);
  await record.goto(patient.id);
  await expect(record.editButton).toBeVisible();

  const adminPage = await asUser(demoUsers.admin.email);
  const users = new UsersPage(adminPage);
  await users.gotoUser(user.id);
  await users.grid.untick("patients.edit");
  await users.save.click();
  await expect(users.saved).toBeVisible();
  expect(await getPermissions(user.id)).toEqual(["patients.read"]);

  await userPage.reload();
  await expect(record.heading).toBeVisible();
  await expect(record.editButton).toHaveCount(0);
  expect(await record.open(`/patients/${patient.id}/edit`)).toBe(403);
});
