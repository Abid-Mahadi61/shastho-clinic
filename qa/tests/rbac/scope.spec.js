// Row-level scope: the right permission is not enough, the patient must also be in the
// user's scope (assigned, department or own). Changing the id in the URL must not help.
import { test, expect } from "../../fixtures/index.js";
import { auditMark, expectAudit } from "../../utils/audit.js";
import { createUserWithPermissions, makePatient, makeVisit } from "../../utils/factory.js";
import { permissionSets } from "../../utils/accessMap.js";

const template = (id) => permissionSets.find((s) => s.id === id).permissions;

async function doctorWithPatient(departmentId) {
  const doctor = await createUserWithPermissions({
    permissions: template("doctor"),
    scope: "ASSIGNED",
    template: "doctor",
    departmentId,
  });
  const patient = await makePatient({ departmentId, careTeam: [doctor.id] });
  const visit = await makeVisit({ patientId: patient.id, doctorId: doctor.id, departmentId });
  return { doctor, patient, visit };
}

test.describe("RBAC scope and URL tampering", () => {
  test("two doctors can each open only their own care-team patient", async ({ page, signIn, po }) => {
    // Same department on purpose: assigned scope is narrower than department.
    const a = await doctorWithPatient("dep_med");
    const b = await doctorWithPatient("dep_med");

    await signIn(a.doctor.email);
    expect(await po.patient.goto(a.patient.id)).toBe(200);
    await expect(po.patient.mrn).toHaveText(a.patient.mrn);

    const mark = await auditMark();
    expect(await po.patient.goto(b.patient.id)).toBe(403);
    await po.denied.expectAccessDenied();
    await expect(page.getByText(b.patient.mrn)).toHaveCount(0);
    expect(await po.visit.goto(b.visit.id)).toBe(403);
    await expect(po.patient.mrn).toHaveCount(0);

    const denied = await expectAudit(mark, { user_id: a.doctor.id, action: "access.denied", patient_id: b.patient.id });
    expect(denied[0].detail.needed).toBe("scope");

    // The list never offers the other doctor's patient either.
    await po.patients.goto(`?q=${b.patient.lastName}`);
    await expect(po.patients.rows).toHaveCount(0);
    await po.patients.goto(`?q=${a.patient.lastName}`);
    await expect(po.patients.rowMrns).toHaveText([a.patient.mrn]);
  });

  test("department scope: a nurse sees her department's patients only", async ({ signIn, po }) => {
    const nurse = await createUserWithPermissions({
      permissions: template("nurse"),
      scope: "DEPARTMENT",
      template: "nurse",
      departmentId: "dep_med",
    });
    const inDept = await makePatient({ departmentId: "dep_med", careTeam: [] });
    const otherDept = await makePatient({ departmentId: "dep_ped", careTeam: [] });

    await signIn(nurse.email);
    expect(await po.patient.goto(inDept.id)).toBe(200);
    expect(await po.patient.goto(otherDept.id)).toBe(403);
    await po.denied.expectAccessDenied();
  });

  test("a made-up patient id is refused, not shown as an empty record", async ({ signIn, po }) => {
    const { doctor } = await doctorWithPatient("dep_med");
    await signIn(doctor.email);
    const status = await po.patient.goto("pat_does_not_exist");
    expect([403, 404]).toContain(status);
    await expect(po.patient.heading).toHaveCount(0);
  });

  test("a Patient login never reaches another patient by URL", async ({ page, signIn, po }) => {
    const mine = await makePatient({ careTeam: [] });
    const other = await makePatient({ careTeam: ["usr_doctor1"] });
    const otherVisit = await makeVisit({ patientId: other.id });
    const login = await createUserWithPermissions({
      permissions: template("patient"),
      scope: "OWN",
      template: "patient",
      patientId: mine.id,
    });

    await signIn(login.email);
    await po.portal.goto();
    await expect(po.portal.mrn).toContainText(mine.mrn);
    for (const path of [`/patients/${other.id}`, `/patients/${other.id}/edit`, `/visits/${otherVisit.id}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/portal$/);
      await expect(page.getByText(other.mrn)).toHaveCount(0);
    }
    // Booking for someone else's patient id still books only for the signed-in patient.
    await page.goto(`/appointments/new?patientId=${other.id}`);
    await expect(page.getByText(other.mrn)).toHaveCount(0);
  });
});
