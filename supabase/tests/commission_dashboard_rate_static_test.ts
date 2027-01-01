// Static regression check for the effective rate shown by the commission dashboard.
const migration = await Deno.readTextFile(
  new URL("../kmsvn-migrations/20270101125328_align_commission_dashboard_rate_with_trial_end.sql", import.meta.url),
);
Deno.test("commission dashboard reports zero during trial and the global fee after trial", () => {
  for (const token of [
    "COALESCE(s.trial_ends_at,s.created_at + interval '1 month') > now() THEN 0",
    "a.key='platform_commission_pct'",
    "ELSE COALESCE((",
    "commission_rate numeric",
  ]) {
    if (!migration.includes(token)) throw new Error("Commission dashboard migration missing: " + token);
  }
});
