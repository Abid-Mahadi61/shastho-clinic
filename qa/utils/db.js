// Direct database access: fast test setup, and checks the UI can't show (saved
// permissions, audit rows). Synthetic data only.
import pg from "pg";
import { env } from "../config/env.js";

let pool;

function getPool() {
  pool ??= new pg.Pool({ connectionString: env.databaseUrl, max: 4 });
  return pool;
}

/** Runs one parameterised query and returns the rows. Never build SQL from strings. */
export async function q(sql, params = []) {
  const { rows } = await getPool().query(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0];
}

export async function closeDb() {
  await pool?.end();
  pool = undefined;
}
