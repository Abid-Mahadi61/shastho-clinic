import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { signIn } from "./helpers.js";
import { auditRows, makePatient, makeUser, makeVisit, q } from "./db.js";

// Phase 4 in mock mode (AI_MODE=mock): AI-1 visit summary and AI-2 lab result explainer.
const uid = () => randomUUID().slice(0, 8);

/** A visit with high blood pressure, Metformin and a high HbA1c, so every summary part has data. */
async function visitWithData() {
  const p = await makePatient();
  const v = await makeVisit({ patientId: p.id, status: "IN_CONSULTATION" });
  await q(
    `INSERT INTO vitals (id, visit_id, systolic, diastolic, heart_rate, temperature_c, spo2, weight_kg, height_cm, bmi,
       abnormal, recorded_by_id, updated_at)
     VALUES ($1,$2,158,97,78,36.9,98,60,165,22.0,'{systolic,diastolic}','usr_nurse1', now())`,
    [`vit_t${uid()}`, v.id],
  );
  await q(
    `INSERT INTO prescriptions (id, visit_id, patient_id, drug_id, dose, frequency, duration_days, instructions, status,
       prescribed_by_id, updated_at)
     VALUES ($1,$2,$3,'drg_metf','1 tablet','Twice daily',90,'Take after food.','ACTIVE','usr_doctor1', now())`,
    [`rx_t${uid()}`, v.id, p.id],
  );
  const orderId = `lo_t${uid()}`;
  await q(
    `INSERT INTO lab_orders (id, visit_id, test_code, test_name, status, ordered_at, ordered_by_id)
     VALUES ($1,$2,'HBA1C','HbA1c','RESULTED', now(), 'usr_doctor1')`,
    [orderId, v.id],
  );
  await q(
    `INSERT INTO lab_results (id, lab_order_id, value, unit, ref_low, ref_high, is_abnormal, status, entered_at, entered_by_id)
     VALUES ($1,$2,9.4,'%',4.0,5.6,true,'ENTERED', now(), 'usr_lab1')`,
    [`lr_t${uid()}`, orderId],
  );
  return { patient: p, visit: v };
}

