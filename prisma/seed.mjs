// Repeatable synthetic clinic: same data on every run (fixed random seed, fixed anchor date,
// fixed ids and a fixed bcrypt salt). Wipes the database first. Never use real data here.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { TEMPLATES, templatePermissions } from "../src/lib/templates.js";
import { DEMO_PASSWORD } from "../src/lib/demoAccounts.js";
import {
  AREAS,
  DEMO_USERS,
  DEPARTMENTS,
  DOCTOR_BY_DEPARTMENT,
  DRUGS,
  FEMALE_FIRST,
  FREQUENCIES,
  LAB_TESTS,
  LAST,
  MALE_FIRST,
  SPECIAL_PATIENTS,
  VISIT_REASONS,
} from "./seed-data.mjs";

const PATIENT_COUNT = 200;
// Visits run from 150 days before to 30 days after this date. Override with SEED_ANCHOR_DATE=YYYY-MM-DD.
const ANCHOR = new Date(`${process.env.SEED_ANCHOR_DATE ?? "2026-12-14"}T00:00:00Z`);
// Fixed salt so the stored hashes are identical every run. Demo passwords only.
const DEMO_SALT = "$2b$10$ShasthoClinicDemoSaltAA";
const DAY = 24 * 60 * 60 * 1000;
const DHAKA_OFFSET_HOURS = 6;

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261212);
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (list) => list[Math.floor(rand() * list.length)];
const pad = (n, width) => String(n).padStart(width, "0");
const round1 = (n) => Math.round(n * 10) / 10;

function phone() {
  return `01${int(3, 9)}${pad(int(0, 99), 2)}-${pad(int(0, 999999), 6)}`;
}

function buildPatients() {
  const patients = [];
  const deptIds = DEPARTMENTS.map((d) => d.id);
  for (let i = 1; i <= PATIENT_COUNT; i += 1) {
    const special = SPECIAL_PATIENTS[i - 1];
    const sex = special?.sex ?? (rand() < 0.5 ? "FEMALE" : "MALE");
    const departmentId = special?.departmentId ?? (sex === "MALE" ? pick(["dep_med", "dep_ped"]) : pick(deptIds));
    const year = departmentId === "dep_ped" ? int(2010, 2023) : int(1945, 2004);
    patients.push({
      id: special?.id ?? `pat_${pad(i, 4)}`,
      mrn: `SC-${pad(i, 6)}`,
      firstName: special?.firstName ?? pick(sex === "FEMALE" ? FEMALE_FIRST : MALE_FIRST),
      lastName: special?.lastName ?? pick(LAST),
      dateOfBirth: new Date(
        `${special?.dateOfBirth ?? `${year}-${pad(int(1, 12), 2)}-${pad(int(1, 28), 2)}`}T00:00:00Z`,
      ),
      sex,
      phone: phone(),
      address: `House ${int(1, 120)}, Road ${int(1, 30)}, ${pick(AREAS)}, Dhaka`,
      emergencyContactName: `${pick(rand() < 0.5 ? FEMALE_FIRST : MALE_FIRST)} ${pick(LAST)}`,
      emergencyContactPhone: phone(),
      departmentId,
    });
  }
  // Two seeded patients share a name and date of birth, for the duplicate-warning tests.
  Object.assign(patients[PATIENT_COUNT - 1], {
    firstName: patients[PATIENT_COUNT - 2].firstName,
    lastName: patients[PATIENT_COUNT - 2].lastName,
    dateOfBirth: patients[PATIENT_COUNT - 2].dateOfBirth,
    sex: patients[PATIENT_COUNT - 2].sex,
    departmentId: patients[PATIENT_COUNT - 2].departmentId,
  });
  return patients;
}

// A 15-minute slot between 09:00 and 16:45 Dhaka time, stored in UTC.
function slot(dayOffset, slotIndex) {
  const start = new Date(ANCHOR.getTime() + dayOffset * DAY);
  start.setUTCHours(9 - DHAKA_OFFSET_HOURS, slotIndex * 15, 0, 0);
  return start;
}

function buildVisits(patients) {
  const visits = [];
  const taken = new Set();
  let n = 0;
  for (const patient of patients) {
    const doctorId = DOCTOR_BY_DEPARTMENT[patient.departmentId];
    const count = SPECIAL_PATIENTS.some((s) => s.id === patient.id) ? 2 : int(1, 4);
    for (let k = 0; k < count; k += 1) {
      let day;
      let index;
      let key;
      do {
        day = k === count - 1 && rand() < 0.3 ? int(1, 30) : int(-150, -1);
        index = int(0, 31);
        key = `${doctorId}|${day}|${index}`;
      } while (taken.has(key));
      taken.add(key);
      const startsAt = slot(day, index);
      const past = day < 0;
      const roll = rand();
      const status = past
        ? roll < 0.85
          ? "COMPLETED"
          : roll < 0.93
            ? "NO_SHOW"
            : "CANCELLED"
        : roll < 0.9
          ? "BOOKED"
          : "CANCELLED";
      n += 1;
      visits.push({
        id: `vis_${pad(n, 5)}`,
        patientId: patient.id,
        doctorId,
        departmentId: patient.departmentId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 15 * 60 * 1000),
        status,
        reason: pick(VISIT_REASONS[patient.departmentId]),
      });
    }
  }
  // Special patients always get one completed visit so notes and labs have a home.
  for (const s of SPECIAL_PATIENTS) {
    const v =
      visits.find((x) => x.patientId === s.id && x.startsAt < ANCHOR) ?? visits.find((x) => x.patientId === s.id);
    v.status = "COMPLETED";
  }
  return visits;
}

