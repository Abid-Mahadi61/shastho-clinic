"use client";

import { useActionState } from "react";
import Link from "next/link";
import { requestPasswordReset } from "@/app/actions/auth";
import Field from "./Field";
import FormError from "./FormError";
import Notice from "./Notice";

export default function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  if (state?.ok) {
    return (
      <>
        <Notice tone="ok" testId="forgot-sent-message">
          {state.data.message}
        </Notice>
        <p className="muted" style={{ margin: 0 }}>
          In the local demo the email lands in Mailpit at http://localhost:8025.
        </p>
        <Link href="/login" data-testid="forgot-back-link">
          Back to sign in
        </Link>
      </>
    );
  }
  return (
    <form action={action} noValidate className="stack" data-testid="forgot-form">
      <FormError state={state} testId="forgot-error-message" />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        testId="forgot-email-input"
        error={state?.error?.fields?.email}
      />
      <button className="btn" type="submit" disabled={pending} data-testid="forgot-submit-button">
        {pending ? "Sending…" : "Send reset link"}
      </button>
      <Link href="/login" data-testid="forgot-back-link">
        Back to sign in
      </Link>
    </form>
  );
}
