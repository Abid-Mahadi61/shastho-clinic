import { expect, test } from "@playwright/test";
import { signIn } from "./helpers.js";
import { auditRows, makePatient, makeUser, makeVisit, q } from "./db.js";

test.describe("F10 audit log", () => {
  test("clinical reads are audited and the viewer filters them", async ({ page, browser }) => {
    const p = await makePatient();
    const v = await makeVisit({ patientId: p.id, status: "COMPLETED" });
    const doc = await browser.newPage();
    await signIn(doc, "doctor1@shastho.demo");
    await doc.goto(`/visits/${v.id}`);
    await doc.close();
    const rows = await auditRows(`visit_id = $1 AND user_id = 'usr_doctor1'`, [v.id]);
    expect(rows.map((r) => r.module).sort()).toEqual([
      "appointments",
      "lab_orders",
      "lab_results",
      "notes",
      "prescriptions",
      "vitals",
    ]);

    await signIn(page, "admin@shastho.demo");
    await page.goto(`/audit?patient=${p.mrn}&action=notes`);
    await expect(page.getByTestId("audit-row")).toHaveCount(1);
    await expect(page.getByTestId("audit-row-patient")).toHaveText(p.mrn);
  });

  test("CSV export downloads the filtered rows", async ({ page }) => {
    await signIn(page, "admin@shastho.demo");
    await page.goto("/audit?action=auth.login");
    const download = page.waitForEvent("download");
    await page.getByTestId("audit-export-button").click();
    const file = await download;
    const text = await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
    const lines = text.trim().split("\r\n");
    expect(lines[0]).toBe(
      "id,time_utc,user_id,user_name,user_email,role,action,module,patient_id,visit_id,break_glass,outcome,detail",
    );
    expect(lines.slice(1).every((l) => l.includes(",auth.login,"))).toBe(true);
  });

  test("rows can't be edited or deleted, and non-admins can't read them", async ({ page }) => {
    await expect(
      q(`UPDATE audit_events SET outcome = 'x' WHERE id = (SELECT max(id) FROM audit_events)`),
    ).rejects.toThrow(/append-only/);
    await expect(q(`DELETE FROM audit_events WHERE id = (SELECT max(id) FROM audit_events)`)).rejects.toThrow(
      /append-only/,
    );
    const u = await makeUser({ permissions: ["patients.read"] });
    await signIn(page, u.email);
    expect((await page.goto("/audit")).status()).toBe(403);
    expect((await page.request.get("/audit/export")).status()).toBe(403);
  });
});

test.describe("BG break-glass", () => {
  test("reason required, banner shown, audit flagged, and access expires", async ({ page }) => {
    const p = await makePatient({ departmentId: "dep_med", doctorId: "usr_doctor1" });
    await signIn(page, "doctor2@shastho.demo");
    const denied = await page.goto(`/patients/${p.id}`);
    expect(denied.status()).toBe(403);
    await expect(page.getByTestId("access-denied")).toBeVisible();
    await page.getByTestId("breakglass-submit-button").click();
    await expect(page.getByTestId("breakglass-reason-input-error")).toBeVisible();
    await page.getByTestId("breakglass-reason-input").fill("Unconscious patient in the waiting room");
    await page.getByTestId("breakglass-submit-button").click();
    await expect(page.getByTestId("patient-heading")).toBeVisible();
    await expect(page.getByTestId("breakglass-page-banner")).toContainText("Break-glass");

    const flagged = await auditRows(`patient_id = $1 AND user_id = 'usr_doctor2' AND break_glass = true`, [p.id]);
    expect(flagged.map((r) => r.action)).toEqual(expect.arrayContaining(["break_glass.grant", "patients.read"]));
    const [grant] = await q(`SELECT expires_at - created_at AS d FROM break_glass_grants WHERE patient_id = $1`, [
      p.id,
    ]);
    expect(grant.d.minutes ?? grant.d.hours * 60).toBe(60);

    await q(`UPDATE break_glass_grants SET expires_at = now() - interval '1 second' WHERE patient_id = $1`, [p.id]);
    expect((await page.goto(`/patients/${p.id}`)).status()).toBe(403);
  });

  test("a nurse without the tick gets no break-glass option", async ({ page }) => {
    await signIn(page, "nurse2@shastho.demo");
    expect((await page.goto("/patients/pat_allergy")).status()).toBe(403);
    await expect(page.getByTestId("breakglass-form")).toHaveCount(0);
  });
});