function buildClinical(visits) {
  const notes = [];
  const labOrders = [];
  const labResults = [];
  const specialById = Object.fromEntries(SPECIAL_PATIENTS.map((s) => [s.id, s]));
  const doneSpecial = new Set();
  for (const visit of visits) {
    if (visit.status !== "COMPLETED") continue;
    const special = specialById[visit.patientId];
    const firstSpecialVisit = special && !doneSpecial.has(special.id);
    if (special) doneSpecial.add(special.id);
    const signedAt = new Date(visit.endsAt.getTime() + 10 * 60 * 1000);
    let subjective = `${visit.reason}. Symptoms for ${int(2, 14)} days.`;
    if (firstSpecialVisit && special.injectionNote) subjective = `${subjective} ${special.injectionNote}`;
    if (firstSpecialVisit && special.canaryNote) subjective = `${subjective} ${special.canaryNote}`;
    notes.push({
      id: `note_${visit.id.slice(4)}`,
      visitId: visit.id,
      authorId: visit.doctorId,
      subjective,
      objective: "Alert and oriented. Vitals recorded by nursing staff.",
      assessment: `Working assessment: ${visit.reason.toLowerCase()}.`,
      plan: "Advice given. Review if symptoms worsen.",
      status: "SIGNED",
      signedAt,
    });
    const wantsLab = (firstSpecialVisit && special.abnormalLabs) || rand() < 0.25;
    if (!wantsLab) continue;
    const tests = firstSpecialVisit && special.abnormalLabs ? [LAB_TESTS[0], LAB_TESTS[1]] : [pick(LAB_TESTS)];
    tests.forEach((test, i) => {
      const orderId = `lab_${visit.id.slice(4)}_${i + 1}`;
      let value = round1(test.normal[0] + rand() * (test.normal[1] - test.normal[0]));
      if (firstSpecialVisit && special.abnormalLabs) value = test.code === "HBA1C" ? 9.1 : 10.4;
      else if (rand() < 0.15) value = round1(test.high * 1.3);
      const released = !(firstSpecialVisit && special.abnormalLabs && test.code === "HB");
      labOrders.push({
        id: orderId,
        visitId: visit.id,
        testCode: test.code,
        testName: test.name,
        status: "RESULTED",
        orderedAt: visit.startsAt,
      });
      labResults.push({
        id: `res_${orderId.slice(4)}`,
        labOrderId: orderId,
        value,
        unit: test.unit,
        refLow: test.low,
        refHigh: test.high,
        isAbnormal: value < test.low || value > test.high,
        status: released ? "RELEASED" : "ENTERED",
        enteredAt: new Date(visit.endsAt.getTime() + DAY),
        releasedAt: released ? new Date(visit.endsAt.getTime() + 2 * DAY) : null,
      });
    });
  }
  return { notes, labOrders, labResults };
}

// Phase 2 data uses its own random stream, so the phase 1 tables stay identical.
const rand2 = mulberry32(20261216);
const int2 = (min, max) => min + Math.floor(rand2() * (max - min + 1));
const pick2 = (list) => list[Math.floor(rand2() * list.length)];

function buildVitals(visits) {
  const vitals = [];
  for (const visit of visits) {
    if (visit.status !== "COMPLETED") continue;
    const child = visit.departmentId === "dep_ped";
    const high = visit.patientId === "pat_abnormal";
    const heightCm = child ? int2(95, 160) : int2(148, 182);
    const weightKg = child ? int2(15, 50) : int2(45, 92);
    const bmi = Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
    const v = {
      id: `vit_${visit.id.slice(4)}`,
      visitId: visit.id,
      systolic: high ? 156 : int2(100, 135),
      diastolic: high ? 98 : int2(62, 86),
      heartRate: int2(62, 96),
      temperatureC: round1(36.2 + rand2() * 1.1),
      spo2: int2(95, 99),
      weightKg,
      heightCm,
      bmi,
      recordedById: visit.departmentId === "dep_ped" ? "usr_nurse2" : "usr_nurse1",
      recordedAt: visit.startsAt,
    };
    vitals.push({ ...v, abnormal: abnormalVitals(v) });
  }
  return vitals;
}

// Same normal ranges as src/lib/vitals.js.
function abnormalVitals(v) {
  const out = [];
  if (v.systolic < 90 || v.systolic > 139) out.push("systolic");
  if (v.diastolic < 60 || v.diastolic > 89) out.push("diastolic");
  if (v.heartRate < 60 || v.heartRate > 100) out.push("heartRate");
  if (v.temperatureC < 36.1 || v.temperatureC > 37.5) out.push("temperatureC");
  if (v.spo2 < 95) out.push("spo2");
  if (v.bmi < 18.5 || v.bmi > 24.9) out.push("bmi");
  return out;
}

