// Break-glass: emergency access to a patient outside the user's scope, for 60 minutes,
// with a reason, a banner and a flag on every audit row.
import { test, expect } from "../../fixtures/index.js";
import { auditMark, auditSince, expectAudit } from "../../utils/audit.js";
import { createUserWithPermissions, makePatient } from "../../utils/factory.js";
import { q } from "../../utils/db.js";

const DOCTOR = ["patients.read", "appointments.read", "notes.read", "break_glass"];

test.describe("RBAC break-glass", () => {
  test("reason required, banner shown, audit flagged, then access expires", async ({ signIn, po }) => {
    const doctor = await createUserWithPermissions({ permissions: DOCTOR, scope: "ASSIGNED", departmentId: "dep_ped" });
    const patient = await makePatient({ departmentId: "dep_med", careTeam: ["usr_doctor1"] });

    await signIn(doctor.email);
    expect(await po.patient.goto(patient.id)).toBe(403);
    await expect(po.denied.breakGlassForm).toBeVisible();
    await po.denied.breakGlassSubmit.click();
    await expect(po.denied.breakGlassReasonError).toBeVisible();
    expect(await q(`SELECT 1 FROM break_glass_grants WHERE patient_id = $1`, [patient.id])).toHaveLength(0);

    const mark = await auditMark();
    await po.denied.breakGlass("Patient collapsed in the waiting room, own doctor away");
    await expect(po.patient.heading).toBeVisible();
    await expect(po.patient.breakGlassBanner).toBeVisible();

    const flagged = await expectAudit(mark, { user_id: doctor.id, patient_id: patient.id, break_glass: true });
    expect(flagged.map((r) => r.action)).toEqual(expect.arrayContaining(["break_glass.grant", "patients.read"]));
    const [grant] = await q(
      `SELECT extract(epoch FROM expires_at - created_at)::int AS seconds, reason FROM break_glass_grants WHERE patient_id = $1`,
      [patient.id],
    );
    expect(grant.seconds).toBe(60 * 60);
    expect(grant.reason).toContain("collapsed");

    // Expire the grant: the next load is refused again.
    await q(`UPDATE break_glass_grants SET expires_at = now() - interval '1 second' WHERE patient_id = $1`, [
      patient.id,
    ]);
    expect(await po.patient.goto(patient.id)).toBe(403);
  });

  test("without the break_glass tick there is no emergency option", async ({ signIn, po }) => {
    const nurse = await createUserWithPermissions({
      permissions: ["patients.read"],
      scope: "DEPARTMENT",
      departmentId: "dep_ped",
    });
    const patient = await makePatient({ departmentId: "dep_med" });
    await signIn(nurse.email);
    expect(await po.patient.goto(patient.id)).toBe(403);
    await po.denied.expectAccessDenied();
    await expect(po.denied.breakGlassForm).toHaveCount(0);
  });

  test("a grant is lost when the tick is removed, even before it expires", async ({ signIn, po }) => {
    const doctor = await createUserWithPermissions({ permissions: DOCTOR, scope: "ASSIGNED", departmentId: "dep_ped" });
    const patient = await makePatient({ departmentId: "dep_med" });
    await signIn(doctor.email);
    await po.patient.goto(patient.id);
    await po.denied.breakGlass("Emergency cover for the medicine ward tonight");
    await expect(po.patient.heading).toBeVisible();

    await q(`DELETE FROM user_permissions WHERE user_id = $1 AND permission = 'break_glass'`, [doctor.id]);
    const mark = await auditMark();
    expect(await po.patient.goto(patient.id)).toBe(403);
    expect(await auditSince(mark, { user_id: doctor.id, action: "patients.read" })).toHaveLength(0);
  });
});
