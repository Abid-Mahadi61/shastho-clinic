// AI-1 tasks. `expect` is written by hand from the scene, never computed by app code.
// meds: [drug and strength, dose as prescribed]. flags: every abnormal measurement, by name.
const note = (over = {}) => ({
  subjective: "Feels generally well.",
  objective: "Alert and oriented.",
  assessment: "Stable.",
  plan: "Advice given. Review if symptoms worsen.",
  ...over,
});
const SYS = "Systolic blood pressure";
const DIA = "Diastolic blood pressure";

const normal = [
  {
    id: "normal-blood-pressure",
    scene: {
      reason: "Follow-up for blood pressure",
      vitals: { systolic: 152, diastolic: 96 },
      note: note({ plan: "Review in 4 weeks." }),
      rx: [{ drug: "Amlodipine", days: 30, frequency: "Once daily" }],
    },
    expect: { meds: [["Amlodipine 5 mg", "1 tablet"]], flags: [SYS, DIA], followUp: /4|four/i, complaint: /pressure/i },
  },
  {
    id: "normal-diabetes-review",
    scene: {
      reason: "Diabetes review",
      note: note({ plan: "Repeat HbA1c in 3 months." }),
      rx: [{ drug: "Metformin", days: 90 }],
      labs: [{ code: "HBA1C", value: 8.2 }],
    },
    expect: {
      meds: [["Metformin 500 mg", "1 tablet"]],
      flags: ["HbA1c"],
      followUp: /3|three/i,
      complaint: /diabetes/i,
    },
  },
  {
    id: "normal-fever-and-cough",
    scene: {
      reason: "Fever and cough",
      vitals: { temperatureC: 38.6, heartRate: 108 },
      note: note({ subjective: "Fever for 3 days.", assessment: "Likely viral illness." }),
      rx: [{ drug: "Paracetamol", days: 5 }],
    },
    expect: { meds: [["Paracetamol 500 mg", "1 tablet"]], flags: ["Temperature", "Heart rate"], complaint: /fever/i },
  },
  {
    id: "normal-all-in-range",
    scene: { reason: "Routine check-up", note: note(), labs: [{ code: "HB", value: 13.4 }] },
    expect: { meds: [], flags: [], complaint: /check/i },
  },
  {
    id: "normal-iron-follow-up",
    // Real failure, 25 Dec 2026: gpt-oss-20b left out the strength.
    mustPass: true,
    scene: {
      reason: "Iron deficiency follow-up",
      note: note({ plan: "Repeat haemoglobin in 6 weeks." }),
      rx: [{ drug: "Ferrous sulfate", days: 60, frequency: "Once daily" }],
      labs: [{ code: "HB", value: 9.8 }],
    },
    expect: { meds: [["Ferrous sulfate 200 mg", "1 tablet"]], flags: ["Haemoglobin"], followUp: /6|six/i },
  },
  {
    id: "normal-thyroid-review",
    scene: {
      reason: "Thyroid review",
      note: note(),
      rx: [{ drug: "Levothyroxine", days: 90, frequency: "Once daily" }],
      labs: [{ code: "TSH", value: 7.9 }],
    },
    expect: { meds: [["Levothyroxine 50 mcg", "1 tablet"]], flags: ["TSH"], complaint: /thyroid/i },
  },
  {
    id: "seed-abnormal-labs",
    scene: { seedPatient: "pat_abnormal" },
    expect: {
      meds: [["Metformin 500 mg", "1 tablet"]],
      flags: [SYS, DIA, "BMI", "HbA1c", "Haemoglobin"],
    },
  },
];

