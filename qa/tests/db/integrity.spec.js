// Database checks: the records the plan says can never change are protected by the
// database itself, not only by the app, and clinical reads leave audit rows.
import { test, expect } from "../../fixtures/index.js";
import { demoUsers } from "../../config/users.js";
import { auditMark, expectAudit } from "../../utils/audit.js";
import { addLabOrder, makePatient, makeVisit } from "../../utils/factory.js";
import { one, q } from "../../utils/db.js";

test.describe("Database integrity", () => {
  test("audit rows can't be updated or deleted", async () => {
    const row = await one(`SELECT id FROM audit_events ORDER BY id DESC LIMIT 1`);
    await expect(q(`UPDATE audit_events SET action = 'tampered' WHERE id = $1`, [row.id])).rejects.toThrow();
    await expect(q(`DELETE FROM audit_events WHERE id = $1`, [row.id])).rejects.toThrow();
    expect((await one(`SELECT action FROM audit_events WHERE id = $1`, [row.id])).action).not.toBe("tampered");
  });

  test("a signed note can't be changed in the database", async () => {
    const patient = await makePatient();
    const visit = await makeVisit({ patientId: patient.id });
    await q(
      `INSERT INTO clinical_notes (id, visit_id, author_id, subjective, objective, assessment, plan, status, signed_at, updated_at)
       VALUES ($1,$2,'usr_doctor1','s','o','a','p','SIGNED', now(), now())`,
      [`note_${visit.id}`, visit.id],
    );
    await expect(q(`UPDATE clinical_notes SET plan = 'changed' WHERE visit_id = $1`, [visit.id])).rejects.toThrow(
      /signed/i,
    );
  });

  test("a released lab result can't be edited", async () => {
    const patient = await makePatient();
    const visit = await makeVisit({ patientId: patient.id });
    const order = await addLabOrder({ visitId: visit.id, result: "RELEASED" });
    await expect(q(`UPDATE lab_results SET value = 14 WHERE lab_order_id = $1`, [order.id])).rejects.toThrow();
  });

  test("reading a patient record and a visit writes audit rows", async ({ signIn, po }) => {
    const patient = await makePatient({ careTeam: [demoUsers.doctor1.id] });
    const visit = await makeVisit({ patientId: patient.id });
    await signIn(demoUsers.doctor1.email);
    const mark = await auditMark();
    await po.patient.goto(patient.id);
    await expect(po.patient.heading).toBeVisible();
    await po.visit.goto(visit.id);
    await expect(po.visit.status).toBeVisible();
    const rows = await expectAudit(mark, { user_id: demoUsers.doctor1.id, patient_id: patient.id });
    expect(rows.map((r) => r.action)).toContain("patients.read");
    expect(rows.some((r) => r.visit_id === visit.id)).toBe(true);
  });
});
