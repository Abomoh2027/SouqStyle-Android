-- Retire the legacy order-insert writer for platform_commissions.
-- The current fee lifecycle is recorded once in platform_fees when an order is delivered.
-- Keep historical rows, the table, the trigger helper and cancellation cleanup unchanged.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

drop trigger if exists orders_record_platform_commission on public.orders;

comment on function private.record_platform_commission_on_order() is
  'Legacy platform_commissions writer retired 2026-12-16. Current platform fee accrual is handled by public.anaqa_record_platform_fee and public.platform_fees. Retained for controlled rollback and historical compatibility.';

commit;
