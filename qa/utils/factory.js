// Test data straight into the database (fast, API-free setup, as the plan describes).
// Every row gets a random id, so tests never share clinical data and reruns don't need a reseed.
import { q, one } from "./db.js";
import { letters, uid } from "./ids.js";
import { normalize } from "./permissions.js";

export const TEST_EMAIL_DOMAIN = "test.shastho.demo";

let demoHash;
async function demoPasswordHash() {
  // Reuse the seeded hash of the demo password instead of hashing in every test.
  demoHash ??= (await one(`SELECT password_hash FROM users WHERE id = 'usr_doctor1'`)).password_hash;
  return demoHash;
}

/**
 * createUserWithPermissions: a login with exactly these permission rows (plus implied reads).
 * The password is the demo password.
 */
export async function createUserWithPermissions({
  permissions = [],
  scope = "ASSIGNED",
  template = "custom",
  departmentId = null,
  patientId = null,
  name,
  careTeamFor = [],
} = {}) {
  const id = `usr_t${uid()}`;
  const email = `${id.slice(4)}@${TEST_EMAIL_DOMAIN}`;
  await q(
    `INSERT INTO users (id, email, name, password_hash, template, scope, department_id, patient_id, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())`,
    [
      id,
      email,
      name ?? `Test User ${id.slice(-4)}`,
      await demoPasswordHash(),
      template,
      scope,
      departmentId,
      patientId,
    ],
  );
  await setPermissions(id, permissions);
  for (const patient of careTeamFor) await addToCareTeam(id, patient);
  return { id, email, permissions: normalize(permissions), scope };
}

/** Replaces a user's permission rows. The app reads them on every request. */
export async function setPermissions(userId, permissions) {
  await q(`DELETE FROM user_permissions WHERE user_id = $1`, [userId]);
  for (const p of normalize(permissions)) {
    await q(`INSERT INTO user_permissions (user_id, permission) VALUES ($1,$2)`, [userId, p]);
  }
}

export async function revokePermission(userId, permission) {
  await q(`DELETE FROM user_permissions WHERE user_id = $1 AND permission = $2`, [userId, permission]);
}

export async function getPermissions(userId) {
  return (await q(`SELECT permission FROM user_permissions WHERE user_id = $1 ORDER BY 1`, [userId])).map(
    (r) => r.permission,
  );
}

