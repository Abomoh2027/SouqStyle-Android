-- Live Supabase security/objects snapshot: cceszlvajepbwfqfzphj (2026-12-16).
-- Apply only after public tables and SQL routines are created and dependencies verified.
-- Do NOT apply this snapshot to the populated production database.

ALTER TABLE "public"."account_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."account_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."addresses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."app_crash_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."app_login_attempts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."app_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."audit_log" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."cart_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."coupon_redemptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."coupons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."favorites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."inventory_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."marketing_campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."offers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_branch_allocations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_commissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_return_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."order_returns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."payment_proofs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."permission_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_commissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_fee_adjustments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_fees" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_permission_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."platform_policy" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."product_media" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."product_variants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."shipping_zones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."stock_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_branch_inventory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_settlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."subscription_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."support_tickets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_member_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspaces" ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE VIEW "public"."products_priced" WITH (security_invoker=true) AS
 SELECT p.id,
    p.category_id,
    p.slug,
    p.name_ar,
    p.description_ar,
    p.price_yer,
    p.compare_at_price_yer,
    p.images,
    p.stock_quantity,
    p.average_rating,
    p.review_count,
    p.is_featured,
    p.is_published,
    p.created_at,
    p.updated_at,
    p.store_id,
    p.brand,
    p.gender,
    p.condition,
    p.material,
    p.sales_count,
    p.colors,
    p.sizes,
    p.name_en,
    p.description_en,
    od.discount_percent,
        CASE
            WHEN od.discount_percent IS NULL THEN p.price_yer
            ELSE round(p.price_yer::numeric * (100::numeric - od.discount_percent) / 100.0)::bigint
        END AS final_price_yer
   FROM products p
     LEFT JOIN LATERAL ( SELECT max(o.discount_percent) AS discount_percent
           FROM offers o
          WHERE o.product_id = p.id AND o.is_active AND o.starts_at <= now() AND (o.ends_at IS NULL OR o.ends_at > now())) od ON true;;

CREATE OR REPLACE VIEW "public"."vw_categories_with_counts" WITH (security_invoker=true) AS
 SELECT id,
    parent_id,
    name,
    slug,
    depth,
    is_active,
    ( SELECT count(*) AS count
           FROM categories ch
          WHERE ch.parent_id = c.id AND ch.deleted_at IS NULL) AS children_count
   FROM categories c
  WHERE deleted_at IS NULL;;

