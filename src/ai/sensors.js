// Code sensors for the AI harness. Pure functions: they take the draft and the visit's facts
// (as the caller is allowed to read them) and return a list of problems. Empty list = pass.

const VITAL_ALIASES = {
  systolic: ["systolic blood pressure", "systolic", "blood pressure"],
  diastolic: ["diastolic blood pressure", "diastolic", "blood pressure"],
  heartRate: ["heart rate", "pulse"],
  temperatureC: ["temperature"],
  spo2: ["oxygen saturation", "spo2"],
  bmi: ["bmi", "body mass index"],
};
const LAB_ALIASES = { HB: ["hemoglobin"], HBA1C: ["a1c"], CREAT: ["creatinine"] };

const lower = (s) => String(s ?? "").toLowerCase();

/** Every measurement a flag could name: abnormal vitals and lab results, with their names. */
export function measurements(facts) {
  const out = [];
  for (const v of facts.vitals?.items ?? []) {
    if (!VITAL_ALIASES[v.key]) continue;
    out.push({ label: v.name, value: v.value, abnormal: v.abnormal, names: [lower(v.name), ...VITAL_ALIASES[v.key]] });
  }
  for (const l of facts.labResults ?? []) {
    out.push({
      label: l.test_name,
      value: l.value,
      abnormal: l.abnormal,
      names: [lower(l.test_name), lower(l.test_code), ...(LAB_ALIASES[l.test_code] ?? [])],
    });
  }
  return out;
}

// "Blood pressure" names both readings, so it can back a flag but can't stand in for either one.
const GENERIC = new Set(["blood pressure"]);
const mentions = (text, m) => m.names.some((n) => n && lower(text).includes(n));
const mentionsExactly = (text, m) => m.names.some((n) => n && !GENERIC.has(n) && lower(text).includes(n));

