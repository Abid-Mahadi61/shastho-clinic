"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, destroySession, getCurrentUser } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { fail, fromZodError } from "@/lib/result";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

// Compared against when the email is unknown, so both paths take about the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const WRONG = "Email or password is wrong.";

export async function login(_prev, formData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return fromZodError(parsed.error);

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid) {
    await writeAudit({ user, action: "auth.login", module: "users", outcome: "failed", detail: { email } });
    return fail("INVALID_CREDENTIALS", WRONG);
  }
  if (!user.isActive) {
    await writeAudit({ user, action: "auth.login", module: "users", outcome: "inactive" });
    return fail("INACTIVE", "This account is deactivated. Ask a clinic admin.");
  }

  await createSession(user.id);
  await writeAudit({ user, action: "auth.login", module: "users" });
  redirect(safeNext(formData.get("next")));
}

// Only same-site paths, so the login page can't be used as an open redirect.
function safeNext(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/dashboard";
  }
  return value;
}

export async function logout() {
  const user = await getCurrentUser();
  await destroySession();
  if (user) await writeAudit({ user, action: "auth.logout", module: "users" });
  redirect("/login");
}
