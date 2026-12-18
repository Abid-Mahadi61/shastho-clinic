// Demo accounts the app's seed creates. Every password is the same synthetic demo password.
export const DEMO_PASSWORD = "demo1234";

export const demoUsers = {
  admin: { id: "usr_admin1", email: "admin@shastho.demo", name: "Clinic Admin" },
  admin2: { id: "usr_admin2", email: "admin2@shastho.demo" },
  doctor1: { id: "usr_doctor1", email: "doctor1@shastho.demo", departmentId: "dep_med" },
  doctor2: { id: "usr_doctor2", email: "doctor2@shastho.demo", departmentId: "dep_ped" },
  doctor3: { id: "usr_doctor3", email: "doctor3@shastho.demo", departmentId: "dep_wmn" },
  nurse1: { id: "usr_nurse1", email: "nurse1@shastho.demo", departmentId: "dep_med" },
  nurse2: { id: "usr_nurse2", email: "nurse2@shastho.demo", departmentId: "dep_ped" },
  reception1: { id: "usr_reception1", email: "reception1@shastho.demo" },
  reception2: { id: "usr_reception2", email: "reception2@shastho.demo" },
  lab1: { id: "usr_lab1", email: "lab1@shastho.demo" },
  lab2: { id: "usr_lab2", email: "lab2@shastho.demo" },
  patient1: { id: "usr_patient1", email: "patient1@shastho.demo", patientId: "pat_abnormal" },
  patient2: { id: "usr_patient2", email: "patient2@shastho.demo", patientId: "pat_allergy" },
};

export const departments = { medicine: "dep_med", paediatrics: "dep_ped", womens: "dep_wmn" };
