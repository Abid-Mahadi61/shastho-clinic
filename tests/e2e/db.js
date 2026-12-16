// Direct database access for test setup (API-free data setup, per the plan) and for checks
// the UI can't show, such as audit rows. Synthetic data only.
import "dotenv/config";
import pg from "pg";
import { randomUUID } from "node:crypto";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });

export async function q(sql, params = []) {
  const { rows } = await pool.query(sql, params);
  return rows;
}

const uid = () => randomUUID().slice(0, 8);

/** A fresh patient on a doctor's care team, so tests never share clinical rows. */
export async function makePatient({
  departmentId = "dep_med",
  doctorId = "usr_doctor1",
  firstName = "Test",
  lastName,
} = {}) {
  const id = `pat_t${uid()}`;
  const mrn = `TS-${uid().toUpperCase()}`;
  await q(
    `INSERT INTO patients (id, mrn, first_name, last_name, date_of_birth, sex, phone, address,
       emergency_contact_name, emergency_contact_phone, department_id, updated_at)
     VALUES ($1,$2,$3,$4,'1980-05-05','FEMALE','01711-000000','House 1, Road 1, Mirpur, Dhaka','Kin Person','01811-000000',$5, now())`,
    [id, mrn, firstName, lastName ?? `Patient${uid()}`, departmentId],
  );
  if (doctorId) await q(`INSERT INTO care_team_members (user_id, patient_id) VALUES ($1,$2)`, [doctorId, id]);
  return { id, mrn };
}

/** A visit at a given time (default: now, rounded), with any status. */
export async function makeVisit({
  patientId,
  doctorId = "usr_doctor1",
  departmentId = "dep_med",
  status = "CHECKED_IN",
  startsAt,
} = {}) {
  const id = `vis_t${uid()}`;
  // Unique per doctor: a random minute far from the seeded 15-minute grid.
  const start =
    startsAt ?? new Date(Math.floor(Date.now() / 60000) * 60000 - Math.floor(Math.random() * 1e6) * 60000 - 7 * 60000);
  await q(
    `INSERT INTO visits (id, patient_id, doctor_id, department_id, starts_at, ends_at, status, reason, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'Test visit', now())`,
    [id, patientId, doctorId, departmentId, start, new Date(start.getTime() + 15 * 60000), status],
  );
  return { id };
}

export async function addAllergy(patientId, substance = "Penicillin") {
  await q(`INSERT INTO allergies (id, patient_id, substance, reaction, severity) VALUES ($1,$2,$3,'Hives','Severe')`, [
    `alg_t${uid()}`,
    patientId,
    substance,
  ]);
}

/** A staff or patient login with the demo password and the given permissions. */
export async function makeUser({
  template = "doctor",
  scope = "ASSIGNED",
  permissions = [],
  departmentId = null,
  patientId = null,
} = {}) {
  const id = `usr_t${uid()}`;
  const email = `t${uid()}@test.shastho.demo`;
  const [{ password_hash: hash }] = await q(`SELECT password_hash FROM users WHERE id = 'usr_doctor1'`);
  await q(
    `INSERT INTO users (id, email, name, password_hash, template, scope, department_id, patient_id, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())`,
    [id, email, `Test User ${id.slice(-4)}`, hash, template, scope, departmentId, patientId],
  );
  for (const p of permissions) await q(`INSERT INTO user_permissions (user_id, permission) VALUES ($1,$2)`, [id, p]);
  return { id, email };
}

export async function auditRows(where, params) {
  return q(`SELECT * FROM audit_events WHERE ${where} ORDER BY id DESC`, params);
}
