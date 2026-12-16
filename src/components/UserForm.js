"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionForm } from "@/hooks/useActionForm";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createUser, getUserAccess, updateUser } from "@/app/actions/users";
import { TEMPLATES, templatePermissions } from "@/lib/templates";
import { SCOPE_LABELS } from "@/lib/permissionLabels";
import Field from "./Field";
import FormError from "./FormError";
import Notice from "./Notice";
import PermissionGrid from "./PermissionGrid";

/** New user and edit user share this form. Templates and "copy from" only pre-fill ticks. */
export default function UserForm({ mode, initial, departments, copySources }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(mode === "new" ? createUser : updateUser);
  const [template, setTemplate] = useState(initial.template);
  const [scope, setScope] = useState(initial.scope);
  const [perms, setPerms] = useState(() => new Set(initial.permissions));
  const [copyNote, setCopyNote] = useState("");
  const [copying, startCopy] = useTransition();
  const fields = state?.error?.fields ?? {};
  const isPatient = template === "patient" || scope === "OWN";

  useEffect(() => {
    if (mode === "new" && state?.ok) router.push(`/users/${state.data.id}?created=1`);
  }, [mode, state, router]);

  function applyTemplate(key) {
    setTemplate(key);
    setPerms(new Set(templatePermissions(key)));
    setScope(TEMPLATES[key].scope);
    setCopyNote("");
  }

  function copyFrom(userId) {
    if (!userId) return;
    startCopy(async () => {
      const result = await getUserAccess(userId);
      if (!result.ok) return setCopyNote(result.error.message);
      setPerms(new Set(result.data.permissions));
      setScope(result.data.scope);
      setTemplate(result.data.template);
      setCopyNote(`Copied ${result.data.permissions.length} permissions. Review them before saving.`);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="stack" style={{ gap: 20 }} data-testid="users-form">
      <FormError state={state} testId="users-form-error" />
      {state?.ok && mode === "edit" && (
        <Notice tone="ok" testId="users-form-saved">
          {state.data.message}
        </Notice>
      )}
      {mode === "edit" && <input type="hidden" name="id" value={initial.id} />}
      <section className="card stack">
        <span className="lbl">Account</span>
        <div className="grid-form">
          <Field label="Name" name="name" defaultValue={initial.name} testId="users-name-input" error={fields.name} />
          <Field
            label="Email"
            name="email"
            type="email"
            defaultValue={initial.email}
            testId="users-email-input"
            error={fields.email}
          />
          <Field
            label="Department"
            name="departmentId"
            as="select"
            defaultValue={initial.departmentId ?? ""}
            testId="users-department-select"
            error={fields.departmentId}
          >
            <option value="">No department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Field>
          {mode === "new" && (
            <Field
              label="Temporary password"
              name="tempPassword"
              type="text"
              autoComplete="off"
              hint="They must change it at first sign-in."
              testId="users-temp-password-input"
              error={fields.tempPassword}
            />
          )}
        </div>
      </section>

      <section className="card stack">
        <span className="lbl">Access</span>
        <div className="grid-form">
          <Field
            label="Template"
            name="template"
            as="select"
            value={template}
            onChange={(e) => applyTemplate(e.target.value)}
            hint="Pre-fills the ticks below. You can change any of them."
            testId="users-template-select"
            error={fields.template}
          >
            {Object.entries(TEMPLATES).map(([key, t]) => (
              <option key={key} value={key}>
                {t.label}
              </option>
            ))}
          </Field>
          <Field
            label="Data scope"
            name="scope"
            as="select"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            testId="users-scope-select"
            error={fields.scope}
          >
            {Object.entries(SCOPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Field>
          {copySources && (
            <Field
              label="Copy permissions from"
              name="copyFrom"
              as="select"
              defaultValue=""
              onChange={(e) => copyFrom(e.target.value)}
              disabled={copying}
              testId="users-copy-select"
            >
              <option value="">Don&apos;t copy</option>
              {copySources.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </Field>
          )}
          {isPatient && (
            <Field
              label="Patient record (MRN)"
              name="patientMrn"
              defaultValue={initial.patientMrn ?? ""}
              placeholder="SC-000123"
              hint="A Patient login only ever sees this one record."
              testId="users-patient-mrn-input"
              error={fields.patientMrn}
            />
          )}
        </div>
        {copyNote && (
          <Notice tone="info" testId="users-copy-note">
            {copyNote}
          </Notice>
        )}
        {fields.permissions && (
          <Notice tone="danger" testId="users-permissions-error">
            {fields.permissions}
          </Notice>
        )}
        <PermissionGrid value={perms} onChange={setPerms} />
      </section>
      <div className="row">
        <button className="btn" type="submit" disabled={pending} data-testid="users-save-button">
          {pending ? "Saving…" : mode === "new" ? "Create user" : "Save changes"}
        </button>
        <Link className="btn2" href="/users" data-testid="users-cancel-link">
          Cancel
        </Link>
      </div>
    </form>
  );
}
