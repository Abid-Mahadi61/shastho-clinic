"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { orderLab } from "@/app/actions/labs";
import { useActionForm } from "@/hooks/useActionForm";
import FormError from "./FormError";

export default function LabOrderForm({ visitId, tests }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(orderLab);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form onSubmit={onSubmit} noValidate className="stack" data-testid="labs-order-form">
      <FormError state={state} testId="labs-order-error" />
      <input type="hidden" name="visitId" value={visitId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field" style={{ flex: "1 1 240px" }}>
          <label htmlFor={`lab-test-${visitId}`}>Order a test</label>
          <select
            id={`lab-test-${visitId}`}
            name="testCode"
            className="in"
            defaultValue=""
            data-testid="labs-test-select"
          >
            <option value="">Choose from the lab catalogue…</option>
            {tests.map((t) => (
              <option key={t.code} value={t.code}>
                {t.name} ({t.unit})
              </option>
            ))}
          </select>
        </div>
        <button className="btn2" type="submit" disabled={pending} data-testid="labs-order-button">
          Order test
        </button>
      </div>
    </form>
  );
}
