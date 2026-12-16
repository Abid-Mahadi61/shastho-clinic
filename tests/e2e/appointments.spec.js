import { expect, test } from "@playwright/test";
import { signIn } from "./helpers.js";
import { makePatient, makeUser, makeVisit, q } from "./db.js";

// A Dhaka date well in the future, so slots are free and the 24-hour rule doesn't apply.
function futureDate(days) {
  return new Date(Date.now() + days * 86400000 + 6 * 3600000).toISOString().slice(0, 10);
}

test.describe("F4 appointments", () => {
  test("book a slot; the same doctor can't be double-booked", async ({ page, browser }) => {
    const p1 = await makePatient({ doctorId: null });
    const p2 = await makePatient({ doctorId: null });
    const date = futureDate(40 + Math.floor(Math.random() * 200));
    const url = (p) => `/appointments/new?patientId=${p}&doctorId=usr_doctor2&date=${date}`;
    const other = await browser.newPage();
    await signIn(page, "reception1@shastho.demo");
    await signIn(other, "reception2@shastho.demo");
    await page.goto(url(p1.id));
    await other.goto(url(p2.id));
    const time = await page.getByTestId("booking-time-select").locator("option").nth(1).getAttribute("value");
    // Both receptionists pick the same free slot; only the first booking wins.
    await page.getByTestId("booking-time-select").selectOption(time);
    await page.getByTestId("booking-reason-input").fill("Fever");
    await other.getByTestId("booking-time-select").selectOption(time);
    await other.getByTestId("booking-reason-input").fill("Rash");
    await page.getByTestId("booking-submit-button").click();
    await expect(page.getByTestId("visit-booked-message")).toBeVisible();
    await other.getByTestId("booking-submit-button").click();
    await expect(other.getByTestId("booking-time-select-error")).toContainText("just taken");
    await other.close();
    // The booked doctor now has the patient on their care team.
    expect(
      await q(`SELECT 1 FROM care_team_members WHERE user_id = 'usr_doctor2' AND patient_id = $1`, [p1.id]),
    ).toHaveLength(1);
  });

  test("only allowed status transitions are offered and accepted", async ({ page }) => {
    const p = await makePatient({ departmentId: "dep_med" });
    const v = await makeVisit({
      patientId: p.id,
      status: "BOOKED",
      startsAt: new Date(Date.now() + 3600000 + Math.floor(Math.random() * 1e5) * 60000),
    });
    await signIn(page, "nurse1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await expect(page.getByTestId("appointments-status-completed")).toHaveCount(0);
    await page.getByTestId("appointments-status-checked-in").click();
    await expect(page.getByTestId("visit-status")).toHaveAttribute("data-status", "CHECKED_IN");
    await page.getByTestId("appointments-status-in-consultation").click();
    await expect(page.getByTestId("visit-status")).toHaveAttribute("data-status", "IN_CONSULTATION");
    await expect(page.getByTestId("appointments-status-checked-in")).toHaveCount(0);
    await page.getByTestId("appointments-status-completed").click();
    await expect(page.getByTestId("visit-status")).toHaveAttribute("data-status", "COMPLETED");
    await expect(page.getByTestId("appointments-status-form")).toHaveCount(0);
  });

  test("receptionist reschedules and cancels with a reason", async ({ page }) => {
    const p = await makePatient({ doctorId: null });
    const v = await makeVisit({
      patientId: p.id,
      doctorId: "usr_doctor3",
      departmentId: "dep_wmn",
      status: "BOOKED",
      startsAt: new Date(`${futureDate(300 + Math.floor(Math.random() * 300))}T04:00:00Z`),
    });
    await signIn(page, "reception1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    // Receptionists see the appointment only, no clinical sections.
    await expect(page.getByTestId("notes-section")).toHaveCount(0);
    await expect(page.getByTestId("vitals-section")).toHaveCount(0);
    await page.getByTestId("appointments-reschedule-time-select").selectOption("15:30");
    await page.getByTestId("appointments-reschedule-button").click();
    await expect(page.getByTestId("visit-when")).toContainText("15:30");
    await page.getByTestId("appointments-cancel-button").click();
    await expect(page.getByTestId("appointments-cancel-reason-input-error")).toBeVisible();
    await page.getByTestId("appointments-cancel-reason-input").fill("Patient travelling");
    await page.getByTestId("appointments-cancel-button").click();
    await expect(page.getByTestId("visit-status")).toHaveAttribute("data-status", "CANCELLED");
  });

  test("a patient can't cancel online within 24 hours", async ({ page }) => {
    const p = await makePatient({ doctorId: null });
    const u = await makeUser({
      template: "patient",
      scope: "OWN",
      patientId: p.id,
      permissions: ["appointments.read", "appointments.create", "appointments.delete"],
    });
    const soon = await makeVisit({ patientId: p.id, status: "BOOKED", startsAt: new Date(Date.now() + 3 * 3600000) });
    const later = await makeVisit({ patientId: p.id, status: "BOOKED", startsAt: new Date(Date.now() + 5 * 86400000) });
    await signIn(page, u.email);
    await page.goto("/portal");
    await expect(page.getByTestId("portal-cancel-too-late")).toHaveCount(1);
    await page.getByTestId("portal-cancel-reason-input").fill("Feeling better");
    await page.getByTestId("portal-cancel-button").click();
    await expect(page.getByTestId("portal-upcoming-item")).toHaveCount(1);
    const rows = await q(`SELECT id, status FROM visits WHERE id = ANY($1) ORDER BY starts_at`, [[soon.id, later.id]]);
    expect(rows.map((r) => r.status)).toEqual(["BOOKED", "CANCELLED"]);
  });

  test("doctor's day list shows only their own visits", async ({ page }) => {
    await signIn(page, "doctor1@shastho.demo");
    await page.goto("/appointments?date=2026-12-20");
    await expect(page.getByTestId("appointments-heading")).toHaveText("My day");
    const doctors = await page.locator('[data-testid="appointments-row"] td:nth-child(3)').allTextContents();
    expect(doctors.every((d) => d === "Dr. Nadia Rahman")).toBe(true);
  });
});
