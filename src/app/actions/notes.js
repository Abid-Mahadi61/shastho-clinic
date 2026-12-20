"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAction } from "@/lib/guard";
import { guardVisit } from "@/lib/visitAccess";
import { writeAudit } from "@/lib/audit";
import { can } from "@/lib/permissions";
import { fail, fromZodError, ok } from "@/lib/result";

const SECTIONS = ["subjective", "objective", "assessment", "plan"];
const NOTE_STATUSES = ["CHECKED_IN", "IN_CONSULTATION", "COMPLETED"];
const draftSchema = z.object(
  Object.fromEntries(SECTIONS.map((s) => [s, z.string().max(5000, "Keep each section under 5000 characters.")])),
);

/** Autosave and manual save of a draft SOAP note. Only the author edits their draft. */
export async function saveNoteDraft(_prev, formData) {
  const { user, denied } = await guardAction("notes", "read");
  if (denied) return denied;
  const g = await guardVisit(user, formData.get("visitId"), "notes");
  if (g.denied) return g.denied;
  const { visit, access } = g;
  const parsed = draftSchema.safeParse(Object.fromEntries(SECTIONS.map((s) => [s, String(formData.get(s) ?? "")])));
  if (!parsed.success) return fromZodError(parsed.error);
  let noteId = String(formData.get("noteId") ?? "");
  const aiTraceId = await ownSummaryTrace(user, visit.id, formData.get("aiTraceId"));
  if (aiTraceId === false) return fail("AI_TRACE", "That AI draft doesn't belong to this visit.");
  if (!NOTE_STATUSES.includes(visit.status))
    return fail("INVALID_STATUS", "Notes can be written once the patient is checked in.");
  // One note per author per visit; later changes after signing are addenda.
  if (!noteId) {
    const mine = await prisma.clinicalNote.findFirst({ where: { visitId: visit.id, authorId: user.id } });
    if (mine) noteId = mine.id;
  }

  if (!noteId) {
    if (!can(user, "notes", "create")) return fail("FORBIDDEN", "You don't have permission to do that.");
    const id = `note_${randomUUID().slice(0, 12)}`;
    await prisma.clinicalNote.create({
      data: { id, visitId: visit.id, authorId: user.id, status: "DRAFT", aiTraceId, ...parsed.data },
    });
    await writeAudit({
      user,
      action: "notes.create",
      module: "notes",
      patientId: visit.patientId,
      visitId: visit.id,
      breakGlass: access.breakGlass,
      detail: aiTraceId ? { noteId: id, aiTraceId } : { noteId: id },
    });
    return ok({ noteId: id, savedAt: new Date().toISOString() });
  }
  if (!can(user, "notes", "edit")) return fail("FORBIDDEN", "You don't have permission to do that.");
  const note = await prisma.clinicalNote.findFirst({ where: { id: noteId, visitId: visit.id } });
  if (!note) return fail("NOT_FOUND", "That note doesn't exist.");
  // F6: a signed note is locked; later changes are addenda. (A database trigger enforces it too.)
  if (note.status === "SIGNED") return fail("SIGNED", "This note is signed and locked. Add an addendum instead.");
  if (note.authorId !== user.id) return fail("NOT_AUTHOR", "Only the note's author can change this draft.");
  // Once AI-drafted, a note stays marked as AI-drafted.
  const data = aiTraceId && !note.aiTraceId ? { ...parsed.data, aiTraceId } : parsed.data;
  await prisma.clinicalNote.update({ where: { id: note.id }, data });
  await writeAudit({
    user,
    action: "notes.edit",
    module: "notes",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: data.aiTraceId ? { noteId: note.id, aiTraceId } : { noteId: note.id },
  });
  return ok({ noteId: note.id, savedAt: new Date().toISOString() });
}

/**
 * AI-1: a draft note can carry the trace of the AI summary inserted into it. The trace must be
 * a successful summary run by this user for this visit. null = none given, false = not allowed.
 */
async function ownSummaryTrace(user, visitId, raw) {
  const id = String(raw ?? "").trim();
  if (!id) return null;
  const trace = await prisma.aiTrace.findFirst({
    where: { id, userId: user.id, visitId, feature: "visit_summary", status: "ok" },
    select: { id: true },
  });
  return trace ? trace.id : false;
}

export async function signNote(_prev, formData) {
  const { user, denied } = await guardAction("notes", "sign");
  if (denied) return denied;
  const note = await prisma.clinicalNote.findUnique({ where: { id: String(formData.get("noteId") ?? "") } });
  if (!note) return fail("NOT_FOUND", "That note doesn't exist.");
  const g = await guardVisit(user, note.visitId, "notes");
  if (g.denied) return g.denied;
  if (note.status === "SIGNED") return fail("SIGNED", "This note is already signed.");
  // F6: only the note's author can sign it.
  if (note.authorId !== user.id) {
    await writeAudit({
      user,
      action: "notes.sign",
      module: "notes",
      patientId: g.visit.patientId,
      visitId: note.visitId,
      outcome: "not_author",
    });
    return fail("NOT_AUTHOR", "Only the note's author can sign it.");
  }
  const empty = SECTIONS.filter((s) => !note[s].trim());
  if (empty.length > 0)
    return fail("INCOMPLETE", `Fill in every section before signing (missing: ${empty.join(", ")}).`);
  await prisma.clinicalNote.update({ where: { id: note.id }, data: { status: "SIGNED", signedAt: new Date() } });
  await writeAudit({
    user,
    action: "notes.sign",
    module: "notes",
    patientId: g.visit.patientId,
    visitId: note.visitId,
    breakGlass: g.access.breakGlass,
    detail: { noteId: note.id },
  });
  revalidatePath(`/visits/${note.visitId}`);
  return ok({ message: "Note signed and locked." });
}

const addendumSchema = z.object({ text: z.string().trim().min(3, "Write the addendum.").max(5000) });

export async function addAddendum(_prev, formData) {
  const { user, denied } = await guardAction("notes", "edit");
  if (denied) return denied;
  const parsed = addendumSchema.safeParse({ text: String(formData.get("text") ?? "") });
  if (!parsed.success) return fromZodError(parsed.error);
  const note = await prisma.clinicalNote.findUnique({ where: { id: String(formData.get("noteId") ?? "") } });
  if (!note) return fail("NOT_FOUND", "That note doesn't exist.");
  const g = await guardVisit(user, note.visitId, "notes");
  if (g.denied) return g.denied;
  if (note.status !== "SIGNED") return fail("NOT_SIGNED", "Edit the draft directly; addenda are for signed notes.");
  const id = `add_${randomUUID().slice(0, 12)}`;
  await prisma.noteAddendum.create({ data: { id, noteId: note.id, authorId: user.id, text: parsed.data.text } });
  await writeAudit({
    user,
    action: "notes.addendum",
    module: "notes",
    patientId: g.visit.patientId,
    visitId: note.visitId,
    breakGlass: g.access.breakGlass,
    detail: { noteId: note.id, addendumId: id },
  });
  revalidatePath(`/visits/${note.visitId}`);
  return ok({ message: "Addendum added." });
}
