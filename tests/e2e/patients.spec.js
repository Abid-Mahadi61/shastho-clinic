import { expect, test } from "@playwright/test";
import { signIn } from "./helpers.js";
import { q } from "./db.js";

async function fillPatient(page, p) {
  await page.getByTestId("patients-first-name-input").fill(p.firstName);
  await page.getByTestId("patients-last-name-input").fill(p.lastName);
  await page.getByTestId("patients-dob-input").fill(p.dob);
  await page.getByTestId("patients-sex-select").selectOption("FEMALE");
  await page.getByTestId("patients-department-select").selectOption("dep_med");
  await page.getByTestId("patients-phone-input").fill(p.phone ?? "01712-555555");
  await page.getByTestId("patients-address-input").fill("House 5, Road 9, Uttara, Dhaka");
  await page.getByTestId("patients-emergency-name-input").fill("Kamal Hossain");
  await page.getByTestId("patients-emergency-phone-input").fill("01812-555555");
}

test.describe("F3 patient registry", () => {
  test("registering a patient generates an MRN", async ({ page }) => {
    await signIn(page, "reception1@shastho.demo");
    await page.goto("/patients");
    await page.getByTestId("patients-register-button").click();
    // Names allow letters only, so make the unique part out of letters.
    const lastName = `Reg${Date.now()
      .toString(36)
      .replace(/[0-9]/g, (d) => "abcdefghij"[d])}`;
    await fillPatient(page, { firstName: "Mitali", lastName, dob: "1992-03-14" });
    await page.getByTestId("patients-save-button").click();
    await expect(page.getByTestId("patient-registered-message")).toBeVisible();
    await expect(page.getByTestId("patient-mrn")).toHaveText(/^SC-\d{6}$/);
  });

  test("same name and date of birth warns before saving", async ({ page }) => {
    const [existing] = await q(
      `SELECT first_name, last_name, to_char(date_of_birth, 'YYYY-MM-DD') AS dob FROM patients WHERE id = 'pat_allergy'`,
    );
    await signIn(page, "reception2@shastho.demo");
    await page.goto("/patients/new");
    await fillPatient(page, { firstName: existing.first_name, lastName: existing.last_name, dob: existing.dob });
    await page.getByTestId("patients-save-button").click();
    await expect(page.getByTestId("patients-duplicate-warning")).toBeVisible();
    await expect(page.getByTestId("patients-duplicate-item").first()).toContainText("SC-");
    // What was typed is kept, and the receptionist can still confirm.
    await expect(page.getByTestId("patients-first-name-input")).toHaveValue(existing.first_name);
    await page.getByTestId("patients-duplicate-confirm-button").click();
    await expect(page.getByTestId("patient-registered-message")).toBeVisible();
  });

  test("validation: required fields, phone format, no future date of birth", async ({ page }) => {
    await signIn(page, "reception1@shastho.demo");
    await page.goto("/patients/new");
    await page.getByTestId("patients-save-button").click();
    await expect(page.getByTestId("patients-first-name-input-error")).toBeVisible();
    await fillPatient(page, { firstName: "Rupa", lastName: "Future", dob: "2099-01-01", phone: "12345" });
    await page.getByTestId("patients-save-button").click();
    await expect(page.getByTestId("patients-dob-input-error")).toHaveText("Date of birth can't be in the future.");
    await expect(page.getByTestId("patients-phone-input-error")).toContainText("01712-345678");
  });

  test("search by name, MRN or phone, paged at 20", async ({ page }) => {
    await signIn(page, "reception1@shastho.demo");
    await page.goto("/patients");
    await expect(page.getByTestId("patients-row")).toHaveCount(20);
    await page.getByTestId("patients-search-input").fill("SC-000001");
    await page.getByTestId("patients-search-button").click();
    await expect(page.getByTestId("patients-row-mrn").first()).toHaveText("SC-000001");
    await page.getByTestId("patients-search-input").fill("Nusrat Jahan");
    await page.getByTestId("patients-search-button").click();
    await expect(page.getByTestId("patients-row-name").first()).toContainText("Nusrat Jahan");
    const [{ phone }] = await q(`SELECT phone FROM patients WHERE id = 'pat_canary'`);
    await page.getByTestId("patients-search-input").fill(phone.replace("-", ""));
    await page.getByTestId("patients-search-button").click();
    await expect(page.getByTestId("patients-row-phone").first()).toHaveText(phone);
  });

  test("a doctor changing the patient id in the URL gets Access denied (IDOR)", async ({ page }) => {
    await signIn(page, "doctor3@shastho.demo");
    const res = await page.goto("/patients/pat_allergy");
    expect(res.status()).toBe(403);
    await expect(page.getByTestId("access-denied")).toBeVisible();
  });
});
