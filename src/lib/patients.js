// F3 validation shared by the registry form and the server action.
import { z } from "zod";

const PHONE_RE = /^(?:\+?88)?(01[3-9]\d{2})-?(\d{6})$/;

/** Bangladesh mobile numbers, stored as 01XXX-XXXXXX. Returns null when the format is wrong. */
export function normalizePhone(value) {
  const compact = String(value ?? "").replace(/[\s()]/g, "");
  const m = compact.match(PHONE_RE);
  return m ? `${m[1]}-${m[2]}` : null;
}

const phone = (label) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .transform((v, ctx) => {
      const n = normalizePhone(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: "Use a mobile number like 01712-345678." });
        return z.NEVER;
      }
      return n;
    });

const name = (label) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .max(60, "Use at most 60 characters.")
    .regex(/^[\p{L}][\p{L} .'-]*$/u, "Use letters, spaces, dots, hyphens or apostrophes.");

export const contactSchema = z.object({
  phone: phone("a phone number"),
  address: z.string().trim().min(5, "Enter an address.").max(200),
  emergencyContactName: name("an emergency contact name"),
  emergencyContactPhone: phone("an emergency contact phone"),
});

export function dobSchema(today = new Date()) {
  return z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date of birth.")
    .transform((v, ctx) => {
      const d = new Date(`${v}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
        ctx.addIssue({ code: "custom", message: "Enter a real date." });
        return z.NEVER;
      }
      if (v > today.toISOString().slice(0, 10)) {
        ctx.addIssue({ code: "custom", message: "Date of birth can't be in the future." });
        return z.NEVER;
      }
      if (d.getUTCFullYear() < 1900) {
        ctx.addIssue({ code: "custom", message: "Enter a date after 1900." });
        return z.NEVER;
      }
      return d;
    });
}

export function patientSchema(today = new Date()) {
  return contactSchema.extend({
    firstName: name("a first name"),
    lastName: name("a last name"),
    dateOfBirth: dobSchema(today),
    sex: z.enum(["FEMALE", "MALE", "OTHER"], { message: "Pick a sex." }),
    departmentId: z.string().min(1, "Pick a department."),
  });
}

export function formatMrn(n) {
  return `SC-${String(n).padStart(6, "0")}`;
}

export function nextMrn(lastMrn) {
  const n = Number(String(lastMrn ?? "SC-000000").slice(3));
  return formatMrn((Number.isFinite(n) ? n : 0) + 1);
}