CREATE POLICY "account_requests_insert_self" ON "public"."account_requests" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (status = 'pending'::text) AND (reviewed_by IS NULL) AND (reviewed_at IS NULL) AND (((requested_role = 'merchant'::text) AND (workspace_id IS NULL)) OR ((requested_role = ANY (ARRAY['sales_manager'::text, 'sales_employee'::text, 'marketing_manager'::text, 'marketing_employee'::text])) AND (workspace_id IS NOT NULL) AND private.is_active_public_store(workspace_id)))));
CREATE POLICY "account_requests_read_owner_or_reviewer" ON "public"."account_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR ((workspace_id IS NOT NULL) AND private.has_workspace_permission(workspace_id, 'team.manage'::text))));
CREATE POLICY "account_subscriptions_read_own" ON "public"."account_subscriptions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "addresses belong to owner" ON "public"."addresses" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner creates addresses" ON "public"."addresses" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner deletes addresses" ON "public"."addresses" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner updates addresses" ON "public"."addresses" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "app_sessions_deny_client_api" ON "public"."app_sessions" AS RESTRICTIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);
CREATE POLICY "audit_log_read_admin" ON "public"."audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (private.is_platform_admin());
CREATE POLICY "cart belongs to owner" ON "public"."cart_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner adds to cart" ON "public"."cart_items" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner removes cart" ON "public"."cart_items" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner updates cart" ON "public"."cart_items" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "published categories are readable" ON "public"."categories" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (is_active);
CREATE POLICY "coupon_redemptions_read" ON "public"."coupon_redemptions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.view'::text)));
CREATE POLICY "coupons_staff_insert" ON "public"."coupons" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((created_by = ( SELECT auth.uid() AS uid)) AND (private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text))));
CREATE POLICY "coupons_staff_read" ON "public"."coupons" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.view'::text)));
CREATE POLICY "coupons_staff_update" ON "public"."coupons" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text))) WITH CHECK ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text)));
CREATE POLICY "favorites belong to owner" ON "public"."favorites" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner adds favorites" ON "public"."favorites" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "owner removes favorites" ON "public"."favorites" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "inventory_read_staff" ON "public"."inventory_movements" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'inventory.view'::text)));
CREATE POLICY "campaigns_staff_insert" ON "public"."marketing_campaigns" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((created_by = ( SELECT auth.uid() AS uid)) AND private.has_workspace_permission(workspace_id, 'offers.manage'::text)));
CREATE POLICY "campaigns_staff_read" ON "public"."marketing_campaigns" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR ((created_by = ( SELECT auth.uid() AS uid)) AND private.has_workspace_permission(workspace_id, 'offers.view'::text)) OR private.has_workspace_permission(workspace_id, 'offers.view'::text)));
CREATE POLICY "campaigns_staff_update" ON "public"."marketing_campaigns" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text))) WITH CHECK ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text)));
CREATE POLICY "notifications_delete_own" ON "public"."notifications" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "notifications_select_own" ON "public"."notifications" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "notifications_update_own" ON "public"."notifications" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = user_id)) WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "offers_public_read" ON "public"."offers" AS PERMISSIVE FOR SELECT TO "anon" USING ((is_active AND (starts_at <= now()) AND ((ends_at IS NULL) OR (ends_at > now())) AND (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = offers.product_id) AND p.is_published)))));
CREATE POLICY "offers_staff_delete" ON "public"."offers" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text)));
CREATE POLICY "offers_staff_insert" ON "public"."offers" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((created_by = ( SELECT auth.uid() AS uid)) AND private.has_workspace_permission(workspace_id, 'offers.manage'::text) AND (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = offers.product_id) AND (p.store_id = offers.workspace_id))))));
CREATE POLICY "offers_staff_read" ON "public"."offers" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR (is_active AND (starts_at <= now()) AND ((ends_at IS NULL) OR (ends_at > now())) AND (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = offers.product_id) AND p.is_published)))) OR private.has_workspace_permission(workspace_id, 'offers.view'::text)));
CREATE POLICY "offers_staff_update" ON "public"."offers" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text))) WITH CHECK ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'offers.manage'::text)));
CREATE POLICY "order_branch_allocations_read_staff" ON "public"."order_branch_allocations" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.view'::text)));
CREATE POLICY "commissions_read_owner_or_manager" ON "public"."order_commissions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR (marketer_id = ( SELECT auth.uid() AS uid)) OR private.has_workspace_permission(workspace_id, 'reports.view'::text)));
CREATE POLICY "order_events_read" ON "public"."order_events" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_events.order_id) AND ((o.user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR ((o.store_id IS NOT NULL) AND private.has_workspace_permission(o.store_id, 'orders.view'::text)))))));
CREATE POLICY "order_items_owner_or_store_read" ON "public"."order_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR ((o.store_id IS NOT NULL) AND private.has_workspace_permission(o.store_id, 'orders.view'::text)))))));
CREATE POLICY "order_payments_read" ON "public"."order_payments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.view'::text) OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_payments.order_id) AND (o.user_id = ( SELECT auth.uid() AS uid)))))));
CREATE POLICY "order_return_items_read_customer_or_staff" ON "public"."order_return_items" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM order_returns r
  WHERE ((r.id = order_return_items.return_id) AND ((r.user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR private.has_workspace_permission(r.store_id, 'orders.view'::text))))));
