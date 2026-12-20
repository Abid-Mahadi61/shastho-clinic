// Turns data/access-map.json and data/permissions.json into expectations.
import { readFileSync } from "node:fs";
import { grants, grantsAll } from "./permissions.js";

const load = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));

export const permissionSets = load("permissions.json").sets;
export const accessMap = load("access-map.json");

/** Should this probe be visible to a user with this permission set? */
export function expectedVisible(probe, set) {
  const own = set.scope === "OWN";
  if (probe.staffOnly && own) return false;
  if (probe.ownOnly && !own) return false;
  if (!grantsAll(set.permissions, probe.requires)) return false;
  if (probe.requiresAny && !probe.requiresAny.some((p) => grants(set.permissions, p))) return false;
  return true;
}

/** Fills {patientId}-style placeholders from the shared clinical scene. */
export function fillPath(path, values) {
  return path.replace(/\{(\w+)\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`No value for {${key}} in ${path}`);
    return values[key];
  });
}