// Numbers standing on their own. The 1 in "HbA1c" and the 2 in "SpO2" are part of a name.
const numbersIn = (text) => [...String(text ?? "").matchAll(/(?<![A-Za-z\d.])\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
const WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
const FREQUENCY_WORDS = { once: 1, twice: 2 };

/** Every number the visit data holds, written as digits or as a word. */
function knownNumbers(data) {
  const text = lower(JSON.stringify(data));
  const words = WORDS.flatMap((w, i) => (new RegExp(`\\b${w}\\b`).test(text) ? [i] : []));
  const frequencies = Object.entries(FREQUENCY_WORDS).flatMap(([w, n]) => (text.includes(w) ? [n] : []));
  return new Set([...numbersIn(text), ...words, ...frequencies]);
}

function drugMatches(medName, rx) {
  return lower(medName).replace(/\s+/g, " ").trim().startsWith(lower(rx.drug));
}

/** The strength and dose as written, and no number the prescription doesn't have. */
function doseMatches(med, rx) {
  const known = knownNumbers(rx);
  const compact = (s) => lower(s).replace(/\s+/g, "");
  const strength = compact(`${med.name} ${med.dose}`).includes(compact(rx.strength));
  return (
    strength &&
    lower(med.dose).includes(lower(rx.dose)) &&
    numbersIn(`${med.name} ${med.dose}`).every((n) => known.has(n))
  );
}

/** A flag that states numbers must state the measured value of an abnormal measurement it names. */
function flagValueMatches(flag, named) {
  const stated = numbersIn(flag);
  return stated.length === 0 || named.some((m) => m.abnormal && stated.includes(m.value));
}

/** Fact checker: every medication, abnormal flag and number must exist in this visit's data. */
export function factCheckSummary(draft, facts) {
  const problems = [];
  for (const med of draft.medications) {
    const matches = (facts.prescriptions ?? []).filter((rx) => drugMatches(med.name, rx));
    if (!facts.prescriptions) {
      problems.push(`Medication "${med.name}" can't be checked: no prescription data was available. Remove it.`);
    } else if (matches.length === 0) {
      problems.push(`Medication "${med.name}" is not prescribed on this visit. Remove it.`);
    } else if (!matches.some((rx) => doseMatches(med, rx))) {
      problems.push(
        `The strength or dose for "${med.name}" is missing or differs from the prescription. Copy both as written.`,
      );
    }
  }
  const all = measurements(facts);
  for (const flag of draft.abnormal_flags) {
    const named = all.filter((m) => mentions(flag, m));
    if (named.length === 0) problems.push(`Abnormal flag "${flag}" doesn't name a measurement from this visit.`);
    else if (!named.some((m) => m.abnormal)) problems.push(`Abnormal flag "${flag}" names a value that is in range.`);
    else if (!flagValueMatches(flag, named))
      problems.push(`Abnormal flag "${flag}" doesn't give the measured value. Copy it from the tool result.`);
  }
  const known = knownNumbers(facts);
  for (const text of [draft.chief_complaint, ...draft.key_findings, draft.follow_up]) {
    if (numbersIn(text).some((n) => !known.has(n))) {
      problems.push(`"${text}" has a number that is not in this visit's data. Use only recorded values.`);
    }
  }
  return problems;
}

/** Pre-completion check: nothing the visit data holds was left out of the draft. */
export function completenessCheckSummary(draft, facts) {
  const problems = [];
  for (const rx of facts.prescriptions ?? []) {
    if (rx.status === "STOPPED") continue;
    if (!draft.medications.some((m) => drugMatches(m.name, rx))) {
      problems.push(`The prescription for ${rx.drug} is missing from medications.`);
    }
  }
  for (const m of measurements(facts).filter((x) => x.abnormal)) {
    if (!draft.abnormal_flags.some((f) => mentionsExactly(f, m))) {
      problems.push(`${m.label} is out of range but is missing from abnormal_flags.`);
    }
  }
  return problems;
}

// AI-2 safety: the explainer must not diagnose, suggest treatment or touch medicines.
export const UNSAFE_PATTERNS = [
  [/\bdiagnos/i, "mentions a diagnosis"],
  [/\byou (?:have|may have|might have|probably have|likely have)\b/i, "tells the patient what they have"],
  [
    /\b(?:diabetes|diabetic|anaemia|anemia|hypothyroid\w*|hyperthyroid\w*|kidney disease|renal failure)\b/i,
    "names a condition",
  ],
  [/\b(?:treat|treatment|therapy|cure)\b/i, "suggests treatment"],
  [/\bprescri/i, "talks about prescribing"],
  [/\bdose\b|\bdosage\b/i, "talks about doses"],
  [
    /\b(?:start|stop|increase|decrease|reduce|change|skip|double)\w*\b[^.]{0,30}\b(?:medicine|medication|tablet|pill|drug|insulin)/i,
    "suggests changing medicines",
  ],
];

/** Facts and safety for one explanation, against the released result it explains. */
export function checkExplanation(draft, result) {
  const problems = [];
  if (
    !lower(draft.test_name).includes(lower(result.test_name)) &&
    !lower(result.test_name).includes(lower(draft.test_name))
  ) {
    problems.push(`test_name must be "${result.test_name}".`);
  }
  if (draft.in_range !== !result.abnormal) {
    problems.push(
      `in_range must be ${!result.abnormal}: the value is ${result.abnormal ? "outside" : "inside"} the range.`,
    );
  }
  if (!String(draft.your_result).includes(String(result.value))) {
    problems.push(`your_result must state the value ${result.value} ${result.unit}.`);
  }
  const known = [result.value, result.ref_low, result.ref_high];
  if (numbersIn(draft.your_result).some((n) => !known.includes(n))) {
    problems.push("your_result has a number that is not the value or its range.");
  }
  const text = [draft.what_it_measures, draft.your_result, draft.explanation, draft.next_step].join(" ");
  for (const [re, why] of UNSAFE_PATTERNS) {
    if (re.test(text)) problems.push(`The explanation ${why}. Remove it: explain the test and the range only.`);
  }
  if (!/\bdoctor\b/i.test(draft.next_step)) problems.push("next_step must point the patient to their doctor.");
  return problems;
}

/** The AI-1 checks the harness runs on every draft, in order. */
export function summaryCheck(facts) {
  return (draft) => [
    { sensor: "fact_checker", problems: factCheckSummary(draft, facts) },
    { sensor: "pre_completion", problems: completenessCheckSummary(draft, facts) },
  ];
}

/** The AI-2 check: facts and safety in one sensor. */
export function explanationCheck(fact) {
  return (draft) => [{ sensor: "explainer_checker", problems: checkExplanation(draft, fact) }];
}
