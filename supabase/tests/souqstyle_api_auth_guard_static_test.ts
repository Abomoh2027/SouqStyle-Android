// Source-level regression checks for the KMSVN Edge API authentication boundary.
// Run from the repository root:
// deno test supabase/tests/souqstyle_api_auth_guard_static_test.ts

const apiSource = await Deno.readTextFile(
  new URL("../functions/souqstyle-api/index.ts", import.meta.url),
);

function blockBetween(startMarker: string, endMarker: string): string {
  const start = apiSource.indexOf(startMarker);
  if (start < 0) throw new Error("Missing source marker: " + startMarker);
  const end = apiSource.indexOf(endMarker, start + startMarker.length);
  if (end < 0) throw new Error("Missing end marker: " + endMarker);
  return apiSource.slice(start, end);
}

function contains(source: string, token: string, testName: string): void {
  if (!source.includes(token)) {
    throw new Error(testName + ": missing required guard " + token);
  }
}

Deno.test("currentUser rejects Anonymous Auth users before profile or RPC access", () => {
  const block = blockBetween(
    "async function currentUser",
    "async function userPayload",
  );
  contains(block, 'authFetch("/user", "GET", undefined, token)', "currentUser");
  contains(block, "authUser.is_anonymous === true", "currentUser");
  const guard = block.indexOf("authUser.is_anonymous === true");
  const profileRead = block.indexOf("const rows = await rest(");
  if (guard < 0 || profileRead < 0 || guard > profileRead) {
    throw new Error("Anonymous Auth guard must run before the profile lookup");
  }
});

Deno.test("application authorization uses database profile fields, not user metadata roles", () => {
  const block = blockBetween(
    "async function userPayload",
    "function sessionPayload",
  );
  contains(block, "ctx.profile.role", "userPayload");
  contains(block, "ctx.profile.is_developer", "userPayload");
  if (block.includes("ctx.auth.user_metadata?.role")
    || block.includes("ctx.auth.user_metadata?.is_developer")
    || block.includes("ctx.auth.user_metadata?.permissions")) {
    throw new Error("User-editable Auth metadata must not grant application roles or permissions");
  }
});

Deno.test("public health check remains available without an application session", () => {
  const block = blockBetween("async function route", "Deno.serve(route)");
  const health = block.indexOf('if (path === "/health" || path === "/api/health")');
  const authRoute = block.indexOf('if (path === "/api/auth")');
  if (health < 0 || authRoute < 0 || health > authRoute) {
    throw new Error("Public health route must remain before authenticated application routes");
  }
});

Deno.test("public checkout options expose active lookup values through GET only", () => {
  const block = blockBetween(
    "async function checkoutOptionsRoute",
    "async function storesRoute",
  );
  contains(block, 'if (req.method !== "GET")', "checkoutOptionsRoute");
  contains(block, "is_active=eq.true", "checkoutOptionsRoute");
  contains(block, "is_deleted=eq.false", "checkoutOptionsRoute");
  if (block.includes("req.json()") || block.includes('"POST"')) {
    throw new Error("checkout options must remain read-only");
  }
});

Deno.test("product catalog GET is public but product mutations require a verified user", () => {
  const block = blockBetween(
    "async function productManagementRoute",
    "async function teamRoute",
  );
  contains(block, 'if (req.method === "GET") return await productCatalog(req,url);', "productManagementRoute");
  const userGate = block.indexOf("const ctx = await currentUser(req)");
  const firstWrite = block.indexOf('if (req.method === "POST")');
  if (userGate < 0 || firstWrite < 0 || userGate > firstWrite) {
    throw new Error("Product writes must require currentUser before the mutation branch");
  }
  contains(block, 'if (!ctx) return fail("سجّل الدخول أولاً.",401);', "productManagementRoute");
});

Deno.test("public store catalog never selects the private store owner identifier", () => {
  const marker = 'rest("stores?select=';
  const start = apiSource.indexOf(marker);
  if (start < 0) throw new Error("Missing public stores lookup in product catalog");
  const selectClause = apiSource.slice(start + marker.length).split('"')[0].split("&")[0];
  contains(selectClause, "id", "public stores lookup");
  contains(selectClause, "name", "public stores lookup");
  contains(selectClause, "name_en", "public stores lookup");
  contains(selectClause, "slug", "public stores lookup");
  if (selectClause.split(",").includes("owner_id")) {
    throw new Error("Public catalog must not select stores.owner_id");
  }
});

Deno.test("main category filters include the live database category slugs", () => {
  const mapStart = apiSource.indexOf("const map: Record<string,string[]>");
  const mapEnd = apiSource.indexOf("return (map[main]", mapStart);
  if (mapStart < 0 || mapEnd < 0) throw new Error("Missing product catalog main-category map");
  const map = apiSource.slice(mapStart, mapEnd);
  for (const slug of ["men", "women", "kids", "abayas", "sport", "home_furnishing", "home_tools", "watches"]) {
    contains(map, slug, "main category map");
  }
});
