// Static regression check for the applied KMSVN post-trial commission migration.
// Run from the repository root with the matching --allow-read permission.

const migration = await Deno.readTextFile(
  new URL("../kmsvn-migrations/20270101125122_use_global_platform_commission_after_store_trial.sql", import.meta.url),
);

function has(token: string, label: string): void {
  if (!migration.includes(token)) throw new Error(label + ": missing " + token);
}

Deno.test("all store owner roles use the global platform commission setting", () => {
  has("a.key='platform_commission_pct'", "platform commission setting");
  has("v_rate := least(greatest(coalesce(v_rate,1.00),0),100)", "bounded global commission rate");
  if (migration.includes("s.commission_rate")) {
    throw new Error("Post-trial commission must not depend on the stale time-based store.commission_rate value.");
  }
});

Deno.test("the one-month free trial is calculated from the store trial end", () => {
  has("COALESCE(s.trial_ends_at,s.created_at + interval '1 month')", "store trial end with safe fallback");
  has("(SELECT created_at < v_trial_end FROM public.orders WHERE id=p_order)", "order-time trial eligibility");
  has("v_rate:=0;", "zero commission for trial orders");
});

Deno.test("the 1 percent commission excludes delivery and preserves marketer cap", () => {
  has("sum(oi.unit_price*oi.qty)", "product-line gross basis");
  has("greatest(0,v_comm-v_marketer_amount)", "platform share after marketer allocation");
  has("v_m_pct:=least(coalesce(v_m_pct,0),v_rate)", "marketer share capped at platform rate");
});
