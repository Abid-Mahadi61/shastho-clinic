import { expect, test } from "@playwright/test";
import { signIn } from "./helpers.js";
import { q } from "./db.js";

test.describe("F9 patient portal", () => {
  test("a patient sees only their own data", async ({ page }) => {
    await signIn(page, "patient1@shastho.demo");
    await page.goto("/portal");
    const [{ mrn }] = await q(`SELECT mrn FROM patients WHERE id = 'pat_abnormal'`);
    await expect(page.getByTestId("portal-mrn")).toContainText(mrn);
    // Unreleased results stay hidden (the seed holds one back for this patient).
    const released = await q(
      `SELECT count(*)::int AS n FROM lab_results r JOIN lab_orders o ON o.id = r.lab_order_id JOIN visits v ON v.id = o.visit_id
       WHERE v.patient_id = 'pat_abnormal' AND r.status = 'RELEASED'`,
    );
    await expect(page.getByTestId("portal-lab-result-item")).toHaveCount(released[0].n);
    // URL tampering never shows another patient.
    for (const path of ["/patients/pat_allergy", "/patients", "/visits/vis_00001", "/appointments"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/portal$/);
    }
    expect((await page.goto("/users")).status()).toBe(403);
    expect((await page.goto("/lab")).status()).toBe(403);
  });

  test("a patient books their own visit with the F4 rules", async ({ page }) => {
    await signIn(page, "patient2@shastho.demo");
    await page.goto("/portal");
    await page.getByTestId("portal-book-button").click();
    await page.getByTestId("booking-doctor-select").selectOption("usr_doctor3");
    const date = new Date(Date.now() + (500 + Math.floor(Math.random() * 300)) * 86400000).toISOString().slice(0, 10);
    await page.getByTestId("booking-date-input").fill(date);
    await page.getByTestId("booking-find-slots-button").click();
    const time = await page.getByTestId("booking-time-select").locator("option").nth(1).getAttribute("value");
    await page.getByTestId("booking-time-select").selectOption(time);
    await page.getByTestId("booking-reason-input").fill("Routine check-up");
    await page.getByTestId("booking-submit-button").click();
    await expect(page.getByTestId("portal-booked-message")).toBeVisible();
    const rows = await q(
      `SELECT patient_id FROM visits WHERE reason = 'Routine check-up' AND doctor_id = 'usr_doctor3' AND starts_at::date >= $1::date - 1`,
      [date],
    );
    expect(rows.every((r) => r.patient_id === "pat_allergy")).toBe(true);
  });
});
