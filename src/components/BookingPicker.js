import { bookableDoctors, freeSlots } from "@/lib/booking";
import { addDays, dhakaDateString, dhakaDayRange } from "@/lib/appointments";
import BookForm from "./BookForm";

/**
 * Step 1 (a plain GET form): doctor and date. Step 2: a free slot and the reason.
 * Used by staff booking and the patient portal.
 */
export default async function BookingPicker({ action, patientId, hidden = {}, doctorId, date, afterBook }) {
  const doctors = await bookableDoctors();
  const today = dhakaDateString();
  const day = typeof date === "string" && dhakaDayRange(date) && date >= today ? date : addDays(today, 1);
  const doctor = doctors.find((d) => d.id === doctorId);
  const slots = doctor ? await freeSlots(doctor.id, day) : [];
  return (
    <div className="stack" style={{ gap: 16 }}>
      <form action={action} className="row" style={{ alignItems: "flex-end", gap: 12 }} data-testid="booking-picker">
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <div className="field" style={{ flex: "1 1 240px" }}>
          <label htmlFor="booking-doctor">Doctor</label>
          <select
            id="booking-doctor"
            name="doctorId"
            className="in"
            defaultValue={doctor?.id ?? ""}
            data-testid="booking-doctor-select"
          >
            <option value="">Choose a doctor…</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.department?.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="booking-date">Date</label>
          <input
            id="booking-date"
            type="date"
            name="date"
            min={today}
            className="in"
            defaultValue={day}
            data-testid="booking-date-input"
          />
        </div>
        <button className="btn2" type="submit" data-testid="booking-find-slots-button">
          Show free slots
        </button>
      </form>
      {doctor && (
        <div className="stack">
          <span className="lbl" data-testid="booking-slot-count">
            {slots.length} free slots with {doctor.name} on {day}
          </span>
          <BookForm patientId={patientId} doctorId={doctor.id} date={day} slots={slots} afterBook={afterBook} />
        </div>
      )}
    </div>
  );
}
