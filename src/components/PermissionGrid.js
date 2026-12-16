"use client";

import { CRUD_ACTIONS, MODULES, SPECIAL_PERMISSIONS } from "@/lib/permissions";
import { DELETE_LABELS, MODULE_LABELS, SPECIAL_LABELS } from "@/lib/permissionLabels";

const ACTION_LABELS = { read: "Read", create: "Create", edit: "Edit", delete: "Delete" };

/**
 * One row per module with Read, Create, Edit and Delete. Ticking Create, Edit or Delete also
 * ticks Read; unticking Read clears the row. The server normalises the same way.
 */
export default function PermissionGrid({ value, onChange, disabled }) {
  const has = (p) => value.has(p);

  function toggle(module, action, checked) {
    const next = new Set(value);
    const name = `${module}.${action}`;
    if (action === "read" && !checked) {
      CRUD_ACTIONS.forEach((a) => next.delete(`${module}.${a}`));
    } else if (checked) {
      next.add(name);
      next.add(`${module}.read`);
    } else {
      next.delete(name);
    }
    onChange(next);
  }

  function toggleSpecial(name, checked) {
    const next = new Set(value);
    if (checked) next.add(name);
    else next.delete(name);
    onChange(next);
  }

  return (
    <div className="stack">
      <div style={{ overflowX: "auto" }}>
        <table className="t" data-testid="users-grid">
          <thead>
            <tr>
              <th scope="col">Module</th>
              {CRUD_ACTIONS.map((a) => (
                <th scope="col" key={a}>
                  {ACTION_LABELS[a]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m} data-testid={`users-grid-row-${m}`}>
                <th scope="row" style={{ textAlign: "left", fontWeight: 600 }}>
                  {MODULE_LABELS[m]}
                </th>
                {CRUD_ACTIONS.map((a) => {
                  const name = `${m}.${a}`;
                  const label = a === "delete" && DELETE_LABELS[m] ? DELETE_LABELS[m] : ACTION_LABELS[a];
                  return (
                    <td key={a}>
                      <label className="row" style={{ gap: 6, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          name="perm"
                          value={name}
                          checked={has(name)}
                          disabled={disabled}
                          onChange={(e) => toggle(m, a, e.target.checked)}
                          data-testid={`users-grid-${m}-${a}`}
                          aria-label={`${MODULE_LABELS[m]}: ${label}`}
                        />
                        {a === "delete" && DELETE_LABELS[m] ? <span className="muted">{label}</span> : null}
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <legend className="lbl" style={{ marginBottom: 8 }}>
          Special actions
        </legend>
        <div className="grid-form" style={{ gap: 8 }}>
          {SPECIAL_PERMISSIONS.map((p) => (
            <label key={p} className="row" style={{ gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                name="perm"
                value={p}
                checked={has(p)}
                disabled={disabled}
                onChange={(e) => toggleSpecial(p, e.target.checked)}
                data-testid={`users-special-${p.replace(".", "-")}`}
              />
              {SPECIAL_LABELS[p]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
