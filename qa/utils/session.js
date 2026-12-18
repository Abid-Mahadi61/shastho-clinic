// Saved sessions (storageState) for the generated RBAC users, written by the setup project.
import fs from "node:fs";
import path from "node:path";

export const AUTH_DIR = path.resolve(import.meta.dirname, "../.auth");
export const RBAC_STATE = path.join(AUTH_DIR, "rbac.json");

export const storagePath = (setId) => path.join(AUTH_DIR, `${setId}.json`);

export function writeRbacState(state) {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(RBAC_STATE, JSON.stringify(state, null, 2));
}

export function readRbacState() {
  if (!fs.existsSync(RBAC_STATE)) {
    throw new Error("No RBAC state: run the setup project first (npx playwright test --project=setup).");
  }
  return JSON.parse(fs.readFileSync(RBAC_STATE, "utf8"));
}
