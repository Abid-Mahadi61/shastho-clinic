// Creates one user per permission set directly in the database (fast), one shared
// clinical scene they can all reach, and a saved signed-in session per user.
import { test as setup } from "@playwright/test";
import { LoginPage } from "../../pages/LoginPage.js";
import { permissionSets } from "../../utils/accessMap.js";
import { createUserWithPermissions, makeClinicalScene } from "../../utils/factory.js";
import { storagePath, writeRbacState } from "../../utils/session.js";

setup("create permission-set users and save their sessions", async ({ browser }) => {
  setup.setTimeout(120_000);
  const scene = await makeClinicalScene({ departmentId: "dep_med" });
  const users = {};
  for (const set of permissionSets) {
    const own = set.scope === "OWN";
    const user = await createUserWithPermissions({
      permissions: set.permissions,
      scope: set.scope,
      template: set.id,
      name: `RBAC ${set.label}`,
      departmentId: own ? null : "dep_med",
      patientId: own ? scene.patient.id : null,
      careTeamFor: own ? [] : [scene.patient.id],
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    await new LoginPage(page).signIn(user.email);
    await context.storageState({ path: storagePath(set.id) });
    await context.close();
    users[set.id] = { id: user.id, email: user.email };
  }
  writeRbacState({
    createdAt: new Date().toISOString(),
    values: {
      patientId: scene.patient.id,
      visitId: scene.visit.id,
      bookedVisitId: scene.bookedVisit.id,
      otherUserId: "usr_doctor3",
    },
    scene,
    users,
  });
});
