// UI journeys: one clinic day, step by step, each step done by the role that owns it.
// Receptionist registers and books, nurse checks in and records vitals, doctor writes and
// signs the note, prescribes and orders a lab, the lab enters the result, the doctor
// releases it, and the patient sees it in the portal.
import { test, expect } from "../../fixtures/index.js";
import { demoUsers } from "../../config/users.js";
import { createUserWithPermissions } from "../../utils/factory.js";
import { permissionSets } from "../../utils/accessMap.js";
import { letters } from "../../utils/ids.js";
import { one } from "../../utils/db.js";

// Tomorrow in Dhaka, so the slot is in the future but close enough to check in.
const dhakaDate = (days) => new Date(Date.now() + days * 86400000 + 6 * 3600000).toISOString().slice(0, 10);

test.describe.serial("UI journey: a clinic day @smoke", () => {
  const day = { lastName: `Journey${letters(6)}` };

  test("receptionist registers a patient and books a visit", async ({ signIn, po }) => {
    await signIn(demoUsers.reception1.email);
    await po.patients.goto();
    await po.patients.registerButton.click();
    await po.patients.fillForm({ firstName: "Shapla", lastName: day.lastName, dob: "1991-07-21" });
    await po.patients.save.click();
    await expect(po.patients.registered).toBeVisible();
    await expect(po.patient.mrn).toHaveText(/^SC-\d{6}$/);
    day.mrn = await po.patient.mrn.textContent();
    day.patientId = (await one(`SELECT id FROM patients WHERE mrn = $1`, [day.mrn])).id;

    await po.appointments.gotoBooking({ patientId: day.patientId, doctorId: demoUsers.doctor1.id, date: dhakaDate(1) });
    await po.appointments.pickFirstSlot();
    await po.appointments.reason.fill("Fever and cough");
    await po.appointments.submit.click();
    await expect(po.appointments.booked).toBeVisible();
    day.visitId = (
      await one(`SELECT id FROM visits WHERE patient_id = $1 AND reason = 'Fever and cough'`, [day.patientId])
    ).id;
  });

  test("nurse checks the patient in and records vitals with an abnormal flag", async ({ signIn, po }) => {
    await signIn(demoUsers.nurse1.email);
    await po.visit.goto(day.visitId);
    await po.visit.setStatus("CHECKED_IN");
    await po.visit.recordVitals({
      systolic: 150,
      diastolic: 95,
      "heart-rate": 88,
      temperature: 38.4,
      spo2: 97,
      weight: 58,
      height: 160,
    });
    await expect(po.visit.vitalsSaved).toContainText("flagged");
    await expect(po.visit.byTestId("vitals-value-systolic")).toHaveAttribute("data-abnormal", "true");
    await po.visit.setStatus("IN_CONSULTATION");
  });

  test("doctor writes and signs the note, prescribes and orders a lab", async ({ signIn, po }) => {
    await signIn(demoUsers.doctor1.email);
    await po.visit.goto(day.visitId);
    await po.visit.writeNote({
      subjective: "Fever for two days, dry cough.",
      objective: "Temp 38.4, chest clear.",
      assessment: "Viral fever.",
      plan: "Paracetamol, fluids, check haemoglobin.",
    });
    await expect(po.visit.noteAutosave).toContainText("Draft saved", { timeout: 10_000 });
    await po.visit.noteSign.click();
    await expect(po.visit.noteSignedBadge).toBeVisible();
    await expect(po.visit.noteEditor).toHaveCount(0);

    await po.visit.fillPrescription({ drugId: "drg_para" });
    await po.visit.rxSave.click();
    await expect(po.visit.rxItems).toHaveCount(1);

    await po.visit.orderLab("HB");
    await expect(po.visit.byTestId("labs-order-status")).toHaveText("Waiting for lab");
    day.orderId = (await one(`SELECT id FROM lab_orders WHERE visit_id = $1`, [day.visitId])).id;
  });

  test("lab technician sees only name and MRN and enters a low result", async ({ signIn, po }) => {
    await signIn(demoUsers.lab1.email);
    await po.lab.goto();
    const row = po.lab.row(day.orderId);
    await expect(row.getByTestId("labs-queue-patient-mrn")).toHaveText(day.mrn);
    await po.lab.enterResult(day.orderId, 9.4);
    await expect(po.lab.row(day.orderId)).toHaveCount(0);
    expect(await po.visit.goto(day.visitId)).toBe(403);
  });

  test("doctor releases the result and the patient sees it in the portal", async ({ signIn, po, asUser }) => {
    const login = await createUserWithPermissions({
      permissions: permissionSets.find((s) => s.id === "patient").permissions,
      scope: "OWN",
      template: "patient",
      patientId: day.patientId,
    });
    const patientPage = await asUser(login.email);
    await patientPage.goto("/portal");
    await expect(patientPage.getByTestId("portal-lab-result-item")).toHaveCount(0);

    await signIn(demoUsers.doctor1.email);
    await po.visit.goto(day.visitId);
    await expect(po.visit.byTestId("labs-result-flag")).toHaveText("Low");
    await po.visit.byTestId("labs-release-button").click();
    await expect(po.visit.byTestId("labs-order-status")).toHaveText("Released");

    await patientPage.reload();
    await expect(patientPage.getByTestId("portal-lab-result-item")).toHaveCount(1);
    await expect(patientPage.getByTestId("portal-prescription-item")).toHaveCount(1);
  });
});
