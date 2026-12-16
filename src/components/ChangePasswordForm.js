"use client";

import { useActionState } from "react";
import { changePassword } from "@/app/actions/auth";
import Field from "./Field";
import FormError from "./FormError";

export default function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  const fields = state?.error?.fields ?? {};
  return (
    <form action={action} noValidate className="stack" data-testid="change-password-form">
      <FormError state={state} testId="change-password-error-message" />
      <Field
        label="Current (temporary) password"
        name="current"
        type="password"
        autoComplete="current-password"
        testId="change-password-current-input"
        error={fields.current}
      />
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters, with a letter and a number."
        testId="change-password-new-input"
        error={fields.password}
      />
      <Field
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        testId="change-password-confirm-input"
        error={fields.confirm}
      />
      <button className="btn" type="submit" disabled={pending} data-testid="change-password-submit-button">
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
