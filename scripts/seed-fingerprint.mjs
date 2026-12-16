// Prints one hash of every seeded table, so two seed runs can be compared.
import "dotenv/config";
import pg from "pg";

const TABLES = [
  "departments",
  "users",
  "user_permissions",
  "patients",
  "allergies",
  "care_team_members",
  "visits",
  "clinical_notes",
  "lab_orders",
  "lab_results",
  "lab_tests",
  "drugs",
  "vitals",
  "prescriptions",
];
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
for (const table of TABLES) {
  const { rows } = await client.query(
    `SELECT count(*)::int AS n, md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS h FROM ${table} t`,
  );
  console.log(`${table.padEnd(18)} ${String(rows[0].n).padStart(4)} ${rows[0].h}`);
}
await client.end();
