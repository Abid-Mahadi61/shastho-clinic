"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { login } from "@/app/actions/auth";
import DemoAccountList from "./DemoAccountList";

const REASONS = {
  idle: { tone: "warn", text: "You were signed out after 15 minutes without activity. Sign in again to continue." },
  reset: { tone: "ok", text: "Your password was changed. Sign in with the new one." },
};

export default function LoginForm({ next, reason }) {
  const [state, formAction, pending] = useActionState(login, null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const error = state && !state.ok ? state.error : null;

  function useAccount(account, demoPassword) {
    setEmail(account.email);
    setPassword(demoPassword);
  }

  return (
    <div style={{ width: "100%", maxWidth: 460, display: "flex", flexDirection: "column", gap: 28 }}>
      <form
        action={formAction}
        noValidate
        data-testid="login-form"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
          background: "#fff",
          border: "1px solid var(--line)",
          borderRadius: 14,
          padding: 28,
        }}
      >
        <h2 style={{ fontSize: 24 }}>Sign in</h2>
        {!error && REASONS[reason] && (
          <div data-testid={`login-reason-${reason}`} role="status" className={`notice notice-${REASONS[reason].tone}`}>
            {REASONS[reason].text}
          </div>
        )}
        {error && (
          <div
            data-testid="login-error-message"
            role="alert"
            style={{
              background: "var(--danger-bg)",
              color: "var(--danger-ink)",
              borderRadius: 8,
              padding: "10px 12px",
              fontSize: 14,
              lineHeight: 1.45,
            }}
          >
            {error.message}
          </div>
        )}
        <input type="hidden" name="next" value={next} />
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="email" style={{ fontSize: 14, fontWeight: 600 }}>
            Email
          </label>
          <input
            id="email"
            name="email"
            className="in"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={error?.fields?.email ? true : undefined}
            data-testid="login-email-input"
          />
          {error?.fields?.email && (
            <span data-testid="login-email-error" style={{ fontSize: 13, color: "var(--danger-ink)" }}>
              {error.fields.email}
            </span>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="password" style={{ fontSize: 14, fontWeight: 600 }}>
            Password
          </label>
          <input
            id="password"
            name="password"
            className="in"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error?.fields?.password ? true : undefined}
            data-testid="login-password-input"
          />
          {error?.fields?.password && (
            <span data-testid="login-password-error" style={{ fontSize: 13, color: "var(--danger-ink)" }}>
              {error.fields.password}
            </span>
          )}
        </div>
        <button
          type="submit"
          className="btn"
          disabled={pending}
          data-testid="login-submit-button"
          style={{ height: 46, fontSize: 15 }}
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
        <Link href="/forgot-password" data-testid="login-forgot-link" style={{ fontSize: 14, alignSelf: "flex-start" }}>
          Forgot your password?
        </Link>
      </form>
      <DemoAccountList onUse={useAccount} />
    </div>
  );
}
