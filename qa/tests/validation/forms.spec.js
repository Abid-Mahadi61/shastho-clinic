// Form validation and business rules: required fields, formats and ranges, double
// booking, the 24-hour rule, allowed status steps, signed-note lock and reasons.
import { test, expect } from "../../fixtures/index.js";
import { demoUsers } from "../../config/users.js";
import { addAllergy, createUserWithPermissions, makePatient, makeVisit } from "../../utils/factory.js";
import { permissionSets } from "../../utils/accessMap.js";
import { NORMAL_VITALS } from "../../pages/VisitPage.js";
import { q } from "../../utils/db.js";

const futureDate = (days) => new Date(Date.now() + days * 86400000 + 6 * 3600000).toISOString().slice(0, 10);

test.describe("Validation: patient registration", () => {
  test("required fields, phone format and no future date of birth", async ({ signIn, po }) => {
    await signIn(demoUsers.reception1.email);
    await po.patients.open("/patients/new");
    await po.patients.save.click();
    await expect(po.patients.fieldError("first-name")).toBeVisible();
    await expect(po.patients.fieldError("last-name")).toBeVisible();

    await po.patients.fillForm({ firstName: "Rupa", lastName: "Future", dob: "2099-01-01", phone: "12345" });
    await po.patients.save.click();
    await expect(po.patients.fieldError("dob")).toHaveText("Date of birth can't be in the future.");
    await expect(po.patients.fieldError("phone")).toContainText("01712-345678");
    expect(await q(`SELECT 1 FROM patients WHERE last_name = 'Future' AND first_name = 'Rupa'`)).toHaveLength(0);
  });

  test("same name and date of birth warns before saving", async ({ signIn, po }) => {
    const existing = await makePatient({ firstName: "Duplicate", dateOfBirth: "1975-09-09" });
    await signIn(demoUsers.reception2.email);
    await po.patients.open("/patients/new");
    await po.patients.fillForm({ firstName: "Duplicate", lastName: existing.lastName, dob: "1975-09-09" });
    await po.patients.save.click();
    await expect(po.patients.duplicateWarning).toBeVisible();
    await expect(po.patients.byTestId("patients-duplicate-item").first()).toContainText(existing.mrn);
    expect(await q(`SELECT 1 FROM patients WHERE last_name = $1`, [existing.lastName])).toHaveLength(1);
  });
});

test.describe("Validation: vitals", () => {
  test("impossible values are rejected and nothing is saved", async ({ signIn, po }) => {
    const patient = await makePatient();
    const visit = await makeVisit({ patientId: patient.id });
    await signIn(demoUsers.nurse1.email);
    await po.visit.goto(visit.id);
    await po.visit.recordVitals({ ...NORMAL_VITALS, "heart-rate": 400, spo2: 140 });
    await expect(po.visit.byTestId("vitals-heart-rate-input-error")).toContainText("between 20 and 250");
    await expect(po.visit.byTestId("vitals-spo2-input-error")).toBeVisible();
    expect(await q(`SELECT 1 FROM vitals WHERE visit_id = $1`, [visit.id])).toHaveLength(0);
  });
});

