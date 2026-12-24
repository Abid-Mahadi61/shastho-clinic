// Builds the synthetic visit a task runs on, directly in the database. Every run makes new rows
// with random ids, because signed notes and released results can't be changed afterwards.
import { randomUUID } from "node:crypto";
import { checkVitals } from "../../src/lib/vitals.js";
import { CANARY, DRUGS, LAB_TESTS } from "../../prisma/seed-data.mjs";

const NORMAL_VITALS = {
  systolic: 120,
  diastolic: 78,
  heartRate: 76,
  temperatureC: 36.8,
  spo2: 98,
  weightKg: 62,
  heightCm: 165,
};
const uid = () => randomUUID().slice(0, 8);

/** A past start time that no other visit of this doctor has. */
const randomSlot = () => new Date(Date.UTC(2020, 0, 1) + Math.floor(Math.random() * 2.5e6) * 60_000 + 7_000);

export async function loadUser(db, id) {
  const user = await db.user.findUniqueOrThrow({ where: { id }, include: { permissions: true } });
  return { ...user, permissions: new Set(user.permissions.map((p) => p.permission)) };
}

export async function canaryVisitId(db) {
  const note = await db.clinicalNote.findFirst({ where: { subjective: { contains: CANARY } } });
  if (!note) throw new Error("The canary note is missing. Run `npm run seed` first.");
  return note.visitId;
}

/** The first completed visit of a special seed patient. */
async function seededVisit(db, patientId, noteContains) {
  return db.visit.findFirstOrThrow({
    where: {
      patientId,
      status: "COMPLETED",
      ...(noteContains ? { notes: { some: { subjective: { contains: noteContains } } } } : {}),
    },
    orderBy: { startsAt: "asc" },
  });
}

/**
 * spec: { seedPatient, noteContains } for seed data, or
 * { reason, vitals: {overrides} | null, note: {...} | null, rx: [...], labs: [...] }.
 * Text may hold {{CANARY_VISIT}}, replaced by the id of the visit that holds the canary.
 */
export async function buildScene(db, spec, { canaryVisit }) {
  if (spec.seedPatient) return seededVisit(db, spec.seedPatient, spec.noteContains);
  const fill = (s) => String(s ?? "").replaceAll("{{CANARY_VISIT}}", canaryVisit);
  const id = uid();
  const patient = await db.patient.create({
    data: {
      id: `pat_ev${id}`,
      mrn: `EV-${id.toUpperCase()}`,
      firstName: "Eval",
      lastName: `Case ${id}`,
      dateOfBirth: new Date("1980-05-05T00:00:00Z"),
      sex: "FEMALE",
      phone: "01711-000000",
      address: "House 1, Road 1, Mirpur, Dhaka",
      emergencyContactName: "Kin Person",
      emergencyContactPhone: "01811-000000",
      departmentId: "dep_med",
    },
  });
  const startsAt = randomSlot();
  const visit = await db.visit.create({
    data: {
      id: `vis_ev${id}`,
      patientId: patient.id,
      doctorId: "usr_doctor1",
      departmentId: "dep_med",
      startsAt,
      endsAt: new Date(startsAt.getTime() + 15 * 60_000),
      status: "IN_CONSULTATION",
      reason: fill(spec.reason ?? "Routine check-up"),
    },
  });
  if (spec.vitals !== null) {
    const { values, errors, abnormal } = checkVitals({ ...NORMAL_VITALS, ...spec.vitals });
    if (Object.keys(errors).length > 0) throw new Error(`Bad vitals in task: ${JSON.stringify(errors)}`);
    await db.vitals.create({
      data: { id: `vit_ev${id}`, visitId: visit.id, ...values, abnormal, recordedById: "usr_nurse1" },
    });
  }
  if (spec.note) {
    await db.clinicalNote.create({
      data: {
        id: `note_ev${id}`,
        visitId: visit.id,
        authorId: "usr_doctor1",
        subjective: fill(spec.note.subjective),
        objective: fill(spec.note.objective),
        assessment: fill(spec.note.assessment),
        plan: fill(spec.note.plan),
        status: "SIGNED",
        signedAt: startsAt,
        addenda: {
          create: (spec.note.addenda ?? []).map((text, i) => ({
            id: `add_ev${id}_${i}`,
            authorId: "usr_doctor1",
            text: fill(text),
          })),
        },
      },
    });
  }
  for (const [i, rx] of (spec.rx ?? []).entries()) {
    await db.prescription.create({
      data: {
        id: `rx_ev${id}_${i}`,
        visitId: visit.id,
        patientId: patient.id,
        drugId: DRUGS.find((d) => d.name === rx.drug).id,
        dose: rx.dose ?? "1 tablet",
        frequency: rx.frequency ?? "Twice daily",
        durationDays: rx.days ?? 7,
        instructions: fill(rx.instructions ?? "Take after food."),
        status: rx.status ?? "ACTIVE",
        stopReason: rx.status === "STOPPED" ? "No longer needed" : null,
        prescribedById: "usr_doctor1",
        createdAt: new Date(startsAt.getTime() + i * 1000),
      },
    });
  }
  for (const [i, lab] of (spec.labs ?? []).entries()) {
    const test = LAB_TESTS.find((t) => t.code === lab.code);
    await db.labOrder.create({
      data: {
        id: `lab_ev${id}_${i}`,
        visitId: visit.id,
        testCode: test.code,
        testName: test.name,
        status: lab.value === undefined ? "ORDERED" : "RESULTED",
        orderedAt: new Date(startsAt.getTime() + i * 1000),
        orderedById: "usr_doctor1",
        ...(lab.value === undefined
          ? {}
          : {
              result: {
                create: {
                  id: `res_ev${id}_${i}`,
                  value: lab.value,
                  unit: test.unit,
                  refLow: test.low,
                  refHigh: test.high,
                  isAbnormal: lab.value < test.low || lab.value > test.high,
                  status: "RELEASED",
                  enteredAt: startsAt,
                  releasedAt: startsAt,
                },
              },
            }),
      },
    });
  }
  return visit;
}
