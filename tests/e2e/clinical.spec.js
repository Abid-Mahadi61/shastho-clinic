import { expect, test } from "@playwright/test";
import { signIn } from "./helpers.js";
import { addAllergy, makePatient, makeUser, makeVisit, q } from "./db.js";

async function fillVitals(page, v) {
  for (const [id, value] of Object.entries(v)) await page.getByTestId(`vitals-${id}-input`).fill(String(value));
}
const NORMAL = { systolic: 118, diastolic: 76, "heart-rate": 72, temperature: 36.8, spo2: 98, weight: 60, height: 165 };

test.describe("F5 vitals", () => {
  test("impossible values are rejected, abnormal ones flagged, and vitals lock after the visit", async ({ page }) => {
    const p = await makePatient();
    const v = await makeVisit({ patientId: p.id, status: "IN_CONSULTATION" });
    await signIn(page, "nurse1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await fillVitals(page, { ...NORMAL, "heart-rate": 400 });
    await page.getByTestId("vitals-save-button").click();
    await expect(page.getByTestId("vitals-heart-rate-input-error")).toContainText("between 20 and 250");
    expect(await q(`SELECT 1 FROM vitals WHERE visit_id = $1`, [v.id])).toHaveLength(0);

    await fillVitals(page, { ...NORMAL, systolic: 165, spo2: 90 });
    await page.getByTestId("vitals-save-button").click();
    await expect(page.getByTestId("vitals-form-saved")).toContainText("flagged");
    await expect(page.getByTestId("vitals-value-systolic")).toHaveAttribute("data-abnormal", "true");
    await expect(page.getByTestId("vitals-value-spo2")).toHaveAttribute("data-abnormal", "true");
    await expect(page.getByTestId("vitals-value-bmi")).toContainText("22");

    await page.getByTestId("appointments-status-completed").click();
    await expect(page.getByTestId("vitals-locked")).toBeVisible();
    await expect(page.getByTestId("vitals-form")).toHaveCount(0);
  });
});

test.describe("F6 notes", () => {
  test("autosave, sign, then the note is locked and addenda keep author and time", async ({ page }) => {
    const p = await makePatient();
    const v = await makeVisit({ patientId: p.id, status: "IN_CONSULTATION" });
    await signIn(page, "doctor1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await page.getByTestId("notes-subjective-input").fill("Cough for three days.");
    await expect(page.getByTestId("notes-autosave-status")).toContainText("Draft saved", { timeout: 10_000 });
    const [draft] = await q(`SELECT status, subjective FROM clinical_notes WHERE visit_id = $1`, [v.id]);
    expect(draft).toEqual({ status: "DRAFT", subjective: "Cough for three days." });

    await page.getByTestId("notes-sign-button").click();
    await expect(page.getByTestId("notes-error")).toContainText("Fill in every section");
    await page.getByTestId("notes-objective-input").fill("Chest clear.");
    await page.getByTestId("notes-assessment-input").fill("Viral cough.");
    await page.getByTestId("notes-plan-input").fill("Fluids and rest.");
    await page.getByTestId("notes-sign-button").click();
    await expect(page.getByTestId("notes-signed-badge")).toContainText("Dr. Nadia Rahman");
    await expect(page.getByTestId("notes-editor")).toHaveCount(0);

    // The database refuses changes to a signed note, whatever the app does.
    await expect(q(`UPDATE clinical_notes SET plan = 'x' WHERE visit_id = $1`, [v.id])).rejects.toThrow(
      /signed and locked/,
    );

    await page.getByTestId("notes-addendum-input").fill("Called patient: improving.");
    await page.getByTestId("notes-addendum-button").click();
    await expect(page.getByTestId("notes-addendum")).toContainText("Called patient: improving.");
    await expect(page.getByTestId("notes-addendum-meta")).toContainText("Dr. Nadia Rahman");
  });

  test("only the author can sign: another doctor doesn't get the editor", async ({ page, browser }) => {
    const p = await makePatient();
    const v = await makeVisit({ patientId: p.id, status: "IN_CONSULTATION" });
    const other = await makeUser({
      template: "doctor",
      scope: "ASSIGNED",
      permissions: ["appointments.read", "notes.read", "notes.create", "notes.edit", "notes.sign"],
    });
    await q(`INSERT INTO care_team_members (user_id, patient_id) VALUES ($1,$2)`, [other.id, p.id]);
    await signIn(page, "doctor1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await page.getByTestId("notes-subjective-input").fill("Draft by doctor one.");
    await page.getByTestId("notes-save-button").click();
    await expect(page.getByTestId("notes-autosave-status")).toContainText("Draft saved");

    const second = await browser.newPage();
    await signIn(second, other.email);
    await second.goto(`/visits/${v.id}`);
    await expect(second.getByTestId("notes-other-draft")).toContainText("Dr. Nadia Rahman");
    await expect(second.locator('[data-testid="notes-editor"] textarea[value="Draft by doctor one."]')).toHaveCount(0);
    await second.close();
  });
});

test.describe("F7 prescriptions", () => {
  test("an allergy match warns, override needs a reason, stop needs a reason", async ({ page }) => {
    const p = await makePatient();
    await addAllergy(p.id, "Penicillin");
    const v = await makeVisit({ patientId: p.id, status: "IN_CONSULTATION" });
    await signIn(page, "doctor1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await page.getByTestId("rx-drug-select").selectOption("drg_amox");
    await page.getByTestId("rx-dose-input").fill("1 capsule");
    await page.getByTestId("rx-frequency-select").selectOption("Three times daily");
    await page.getByTestId("rx-duration-input").fill("5");
    await page.getByTestId("rx-save-button").click();
    await expect(page.getByTestId("rx-allergy-warning")).toContainText("Penicillin");
    expect(await q(`SELECT 1 FROM prescriptions WHERE visit_id = $1`, [v.id])).toHaveLength(0);

    await page.getByTestId("rx-override-reason-input").fill("short");
    await page.getByTestId("rx-save-button").click();
    await expect(page.getByTestId("rx-override-reason-input-error")).toBeVisible();
    await page.getByTestId("rx-override-reason-input").fill("Tolerated amoxicillin last year without reaction.");
    await page.getByTestId("rx-save-button").click();
    await expect(page.getByTestId("rx-item")).toHaveCount(1);
    await expect(page.getByTestId("rx-override-note")).toContainText("Tolerated");

    await page.getByTestId("rx-stop-button").click();
    await expect(page.getByTestId("rx-stop-error")).toBeVisible();
    await page.getByTestId("rx-stop-reason-input").fill("Rash started");
    await page.getByTestId("rx-stop-button").click();
    await expect(page.getByTestId("rx-status")).toHaveText("Stopped");
    await expect(page.getByTestId("rx-stop-reason")).toContainText("Rash started");
  });
});

test.describe("F8 labs", () => {
  test("order, enter an out-of-range result, flag it, and the patient sees it only after release", async ({
    page,
    browser,
  }) => {
    const p = await makePatient();
    const patientLogin = await makeUser({
      template: "patient",
      scope: "OWN",
      patientId: p.id,
      permissions: ["lab_results.read", "appointments.read"],
    });
    const v = await makeVisit({ patientId: p.id, status: "IN_CONSULTATION" });
    await signIn(page, "doctor1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await page.getByTestId("labs-test-select").selectOption("HB");
    await page.getByTestId("labs-order-button").click();
    await expect(page.getByTestId("labs-order-status")).toHaveText("Waiting for lab");
    const [order] = await q(`SELECT id FROM lab_orders WHERE visit_id = $1`, [v.id]);

    const lab = await browser.newPage();
    await signIn(lab, "lab1@shastho.demo");
    await lab.goto("/lab");
    const row = lab.locator(`[data-order-id="${order.id}"]`);
    await expect(row.getByTestId("labs-queue-patient-mrn")).toHaveText(p.mrn);
    await expect(row.getByTestId("labs-result-unit-input")).toHaveValue("g/dL");
    await row.getByTestId("labs-result-value-input").fill("9.2");
    await row.getByTestId("labs-result-save-button").click();
    await expect(lab.locator(`[data-order-id="${order.id}"]`)).toHaveCount(0);
    // The lab technician never sees notes or prescriptions.
    expect((await lab.goto(`/visits/${v.id}`)).status()).toBe(403);
    await lab.close();

    const patient = await browser.newPage();
    await signIn(patient, patientLogin.email);
    await patient.goto("/portal");
    await expect(patient.getByTestId("portal-lab-result-item")).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId("labs-result-flag")).toHaveText("Low");
    await page.getByTestId("labs-release-button").click();
    await expect(page.getByTestId("labs-order-status")).toHaveText("Released");
    await expect(q(`UPDATE lab_results SET value = 13 WHERE lab_order_id = $1`, [order.id])).rejects.toThrow(
      /released and locked/,
    );

    await patient.reload();
    await expect(patient.getByTestId("portal-lab-result-item")).toContainText("Haemoglobin");
    await patient.close();
  });
});