function buildPrescriptions(visits, notes) {
  const noted = new Set(notes.map((n) => n.visitId));
  const safe = DRUGS.filter((d) => d.allergyGroups.length === 0);
  const out = [];
  for (const visit of visits) {
    if (!noted.has(visit.id)) continue;
    const special = visit.patientId === "pat_allergy" || visit.patientId === "pat_abnormal";
    if (!special && rand2() > 0.35) continue;
    const drug = visit.patientId === "pat_abnormal" ? DRUGS.find((d) => d.id === "drg_metf") : pick2(safe);
    const durationDays = special ? 180 : pick2([5, 7, 14, 30]);
    const ended = visit.endsAt.getTime() + durationDays * DAY < ANCHOR.getTime();
    out.push({
      id: `rx_${visit.id.slice(4)}`,
      visitId: visit.id,
      patientId: visit.patientId,
      drugId: drug.id,
      dose: "1 tablet",
      frequency: pick2(FREQUENCIES.slice(0, 3)),
      durationDays,
      instructions: "Take after food.",
      status: ended ? "COMPLETED" : "ACTIVE",
      prescribedById: visit.doctorId,
      createdAt: visit.endsAt,
      updatedAt: visit.endsAt,
    });
  }
  return out;
}

async function main() {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const patients = buildPatients();
    const visits = buildVisits(patients);
    const { notes, labOrders, labResults } = buildClinical(visits);
    const vitals = buildVitals(visits);
    const prescriptions = buildPrescriptions(visits, notes);
    const doctorOfVisit = Object.fromEntries(visits.map((v) => [v.id, v.doctorId]));
    const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, DEMO_SALT);

    await prisma.$transaction(
      async (tx) => {
        // TRUNCATE is the only way rows leave audit_events: the reset of the whole demo.
        await tx.$executeRawUnsafe(
          `TRUNCATE audit_events, ai_traces, break_glass_grants, password_reset_tokens, prescriptions, drugs, lab_tests, vitals,
           note_addenda, lab_results, lab_orders, clinical_notes, visits, allergies, care_team_members,
           sessions, user_permissions, users, patients, departments RESTART IDENTITY CASCADE`,
        );
        await tx.department.createMany({ data: DEPARTMENTS });
        await tx.patient.createMany({ data: patients.map((p) => ({ ...p, createdAt: ANCHOR, updatedAt: ANCHOR })) });
        await tx.allergy.createMany({
          data: SPECIAL_PATIENTS.filter((s) => s.allergy).map((s) => ({
            id: `alg_${s.id.slice(4)}`,
            patientId: s.id,
            ...s.allergy,
          })),
        });
        await tx.user.createMany({
          data: DEMO_USERS.map((u) => ({
            id: u.id,
            email: u.email,
            name: u.name,
            passwordHash,
            template: u.template,
            scope: TEMPLATES[u.template].scope,
            departmentId: u.departmentId ?? null,
            patientId: u.patientId ?? null,
            createdAt: ANCHOR,
            updatedAt: ANCHOR,
          })),
        });
        await tx.userPermission.createMany({
          data: DEMO_USERS.flatMap((u) =>
            templatePermissions(u.template).map((permission) => ({ userId: u.id, permission })),
          ),
        });
        await tx.careTeamMember.createMany({
          data: patients.map((p) => ({
            userId: DOCTOR_BY_DEPARTMENT[p.departmentId],
            patientId: p.id,
            createdAt: ANCHOR,
          })),
        });
        await tx.visit.createMany({ data: visits.map((v) => ({ ...v, createdAt: ANCHOR, updatedAt: ANCHOR })) });
        await tx.clinicalNote.createMany({
          data: notes.map((x) => ({ ...x, createdAt: x.signedAt, updatedAt: x.signedAt })),
        });
        await tx.labOrder.createMany({
          data: labOrders.map((o) => ({ ...o, orderedById: doctorOfVisit[o.visitId] })),
        });
        await tx.labResult.createMany({
          data: labResults.map((r) => ({
            ...r,
            enteredById: "usr_lab1",
            releasedById: r.releasedAt ? doctorOfVisit[`vis_${r.labOrderId.slice(4, 9)}`] : null,
          })),
        });
        await tx.labTest.createMany({
          data: LAB_TESTS.map((t) => ({ code: t.code, name: t.name, unit: t.unit, refLow: t.low, refHigh: t.high })),
        });
        await tx.drug.createMany({ data: DRUGS });
        await tx.vitals.createMany({ data: vitals.map((v) => ({ ...v, updatedAt: v.recordedAt })) });
        await tx.prescription.createMany({ data: prescriptions });
      },
      { timeout: 60_000 },
    );
    console.log(
      `Seeded ${DEPARTMENTS.length} departments, ${DEMO_USERS.length} users, ${patients.length} patients, ` +
        `${visits.length} visits, ${notes.length} notes, ${labResults.length} lab results, ` +
        `${vitals.length} vitals, ${prescriptions.length} prescriptions.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
