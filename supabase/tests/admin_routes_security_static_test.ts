// Source-level regression checks for high-risk admin API authorization paths.
// Run from the repository root:
// deno test supabase/tests/admin_routes_security_static_test.ts

const routeSource = await Deno.readTextFile(
  new URL("../functions/anqah-api/routes_admin.ts", import.meta.url),
);

function actionBlock(marker: string): string {
  const start = routeSource.indexOf(marker);
  if (start < 0) throw new Error("Missing admin action: " + marker);
  const next = routeSource.indexOf("\n    if (action ===", start + marker.length);
  return routeSource.slice(start, next < 0 ? routeSource.length : next);
}

function contains(source: string, token: string, testName: string): void {
  if (!source.includes(token)) throw new Error(testName + ": missing guard " + token);
}

Deno.test("trial extension requires merchant approval authority and a store workspace", () => {
  const block = actionBlock('if (action === "extendTrial")');
  contains(block, "if (!canApproveMerchants)", "extendTrial");
  contains(block, 'ws.workspaceType !== "store"', "extendTrial");
  contains(block, "days < 1 || days > 365", "extendTrial");
});

Deno.test("delegated permissions require active store membership and active staff account", () => {
  const block = actionBlock('if (action === "grantPermission")');
  contains(block, 'mem.status !== "active"', "grantPermission");
  contains(block, 'mem.workspaceType !== "store"', "grantPermission");
  contains(block, 'mem.workspaceStatus !== "active"', "grantPermission");
  contains(block, "STAFF_ROLES.includes(mem.memberRole)", "grantPermission");
  contains(block, 'target.accountStatus !== "active"', "grantPermission");
  contains(block, "typeof b.allowed !== \"boolean\"", "grantPermission");
  contains(block, "!cat.delegable", "grantPermission");
  if (block.includes("!!b.allowed")) throw new Error("grantPermission must not coerce missing grant values");
});

Deno.test("staff creation requires an active store even for platform managers", () => {
  const block = actionBlock('if (action === "createUser" || action === "createStaff")');
  contains(block, 'targetWorkspace.workspaceType !== "store"', "createStaff");
  contains(block, 'targetWorkspace.status !== "active"', "createStaff");
  contains(block, 'hasPerm(perms, "team.manage", workspaceId)', "createStaff");
});

Deno.test("re-approving staff clears old overrides before reactivating membership", () => {
  const block = actionBlock('if (action === "reviewRequest")');
  const lookup = block.indexOf("const [previousMembership]");
  const clear = block.indexOf("await tx.delete(s.workspaceMemberPermissions)");
  const activate = block.indexOf("await tx.insert(s.workspaceMembers)");
  if (lookup < 0 || clear < lookup || activate < clear) {
    throw new Error("reviewRequest must clear stale overrides before staff membership reactivation");
  }
});
