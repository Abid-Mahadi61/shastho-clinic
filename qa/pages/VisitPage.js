import { expect } from "@playwright/test";
import { BasePage } from "./BasePage.js";

export const NORMAL_VITALS = {
  systolic: 118,
  diastolic: 76,
  "heart-rate": 72,
  temperature: 36.8,
  spo2: 98,
  weight: 60,
  height: 165,
};

/** One visit: appointment status, vitals, SOAP note, prescriptions and lab orders. */
export class VisitPage extends BasePage {
  status = this.byTestId("visit-status");
  patientLink = this.byTestId("visit-patient-link");
  vitalsSection = this.byTestId("vitals-section");
  vitalsForm = this.byTestId("vitals-form");
  vitalsSave = this.byTestId("vitals-save-button");
  vitalsSaved = this.byTestId("vitals-form-saved");
  vitalsLocked = this.byTestId("vitals-locked");
  notesSection = this.byTestId("notes-section");
  noteEditor = this.byTestId("notes-editor");
  noteSign = this.byTestId("notes-sign-button");
  noteSignedBadge = this.byTestId("notes-signed-badge");
  noteAutosave = this.byTestId("notes-autosave-status");
  noteError = this.byTestId("notes-error");
  addendumInput = this.byTestId("notes-addendum-input");
  addendumButton = this.byTestId("notes-addendum-button");
  rxSection = this.byTestId("rx-section");
  rxForm = this.byTestId("rx-form");
  rxItems = this.byTestId("rx-item");
  rxSave = this.byTestId("rx-save-button");
  rxFormError = this.byTestId("rx-form-error");
  rxAllergyWarning = this.byTestId("rx-allergy-warning");
  labsSection = this.byTestId("labs-section");
  labOrderForm = this.byTestId("labs-order-form");
  labOrderButton = this.byTestId("labs-order-button");
  labOrderError = this.byTestId("labs-order-error");

  async goto(id) {
    return this.open(`/visits/${id}`);
  }

  statusButton(status) {
    return this.byTestId(`appointments-status-${status.toLowerCase().replace("_", "-")}`);
  }

  async setStatus(status) {
    await this.statusButton(status).click();
    await expect(this.status).toHaveAttribute("data-status", status);
  }

  async fillVitals(values = NORMAL_VITALS) {
    for (const [id, value] of Object.entries(values)) await this.byTestId(`vitals-${id}-input`).fill(String(value));
  }

  async recordVitals(values = NORMAL_VITALS) {
    await this.fillVitals(values);
    await this.vitalsSave.click();
  }

  async writeNote({ subjective, objective, assessment, plan }) {
    const parts = { subjective, objective, assessment, plan };
    for (const [part, text] of Object.entries(parts)) {
      if (text !== undefined) await this.byTestId(`notes-${part}-input`).fill(text);
    }
  }

  async fillPrescription({ drugId, dose = "1 tablet", frequency = "Three times daily", days = 5 }) {
    await this.byTestId("rx-drug-select").selectOption(drugId);
    await this.byTestId("rx-dose-input").fill(dose);
    await this.byTestId("rx-frequency-select").selectOption(frequency);
    await this.byTestId("rx-duration-input").fill(String(days));
  }

  async orderLab(testCode) {
    await this.byTestId("labs-test-select").selectOption(testCode);
    await this.labOrderButton.click();
  }

  labOrder(orderId) {
    return this.page.locator(`[data-order-id="${orderId}"]`);
  }
}
