// Server actions return { ok: true, data } or { ok: false, error: { code, message, fields } }.
export function ok(data = null) {
  return { ok: true, data };
}

export function fail(code, message, fields = {}) {
  return { ok: false, error: { code, message, fields } };
}

export function fromZodError(zodError, message = "Please fix the highlighted fields.") {
  const fields = {};
  for (const issue of zodError.issues) {
    const key = issue.path.join(".") || "_";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fail("VALIDATION", message, fields);
}
