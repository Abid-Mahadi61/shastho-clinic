// Hiding a button is never the only protection. Each test opens a form while the user
// still has the tick, removes the tick in the database, then submits the form that is
// already on screen: the server must refuse, save nothing, and audit the denial.
import { test, expect } from "../../fixtures/index.js";
import { auditMark, expectAudit } from "../../utils/audit.js";
import {
  addLabOrder,
  createUserWithPermissions,
  getPermissions,
  makeClinicalScene,
  makePatient,
  revokePermission,
} from "../../utils/factory.js";
import { letters } from "../../utils/ids.js";
import { q } from "../../utils/db.js";

async function staffOnScene(permissions, scope = "ALL") {
  const scene = await makeClinicalScene();
  const user = await createUserWithPermissions({ permissions, scope, departmentId: "dep_med" });
  return { scene, user };
}

async function expectDenied(mark, userId) {
  await expectAudit(mark, { user_id: userId, action: "access.denied", outcome: "denied" });
}

test.describe("RBAC server-side checks on forged submissions", () => {
  test("vitals: create removed after the form opened", async ({ signIn, po }) => {
    const { scene, user } = await staffOnScene(["appointments.read", "vitals.create"]);
    await signIn(user.email);
    await po.visit.goto(scene.visit.id);
    await po.visit.fillVitals();
    await revokePermission(user.id, "vitals.create");
    const mark = await auditMark();
    await po.visit.vitalsSave.click();
    await expect(po.visit.byTestId("vitals-form-error")).toBeVisible();
    expect(await q(`SELECT 1 FROM vitals WHERE visit_id = $1`, [scene.visit.id])).toHaveLength(0);
    await expectDenied(mark, user.id);
  });

  test("prescription: create removed after the form opened", async ({ signIn, po }) => {
    const { scene, user } = await staffOnScene(["appointments.read", "prescriptions.create"]);
    await signIn(user.email);
    await po.visit.goto(scene.visit.id);
    await po.visit.fillPrescription({ drugId: "drg_ceti" });
    await revokePermission(user.id, "prescriptions.create");
    const mark = await auditMark();
    await po.visit.rxSave.click();
    await expect(po.visit.rxFormError).toBeVisible();
    expect(
      await q(`SELECT 1 FROM prescriptions WHERE visit_id = $1 AND drug_id = 'drg_ceti'`, [scene.visit.id]),
    ).toHaveLength(0);
    await expectDenied(mark, user.id);
  });

  test("note: sign removed after the editor opened", async ({ signIn, po }) => {
    const { scene, user } = await staffOnScene(["appointments.read", "notes.create", "notes.edit", "notes.sign"]);
    await signIn(user.email);
    await po.visit.goto(scene.visit.id);
    await po.visit.writeNote({ subjective: "Cough", objective: "Clear chest", assessment: "Viral", plan: "Rest" });
    await expect(po.visit.noteAutosave).toContainText("Draft saved", { timeout: 10_000 });
    await revokePermission(user.id, "notes.sign");
    await po.visit.noteSign.click();
    await expect(po.visit.noteError).toBeVisible();
    const [note] = await q(`SELECT status FROM clinical_notes WHERE visit_id = $1 AND author_id = $2`, [
      scene.visit.id,
      user.id,
    ]);
    expect(note.status).toBe("DRAFT");
  });

  test("lab result: release removed after the page opened", async ({ page, signIn, po }) => {
    const { scene, user } = await staffOnScene(["appointments.read", "lab_orders.read", "lab_results.release"]);
    await signIn(user.email);
    await po.visit.goto(scene.visit.id);
    await revokePermission(user.id, "lab_results.release");
    const mark = await auditMark();
    await page.getByTestId("labs-release-button").click();
    await expect(page.getByTestId("labs-release-button-error")).toBeVisible();
    const [result] = await q(`SELECT status FROM lab_results WHERE lab_order_id = $1`, [scene.enteredOrder.id]);
    expect(result.status).toBe("ENTERED");
    await expectDenied(mark, user.id);
  });

  test("lab result entry: create removed after the queue opened", async ({ signIn, po }) => {
    const { scene, user } = await staffOnScene(["lab_orders.read", "lab_results.create"]);
    const order = await addLabOrder({ visitId: scene.visit.id, testCode: "HB" });
    await signIn(user.email);
    await po.lab.goto();
    await revokePermission(user.id, "lab_results.create");
    await po.lab.enterResult(order.id, 13.1);
    await expect(po.lab.row(order.id).getByTestId("labs-result-error")).toBeVisible();
    expect(await q(`SELECT 1 FROM lab_results WHERE lab_order_id = $1`, [order.id])).toHaveLength(0);
  });

  test("patient registration: create removed after the form opened", async ({ signIn, po }) => {
    const user = await createUserWithPermissions({ permissions: ["patients.create"], scope: "ALL" });
    const lastName = `Forged${letters(6)}`;
    await signIn(user.email);
    await po.patients.open("/patients/new");
    await po.patients.fillForm({ firstName: "Rina", lastName, dob: "1990-02-02" });
    await revokePermission(user.id, "patients.create");
    await po.patients.save.click();
    await expect(po.patients.byTestId("patients-form-error")).toBeVisible();
    expect(await q(`SELECT 1 FROM patients WHERE last_name = $1`, [lastName])).toHaveLength(0);
  });

  test("user creation: create removed after the form opened", async ({ signIn, po }) => {
    const admin = await createUserWithPermissions({
      permissions: ["users.manage", "users.create"],
      scope: "ALL",
      template: "admin",
    });
    const email = `forged.${letters(6)}@test.shastho.demo`;
    await signIn(admin.email);
    await po.users.gotoNew();
    await po.users.fillNew({ name: "Forged User", email, template: "nurse", departmentId: "dep_med" });
    await revokePermission(admin.id, "users.create");
    await po.users.save.click();
    await expect(po.users.formError).toBeVisible();
    expect(await q(`SELECT 1 FROM users WHERE email = $1`, [email])).toHaveLength(0);
  });

  test("user edit and care team: edit removed after the page opened", async ({ page, signIn, po }) => {
    const admin = await createUserWithPermissions({
      permissions: ["users.manage", "users.edit"],
      scope: "ALL",
      template: "admin",
    });
    const target = await createUserWithPermissions({ permissions: ["patients.read"], scope: "ASSIGNED" });
    const patient = await makePatient();
    await signIn(admin.email);
    await po.users.gotoUser(target.id);
    await po.users.grid.tick("audit.read");
    await revokePermission(admin.id, "users.edit");

    let mark = await auditMark();
    await po.users.save.click();
    await expect(po.users.formError).toBeVisible();
    expect(await getPermissions(target.id)).toEqual(["patients.read"]);
    await expectDenied(mark, admin.id);

    mark = await auditMark();
    await page.getByTestId("careteam-mrn-input").fill(patient.mrn);
    await page.getByTestId("careteam-add-button").click();
    await expect(page.getByTestId("careteam-error")).toBeVisible();
    expect(await q(`SELECT 1 FROM care_team_members WHERE user_id = $1`, [target.id])).toHaveLength(0);
    await expectDenied(mark, admin.id);
  });
});
