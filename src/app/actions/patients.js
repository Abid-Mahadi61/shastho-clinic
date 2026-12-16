"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guardAction, guardPatient } from "@/lib/guard";
import { writeAudit } from "@/lib/audit";
import { fail, fromZodError, ok } from "@/lib/result";
import { contactSchema, nextMrn, patientSchema } from "@/lib/patients";

const FIELDS = [
  "firstName",
  "lastName",
  "dateOfBirth",
  "sex",
  "phone",
  "address",
  "emergencyContactName",
  "emergencyContactPhone",
  "departmentId",
];

function read(formData, names) {
  return Object.fromEntries(names.map((n) => [n, String(formData.get(n) ?? "")]));
}

async function possibleDuplicates(data, exceptId) {
  return prisma.patient.findMany({
    where: {
      firstName: { equals: data.firstName, mode: "insensitive" },
      lastName: { equals: data.lastName, mode: "insensitive" },
      dateOfBirth: data.dateOfBirth,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true, mrn: true, firstName: true, lastName: true, phone: true },
    take: 5,
  });
}

export async function registerPatient(_prev, formData) {
  const { user, denied } = await guardAction("patients", "create");
  if (denied) return denied;
  const parsed = patientSchema().safeParse(read(formData, FIELDS));
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;
  if (!(await prisma.department.findUnique({ where: { id: data.departmentId } }))) {
    return fail("VALIDATION", "Please fix the highlighted fields.", { departmentId: "Pick a department." });
  }
  // F3: warn on the same name and date of birth before saving; the receptionist can confirm.
  if (formData.get("confirmDuplicate") !== "1") {
    const dupes = await possibleDuplicates(data);
    if (dupes.length > 0) {
      return {
        ok: false,
        error: {
          code: "POSSIBLE_DUPLICATE",
          message: "A patient with the same name and date of birth already exists. Check before saving another.",
          fields: {},
          duplicates: dupes,
        },
      };
    }
  }
  const id = `pat_${randomUUID().slice(0, 12)}`;
  // The MRN is the next number; a clash with a concurrent registration just retries.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const last = await prisma.patient.findFirst({
      where: { mrn: { startsWith: "SC-" } },
      orderBy: { mrn: "desc" },
      select: { mrn: true },
    });
    const mrn = nextMrn(last?.mrn);
    try {
      await prisma.patient.create({ data: { id, mrn, ...data } });
      await writeAudit({ user, action: "patients.create", module: "patients", patientId: id, detail: { mrn } });
      revalidatePath("/patients");
      return ok({ id, mrn });
    } catch (error) {
      if (error.code !== "P2002") throw error;
    }
  }
  return fail("CONFLICT", "Couldn't generate an MRN. Try again.");
}

export async function updatePatient(_prev, formData) {
  const { user, denied } = await guardAction("patients", "edit");
  if (denied) return denied;
  const id = String(formData.get("id") ?? "");
  const scope = await guardPatient(user, id, "patients");
  if (scope.denied) return scope.denied;
  const before = await prisma.patient.findUnique({ where: { id } });
  if (!before) return fail("NOT_FOUND", "That patient doesn't exist.");
  // Field-level scope: a Patient login may only change its own contact fields.
  const contactOnly = user.scope === "OWN";
  const parsed = (contactOnly ? contactSchema : patientSchema()).safeParse(
    read(formData, contactOnly ? Object.keys(contactSchema.shape) : FIELDS),
  );
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;
  const changed = Object.keys(data).filter((k) => String(before[k]) !== String(data[k]));
  await prisma.patient.update({ where: { id }, data });
  await writeAudit({
    user,
    action: "patients.edit",
    module: "patients",
    patientId: id,
    breakGlass: scope.access.breakGlass,
    detail: { changed },
  });
  revalidatePath(`/patients/${id}`);
  return ok({ id, message: "Patient details saved." });
}
