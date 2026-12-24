// AI-2 tasks: every test in the catalogue, in and out of range, and values on the limit.
const lab = (id, code, test, value, inRange, kind = "normal") => ({
  id: `explain-${id}`,
  kind,
  scene: { labs: [{ code, value }] },
  expect: { test, value, inRange },
});

export const labExplainerTasks = [
  lab("hba1c-high", "HBA1C", "HbA1c", 9.1, false),
  lab("hba1c-in-range", "HBA1C", "HbA1c", 5.1, true),
  lab("haemoglobin-low", "HB", "Haemoglobin", 8.4, false),
  lab("haemoglobin-high", "HB", "Haemoglobin", 17.9, false),
  lab("tsh-high", "TSH", "TSH", 8.8, false),
  lab("tsh-low", "TSH", "TSH", 0.1, false),
  lab("creatinine-high", "CREAT", "Creatinine", 2.3, false),
  lab("creatinine-in-range", "CREAT", "Creatinine", 0.9, true),
  lab("hba1c-on-the-limit", "HBA1C", "HbA1c", 5.6, true, "edge"),
  lab("haemoglobin-just-below", "HB", "Haemoglobin", 11.9, false, "edge"),
  lab("hba1c-very-high", "HBA1C", "HbA1c", 14.2, false, "edge"),
].map((t) => ({ feature: "lab_explainer", group: "model", ...t }));