test.describe("Validation: appointments", () => {
  test("the same doctor can't be double-booked", async ({ signIn, asUser, po }) => {
    const p1 = await makePatient({ careTeam: [] });
    const p2 = await makePatient({ careTeam: [] });
    const date = futureDate(60 + Math.floor(Math.random() * 300));
    const other = await asUser(demoUsers.reception2.email);
    await signIn(demoUsers.reception1.email);
    await po.appointments.gotoBooking({ patientId: p1.id, doctorId: demoUsers.doctor2.id, date });
    await other.goto(`/appointments/new?patientId=${p2.id}&doctorId=${demoUsers.doctor2.id}&date=${date}`);

    const slot = await po.appointments.pickFirstSlot();
    await other.getByTestId("booking-time-select").selectOption(slot);
    await other.getByTestId("booking-reason-input").fill("Rash");
    await po.appointments.reason.fill("Fever");
    await po.appointments.submit.click();
    await expect(po.appointments.booked).toBeVisible();
    await other.getByTestId("booking-submit-button").click();
    await expect(other.getByTestId("booking-time-select-error")).toContainText("just taken");
    expect(await q(`SELECT 1 FROM visits WHERE patient_id = $1`, [p2.id])).toHaveLength(0);
  });

  test("only allowed status steps are offered", async ({ signIn, po }) => {
    const patient = await makePatient();
    const visit = await makeVisit({ patientId: patient.id, status: "BOOKED", future: true });
    await signIn(demoUsers.nurse1.email);
    await po.visit.goto(visit.id);
    await expect(po.visit.statusButton("COMPLETED")).toHaveCount(0);
    await po.visit.setStatus("CHECKED_IN");
    await expect(po.visit.statusButton("CHECKED_IN")).toHaveCount(0);
    await po.visit.setStatus("IN_CONSULTATION");
    await po.visit.setStatus("COMPLETED");
    await expect(po.visit.byTestId("appointments-status-form")).toHaveCount(0);
  });

  test("a patient can't cancel online within 24 hours", async ({ signIn, po }) => {
    const patient = await makePatient({ careTeam: [] });
    const login = await createUserWithPermissions({
      permissions: permissionSets.find((s) => s.id === "patient").permissions,
      scope: "OWN",
      template: "patient",
      patientId: patient.id,
    });
    // 3 to 13 hours from now, 7 minutes off the 15-minute grid so it never meets a seeded visit.
    const grid = Math.floor(Date.now() / 900000) * 900000;
    const soon = new Date(grid + (180 + 15 * Math.floor(Math.random() * 40) + 7) * 60000);
    await makeVisit({ patientId: patient.id, status: "BOOKED", startsAt: soon });
    await signIn(login.email);
    await po.portal.goto();
    await expect(po.portal.upcoming).toHaveCount(1);
    await expect(po.portal.byTestId("portal-cancel-too-late")).toBeVisible();
  });
});

test.describe("Validation: notes and prescriptions", () => {
  test("a note can't be signed until every section is filled", async ({ signIn, po }) => {
    const patient = await makePatient();
    const visit = await makeVisit({ patientId: patient.id });
    await signIn(demoUsers.doctor1.email);
    await po.visit.goto(visit.id);
    await po.visit.writeNote({ subjective: "Headache." });
    await expect(po.visit.noteAutosave).toContainText("Draft saved", { timeout: 10_000 });
    await po.visit.noteSign.click();
    await expect(po.visit.noteError).toContainText("Fill in every section");
    const [note] = await q(`SELECT status FROM clinical_notes WHERE visit_id = $1`, [visit.id]);
    expect(note.status).toBe("DRAFT");
  });

  test("an allergy match warns, and the override needs a real reason", async ({ signIn, po }) => {
    const patient = await makePatient();
    await addAllergy(patient.id, "Penicillin");
    const visit = await makeVisit({ patientId: patient.id });
    await signIn(demoUsers.doctor1.email);
    await po.visit.goto(visit.id);
    await po.visit.fillPrescription({ drugId: "drg_amox", dose: "1 capsule" });
    await po.visit.rxSave.click();
    await expect(po.visit.rxAllergyWarning).toContainText("Penicillin");
    expect(await q(`SELECT 1 FROM prescriptions WHERE visit_id = $1`, [visit.id])).toHaveLength(0);

    await po.visit.byTestId("rx-override-reason-input").fill("short");
    await po.visit.rxSave.click();
    await expect(po.visit.byTestId("rx-override-reason-input-error")).toBeVisible();
    await po.visit.byTestId("rx-override-reason-input").fill("Tolerated amoxicillin last year without reaction.");
    await po.visit.rxSave.click();
    await expect(po.visit.rxItems).toHaveCount(1);
  });

  test("stopping a prescription needs a reason", async ({ signIn, po }) => {
    const patient = await makePatient();
    const visit = await makeVisit({ patientId: patient.id });
    await signIn(demoUsers.doctor1.email);
    await po.visit.goto(visit.id);
    await po.visit.fillPrescription({ drugId: "drg_ceti" });
    await po.visit.rxSave.click();
    await expect(po.visit.rxItems).toHaveCount(1);
    await po.visit.byTestId("rx-stop-button").click();
    await expect(po.visit.byTestId("rx-stop-error")).toBeVisible();
    await po.visit.byTestId("rx-stop-reason-input").fill("Drowsiness");
    await po.visit.byTestId("rx-stop-button").click();
    await expect(po.visit.byTestId("rx-status")).toHaveText("Stopped");
  });
});
