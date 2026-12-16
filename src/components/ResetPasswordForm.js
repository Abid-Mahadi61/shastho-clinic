"use client";

import { useActionState } from "react";
import Link from "next/link";
import { resetPassword } from "@/app/actions/auth";
import Field from "./Field";
import FormError from "./FormError";

export default function ResetPasswordForm({ token }) {
  const [state, action, pending] = useActionState(resetPassword, null);
  const fields = state?.error?.fields ?? {};
  return (
    <form action={action} noValidate className="stack" data-testid="reset-form">
      <FormError state={state} testId="reset-error-message" />
      {state?.error?.code === "TOKEN_INVALID" && (
        <Link href="/forgot-password" data-testid="reset-request-new-link">
          Ask for a new link
        </Link>
      )}
      <input type="hidden" name="token" value={token} />
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters, with a letter and a number."
        testId="reset-password-input"
        error={fields.password}
      />
      <Field
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        testId="reset-confirm-input"
        error={fields.confirm}
      />
      <button className="btn" type="submit" disabled={pending} data-testid="reset-submit-button">
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}
