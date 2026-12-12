import "server-only";
import { forbidden, redirect } from "next/navigation";
import { can, permissionName } from "./permissions.js";
import { getCurrentUser } from "./session.js";
import { writeAudit } from "./audit.js";

/** For pages: the signed-in user, or a redirect to the login page. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * For pages: the signed-in user if can(user, module, action), otherwise the shared
 * Access denied page with HTTP 403. The denied attempt is audited.
 */
export async function requirePermission(module, action) {
  const user = await requireUser();
  if (!can(user, module, action)) {
    await writeAudit({
      user,
      action: "access.denied",
      module,
      outcome: "denied",
      detail: { needed: permissionName(module, action) ?? `${module}.${action}` },
    });
    forbidden();
  }
  return user;
}
