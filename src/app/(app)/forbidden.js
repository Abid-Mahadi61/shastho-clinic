import { headers } from "next/headers";
import AccessDenied from "@/components/AccessDenied";
import BreakGlassForm from "@/components/BreakGlassForm";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { BREAK_GLASS_MINUTES } from "@/lib/config";

// Renders inside the app shell (header and menu) with HTTP 403.
// On a patient or visit page, a user with the Break-glass tick is offered emergency access.
export default async function Forbidden() {
  const path = (await headers()).get("x-pathname") ?? "";
  const target = await breakGlassTarget(path);
  return (
    <>
      <AccessDenied />
      {target && <BreakGlassForm patientId={target} returnTo={path} minutes={BREAK_GLASS_MINUTES} />}
    </>
  );
}

async function breakGlassTarget(path) {
  const m = path.match(/^\/(patients|visits)\/([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  const user = await getCurrentUser();
  if (!user || user.scope === "OWN" || !can(user, "break_glass")) return null;
  if (m[1] === "patients") {
    const p = await prisma.patient.findUnique({ where: { id: m[2] }, select: { id: true } });
    return p?.id ?? null;
  }
  const v = await prisma.visit.findUnique({ where: { id: m[2] }, select: { patientId: true } });
  return v?.patientId ?? null;
}
