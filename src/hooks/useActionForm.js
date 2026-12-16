"use client";

import { startTransition, useActionState } from "react";

/**
 * useActionState for forms that must keep what the person typed when the server says no.
 * (React resets a form after an action passed to `action`; submitting by hand doesn't.)
 * The clicked submit button's name and value are included, so "Save anyway" buttons work.
 */
export function useActionForm(serverAction) {
  const [state, dispatch, pending] = useActionState(serverAction, null);
  function onSubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget, event.nativeEvent.submitter ?? undefined);
    startTransition(() => dispatch(formData));
  }
  return [state, onSubmit, pending];
}
