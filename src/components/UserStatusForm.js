"use client";

import { useActionState } from "react";
import { setUserActive } from "@/app/actions/users";
import FormError from "./FormError";
import Notice from "./Notice";

export default function UserStatusForm({ userId, isActive }) {
  const [state, action, pending] = useActionState(setUserActive, null);
  return (
    <form action={action} className="stack" data-testid="users-status-form">
      <input type="hidden" name="id" value={userId} />
      <input type="hidden" name="active" value={isActive ? "0" : "1"} />
      <FormError state={state} testId="users-status-error" />
      {state?.ok && (
        <Notice tone="ok" testId="users-status-saved">
          {state.data.message}
        </Notice>
      )}
      <div className="row">
        <span data-testid="users-status-current">
          Status: <strong>{isActive ? "Active" : "Deactivated"}</strong>
        </span>
        <button
          className={isActive ? "btn btn-danger btn-sm" : "btn btn-sm"}
          type="submit"
          disabled={pending}
          data-testid={isActive ? "users-deactivate-button" : "users-reactivate-button"}
        >
          {isActive ? "Deactivate" : "Reactivate"}
        </button>
      </div>
    </form>
  );
}
