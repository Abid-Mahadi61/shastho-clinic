"use client";

import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demoAccounts";

export default function DemoAccountList({ onUse }) {
  return (
    <section aria-labelledby="demo-accounts-heading" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h3 id="demo-accounts-heading" style={{ fontSize: 15, fontWeight: 600 }}>
          Demo accounts
        </h3>
        <span data-testid="login-demo-password" style={{ fontSize: 13, color: "var(--muted)" }}>
          Password for all: {DEMO_PASSWORD}
        </span>
      </div>
      {DEMO_ACCOUNTS.map((account) => (
        <button
          key={account.key}
          type="button"
          onClick={() => onUse(account, DEMO_PASSWORD)}
          data-testid={`login-demo-account-${account.key}`}
          aria-label={`Use the ${account.label} demo account`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            minHeight: 44,
            padding: "8px 12px",
            border: "1px solid var(--line)",
            borderRadius: 8,
            background: "#fff",
            color: "var(--ink)",
            font: "inherit",
            textAlign: "left",
            cursor: "pointer",
          }}
        >
          <span style={{ width: 120, fontWeight: 600, fontSize: 14 }}>{account.label}</span>
          <span style={{ flex: 1, fontSize: 14, color: "var(--muted)" }}>{account.email}</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--primary)" }}>Use</span>
        </button>
      ))}
    </section>
  );
}
