import "server-only";
import { prisma } from "./db.js";
import { dhakaDayRange } from "./appointments.js";

function one(v) {
  return typeof v === "string" ? v.trim().slice(0, 100) : "";
}

/** F10 filters shared by the viewer and the CSV export. Dates are Dhaka calendar days. */
export async function auditFilters(searchParams) {
  const f = {
    user: one(searchParams.user),
    patient: one(searchParams.patient),
    action: one(searchParams.action),
    module: one(searchParams.module),
    from: one(searchParams.from),
    to: one(searchParams.to),
    breakGlass: one(searchParams.breakGlass) === "1",
  };
  const where = {};
  if (f.user) where.userId = f.user;
  if (f.patient) {
    // Accepts an MRN or a patient id.
    const p = await prisma.patient.findFirst({
      where: { OR: [{ mrn: f.patient.toUpperCase() }, { id: f.patient }] },
      select: { id: true },
    });
    where.patientId = p?.id ?? f.patient;
  }
  if (f.action) where.action = { contains: f.action, mode: "insensitive" };
  if (f.module) where.module = f.module;
  if (f.breakGlass) where.breakGlass = true;
  const from = f.from ? dhakaDayRange(f.from) : null;
  const to = f.to ? dhakaDayRange(f.to) : null;
  if (from || to) where.at = { ...(from ? { gte: from.start } : {}), ...(to ? { lt: to.end } : {}) };
  return { filters: f, where };
}

export function filterQuery(filters) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (v === true) params.set(k, "1");
    else if (v) params.set(k, v);
  }
  return params.toString();
}
