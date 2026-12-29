"use server";

import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAction } from "@/lib/guard";
import { writeAudit } from "@/lib/audit";
import { fail, fromZodError, ok } from "@/lib/result";
import { normalizePermissions } from "@/lib/permissions";
import { TEMPLATES } from "@/lib/templates";
import { checkUserChange } from "@/lib/userRules";
import { revokeUserSessions } from "@/lib/session";

const baseSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  departmentId: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null),
  template: z.enum(Object.keys(TEMPLATES), { message: "Pick a template." }),
  scope: z.enum(["ALL", "DEPARTMENT", "ASSIGNED", "OWN"], { message: "Pick a data scope." }),
  patientMrn: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .transform((v) => v || null),
});

const createSchema = baseSchema.extend({
  tempPassword: z.string().min(8, "Use at least 8 characters.").max(72),
});

function readForm(formData) {
  return {
    name: formData.get("name") ?? "",
    email: formData.get("email") ?? "",
    departmentId: formData.get("departmentId") ?? "",
    template: formData.get("template") ?? "",
    scope: formData.get("scope") ?? "",
    patientMrn: formData.get("patientMrn") ?? "",
    tempPassword: formData.get("tempPassword") ?? "",
  };
}

async function activeAdminIds() {
  const rows = await prisma.user.findMany({
    where: { isActive: true, permissions: { some: { permission: "users.manage" } } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

async function resolveLinks(data) {
  const fields = {};
  if (data.scope === "DEPARTMENT" && !data.departmentId)
    fields.departmentId = "Own department scope needs a department.";
  if (data.departmentId && !(await prisma.department.findUnique({ where: { id: data.departmentId } }))) {
    fields.departmentId = "Pick a department from the list.";
  }
  let patientId = null;
  if (data.patientMrn) {
    const patient = await prisma.patient.findUnique({ where: { mrn: data.patientMrn }, include: { login: true } });
    if (!patient) fields.patientMrn = "No patient has that MRN.";
    else patientId = patient.id;
  }
  return { fields, patientId };
}

function snapshot(u) {
  return {
    name: u.name,
    email: u.email,
    template: u.template,
    scope: u.scope,
    departmentId: u.departmentId,
    patientId: u.patientId,
    isActive: u.isActive,
    permissions: [...u.permissions].sort(),
  };
}

export async function createUser(_prev, formData) {
  const { user: actor, denied } = await guardAction("users", "manage");
  if (denied) return denied;
  // The New user page needs users.create too; the action must not be looser than the page.
  const { denied: cannotCreate } = await guardAction("users", "create");
  if (cannotCreate) return cannotCreate;
  const parsed = createSchema.safeParse(readForm(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;
  const permissions = normalizePermissions(formData.getAll("perm"));
  const { fields, patientId } = await resolveLinks(data);
  if (await prisma.user.findUnique({ where: { email: data.email } }))
    fields.email = "A user with this email already exists.";
  if (patientId && (await prisma.user.findUnique({ where: { patientId } }))) {
    fields.patientMrn = "This patient already has a login.";
  }
  if (Object.keys(fields).length > 0) return fail("VALIDATION", "Please fix the highlighted fields.", fields);

  const after = { ...data, patientId, isActive: true, permissions };
  const guard = checkUserChange({ actor, before: null, after, activeAdminIds: await activeAdminIds() });
  if (guard) return fail(guard.code, guard.message, { [guard.field]: guard.message });

  const id = `usr_${randomUUID().slice(0, 12)}`;
  await prisma.user.create({
    data: {
      id,
      name: data.name,
      email: data.email,
      passwordHash: await bcrypt.hash(data.tempPassword, 10),
      template: data.template,
      scope: data.scope,
      departmentId: data.departmentId,
      patientId,
      mustChangePassword: true,
      permissions: { create: permissions.map((permission) => ({ permission })) },
    },
  });
  await writeAudit({
    user: actor,
    action: "users.create",
    module: "users",
    detail: { targetUserId: id, before: null, after: snapshot({ ...after, permissions }) },
  });
  revalidatePath("/users");
  return ok({ id });
}

/** Changing a user, their ticks or their care team needs Edit on Users as well as Manage users. */
async function guardUserEdit() {
  const { denied } = await guardAction("users", "manage");
  if (denied) return { denied };
  return guardAction("users", "edit");
}

export async function updateUser(_prev, formData) {
  const { user: actor, denied } = await guardUserEdit();
  if (denied) return denied;
  const id = String(formData.get("id") ?? "");
  const existing = await prisma.user.findUnique({ where: { id }, include: { permissions: true } });
  if (!existing) return fail("NOT_FOUND", "That user doesn't exist.");
  const parsed = baseSchema.safeParse(readForm(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;
  const permissions = normalizePermissions(formData.getAll("perm"));
  const { fields, patientId } = await resolveLinks(data);
  const clash = await prisma.user.findUnique({ where: { email: data.email } });
  if (clash && clash.id !== id) fields.email = "A user with this email already exists.";
  if (patientId) {
    const holder = await prisma.user.findUnique({ where: { patientId } });
    if (holder && holder.id !== id) fields.patientMrn = "This patient already has a login.";
  }
  if (Object.keys(fields).length > 0) return fail("VALIDATION", "Please fix the highlighted fields.", fields);

  const before = snapshot({ ...existing, permissions: existing.permissions.map((p) => p.permission) });
  const after = { ...data, patientId, isActive: existing.isActive, permissions };
  const guard = checkUserChange({ actor, before: { ...before, id }, after, activeAdminIds: await activeAdminIds() });
  if (guard) return fail(guard.code, guard.message, { [guard.field]: guard.message });

  await prisma.$transaction([
    prisma.userPermission.deleteMany({ where: { userId: id } }),
    prisma.user.update({
      where: { id },
      data: {
        name: data.name,
        email: data.email,
        template: data.template,
        scope: data.scope,
        departmentId: data.departmentId,
        patientId,
        permissions: { create: permissions.map((permission) => ({ permission })) },
      },
    }),
  ]);
  // Changes apply on the user's next page load: permissions are read fresh on every request.
  await writeAudit({
    user: actor,
    action: "users.permissions_change",
    module: "users",
    detail: { targetUserId: id, before, after: snapshot({ ...after, permissions }) },
  });
  revalidatePath("/users");
  revalidatePath(`/users/${id}`);
  return ok({ id, message: "Saved. The changes apply on this user's next page load." });
}

export async function setUserActive(_prev, formData) {
  const { user: actor, denied } = await guardAction("users", "delete");
  if (denied) return denied;
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "1";
  const existing = await prisma.user.findUnique({ where: { id }, include: { permissions: true } });
  if (!existing) return fail("NOT_FOUND", "That user doesn't exist.");
  const before = snapshot({ ...existing, permissions: existing.permissions.map((p) => p.permission) });
  const guard = checkUserChange({
    actor,
    before: { ...before, id },
    after: { ...before, isActive: active },
    activeAdminIds: await activeAdminIds(),
  });
  if (guard) return fail(guard.code, guard.message);
  await prisma.user.update({ where: { id }, data: { isActive: active } });
  // A deactivated user's sessions end at once (their next request is refused).
  if (!active) await revokeUserSessions(id);
  await writeAudit({
    user: actor,
    action: active ? "users.reactivate" : "users.deactivate",
    module: "users",
    detail: { targetUserId: id, before: { isActive: existing.isActive }, after: { isActive: active } },
  });
  revalidatePath(`/users/${id}`);
  revalidatePath("/users");
  return ok({ message: active ? "User reactivated." : "User deactivated. Their sessions have ended." });
}

/** For "copy permissions from": the ticks and scope of an existing user. */
export async function getUserAccess(userId) {
  const { denied } = await guardAction("users", "manage");
  if (denied) return denied;
  const u = await prisma.user.findUnique({ where: { id: String(userId) }, include: { permissions: true } });
  if (!u) return fail("NOT_FOUND", "That user doesn't exist.");
  return ok({ scope: u.scope, template: u.template, permissions: u.permissions.map((p) => p.permission) });
}

const careSchema = z.object({
  userId: z.string().min(1),
  mrn: z.string().trim().toUpperCase().min(1, "Enter an MRN."),
});

export async function addCareTeamPatient(_prev, formData) {
  const { user: actor, denied } = await guardUserEdit();
  if (denied) return denied;
  const parsed = careSchema.safeParse({ userId: formData.get("userId"), mrn: formData.get("mrn") });
  if (!parsed.success) return fromZodError(parsed.error);
  const { userId, mrn } = parsed.data;
  const [member, patient] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.patient.findUnique({ where: { mrn } }),
  ]);
  if (!member || member.scope === "OWN") return fail("NOT_FOUND", "Care teams are for staff logins.");
  if (!patient) return fail("VALIDATION", "Please fix the highlighted fields.", { mrn: "No patient has that MRN." });
  await prisma.careTeamMember.upsert({
    where: { userId_patientId: { userId, patientId: patient.id } },
    create: { userId, patientId: patient.id },
    update: {},
  });
  await writeAudit({
    user: actor,
    action: "care_team.add",
    module: "users",
    patientId: patient.id,
    detail: { targetUserId: userId },
  });
  revalidatePath(`/users/${userId}`);
  return ok({ message: `${patient.firstName} ${patient.lastName} added to the care team.` });
}

export async function removeCareTeamPatient(formData) {
  const { user: actor, denied } = await guardUserEdit();
  if (denied) return denied;
  const userId = String(formData.get("userId") ?? "");
  const patientId = String(formData.get("patientId") ?? "");
  await prisma.careTeamMember.deleteMany({ where: { userId, patientId } });
  await writeAudit({
    user: actor,
    action: "care_team.remove",
    module: "users",
    patientId,
    detail: { targetUserId: userId },
  });
  revalidatePath(`/users/${userId}`);
  return ok();
}