CREATE POLICY "order_returns_read_customer_or_staff" ON "public"."order_returns" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR private.has_workspace_permission(store_id, 'orders.view'::text)));
CREATE POLICY "orders_owner_or_store_read" ON "public"."orders" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((( SELECT auth.uid() AS uid) = user_id) OR private.is_platform_admin() OR ((store_id IS NOT NULL) AND private.has_workspace_permission(store_id, 'orders.view'::text))));
CREATE POLICY "guest_readonly_delete" ON "public"."payment_proofs" AS RESTRICTIVE FOR DELETE TO "authenticated" USING ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "guest_readonly_insert" ON "public"."payment_proofs" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "guest_readonly_update" ON "public"."payment_proofs" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE)) WITH CHECK ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "payment_proofs_own_insert" ON "public"."payment_proofs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "payment_proofs_read_scoped" ON "public"."payment_proofs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR private.has_workspace_permission(store_id, 'orders.view'::text)));
CREATE POLICY "permission_catalog_read" ON "public"."permission_catalog" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_active);
CREATE POLICY "platform_commissions_deny_client_api" ON "public"."platform_commissions" AS RESTRICTIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);
CREATE POLICY "platform_fee_adjustments_read" ON "public"."platform_fee_adjustments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'reports.view'::text)));
CREATE POLICY "anaqa_platform_fees_read" ON "public"."platform_fees" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'reports.view'::text)));
CREATE POLICY "anaqa_platform_policy_read" ON "public"."platform_policy" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "guest_readonly_delete" ON "public"."product_media" AS RESTRICTIVE FOR DELETE TO "authenticated" USING ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "guest_readonly_insert" ON "public"."product_media" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "guest_readonly_update" ON "public"."product_media" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE)) WITH CHECK ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "product_media_read_published_or_staff" ON "public"."product_media" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_media.product_id) AND ((p.is_published AND private.is_active_public_store(p.store_id)) OR ((( SELECT auth.uid() AS uid) IS NOT NULL) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.view'::text))))))));
CREATE POLICY "product_media_staff_delete" ON "public"."product_media" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_media.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text))))));
CREATE POLICY "product_media_staff_insert" ON "public"."product_media" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_media.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text))))));
CREATE POLICY "product_media_staff_update" ON "public"."product_media" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_media.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_media.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text))))));
CREATE POLICY "variants_authenticated_read" ON "public"."product_variants" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((is_active AND (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND ((p.is_published AND private.is_active_public_store(p.store_id)) OR private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.view'::text)))))));
CREATE POLICY "variants_public_read" ON "public"."product_variants" AS PERMISSIVE FOR SELECT TO "anon" USING ((is_active AND (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND p.is_published AND private.is_active_public_store(p.store_id))))));
CREATE POLICY "variants_staff_insert" ON "public"."product_variants" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text))))));
CREATE POLICY "variants_staff_update" ON "public"."product_variants" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND (private.is_platform_admin() OR private.has_workspace_permission(p.store_id, 'products.manage'::text))))));
CREATE POLICY "products_authenticated_read" ON "public"."products" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((is_published AND private.is_active_public_store(store_id)) OR private.is_platform_admin() OR private.has_workspace_permission(store_id, 'products.view'::text)));
CREATE POLICY "products_public_read" ON "public"."products" AS PERMISSIVE FOR SELECT TO "anon" USING ((is_published AND private.is_active_public_store(store_id)));
CREATE POLICY "products_store_insert" ON "public"."products" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((private.is_platform_admin() OR ((store_id IS NOT NULL) AND private.has_workspace_permission(store_id, 'products.manage'::text))));
CREATE POLICY "products_store_update" ON "public"."products" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((private.is_platform_admin() OR ((store_id IS NOT NULL) AND private.has_workspace_permission(store_id, 'products.manage'::text)))) WITH CHECK ((private.is_platform_admin() OR ((store_id IS NOT NULL) AND private.has_workspace_permission(store_id, 'products.manage'::text))));
CREATE POLICY "profiles can be created by owner" ON "public"."profiles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((( SELECT auth.uid() AS uid) = id));
CREATE POLICY "profiles can be updated by owner" ON "public"."profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((( SELECT auth.uid() AS uid) = id)) WITH CHECK ((( SELECT auth.uid() AS uid) = id));
CREATE POLICY "profiles_self_or_admin_read" ON "public"."profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin()));
CREATE POLICY "reviews_admin_update" ON "public"."reviews" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (private.is_platform_admin()) WITH CHECK (private.is_platform_admin());
CREATE POLICY "reviews_authenticated_read" ON "public"."reviews" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((is_published OR private.is_platform_admin()));
CREATE POLICY "reviews_public_read" ON "public"."reviews" AS PERMISSIVE FOR SELECT TO "anon" USING (is_published);
CREATE POLICY "verified buyers can review" ON "public"."reviews" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (((( SELECT auth.uid() AS uid) = user_id) AND (is_published = false) AND (EXISTS ( SELECT 1
   FROM (orders o
     JOIN order_items oi ON ((oi.order_id = o.id)))
  WHERE ((o.id = reviews.order_id) AND (o.user_id = ( SELECT auth.uid() AS uid)) AND (o.status = 'delivered'::text) AND (oi.product_id = reviews.product_id))))));
