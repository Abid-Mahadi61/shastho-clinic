// Seeds only when the users table is empty, so a container restart never wipes data.
import "dotenv/config";
import { execFileSync } from "node:child_process";
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query("SELECT count(*)::int AS n FROM users");
await client.end();
if (rows[0].n === 0) {
  console.log("Empty database: seeding synthetic data.");
  execFileSync("node", ["prisma/seed.mjs"], { stdio: "inherit" });
} else {
  console.log(`Database already has ${rows[0].n} users: skipping seed.`);
}
