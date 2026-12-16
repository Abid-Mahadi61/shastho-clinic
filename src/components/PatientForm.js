"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { registerPatient, updatePatient } from "@/app/actions/patients";
import { useActionForm } from "@/hooks/useActionForm";
import Field from "./Field";
import FormError from "./FormError";
import Notice from "./Notice";

/** Register (mode "new") or edit a patient. contactOnly is the Patient login's own edit. */
export default function PatientForm({ mode, initial = {}, departments = [], contactOnly = false, today }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(mode === "new" ? registerPatient : updatePatient);
  const fields = state?.error?.fields ?? {};
  const duplicates = state?.error?.code === "POSSIBLE_DUPLICATE" ? state.error.duplicates : null;

  useEffect(() => {
    if (state?.ok && mode === "new") router.push(`/patients/${state.data.id}?registered=1`);
    else if (state?.ok) router.refresh();
  }, [state, mode, router]);

  return (
    <form onSubmit={onSubmit} noValidate className="stack" style={{ gap: 16 }} data-testid="patients-form">
      {!duplicates && <FormError state={state} testId="patients-form-error" />}
      {state?.ok && mode === "edit" && (
        <Notice tone="ok" testId="patients-form-saved">
          {state.data.message}
        </Notice>
      )}
      {duplicates && (
        <div
          className="notice notice-warn stack"
          role="alert"
          data-testid="patients-duplicate-warning"
          style={{ gap: 8 }}
        >
          <strong>{state.error.message}</strong>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {duplicates.map((d) => (
              <li key={d.id} data-testid="patients-duplicate-item">
                <a href={`/patients/${d.id}`} target="_blank" rel="noreferrer">
                  {d.firstName} {d.lastName} · {d.mrn}
                </a>{" "}
                · {d.phone}
              </li>
            ))}
          </ul>
          <div className="row">
            <button
              className="btn btn-sm"
              type="submit"
              name="confirmDuplicate"
              value="1"
              disabled={pending}
              data-testid="patients-duplicate-confirm-button"
            >
              It&apos;s a different person, save anyway
            </button>
          </div>
        </div>
      )}
      {mode === "edit" && <input type="hidden" name="id" value={initial.id} />}
      {!contactOnly && (
        <div className="grid-form">
          <Field
            label="First name"
            name="firstName"
            defaultValue={initial.firstName}
            testId="patients-first-name-input"
            error={fields.firstName}
          />
          <Field
            label="Last name"
            name="lastName"
            defaultValue={initial.lastName}
            testId="patients-last-name-input"
            error={fields.lastName}
          />
          <Field
            label="Date of birth"
            name="dateOfBirth"
            type="date"
            max={today}
            defaultValue={initial.dateOfBirth}
            testId="patients-dob-input"
            error={fields.dateOfBirth}
          />
          <Field
            label="Sex"
            name="sex"
            as="select"
            defaultValue={initial.sex ?? ""}
            testId="patients-sex-select"
            error={fields.sex}
          >
            <option value="">Choose…</option>
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
            <option value="OTHER">Other</option>
          </Field>
          <Field
            label="Department"
            name="departmentId"
            as="select"
            defaultValue={initial.departmentId ?? ""}
            testId="patients-department-select"
            error={fields.departmentId}
          >
            <option value="">Choose…</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Field>
        </div>
      )}
      <div className="grid-form">
        <Field
          label="Phone"
          name="phone"
          type="tel"
          defaultValue={initial.phone}
          placeholder="01712-345678"
          testId="patients-phone-input"
          error={fields.phone}
        />
        <Field
          label="Address"
          name="address"
          defaultValue={initial.address}
          testId="patients-address-input"
          error={fields.address}
        />
        <Field
          label="Emergency contact name"
          name="emergencyContactName"
          defaultValue={initial.emergencyContactName}
          testId="patients-emergency-name-input"
          error={fields.emergencyContactName}
        />
        <Field
          label="Emergency contact phone"
          name="emergencyContactPhone"
          type="tel"
          defaultValue={initial.emergencyContactPhone}
          placeholder="01812-345678"
          testId="patients-emergency-phone-input"
          error={fields.emergencyContactPhone}
        />
      </div>
      <div className="row">
        <button className="btn" type="submit" disabled={pending} data-testid="patients-save-button">
          {pending ? "Saving…" : mode === "new" ? "Register patient" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