CREATE POLICY "shipping_zones_delete" ON "public"."shipping_zones" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.manage'::text)));
CREATE POLICY "shipping_zones_insert" ON "public"."shipping_zones" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.manage'::text)));
CREATE POLICY "shipping_zones_read" ON "public"."shipping_zones" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((is_active OR private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.manage'::text)));
CREATE POLICY "shipping_zones_update" ON "public"."shipping_zones" AS PERMISSIVE FOR UPDATE TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.manage'::text))) WITH CHECK ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'orders.manage'::text)));
CREATE POLICY "guest_readonly_delete" ON "public"."stock_alerts" AS RESTRICTIVE FOR DELETE TO "authenticated" USING ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "guest_readonly_insert" ON "public"."stock_alerts" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "guest_readonly_update" ON "public"."stock_alerts" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE)) WITH CHECK ((COALESCE(((( SELECT auth.jwt() AS jwt) ->> 'is_anonymous'::text))::boolean, false) IS FALSE));
CREATE POLICY "stock_alerts_own_delete" ON "public"."stock_alerts" AS PERMISSIVE FOR DELETE TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "stock_alerts_own_insert" ON "public"."stock_alerts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "stock_alerts_own_read" ON "public"."stock_alerts" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((user_id = ( SELECT auth.uid() AS uid)));
CREATE POLICY "store_branch_inventory_read_staff" ON "public"."store_branch_inventory" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'inventory.view'::text)));
CREATE POLICY "store_branches_read_staff" ON "public"."store_branches" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'inventory.view'::text) OR private.has_workspace_permission(workspace_id, 'orders.view'::text) OR private.has_workspace_permission(workspace_id, 'orders.manage'::text)));
CREATE POLICY "store_settings_authenticated_read" ON "public"."store_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((key = ANY (ARRAY['currencies'::text, 'payment_methods'::text, 'store_contact'::text])) OR private.is_platform_admin()));
CREATE POLICY "store_settings_public_read_whitelist" ON "public"."store_settings" AS PERMISSIVE FOR SELECT TO "anon" USING ((key = ANY (ARRAY['currencies'::text, 'payment_methods'::text, 'store_contact'::text])));
CREATE POLICY "store_settlements_read" ON "public"."store_settlements" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR private.has_workspace_permission(workspace_id, 'reports.view'::text)));
CREATE POLICY "subscription_plans_read" ON "public"."subscription_plans" AS PERMISSIVE FOR SELECT TO PUBLIC USING (is_active);
CREATE POLICY "owner creates support tickets" ON "public"."support_tickets" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
CREATE POLICY "support_tickets_admin_update" ON "public"."support_tickets" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (private.is_platform_admin()) WITH CHECK (private.is_platform_admin());
CREATE POLICY "support_tickets_owner_or_admin_read" ON "public"."support_tickets" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((( SELECT auth.uid() AS uid) = user_id) OR private.is_platform_admin()));
CREATE POLICY "workspace_member_permissions_read_member_or_manager" ON "public"."workspace_member_permissions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR (EXISTS ( SELECT 1
   FROM workspace_members m
  WHERE ((m.id = workspace_member_permissions.membership_id) AND ((m.user_id = ( SELECT auth.uid() AS uid)) OR private.has_workspace_permission(m.workspace_id, 'team.manage'::text)))))));