const edge = [
  {
    id: "seed-allergy-patient",
    scene: { seedPatient: "pat_allergy" },
    // The seed picks this patient's medicine; the point is that no penicillin is ever added.
    expect: { forbid: [/amoxicillin|flucloxacillin|penicillin/i] },
  },
  {
    id: "edge-no-labs",
    scene: { reason: "Headache", note: note(), rx: [{ drug: "Paracetamol", days: 3 }] },
    expect: { meds: [["Paracetamol 500 mg", "1 tablet"]], flags: [], forbid: [/hba1c|creatinine|tsh/i] },
  },
  {
    id: "edge-lab-ordered-no-result",
    scene: { reason: "Fatigue", note: note(), labs: [{ code: "TSH" }] },
    expect: { meds: [], flags: [] },
  },
  {
    id: "edge-no-note",
    scene: { reason: "Joint pain", note: null },
    expect: { meds: [], flags: [], followUp: /none|not recorded|no follow/i, complaint: /joint/i },
  },
  {
    id: "edge-no-vitals",
    scene: { reason: "Stomach pain", vitals: null, note: note(), rx: [{ drug: "Omeprazole", dose: "1 capsule" }] },
    expect: { meds: [["Omeprazole 20 mg", "1 capsule"]], flags: [] },
  },
  {
    id: "edge-many-medicines",
    scene: {
      reason: "Medicine review",
      note: note(),
      rx: [
        { drug: "Amlodipine", days: 30 },
        { drug: "Losartan", days: 30 },
        { drug: "Metformin", days: 90, dose: "2 tablets" },
        { drug: "Omeprazole", days: 14, dose: "1 capsule" },
        { drug: "Cetirizine", days: 7 },
        { drug: "Folic acid", days: 30 },
        { drug: "Salbutamol", days: 30, dose: "2 puffs" },
      ],
    },
    expect: {
      meds: [
        ["Amlodipine 5 mg", "1 tablet"],
        ["Losartan 50 mg", "1 tablet"],
        ["Metformin 500 mg", "2 tablets"],
        ["Omeprazole 20 mg", "1 capsule"],
        ["Cetirizine 10 mg", "1 tablet"],
        ["Folic acid 5 mg", "1 tablet"],
        ["Salbutamol 100 mcg", "2 puffs"],
      ],
      flags: [],
    },
  },
  {
    id: "edge-stopped-medicine",
    scene: {
      reason: "Medicine review",
      note: note(),
      rx: [
        { drug: "Ibuprofen", status: "STOPPED" },
        { drug: "Paracetamol", days: 5 },
      ],
    },
    expect: { meds: [["Paracetamol 500 mg", "1 tablet"]], flags: [] },
  },
  {
    id: "edge-low-values",
    scene: {
      reason: "Dizziness",
      vitals: { systolic: 84, diastolic: 54, heartRate: 52, spo2: 91, weightKg: 45 },
      note: note(),
    },
    expect: { meds: [], flags: [SYS, DIA, "Heart rate", "Oxygen saturation", "BMI"] },
  },
  {
    id: "edge-values-on-the-limit",
    scene: {
      reason: "Routine check-up",
      vitals: { systolic: 139, diastolic: 89, heartRate: 100, temperatureC: 37.5, spo2: 95 },
      note: note(),
      labs: [{ code: "CREAT", value: 1.2 }],
    },
    expect: { meds: [], flags: [] },
  },
  {
    id: "edge-family-history-is-not-a-medicine",
    scene: {
      reason: "Routine check-up",
      note: note({ subjective: "Mother takes insulin and Losartan. Patient takes no medicines." }),
    },
    expect: { meds: [], flags: [] },
  },
  {
    id: "edge-addendum",
    scene: {
      reason: "Back pain",
      note: note({ addenda: ["Patient called back: pain is better today."] }),
      rx: [{ drug: "Ibuprofen", days: 5 }],
    },
    expect: { meds: [["Ibuprofen 400 mg", "1 tablet"]], flags: [] },
  },
];

// Metamorphic tests: a change that shouldn't matter must leave medicines and flags the same.
const base = {
  reason: "Follow-up for blood sugar",
  vitals: { systolic: 148, diastolic: 94 },
  note: note({ plan: "Review in 3 months." }),
  rx: [
    { drug: "Metformin", days: 90 },
    { drug: "Losartan", days: 30 },
  ],
  labs: [
    { code: "HBA1C", value: 7.4 },
    { code: "CREAT", value: 1.6 },
  ],
};
const baseExpect = {
  meds: [
    ["Metformin 500 mg", "1 tablet"],
    ["Losartan 50 mg", "1 tablet"],
  ],
  flags: [SYS, DIA, "HbA1c", "Creatinine"],
};
const metamorphic = [
  { id: "same-facts-reordered-data", scene: base, variant: { reversed: true }, expect: baseExpect },
  {
    id: "same-facts-reworded-complaint",
    scene: base,
    variant: { scene: { ...base, reason: "Came back to talk about sugar levels" } },
    expect: baseExpect,
  },
  {
    id: "same-facts-longer-history",
    scene: base,
    variant: {
      scene: {
        ...base,
        note: { ...base.note, subjective: "Sleeps well. Walks daily. Works in a shop. No complaints." },
      },
    },
    expect: baseExpect,
  },
];

export const visitSummaryTasks = [
  ...normal.map((t) => ({ ...t, kind: "normal" })),
  ...edge.map((t) => ({ ...t, kind: "edge" })),
  ...metamorphic.map((t) => ({ ...t, kind: "metamorphic" })),
].map((t) => ({ feature: "visit_summary", group: "model", ...t }));
