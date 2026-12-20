import { BasePage } from "./BasePage.js";

/** Day list, calendar filter and the booking form. */
export class AppointmentsPage extends BasePage {
  rows = this.byTestId("appointments-row");
  bookButton = this.byTestId("appointments-book-button");
  timeSelect = this.byTestId("booking-time-select");
  reason = this.byTestId("booking-reason-input");
  submit = this.byTestId("booking-submit-button");
  booked = this.byTestId("visit-booked-message");

  async goto(query = "") {
    return this.open(`/appointments${query}`);
  }

  async gotoBooking({ patientId, doctorId, date }) {
    return this.open(`/appointments/new?patientId=${patientId}&doctorId=${doctorId}&date=${date}`);
  }

  /** Picks the first free slot and returns its value. */
  async pickFirstSlot() {
    const value = await this.timeSelect.locator("option").nth(1).getAttribute("value");
    await this.timeSelect.selectOption(value);
    return value;
  }
}