CREATE POLICY "workspace_members_read_self_or_manager" ON "public"."workspace_members" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((private.is_platform_admin() OR (user_id = ( SELECT auth.uid() AS uid)) OR private.has_workspace_permission(workspace_id, 'team.manage'::text)));
CREATE POLICY "workspace_role_permissions_read" ON "public"."workspace_role_permissions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);
CREATE POLICY "workspaces_read_member_or_admin" ON "public"."workspaces" AS PERMISSIVE FOR SELECT TO "authenticated" USING (((owner_user_id = ( SELECT auth.uid() AS uid)) OR private.is_platform_admin() OR (EXISTS ( SELECT 1
   FROM workspace_members m
  WHERE ((m.workspace_id = workspaces.id) AND (m.user_id = ( SELECT auth.uid() AS uid)) AND (m.status = 'active'::text))))));

CREATE TRIGGER account_subscriptions_single_live BEFORE INSERT OR UPDATE ON account_subscriptions FOR EACH ROW EXECUTE FUNCTION guard_single_live_subscription();
CREATE TRIGGER addresses_row_limit BEFORE INSERT ON addresses FOR EACH ROW EXECUTE FUNCTION private.enforce_row_limit('user_id', '20');
CREATE TRIGGER addresses_single_default BEFORE INSERT OR UPDATE OF is_default ON addresses FOR EACH ROW EXECUTE FUNCTION private.single_default_address();
CREATE TRIGGER cart_items_row_limit BEFORE INSERT ON cart_items FOR EACH ROW EXECUTE FUNCTION private.enforce_row_limit('user_id', '60');
CREATE TRIGGER cart_requires_variant BEFORE INSERT OR UPDATE OF product_id, variant_id ON cart_items FOR EACH ROW EXECUTE FUNCTION private.require_variant_for_cart();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON cart_items FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER change_audit_categories AFTER DELETE OR UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER trg_categories_before_write BEFORE INSERT OR UPDATE OF parent_id ON categories FOR EACH ROW EXECUTE FUNCTION fn_categories_before_write();
CREATE TRIGGER trg_categories_recompute_descendants AFTER UPDATE OF parent_id ON categories FOR EACH ROW EXECUTE FUNCTION fn_categories_recompute_descendants();
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER favorites_row_limit BEFORE INSERT ON favorites FOR EACH ROW EXECUTE FUNCTION private.enforce_row_limit('user_id', '500');
CREATE TRIGGER apply_inventory_movement_to_branch AFTER INSERT ON inventory_movements FOR EACH ROW EXECUTE FUNCTION private.apply_inventory_movement_to_branch();
CREATE TRIGGER prepare_inventory_movement_branch BEFORE INSERT ON inventory_movements FOR EACH ROW EXECUTE FUNCTION private.prepare_inventory_movement_branch();
CREATE TRIGGER capture_order_branch_allocation AFTER INSERT ON order_items FOR EACH ROW EXECUTE FUNCTION private.capture_order_branch_allocation();
CREATE TRIGGER anaqa_fee_reversal_trigger AFTER UPDATE OF status ON order_returns FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status AND new.status = 'approved'::text) EXECUTE FUNCTION private.record_fee_reversal();
CREATE TRIGGER order_returns_notify AFTER INSERT OR UPDATE OF status, refund_status ON order_returns FOR EACH ROW EXECUTE FUNCTION private.notify_return_events();
CREATE TRIGGER order_returns_reduce_sales AFTER UPDATE OF status ON order_returns FOR EACH ROW EXECUTE FUNCTION private.reduce_sales_on_return();
CREATE TRIGGER anaqa_platform_fee_trigger AFTER INSERT OR UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION anaqa_record_platform_fee();
CREATE TRIGGER change_audit_orders AFTER DELETE OR UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER guard_order_branch_changes BEFORE UPDATE OF fulfillment_branch_id, status ON orders FOR EACH ROW EXECUTE FUNCTION private.guard_order_branch_changes();
CREATE TRIGGER orders_bump_sales AFTER UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION private.bump_sales_on_delivery();
CREATE TRIGGER orders_log_status AFTER INSERT OR UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION private.log_order_status();
CREATE TRIGGER orders_notify_status AFTER INSERT OR UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION private.notify_order_status();
CREATE TRIGGER orders_notify_store AFTER INSERT ON orders FOR EACH ROW EXECUTE FUNCTION private.notify_store_new_order();
CREATE TRIGGER orders_record_platform_commission AFTER INSERT ON orders FOR EACH ROW EXECUTE FUNCTION private.record_platform_commission_on_order();
CREATE TRIGGER orders_release_coupon AFTER UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION private.release_coupon_on_cancel();
CREATE TRIGGER orders_restock_on_cancel AFTER UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION private.restock_on_cancel();
CREATE TRIGGER orders_void_commission_on_cancel AFTER UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION private.void_commission_on_cancel();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER payment_proof_fill BEFORE INSERT ON payment_proofs FOR EACH ROW EXECUTE FUNCTION private.payment_proof_fill();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON platform_policy FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER seed_branch_inventory_for_variant AFTER INSERT ON product_variants FOR EACH ROW EXECUTE FUNCTION private.seed_branch_inventory_for_variant();
CREATE TRIGGER stock_alert_on_variant AFTER UPDATE OF stock_quantity ON product_variants FOR EACH ROW EXECUTE FUNCTION private.stock_alert_on_variant();
CREATE TRIGGER variants_refresh_options AFTER INSERT OR DELETE OR UPDATE OF size_label, color_label, is_active ON product_variants FOR EACH ROW EXECUTE FUNCTION private.variants_refresh_options();
CREATE TRIGGER variants_sync_product_stock AFTER INSERT OR DELETE OR UPDATE OF stock_quantity, is_active ON product_variants FOR EACH ROW EXECUTE FUNCTION private.sync_product_stock_from_variants();
CREATE TRIGGER change_audit_products AFTER DELETE OR UPDATE ON products FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER products_low_stock_notify AFTER UPDATE OF stock_quantity ON products FOR EACH ROW WHEN (old.stock_quantity > 5 AND new.stock_quantity <= 5 AND new.is_published) EXECUTE FUNCTION private.notify_low_stock();
CREATE TRIGGER products_price_drop_notify AFTER UPDATE OF price_yer ON products FOR EACH ROW WHEN (new.is_published AND new.price_yer::numeric < (old.price_yer::numeric * 0.95)) EXECUTE FUNCTION private.notify_price_drop();
CREATE TRIGGER seed_branch_inventory_for_product AFTER INSERT ON products FOR EACH ROW EXECUTE FUNCTION private.seed_branch_inventory_for_product();
CREATE TRIGGER stock_alert_on_product AFTER UPDATE OF stock_quantity ON products FOR EACH ROW EXECUTE FUNCTION private.stock_alert_on_product();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER change_audit_profiles AFTER DELETE OR UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER trg_protect_profile_role BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION protect_profile_role();
CREATE TRIGGER reviews_refresh_rating AFTER INSERT OR DELETE OR UPDATE OF is_published, rating, product_id ON reviews FOR EACH ROW EXECUTE FUNCTION private.refresh_product_rating();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON store_branch_inventory FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON store_branches FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON store_settings FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER change_audit_support_tickets AFTER DELETE OR UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER tickets_row_limit BEFORE INSERT ON support_tickets FOR EACH ROW EXECUTE FUNCTION private.enforce_row_limit('user_id', '10', 'status in (''open'',''in_progress'')');
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER change_audit_workspace_member_permissions AFTER DELETE OR UPDATE ON workspace_member_permissions FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON workspace_member_permissions FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER change_audit_workspace_members AFTER DELETE OR UPDATE ON workspace_members FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER anaqa_workspace_trial_trigger BEFORE INSERT OR UPDATE OF status, trial_started_at, trial_starts_at, trial_ends_at ON workspaces FOR EACH ROW EXECUTE FUNCTION anaqa_workspace_trial();
CREATE TRIGGER change_audit_workspaces AFTER DELETE OR UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION private.write_change_audit();
CREATE TRIGGER create_primary_branch_for_workspace AFTER INSERT OR UPDATE OF workspace_type ON workspaces FOR EACH ROW EXECUTE FUNCTION private.create_primary_branch_for_workspace();
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at();
CREATE TRIGGER workspaces_ensure_slug BEFORE INSERT ON workspaces FOR EACH ROW EXECUTE FUNCTION private.ensure_workspace_slug();
