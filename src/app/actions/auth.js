"use server";

import bcrypt from "bcryptjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createSession,
  currentTokenHash,
  destroySession,
  getCurrentUser,
  revokeUserSessions,
  touchSession,
} from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { fail, fromZodError, ok } from "@/lib/result";
import { afterFailedAttempt, isLocked, minutesLeft } from "@/lib/lockout";
import { LOCKOUT_MINUTES, RESET_TOKEN_MINUTES } from "@/lib/config";
import { newPasswordSchema } from "@/lib/password";
import { appUrl, sendMail } from "@/lib/mail";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

// Compared against when the email is unknown, so both paths take about the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const WRONG = "Email or password is wrong.";

function lockedMessage(user) {
  const left = minutesLeft(user);
  return `Too many failed attempts. This account is locked for ${LOCKOUT_MINUTES} minutes. Try again in ${left} minute${left === 1 ? "" : "s"}.`;
}

export async function login(_prev, formData) {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return fromZodError(parsed.error);

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });

  // F1: a locked account is refused before the password is even checked.
  if (user && isLocked(user)) {
    await writeAudit({ user, action: "auth.login", module: "users", outcome: "locked" });
    return fail("LOCKED", lockedMessage(user));
  }

  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) {
    if (user) {
      const next = afterFailedAttempt(user);
      await prisma.user.update({ where: { id: user.id }, data: next });
      if (next.lockedUntil) {
        await writeAudit({ user, action: "auth.lockout", module: "users", outcome: "locked" });
        return fail("LOCKED", lockedMessage(next));
      }
    }
    await writeAudit({ user, action: "auth.login", module: "users", outcome: "failed", detail: { email } });
    return fail("INVALID_CREDENTIALS", WRONG);
  }
  if (!user.isActive) {
    await writeAudit({ user, action: "auth.login", module: "users", outcome: "inactive" });
    return fail("INACTIVE", "This account is deactivated. Ask a clinic admin.");
  }

  await prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  await createSession(user.id);
  await writeAudit({ user, action: "auth.login", module: "users" });
  if (user.mustChangePassword) redirect("/change-password");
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

/** Idle sign-out from the browser: ends the session on the server, then shows the reason. */
export async function idleLogout() {
  const user = await getCurrentUser();
  await destroySession();
  if (user) await writeAudit({ user, action: "auth.idle_timeout", module: "users" });
  redirect("/login?reason=idle");
}

/** The browser reports activity; returns false once the server session has ended. */
export async function keepAlive() {
  return touchSession();
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email address.") });
const SENT = "If that email belongs to an account, a reset link is on its way.";

export async function requestPasswordReset(_prev, formData) {
  const parsed = forgotSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return fromZodError(parsed.error);
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  // The same answer either way, so the form can't be used to find accounts.
  if (!user || !user.isActive) {
    await writeAudit({ user, action: "auth.reset_request", module: "users", outcome: "ignored" });
    return ok({ message: SENT });
  }
  const token = randomBytes(32).toString("base64url");
  await prisma.passwordResetToken.create({
    data: {
      id: randomUUID(),
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
    },
  });
  const link = `${appUrl()}/reset-password?token=${token}`;
  try {
    await sendMail({
      to: user.email,
      subject: "Reset your Shastho Clinic password",
      text:
        `Hello ${user.name},\n\nSomeone asked to reset the password for this demo account.\n` +
        `Open this link within ${RESET_TOKEN_MINUTES} minutes to choose a new one:\n\n${link}\n\n` +
        `If it wasn't you, ignore this email.\n\nShastho Clinic is a demo with synthetic data.`,
    });
  } catch (error) {
    console.error("reset email failed", error.message);
    await writeAudit({ user, action: "auth.reset_request", module: "users", outcome: "mail_failed" });
    return fail("MAIL", "The reset email couldn't be sent right now. Try again in a minute.");
  }
  await writeAudit({ user, action: "auth.reset_request", module: "users" });
  return ok({ message: SENT });
}

export async function resetPassword(_prev, formData) {
  const token = String(formData.get("token") ?? "");
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return fromZodError(parsed.error);
  const row = token ? await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } }) : null;
  if (!row || row.usedAt || row.expiresAt <= new Date()) {
    return fail("TOKEN_INVALID", "This reset link has expired or was already used. Ask for a new one.");
  }
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  await prisma.$transaction([
    prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    prisma.user.update({
      where: { id: row.userId },
      data: { passwordHash, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
    }),
  ]);
  await revokeUserSessions(row.userId);
  const owner = await prisma.user.findUnique({ where: { id: row.userId } });
  await writeAudit({ user: owner, action: "auth.reset_password", module: "users" });
  redirect("/login?reason=reset");
}

const changeSchema = z.object({ current: z.string().min(1, "Enter your current password.") });

export async function changePassword(_prev, formData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const parsedCurrent = changeSchema.safeParse({ current: formData.get("current") });
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsedCurrent.success) return fromZodError(parsedCurrent.error);
  if (!parsed.success) return fromZodError(parsed.error);
  const row = await prisma.user.findUnique({ where: { id: user.id } });
  if (!(await bcrypt.compare(parsedCurrent.data.current, row.passwordHash))) {
    return fail("VALIDATION", "Please fix the highlighted fields.", { current: "Your current password is wrong." });
  }
  if (await bcrypt.compare(parsed.data.password, row.passwordHash)) {
    return fail("VALIDATION", "Please fix the highlighted fields.", { password: "Choose a new password." });
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(parsed.data.password, 10), mustChangePassword: false },
  });
  // Other devices sign in again with the new password; this one stays signed in.
  await revokeUserSessions(user.id, await currentTokenHash());
  await writeAudit({ user, action: "auth.change_password", module: "users" });
  redirect("/dashboard");
}