export async function addToCareTeam(userId, patientId) {
  await q(`INSERT INTO care_team_members (user_id, patient_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [
    userId,
    patientId,
  ]);
}

/** A fresh synthetic patient. careTeam lists user ids to add to the care team. */
export async function makePatient({
  departmentId = "dep_med",
  careTeam = ["usr_doctor1"],
  firstName = "Test",
  lastName,
  dateOfBirth = "1980-05-05",
  sex = "FEMALE",
} = {}) {
  const id = `pat_t${uid()}`;
  const mrn = `TS-${uid().toUpperCase()}`;
  const last = lastName ?? `Pt${letters(8)}`;
  await q(
    `INSERT INTO patients (id, mrn, first_name, last_name, date_of_birth, sex, phone, address,
       emergency_contact_name, emergency_contact_phone, department_id, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,'01711-000000','House 1, Road 1, Mirpur, Dhaka','Kin Person','01811-000000',$7, now())`,
    [id, mrn, firstName, last, dateOfBirth, sex, departmentId],
  );
  for (const userId of careTeam) await addToCareTeam(userId, id);
  return { id, mrn, firstName, lastName: last, departmentId };
}

// A start time that never collides with another active visit of the same doctor:
// a random minute, off the seeded 15-minute grid, in the past by default.
function freeStart(future) {
  const minute = Math.floor(Date.now() / 60000) * 60000;
  const offset = (Math.floor(Math.random() * 1e6) + 7) * 60000 + 7 * 60000;
  return new Date(future ? minute + offset + 30 * 86400000 : minute - offset);
}

/** A visit with any status. future: true puts it more than 30 days ahead. */
export async function makeVisit({
  patientId,
  doctorId = "usr_doctor1",
  departmentId = "dep_med",
  status = "IN_CONSULTATION",
  startsAt,
  future = false,
  reason = "Test visit",
} = {}) {
  const id = `vis_t${uid()}`;
  const start = startsAt ?? freeStart(future);
  await q(
    `INSERT INTO visits (id, patient_id, doctor_id, department_id, starts_at, ends_at, status, reason, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())`,
    [id, patientId, doctorId, departmentId, start, new Date(start.getTime() + 15 * 60000), status, reason],
  );
  return { id, startsAt: start };
}

export async function addAllergy(patientId, substance = "Penicillin") {
  await q(`INSERT INTO allergies (id, patient_id, substance, reaction, severity) VALUES ($1,$2,$3,'Hives','Severe')`, [
    `alg_t${uid()}`,
    patientId,
    substance,
  ]);
}

export async function addPrescription({ visitId, patientId, drugId = "drg_para", byId = "usr_doctor1" }) {
  const id = `rx_t${uid()}`;
  await q(
    `INSERT INTO prescriptions (id, visit_id, patient_id, drug_id, dose, frequency, duration_days, instructions,
       status, prescribed_by_id, updated_at)
     VALUES ($1,$2,$3,$4,'1 tablet','Three times daily',5,'After meals','ACTIVE',$5, now())`,
    [id, visitId, patientId, drugId, byId],
  );
  return { id };
}

/**
 * A lab order, optionally with a result. result: "ENTERED" (waiting for release) or "RELEASED".
 */
export async function addLabOrder({ visitId, testCode = "HB", result = null, value = 9.2, byId = "usr_doctor1" }) {
  const t = await one(`SELECT code, name, unit, ref_low, ref_high FROM lab_tests WHERE code = $1`, [testCode]);
  const id = `lo_t${uid()}`;
  await q(
    `INSERT INTO lab_orders (id, visit_id, test_code, test_name, status, ordered_at, ordered_by_id)
     VALUES ($1,$2,$3,$4,$5, now(), $6)`,
    [id, visitId, t.code, t.name, result ? "RESULTED" : "ORDERED", byId],
  );
  if (result) {
    const abnormal = value < Number(t.ref_low) || value > Number(t.ref_high);
    await q(
      `INSERT INTO lab_results (id, lab_order_id, value, unit, ref_low, ref_high, is_abnormal, status, entered_at,
         released_at, entered_by_id, released_by_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now(), $9, 'usr_lab1', $10)`,
      [
        `lr_t${uid()}`,
        id,
        value,
        t.unit,
        t.ref_low,
        t.ref_high,
        abnormal,
        result,
        result === "RELEASED" ? new Date() : null,
        result === "RELEASED" ? byId : null,
      ],
    );
  }
  return { id };
}

/**
 * A clinical scene for access tests: a patient in a department, an in-clinic visit with
 * an active prescription, a lab order waiting for the lab and a result waiting for release
 * (plus a released result with `released: true`).
 */
export async function makeClinicalScene({
  departmentId = "dep_med",
  doctorId = "usr_doctor1",
  careTeam = [],
  released = false,
} = {}) {
  const patient = await makePatient({ departmentId, careTeam: [doctorId, ...careTeam] });
  const visit = await makeVisit({ patientId: patient.id, doctorId, departmentId, status: "IN_CONSULTATION" });
  const bookedVisit = await makeVisit({
    patientId: patient.id,
    doctorId,
    departmentId,
    status: "BOOKED",
    future: true,
  });
  const rx = await addPrescription({ visitId: visit.id, patientId: patient.id, byId: doctorId });
  const pendingOrder = await addLabOrder({ visitId: visit.id, testCode: "TSH" });
  const enteredOrder = await addLabOrder({ visitId: visit.id, testCode: "HB", result: "ENTERED" });
  // released: also a released result, so a Patient login's portal can offer "Explain this" (AI-2).
  const releasedOrder = released
    ? await addLabOrder({ visitId: visit.id, testCode: "TSH", result: "RELEASED", value: 2.1 })
    : null;
  return { patient, visit, bookedVisit, rx, pendingOrder, enteredOrder, releasedOrder };
}