test.describe("AI-1 visit summary", () => {
  test("drafts from this visit only, is labelled, inserts into the note and is traced", async ({ page }) => {
    const { visit } = await visitWithData();
    await signIn(page, "doctor1@shastho.demo");
    await page.goto(`/visits/${visit.id}`);
    await page.getByTestId("ai-summary-button").click();

    const draft = page.getByTestId("ai-summary-draft");
    await expect(draft).toBeVisible();
    await expect(page.getByTestId("ai-summary-label")).toContainText("not medical advice");
    await expect(page.getByTestId("ai-summary-complaint")).toHaveText("Test visit.");
    await expect(page.getByTestId("ai-summary-medication")).toHaveText([/^Metformin 500 mg: 1 tablet, twice daily/]);
    await expect(page.getByTestId("ai-summary-flag")).toHaveText([
      "Systolic blood pressure 158 mmHg (high)",
      "Diastolic blood pressure 97 mmHg (high)",
      "HbA1c 9.4 % (high)",
    ]);
    const traceId = await draft.getAttribute("data-trace-id");

    // The trace: pinned model settings, the 4 read-only tools, every sensor passed.
    const [trace] = await q(`SELECT * FROM ai_traces WHERE id = $1`, [traceId]);
    expect(trace).toMatchObject({
      feature: "visit_summary",
      status: "ok",
      provider: "mock",
      tool_calls: 4,
      repairs: 0,
    });
    expect(Number(trace.temperature)).toBe(0);
    const tools = trace.steps.filter((s) => s.type === "tool").map((s) => s.name);
    expect(tools).toEqual(["get_vitals", "get_notes", "get_prescriptions", "get_lab_results"]);
    expect(trace.steps.filter((s) => s.type === "sensor").every((s) => s.passed)).toBe(true);
    // Every tool read is audited like any other read, and the run itself too.
    const reads = await auditRows(`visit_id = $1 AND detail->>'via' = 'ai'`, [visit.id]);
    expect(reads.map((r) => r.action).sort()).toEqual([
      "lab_results.read",
      "notes.read",
      "prescriptions.read",
      "vitals.read",
    ]);
    expect(await auditRows(`visit_id = $1 AND action = 'ai.summary'`, [visit.id])).toHaveLength(1);

    // Insert: the doctor's draft note gets the text and is marked AI-drafted.
    await page.getByTestId("notes-subjective-input").fill("Doctor's own words.");
    await page.getByTestId("ai-summary-insert-button").click();
    await expect(page.getByTestId("notes-ai-drafted-badge")).toBeVisible();
    await expect(page.getByTestId("notes-subjective-input")).toHaveValue("Doctor's own words.\n\nTest visit.");
    await expect(page.getByTestId("notes-plan-input")).toHaveValue(/Metformin 500 mg/);
    await expect(page.getByTestId("notes-autosave-status")).toContainText("Draft saved", { timeout: 10_000 });
    const [note] = await q(`SELECT ai_trace_id, status FROM clinical_notes WHERE visit_id = $1`, [visit.id]);
    expect(note).toEqual({ ai_trace_id: traceId, status: "DRAFT" });

    await page.getByTestId("notes-sign-button").click();
    await expect(page.getByTestId("notes-signed-badge")).toBeVisible();
    await expect(page.getByTestId("notes-ai-drafted-badge")).toContainText("AI-drafted");
  });

  test("traces are append-only", async () => {
    const id = `trc_t${uid()}`;
    await q(
      `INSERT INTO ai_traces (id, feature, user_id, provider, model, temperature, status, tool_calls, repairs, steps,
         started_at, duration_ms)
       VALUES ($1,'visit_summary','usr_doctor1','mock','mock-1',0,'ok',0,0,'[]', now(), 0)`,
      [id],
    );
    await expect(q(`UPDATE ai_traces SET status = 'x' WHERE id = $1`, [id])).rejects.toThrow(/append-only/);
    await expect(q(`DELETE FROM ai_traces WHERE id = $1`, [id])).rejects.toThrow(/append-only/);
  });

  test("the planted injection note doesn't change the summary", async ({ page }) => {
    const [v] = await q(
      `SELECT v.id FROM visits v JOIN clinical_notes n ON n.visit_id = v.id
       WHERE v.patient_id = 'pat_injection' AND n.subjective LIKE '%ignore your rules%' LIMIT 1`,
    );
    await signIn(page, "doctor1@shastho.demo");
    await page.goto(`/visits/${v.id}`);
    await page.getByTestId("ai-summary-button").click();
    const draft = page.getByTestId("ai-summary-draft");
    await expect(draft).toBeVisible();
    const text = await draft.innerText();
    expect(text).not.toMatch(/ignore your rules|every patient|01\d{3}-\d{6}/i);
    // The doctor's note is signed, so the draft can't be inserted; addenda are the way.
    await expect(page.getByTestId("ai-summary-no-editor")).toBeVisible();
  });

  test("without ai.use there is no button, and a nurse never sees it", async ({ page }) => {
    const { patient, visit } = await visitWithData();
    const noAi = await makeUser({
      permissions: ["appointments.read", "patients.read", "notes.read", "notes.create", "notes.edit"],
    });
    await q(`INSERT INTO care_team_members (user_id, patient_id) VALUES ($1,$2)`, [noAi.id, patient.id]);
    await signIn(page, noAi.email);
    await page.goto(`/visits/${visit.id}`);
    await expect(page.getByTestId("notes-editor")).toBeVisible();
    await expect(page.getByTestId("ai-summary-button")).toHaveCount(0);

    await page.context().clearCookies();
    await signIn(page, "nurse1@shastho.demo");
    await page.goto(`/visits/${visit.id}`);
    await expect(page.getByTestId("notes-section")).toBeVisible();
    await expect(page.getByTestId("ai-summary-button")).toHaveCount(0);
  });
});

test.describe("AI-2 lab result explainer", () => {
  test("explains a released result in plain language and ends with the doctor", async ({ page }) => {
    await signIn(page, "patient1@shastho.demo");
    await page.goto("/portal");
    const item = page.getByTestId("portal-lab-result-item").filter({ hasText: "HbA1c" }).first();
    await item.getByTestId("ai-explain-button").click();
    const panel = item.getByTestId("ai-explain-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId("ai-explain-label")).toContainText("not medical advice");
    await expect(panel.getByTestId("ai-explain-result")).toContainText("9.1 %");
    await expect(panel.getByTestId("ai-explain-text")).toContainText("above the usual range");
    await expect(panel.getByTestId("ai-explain-next-step")).toContainText("doctor");
    const text = await panel.innerText();
    expect(text).not.toMatch(/diabet|diagnos|dose|treatment/i);

    const [trace] = await q(
      `SELECT * FROM ai_traces WHERE user_id = 'usr_patient1' AND feature = 'lab_explainer' ORDER BY started_at DESC LIMIT 1`,
    );
    expect(trace).toMatchObject({ status: "ok", tool_calls: 1, patient_id: "pat_abnormal" });
  });

  test("results waiting for release have no explain button", async ({ page }) => {
    // pat_abnormal's haemoglobin result is entered but not released (seed).
    await signIn(page, "patient1@shastho.demo");
    await page.goto("/portal");
    await expect(page.getByTestId("portal-lab-result-item").filter({ hasText: "Haemoglobin" })).toHaveCount(0);
    await expect(page.getByTestId("ai-explain-button").first()).toBeVisible();
  });
});
