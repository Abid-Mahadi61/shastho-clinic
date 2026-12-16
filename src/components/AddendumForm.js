"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { addAddendum } from "@/app/actions/notes";
import { useActionForm } from "@/hooks/useActionForm";
import Field from "./Field";
import FormError from "./FormError";

export default function AddendumForm({ noteId }) {
  const router = useRouter();
  const ref = useRef(null);
  const [state, onSubmit, pending] = useActionForm(addAddendum);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  return (
    <form ref={ref} onSubmit={onSubmit} noValidate className="stack" data-testid="notes-addendum-form">
      <FormError state={state} testId="notes-addendum-error" />
      <input type="hidden" name="noteId" value={noteId} />
      <Field
        label="Add an addendum"
        name="text"
        as="textarea"
        id={`addendum-${noteId}`}
        testId="notes-addendum-input"
        error={state?.error?.fields?.text}
      />
      <div className="row">
        <button className="btn2" type="submit" disabled={pending} data-testid="notes-addendum-button">
          Add addendum
        </button>
      </div>
    </form>
  );
}
