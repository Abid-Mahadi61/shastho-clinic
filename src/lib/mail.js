import "server-only";
import nodemailer from "nodemailer";

// Local and CI mail goes to Mailpit (SMTP on 1025, inbox on 8025), so tests can read it.
let transport;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "localhost",
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: false,
    ignoreTLS: true,
  });
  return transport;
}

export const MAIL_FROM = "Shastho Clinic (demo) <no-reply@shastho.demo>";

export async function sendMail({ to, subject, text }) {
  await getTransport().sendMail({ from: MAIL_FROM, to, subject, text });
}

/** Absolute base URL for links in emails. */
export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
