-- Live Supabase schema snapshot: cceszlvajepbwfqfzphj (2026-12-16).
-- Public base tables, column definitions, sequences, constraints and indexes.
-- Do NOT apply this snapshot to the populated production database.
-- Not a full pg_dump: excludes rows, auth/storage provider internals, grants/roles, and bucket objects.
-- Review dependency order and Supabase-managed objects before restoring into another project.

CREATE SEQUENCE IF NOT EXISTS "public"."audit_log_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854776000 START WITH 1 CACHE 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS "public"."order_events_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854776000 START WITH 1 CACHE 1 NO CYCLE;

CREATE TABLE IF NOT EXISTS "public"."account_requests" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "requested_role" text NOT NULL,
  "workspace_id" uuid,
  "full_name" text DEFAULT ''::text NOT NULL,
  "phone" text,
  "note" text DEFAULT ''::text NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "review_note" text DEFAULT ''::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."account_subscriptions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "plan_code" text NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "trial_ends_at" timestamp with time zone,
  "ends_at" timestamp with time zone NOT NULL,
  "cancelled_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."addresses" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "recipient_name" text NOT NULL,
  "phone" text NOT NULL,
  "city" text NOT NULL,
  "district" text DEFAULT ''::text NOT NULL,
  "address_line" text NOT NULL,
  "landmark" text DEFAULT ''::text NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."app_crash_reports" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "kind" text DEFAULT 'crash'::text NOT NULL,
  "app_version" text,
  "android_version" text,
  "device" text,
  "message" text,
  "stack" text,
  "user_id" uuid
);

CREATE TABLE IF NOT EXISTS "public"."app_login_attempts" (
  "key" text NOT NULL,
  "fails" integer DEFAULT 0 NOT NULL,
  "window_start" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."app_sessions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "token" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."audit_log" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "actor_user_id" uuid,
  "workspace_id" uuid,
  "action" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" uuid,
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."cart_items" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "variant_id" uuid,
  "quantity" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "size_label" text DEFAULT ''::text NOT NULL,
  "color_label" text DEFAULT ''::text NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."categories" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "parent_id" uuid,
  "slug" text NOT NULL,
  "name_ar" text NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "name" character varying(150) NOT NULL,
  "description" text,
  "depth" smallint DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "public"."coupon_redemptions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "coupon_id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "order_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "discount_yer" bigint NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."coupons" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "code" text NOT NULL,
  "discount_percent" numeric NOT NULL,
  "max_discount_yer" bigint,
  "min_subtotal_yer" bigint DEFAULT 0 NOT NULL,
  "usage_limit" integer,
  "used_count" integer DEFAULT 0 NOT NULL,
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_at" timestamp with time zone,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."favorites" (
  "user_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."inventory_movements" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "variant_id" uuid,
  "actor_user_id" uuid,
  "quantity_delta" integer NOT NULL,
  "reason" text NOT NULL,
  "note" text DEFAULT ''::text NOT NULL,
  "order_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "branch_id" uuid
);

CREATE TABLE IF NOT EXISTS "public"."marketing_campaigns" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "created_by" uuid NOT NULL,
  "title" text NOT NULL,
  "campaign_code" text NOT NULL,
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_at" timestamp with time zone,
  "status" text DEFAULT 'active'::text NOT NULL,
  "click_count" bigint DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."notifications" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "type" text DEFAULT 'general'::text NOT NULL,
  "title_ar" text NOT NULL,
  "body_ar" text DEFAULT ''::text NOT NULL,
  "target_type" text,
  "target_id" uuid,
  "is_read" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "title_en" text,
  "body_en" text
);

CREATE TABLE IF NOT EXISTS "public"."offers" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "title_ar" text NOT NULL,
  "discount_percent" numeric(5,2) NOT NULL,
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ends_at" timestamp with time zone,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."order_branch_allocations" (
  "order_item_id" uuid NOT NULL,
  "order_id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "variant_id" uuid,
  "branch_id" uuid,
  "quantity" integer NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "is_legacy" boolean DEFAULT false NOT NULL,
  "branch_stock_deducted" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "assigned_at" timestamp with time zone,
  "assigned_by" uuid
);

CREATE TABLE IF NOT EXISTS "public"."order_commissions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "marketer_id" uuid NOT NULL,
  "campaign_id" uuid,
  "commission_amount_yer" bigint DEFAULT 0 NOT NULL,
  "commission_percent" numeric(5,2) DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."order_events" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "order_id" uuid NOT NULL,
  "event_type" text NOT NULL,
  "status" text,
  "note" text DEFAULT ''::text NOT NULL,
  "actor_user_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."order_items" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "product_id" uuid,
  "variant_id" uuid,
  "product_name_ar" text NOT NULL,
  "image_url" text,
  "variant_label" text DEFAULT ''::text NOT NULL,
  "unit_price_yer" bigint NOT NULL,
  "quantity" integer NOT NULL,
  "line_total_yer" bigint GENERATED ALWAYS AS ((unit_price_yer * quantity)) STORED,
  "store_id" uuid
);

CREATE TABLE IF NOT EXISTS "public"."order_payments" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "amount_yer" bigint NOT NULL,
  "method" text NOT NULL,
  "reference" text DEFAULT ''::text NOT NULL,
  "status" text DEFAULT 'collected'::text NOT NULL,
  "collected_by" uuid,
  "collected_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."order_return_items" (
  "return_id" uuid NOT NULL,
  "order_item_id" uuid NOT NULL,
  "quantity" integer NOT NULL,
  "refund_amount_yer" bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."order_returns" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "store_id" uuid NOT NULL,
  "status" text DEFAULT 'requested'::text NOT NULL,
  "reason" text NOT NULL,
  "customer_note" text DEFAULT ''::text NOT NULL,
  "review_note" text DEFAULT ''::text NOT NULL,
  "refund_amount_yer" bigint DEFAULT 0 NOT NULL,
  "refund_status" text DEFAULT 'pending'::text NOT NULL,
  "refund_reference" text,
  "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid,
  "refund_marked_at" timestamp with time zone,
  "refund_marked_by" uuid
);

CREATE TABLE IF NOT EXISTS "public"."orders" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_number" text NOT NULL,
  "user_id" uuid NOT NULL,
  "status" text DEFAULT 'awaiting_confirmation'::text NOT NULL,
  "payment_method" text DEFAULT 'cash_on_delivery'::text NOT NULL,
  "currency" text DEFAULT 'YER'::text NOT NULL,
  "subtotal_yer" bigint NOT NULL,
  "shipping_yer" bigint,
  "total_yer" bigint,
  "shipping_address" jsonb NOT NULL,
  "customer_note" text DEFAULT ''::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "store_id" uuid,
  "discount_yer" bigint DEFAULT 0 NOT NULL,
  "coupon_code" text,
  "carrier" text,
  "tracking_number" text,
  "fulfillment_branch_id" uuid
);

CREATE TABLE IF NOT EXISTS "public"."payment_proofs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "store_id" uuid,
  "amount_yer" bigint NOT NULL,
  "method" text,
  "reference" text,
  "image_path" text NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "review_note" text,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."permission_catalog" (
  "code" text NOT NULL,
  "title_ar" text NOT NULL,
  "description_ar" text DEFAULT ''::text NOT NULL,
  "delegable" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."platform_commissions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid,
  "workspace_id" uuid,
  "merchant_user_id" uuid,
  "gross_amount_yer" bigint DEFAULT 0 NOT NULL,
  "commission_percent" numeric(5,2) DEFAULT 1.00 NOT NULL,
  "commission_amount_yer" bigint DEFAULT 0 NOT NULL,
  "during_trial" boolean DEFAULT false NOT NULL,
  "trial_ends_at" timestamp with time zone,
  "status" text DEFAULT 'recorded'::text NOT NULL,
  "notes" text DEFAULT ''::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."platform_fee_adjustments" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "fee_id" uuid NOT NULL,
  "return_id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "refund_amount_yer" bigint NOT NULL,
  "fee_reversal_yer" bigint NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "settled_fee_reversal_yer" bigint DEFAULT 0 NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."platform_fees" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "sale_amount_yer" bigint NOT NULL,
  "commission_rate" numeric(5,4) NOT NULL,
  "fee_amount_yer" bigint NOT NULL,
  "trial_exempt" boolean DEFAULT false NOT NULL,
  "status" text DEFAULT 'accrued'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "settlement_id" uuid
);

CREATE TABLE IF NOT EXISTS "public"."platform_permission_grants" (
  "user_id" uuid NOT NULL,
  "permission_code" text NOT NULL,
  "allowed" boolean DEFAULT true NOT NULL,
  "granted_by" uuid,
  "granted_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."platform_policy" (
  "id" boolean DEFAULT true NOT NULL,
  "commission_rate" numeric(5,4) DEFAULT 0.0100 NOT NULL,
  "trial_months" integer DEFAULT 1 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_media" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "variant_id" uuid,
  "color_label" text,
  "media_type" text DEFAULT 'image'::text NOT NULL,
  "url" text NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."product_variants" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "sku" text,
  "size_label" text,
  "color_label" text,
  "stock_quantity" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "color_hex" text,
  "image_url" text,
  "barcode" text
);

CREATE TABLE IF NOT EXISTS "public"."products" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "category_id" uuid NOT NULL,
  "slug" text NOT NULL,
  "name_ar" text NOT NULL,
  "description_ar" text DEFAULT ''::text NOT NULL,
  "price_yer" bigint NOT NULL,
  "compare_at_price_yer" bigint,
  "images" text[] DEFAULT '{}'::text[] NOT NULL,
  "stock_quantity" integer DEFAULT 0 NOT NULL,
  "average_rating" numeric(3,2) DEFAULT 0 NOT NULL,
  "review_count" integer DEFAULT 0 NOT NULL,
  "is_featured" boolean DEFAULT false NOT NULL,
  "is_published" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "store_id" uuid NOT NULL,
  "brand" text,
  "gender" text,
  "condition" text DEFAULT 'new'::text NOT NULL,
  "material" text,
  "sales_count" integer DEFAULT 0 NOT NULL,
  "colors" text DEFAULT ''::text NOT NULL,
  "sizes" text DEFAULT ''::text NOT NULL,
  "name_en" text,
  "description_en" text,
  "archived_at" timestamp with time zone,
  "archived_stock" integer,
  "product_type" text,
  "size_chart" jsonb,
  "care_instructions" text
);

CREATE TABLE IF NOT EXISTS "public"."profiles" (
  "id" uuid NOT NULL,
  "display_name" text DEFAULT ''::text NOT NULL,
  "phone" text,
  "preferred_currency" text DEFAULT 'YER'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "email" text,
  "role" text DEFAULT 'customer'::text NOT NULL,
  "account_status" text DEFAULT 'active'::text NOT NULL,
  "is_verified" boolean DEFAULT false NOT NULL,
  "account_type" text DEFAULT 'individual'::text NOT NULL,
  "password_hash" text,
  "avatar_color" text DEFAULT '#9D2C4A'::text NOT NULL,
  "primary_workspace_id" uuid,
  "created_by" uuid,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "last_login_at" timestamp with time zone,
  "must_change_password" boolean DEFAULT false NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."reviews" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "order_id" uuid NOT NULL,
  "rating" smallint NOT NULL,
  "review_text" text DEFAULT ''::text NOT NULL,
  "is_published" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "images" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "merchant_reply" text,
  "merchant_reply_at" timestamp with time zone,
  "merchant_reply_by" uuid
);

CREATE TABLE IF NOT EXISTS "public"."shipping_zones" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "city" text NOT NULL,
  "fee_yer" bigint NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "district" text DEFAULT ''::text NOT NULL,
  "days_min" smallint,
  "days_max" smallint
);

CREATE TABLE IF NOT EXISTS "public"."stock_alerts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "variant_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "triggered_at" timestamp with time zone,
  "notified_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "public"."store_branch_inventory" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "branch_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "variant_id" uuid,
  "quantity" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."store_branches" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "name" text NOT NULL,
  "address" text DEFAULT ''::text NOT NULL,
  "city" text DEFAULT ''::text NOT NULL,
  "phone" text DEFAULT ''::text NOT NULL,
  "is_primary" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."store_settings" (
  "key" text NOT NULL,
  "value" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."store_settlements" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "total_fee_yer" bigint NOT NULL,
  "total_reversal_yer" bigint DEFAULT 0 NOT NULL,
  "net_fee_yer" bigint NOT NULL,
  "fee_count" integer NOT NULL,
  "reference" text NOT NULL,
  "settled_by" uuid,
  "settled_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."subscription_plans" (
  "code" text NOT NULL,
  "name_ar" text NOT NULL,
  "description_ar" text DEFAULT ''::text NOT NULL,
  "price_yer" bigint DEFAULT 0 NOT NULL,
  "interval_days" integer DEFAULT 365 NOT NULL,
  "trial_days" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."support_tickets" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "subject" text NOT NULL,
  "message" text NOT NULL,
  "status" text DEFAULT 'open'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."workspace_member_permissions" (
  "membership_id" uuid NOT NULL,
  "permission_code" text NOT NULL,
  "allowed" boolean NOT NULL,
  "granted_by" uuid NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."workspace_members" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "member_role" text NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "invited_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."workspace_role_permissions" (
  "member_role" text NOT NULL,
  "permission_code" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."workspaces" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "workspace_type" text NOT NULL,
  "name" text NOT NULL,
  "slug" text,
  "owner_user_id" uuid NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "trial_started_at" timestamp with time zone,
  "trial_ends_at" timestamp with time zone,
  "commission_percent" numeric(5,2) DEFAULT 1.00 NOT NULL,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "logo_url" text,
  "cover_url" text,
  "city" text,
  "trial_starts_at" timestamp with time zone
);

ALTER TABLE ONLY "account_requests" ADD CONSTRAINT "account_requests_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "account_requests" ADD CONSTRAINT "account_requests_requested_role_check" CHECK (requested_role = ANY (ARRAY['merchant'::text, 'sales_manager'::text, 'sales_employee'::text, 'marketing_manager'::text, 'marketing_employee'::text]));
ALTER TABLE ONLY "account_requests" ADD CONSTRAINT "account_requests_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "account_requests" ADD CONSTRAINT "account_requests_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]));
ALTER TABLE ONLY "account_requests" ADD CONSTRAINT "account_requests_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "account_requests" ADD CONSTRAINT "account_requests_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "account_subscriptions" ADD CONSTRAINT "account_subscriptions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "account_subscriptions" ADD CONSTRAINT "account_subscriptions_plan_code_fkey" FOREIGN KEY (plan_code) REFERENCES subscription_plans(code);
ALTER TABLE ONLY "account_subscriptions" ADD CONSTRAINT "account_subscriptions_status_check" CHECK (status = ANY (ARRAY['trialing'::text, 'active'::text, 'cancelled'::text, 'expired'::text]));
ALTER TABLE ONLY "account_subscriptions" ADD CONSTRAINT "account_subscriptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "addresses" ADD CONSTRAINT "addresses_phone_format" CHECK (phone ~ '^[0-9+() -]{7,25}$'::text);
ALTER TABLE ONLY "addresses" ADD CONSTRAINT "addresses_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "addresses" ADD CONSTRAINT "addresses_text_lengths" CHECK (char_length(btrim(recipient_name)) >= 2 AND char_length(btrim(recipient_name)) <= 100 AND char_length(btrim(city)) >= 2 AND char_length(btrim(city)) <= 80 AND char_length(btrim(address_line)) >= 3 AND char_length(btrim(address_line)) <= 300 AND char_length(landmark) <= 200 AND char_length(district) <= 100);
ALTER TABLE ONLY "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "app_crash_reports" ADD CONSTRAINT "app_crash_reports_kind_check" CHECK (kind = ANY (ARRAY['crash'::text, 'launch'::text]));
ALTER TABLE ONLY "app_crash_reports" ADD CONSTRAINT "app_crash_reports_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "app_login_attempts" ADD CONSTRAINT "app_login_attempts_pkey" PRIMARY KEY (key);
ALTER TABLE ONLY "app_sessions" ADD CONSTRAINT "app_sessions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "app_sessions" ADD CONSTRAINT "app_sessions_token_key" UNIQUE (token);
ALTER TABLE ONLY "app_sessions" ADD CONSTRAINT "app_sessions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "audit_log" ADD CONSTRAINT "audit_log_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "audit_log" ADD CONSTRAINT "audit_log_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE ONLY "cart_items" ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "cart_items" ADD CONSTRAINT "cart_items_quantity_check" CHECK (quantity >= 1 AND quantity <= 99);
ALTER TABLE ONLY "cart_items" ADD CONSTRAINT "cart_items_quantity_max" CHECK (quantity <= 99);
ALTER TABLE ONLY "cart_items" ADD CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "cart_items" ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL;
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_name_not_blank" CHECK (length(btrim(name::text)) > 0);
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_no_self_parent" CHECK (parent_id IS NULL OR parent_id <> id);
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_slug_format" CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::text);
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_slug_key" UNIQUE (slug);
ALTER TABLE ONLY "categories" ADD CONSTRAINT "categories_sort_order_non_negative" CHECK (sort_order >= 0);
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE;
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_user_id_key" UNIQUE (coupon_id, user_id);
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_discount_yer_check" CHECK (discount_yer >= 0);
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_order_id_key" UNIQUE (order_id);
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_code_check" CHECK (code = upper(code) AND code ~ '^[A-Z0-9_-]{3,30}$'::text);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_discount_percent_check" CHECK (discount_percent > 0::numeric AND discount_percent <= 90::numeric);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_max_discount_yer_check" CHECK (max_discount_yer IS NULL OR max_discount_yer > 0);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_min_subtotal_yer_check" CHECK (min_subtotal_yer >= 0);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_usage_limit_check" CHECK (usage_limit IS NULL OR usage_limit > 0);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_used_count_check" CHECK (used_count >= 0);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_workspace_id_code_key" UNIQUE (workspace_id, code);
ALTER TABLE ONLY "coupons" ADD CONSTRAINT "coupons_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "favorites" ADD CONSTRAINT "favorites_pkey" PRIMARY KEY (user_id, product_id);
ALTER TABLE ONLY "favorites" ADD CONSTRAINT "favorites_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES store_branches(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL;
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_quantity_delta_check" CHECK (quantity_delta <> 0);
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_reason_check" CHECK (reason = ANY (ARRAY['manual_adjustment'::text, 'order_reserved'::text, 'order_cancelled'::text, 'restock'::text, 'order_branch_assigned'::text, 'return_approved'::text, 'branch_transfer_out'::text, 'branch_transfer_in'::text]));
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "inventory_movements" ADD CONSTRAINT "inventory_movements_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_campaign_code_key" UNIQUE (campaign_code);
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_check" CHECK (ends_at IS NULL OR ends_at > starts_at);
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_click_count_check" CHECK (click_count >= 0);
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_status_check" CHECK (status = ANY (ARRAY['active'::text, 'paused'::text, 'ended'::text]));
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_title_check" CHECK (length(TRIM(BOTH FROM title)) >= 2 AND length(TRIM(BOTH FROM title)) <= 140);
ALTER TABLE ONLY "marketing_campaigns" ADD CONSTRAINT "marketing_campaigns_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "notifications" ADD CONSTRAINT "notifications_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "notifications" ADD CONSTRAINT "notifications_title_len" CHECK (char_length(title_ar) <= 200);
ALTER TABLE ONLY "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_check" CHECK (ends_at IS NULL OR ends_at > starts_at);
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_discount_percent_check" CHECK (discount_percent > 0::numeric AND discount_percent <= 90::numeric);
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_discount_range_chk" CHECK (discount_percent > 0::numeric AND discount_percent <= 100::numeric) NOT VALID;
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_period_chk" CHECK (ends_at IS NULL OR ends_at > starts_at) NOT VALID;
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_title_ar_check" CHECK (length(TRIM(BOTH FROM title_ar)) >= 2 AND length(TRIM(BOTH FROM title_ar)) <= 140);
ALTER TABLE ONLY "offers" ADD CONSTRAINT "offers_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_assigned_by_fkey" FOREIGN KEY (assigned_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES store_branches(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_order_item_id_fkey" FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_pkey" PRIMARY KEY (order_item_id);
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_quantity_check" CHECK (quantity > 0);
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'assigned'::text, 'released'::text]));
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_branch_allocations" ADD CONSTRAINT "order_branch_allocations_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES marketing_campaigns(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_commission_amount_yer_check" CHECK (commission_amount_yer >= 0);
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_commission_percent_check" CHECK (commission_percent >= 0::numeric AND commission_percent <= 100::numeric);
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_marketer_id_fkey" FOREIGN KEY (marketer_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_order_id_marketer_id_campaign_id_key" UNIQUE (order_id, marketer_id, campaign_id);
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'paid'::text, 'cancelled'::text]));
ALTER TABLE ONLY "order_commissions" ADD CONSTRAINT "order_commissions_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_events" ADD CONSTRAINT "order_events_actor_user_id_fkey" FOREIGN KEY (actor_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_events" ADD CONSTRAINT "order_events_event_type_check" CHECK (event_type = ANY (ARRAY['status'::text, 'tracking'::text]));
ALTER TABLE ONLY "order_events" ADD CONSTRAINT "order_events_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_events" ADD CONSTRAINT "order_events_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_quantity_check" CHECK (quantity >= 1 AND quantity <= 99);
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_store_id_fkey" FOREIGN KEY (store_id) REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_unit_price_yer_check" CHECK (unit_price_yer >= 0);
ALTER TABLE ONLY "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_amount_yer_check" CHECK (amount_yer > 0);
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_collected_by_fkey" FOREIGN KEY (collected_by) REFERENCES auth.users(id);
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_method_check" CHECK (method = ANY (ARRAY['cash_on_delivery'::text, 'bank_transfer'::text, 'card'::text]));
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id);
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_status_check" CHECK (status = ANY (ARRAY['collected'::text, 'reversed'::text]));
ALTER TABLE ONLY "order_payments" ADD CONSTRAINT "order_payments_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id);
ALTER TABLE ONLY "order_return_items" ADD CONSTRAINT "order_return_items_order_item_id_fkey" FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_return_items" ADD CONSTRAINT "order_return_items_pkey" PRIMARY KEY (return_id, order_item_id);
ALTER TABLE ONLY "order_return_items" ADD CONSTRAINT "order_return_items_quantity_check" CHECK (quantity > 0);
ALTER TABLE ONLY "order_return_items" ADD CONSTRAINT "order_return_items_refund_amount_yer_check" CHECK (refund_amount_yer >= 0);
ALTER TABLE ONLY "order_return_items" ADD CONSTRAINT "order_return_items_return_id_fkey" FOREIGN KEY (return_id) REFERENCES order_returns(id) ON DELETE CASCADE;
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_refund_amount_yer_check" CHECK (refund_amount_yer >= 0);
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_refund_marked_by_fkey" FOREIGN KEY (refund_marked_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_refund_status_check" CHECK (refund_status = ANY (ARRAY['pending'::text, 'refunded'::text, 'not_required'::text]));
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_status_check" CHECK (status = ANY (ARRAY['requested'::text, 'approved'::text, 'rejected'::text]));
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_store_id_fkey" FOREIGN KEY (store_id) REFERENCES workspaces(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "order_returns" ADD CONSTRAINT "order_returns_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_carrier_check" CHECK (carrier IS NULL OR char_length(carrier) <= 80);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_currency_check" CHECK (currency = ANY (ARRAY['YER'::text, 'SAR'::text]));
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_discount_yer_check" CHECK (discount_yer >= 0);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_fulfillment_branch_id_fkey" FOREIGN KEY (fulfillment_branch_id) REFERENCES store_branches(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_order_number_key" UNIQUE (order_number);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_payment_method_check" CHECK (payment_method = ANY (ARRAY['cash_on_delivery'::text, 'bank_transfer'::text, 'card'::text]));
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_shipping_yer_check" CHECK (shipping_yer IS NULL OR shipping_yer >= 0);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_status_check" CHECK (status = ANY (ARRAY['awaiting_confirmation'::text, 'confirmed'::text, 'preparing'::text, 'shipped'::text, 'delivered'::text, 'cancelled'::text]));
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_store_id_fkey" FOREIGN KEY (store_id) REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_subtotal_yer_check" CHECK (subtotal_yer >= 0);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_total_yer_check" CHECK (total_yer IS NULL OR total_yer >= 0);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_tracking_number_check" CHECK (tracking_number IS NULL OR char_length(tracking_number) <= 80);
ALTER TABLE ONLY "orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "payment_proofs" ADD CONSTRAINT "payment_proofs_amount_yer_check" CHECK (amount_yer > 0);
ALTER TABLE ONLY "payment_proofs" ADD CONSTRAINT "payment_proofs_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "payment_proofs" ADD CONSTRAINT "payment_proofs_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "payment_proofs" ADD CONSTRAINT "payment_proofs_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]));
ALTER TABLE ONLY "permission_catalog" ADD CONSTRAINT "permission_catalog_pkey" PRIMARY KEY (code);
ALTER TABLE ONLY "platform_commissions" ADD CONSTRAINT "platform_commissions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL;
ALTER TABLE ONLY "platform_commissions" ADD CONSTRAINT "platform_commissions_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "platform_commissions" ADD CONSTRAINT "platform_commissions_status_chk" CHECK (status = ANY (ARRAY['recorded'::text, 'waived'::text, 'cancelled'::text]));
ALTER TABLE ONLY "platform_commissions" ADD CONSTRAINT "platform_commissions_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_fee_id_fkey" FOREIGN KEY (fee_id) REFERENCES platform_fees(id);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_fee_reversal_yer_check" CHECK (fee_reversal_yer >= 0);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_refund_amount_yer_check" CHECK (refund_amount_yer >= 0);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_return_id_fkey" FOREIGN KEY (return_id) REFERENCES order_returns(id);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_return_id_key" UNIQUE (return_id);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_settled_reversal_check" CHECK (settled_fee_reversal_yer >= 0 AND settled_fee_reversal_yer <= fee_reversal_yer);
ALTER TABLE ONLY "platform_fee_adjustments" ADD CONSTRAINT "platform_fee_adjustments_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id);
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_fee_amount_yer_check" CHECK (fee_amount_yer >= 0);
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_order_id_key" UNIQUE (order_id);
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_sale_amount_yer_check" CHECK (sale_amount_yer >= 0);
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_settlement_id_fkey" FOREIGN KEY (settlement_id) REFERENCES store_settlements(id);
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_status_check" CHECK (status = ANY (ARRAY['accrued'::text, 'settled'::text, 'waived'::text]));
ALTER TABLE ONLY "platform_fees" ADD CONSTRAINT "platform_fees_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id);
ALTER TABLE ONLY "platform_permission_grants" ADD CONSTRAINT "platform_permission_grants_pkey" PRIMARY KEY (user_id, permission_code);
ALTER TABLE ONLY "platform_permission_grants" ADD CONSTRAINT "platform_permission_grants_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY "platform_policy" ADD CONSTRAINT "platform_policy_commission_rate_check" CHECK (commission_rate >= 0::numeric AND commission_rate <= 1::numeric);
ALTER TABLE ONLY "platform_policy" ADD CONSTRAINT "platform_policy_id_check" CHECK (id);
ALTER TABLE ONLY "platform_policy" ADD CONSTRAINT "platform_policy_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "platform_policy" ADD CONSTRAINT "platform_policy_trial_months_check" CHECK (trial_months >= 0 AND trial_months <= 12);
ALTER TABLE ONLY "product_media" ADD CONSTRAINT "product_media_media_type_check" CHECK (media_type = ANY (ARRAY['image'::text, 'video'::text]));
ALTER TABLE ONLY "product_media" ADD CONSTRAINT "product_media_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "product_media" ADD CONSTRAINT "product_media_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "product_media" ADD CONSTRAINT "product_media_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL;
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "product_variants_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "product_variants_product_id_size_label_color_label_key" UNIQUE (product_id, size_label, color_label);
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "product_variants_sku_key" UNIQUE (sku);
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "product_variants_stock_quantity_check" CHECK (stock_quantity >= 0);
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "variants_color_hex_chk" CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$'::text);
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "variants_label_len" CHECK (COALESCE(char_length(size_label), 0) <= 40 AND COALESCE(char_length(color_label), 0) <= 40);
ALTER TABLE ONLY "product_variants" ADD CONSTRAINT "variants_stock_nonneg_chk" CHECK (stock_quantity >= 0) NOT VALID;
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_average_rating_check" CHECK (average_rating >= 0::numeric AND average_rating <= 5::numeric);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_check" CHECK (compare_at_price_yer IS NULL OR compare_at_price_yer >= price_yer);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_compare_price_chk" CHECK (compare_at_price_yer IS NULL OR compare_at_price_yer >= price_yer) NOT VALID;
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_condition_check" CHECK (condition = ANY (ARRAY['new'::text, 'like_new'::text, 'used'::text]));
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_gender_check" CHECK (gender IS NULL OR (gender = ANY (ARRAY['men'::text, 'women'::text, 'kids'::text, 'unisex'::text])));
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_images_max" CHECK (cardinality(images) <= 10);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_price_nonneg_chk" CHECK (price_yer >= 0) NOT VALID;
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_price_yer_check" CHECK (price_yer >= 0);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_product_type_chk" CHECK (product_type IS NULL OR (product_type = ANY (ARRAY['clothing'::text, 'shoes'::text, 'bags'::text, 'accessories'::text, 'perfumes'::text, 'beauty'::text, 'skincare'::text, 'haircare'::text, 'beauty_tools'::text])));
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_review_count_check" CHECK (review_count >= 0);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_slug_format" CHECK (slug ~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,150}$'::text);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_slug_key" UNIQUE (slug);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_stock_nonneg_chk" CHECK (stock_quantity >= 0) NOT VALID;
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_stock_quantity_check" CHECK (stock_quantity >= 0);
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_store_id_fkey" FOREIGN KEY (store_id) REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE ONLY "products" ADD CONSTRAINT "products_text_lengths" CHECK (char_length(btrim(name_ar)) >= 2 AND char_length(btrim(name_ar)) <= 200 AND char_length(description_ar) <= 6000);
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_account_status_check" CHECK (account_status = ANY (ARRAY['active'::text, 'pending'::text, 'suspended'::text, 'deleted'::text, 'rejected'::text]));
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_account_type_check" CHECK (account_type = ANY (ARRAY['individual'::text, 'company'::text, 'shop'::text, 'merchant'::text, 'platform'::text, 'sales_manager'::text, 'sales_employee'::text, 'marketing_manager'::text, 'marketing_employee'::text]));
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_display_name_len" CHECK (display_name IS NULL OR char_length(display_name) <= 100);
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_phone_format" CHECK (phone IS NULL OR phone = ''::text OR phone ~ '^[0-9+() -]{7,25}$'::text);
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_preferred_currency_check" CHECK (preferred_currency = ANY (ARRAY['YER'::text, 'SAR'::text]));
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_primary_workspace_id_fkey" FOREIGN KEY (primary_workspace_id) REFERENCES workspaces(id) ON DELETE SET NULL;
ALTER TABLE ONLY "profiles" ADD CONSTRAINT "profiles_role_check" CHECK (role = ANY (ARRAY['customer'::text, 'merchant'::text, 'sales_manager'::text, 'sales_employee'::text, 'marketing_manager'::text, 'marketing_employee'::text, 'system_admin'::text, 'admin'::text, 'developer'::text]));
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_rating_check" CHECK (rating >= 1 AND rating <= 5);
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_text_length" CHECK (char_length(review_text) <= 2000);
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "reviews" ADD CONSTRAINT "reviews_user_id_product_id_order_id_key" UNIQUE (user_id, product_id, order_id);
ALTER TABLE ONLY "shipping_zones" ADD CONSTRAINT "shipping_zones_city_check" CHECK (char_length(btrim(city)) >= 2 AND char_length(btrim(city)) <= 80);
ALTER TABLE ONLY "shipping_zones" ADD CONSTRAINT "shipping_zones_fee_yer_check" CHECK (fee_yer >= 0);
ALTER TABLE ONLY "shipping_zones" ADD CONSTRAINT "shipping_zones_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "shipping_zones" ADD CONSTRAINT "shipping_zones_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "stock_alerts" ADD CONSTRAINT "stock_alerts_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "stock_alerts" ADD CONSTRAINT "stock_alerts_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "stock_alerts" ADD CONSTRAINT "stock_alerts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "stock_alerts" ADD CONSTRAINT "stock_alerts_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
ALTER TABLE ONLY "store_branch_inventory" ADD CONSTRAINT "store_branch_inventory_branch_id_fkey" FOREIGN KEY (branch_id) REFERENCES store_branches(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "store_branch_inventory" ADD CONSTRAINT "store_branch_inventory_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "store_branch_inventory" ADD CONSTRAINT "store_branch_inventory_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
ALTER TABLE ONLY "store_branch_inventory" ADD CONSTRAINT "store_branch_inventory_quantity_check" CHECK (quantity >= 0);
ALTER TABLE ONLY "store_branch_inventory" ADD CONSTRAINT "store_branch_inventory_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
ALTER TABLE ONLY "store_branch_inventory" ADD CONSTRAINT "store_branch_inventory_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "store_branches" ADD CONSTRAINT "store_branches_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "store_branches" ADD CONSTRAINT "store_branches_name_length" CHECK (length(name) <= 120);
ALTER TABLE ONLY "store_branches" ADD CONSTRAINT "store_branches_name_nonempty" CHECK (length(btrim(name)) > 0);
ALTER TABLE ONLY "store_branches" ADD CONSTRAINT "store_branches_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "store_branches" ADD CONSTRAINT "store_branches_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "store_settings" ADD CONSTRAINT "store_settings_pkey" PRIMARY KEY (key);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_fee_count_check" CHECK (fee_count > 0);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_net_fee_yer_check" CHECK (net_fee_yer >= 0);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_reference_check" CHECK (length(btrim(reference)) > 0);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_settled_by_fkey" FOREIGN KEY (settled_by) REFERENCES auth.users(id);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_total_fee_yer_check" CHECK (total_fee_yer >= 0);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_total_reversal_yer_check" CHECK (total_reversal_yer >= 0);
ALTER TABLE ONLY "store_settlements" ADD CONSTRAINT "store_settlements_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id);
ALTER TABLE ONLY "subscription_plans" ADD CONSTRAINT "subscription_plans_interval_days_check" CHECK (interval_days > 0);
ALTER TABLE ONLY "subscription_plans" ADD CONSTRAINT "subscription_plans_pkey" PRIMARY KEY (code);
ALTER TABLE ONLY "subscription_plans" ADD CONSTRAINT "subscription_plans_price_yer_check" CHECK (price_yer >= 0);
ALTER TABLE ONLY "subscription_plans" ADD CONSTRAINT "subscription_plans_trial_days_check" CHECK (trial_days >= 0);
ALTER TABLE ONLY "support_tickets" ADD CONSTRAINT "support_tickets_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "support_tickets" ADD CONSTRAINT "support_tickets_status_check" CHECK (status = ANY (ARRAY['open'::text, 'in_progress'::text, 'resolved'::text, 'closed'::text]));
ALTER TABLE ONLY "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "support_tickets" ADD CONSTRAINT "tickets_text_lengths" CHECK (char_length(btrim(subject)) >= 3 AND char_length(btrim(subject)) <= 150 AND char_length(btrim(message)) >= 3 AND char_length(btrim(message)) <= 4000);
ALTER TABLE ONLY "workspace_member_permissions" ADD CONSTRAINT "workspace_member_permissions_granted_by_fkey" FOREIGN KEY (granted_by) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "workspace_member_permissions" ADD CONSTRAINT "workspace_member_permissions_membership_id_fkey" FOREIGN KEY (membership_id) REFERENCES workspace_members(id) ON DELETE CASCADE;
ALTER TABLE ONLY "workspace_member_permissions" ADD CONSTRAINT "workspace_member_permissions_permission_code_fkey" FOREIGN KEY (permission_code) REFERENCES permission_catalog(code) ON DELETE CASCADE;
ALTER TABLE ONLY "workspace_member_permissions" ADD CONSTRAINT "workspace_member_permissions_pkey" PRIMARY KEY (membership_id, permission_code);
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_invited_by_fkey" FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_member_role_check" CHECK (member_role = ANY (ARRAY['owner'::text, 'manager'::text, 'sales_manager'::text, 'sales_employee'::text, 'marketing_manager'::text, 'marketing_employee'::text]));
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'active'::text, 'suspended'::text, 'removed'::text]));
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_fkey" FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE ONLY "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_user_id_key" UNIQUE (workspace_id, user_id);
ALTER TABLE ONLY "workspace_role_permissions" ADD CONSTRAINT "workspace_role_permissions_member_role_check" CHECK (member_role = ANY (ARRAY['owner'::text, 'manager'::text, 'sales_manager'::text, 'sales_employee'::text, 'marketing_manager'::text, 'marketing_employee'::text]));
ALTER TABLE ONLY "workspace_role_permissions" ADD CONSTRAINT "workspace_role_permissions_permission_code_fkey" FOREIGN KEY (permission_code) REFERENCES permission_catalog(code) ON DELETE CASCADE;
ALTER TABLE ONLY "workspace_role_permissions" ADD CONSTRAINT "workspace_role_permissions_pkey" PRIMARY KEY (member_role, permission_code);
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_name_check" CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120);
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_pkey" PRIMARY KEY (id);
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_slug_key" UNIQUE (slug);
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'active'::text, 'suspended'::text, 'closed'::text]));
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_trial_window_check" CHECK (trial_starts_at IS NULL OR trial_ends_at IS NULL OR trial_ends_at >= trial_starts_at) NOT VALID;
ALTER TABLE ONLY "workspaces" ADD CONSTRAINT "workspaces_workspace_type_check" CHECK (workspace_type = ANY (ARRAY['store'::text, 'sales'::text, 'marketing'::text, 'platform'::text]));

CREATE UNIQUE INDEX account_requests_one_pending_idx ON public.account_requests USING btree (user_id, requested_role, COALESCE(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid)) WHERE (status = 'pending'::text);
CREATE UNIQUE INDEX account_requests_pkey ON public.account_requests USING btree (id);
CREATE INDEX account_requests_reviewed_by_idx ON public.account_requests USING btree (reviewed_by);
CREATE INDEX account_requests_status_created_idx ON public.account_requests USING btree (status, created_at DESC);
CREATE INDEX account_requests_workspace_idx ON public.account_requests USING btree (workspace_id);
CREATE UNIQUE INDEX account_subscriptions_one_live_per_user ON public.account_subscriptions USING btree (user_id) WHERE (status = ANY (ARRAY['trialing'::text, 'active'::text]));
CREATE UNIQUE INDEX account_subscriptions_pkey ON public.account_subscriptions USING btree (id);
CREATE INDEX account_subscriptions_user_idx ON public.account_subscriptions USING btree (user_id, created_at DESC);
CREATE INDEX idx_account_subscriptions_plan_code ON public.account_subscriptions USING btree (plan_code);
CREATE UNIQUE INDEX addresses_one_default_per_user ON public.addresses USING btree (user_id) WHERE is_default;
CREATE UNIQUE INDEX addresses_pkey ON public.addresses USING btree (id);
CREATE INDEX addresses_user_idx ON public.addresses USING btree (user_id, is_default DESC);
CREATE INDEX app_crash_reports_created_idx ON public.app_crash_reports USING btree (created_at);
CREATE UNIQUE INDEX app_crash_reports_pkey ON public.app_crash_reports USING btree (id);
CREATE INDEX app_crash_reports_user_idx ON public.app_crash_reports USING btree (user_id, created_at);
CREATE UNIQUE INDEX app_login_attempts_pkey ON public.app_login_attempts USING btree (key);
CREATE INDEX app_login_attempts_window_idx ON public.app_login_attempts USING btree (window_start);
CREATE UNIQUE INDEX app_sessions_pkey ON public.app_sessions USING btree (id);
CREATE UNIQUE INDEX app_sessions_token_key ON public.app_sessions USING btree (token);
CREATE INDEX idx_app_sessions_user_id ON public.app_sessions USING btree (user_id);
CREATE INDEX audit_log_actor_idx ON public.audit_log USING btree (actor_user_id, created_at DESC);
CREATE UNIQUE INDEX audit_log_pkey ON public.audit_log USING btree (id);
CREATE INDEX audit_log_workspace_created_idx ON public.audit_log USING btree (workspace_id, created_at DESC);
CREATE UNIQUE INDEX cart_items_pkey ON public.cart_items USING btree (id);
CREATE INDEX cart_items_product_id_idx ON public.cart_items USING btree (product_id);
CREATE UNIQUE INDEX cart_items_unique_line_idx ON public.cart_items USING btree (user_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX cart_items_variant_id_idx ON public.cart_items USING btree (variant_id);
CREATE INDEX categories_parent_sort_idx ON public.categories USING btree (parent_id, sort_order);
CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id);
CREATE UNIQUE INDEX categories_slug_key ON public.categories USING btree (slug);
CREATE INDEX ix_categories_active ON public.categories USING btree (is_active) WHERE (is_active AND (deleted_at IS NULL));
CREATE INDEX ix_categories_created_at ON public.categories USING btree (created_at DESC);
CREATE INDEX ix_categories_description_trgm ON public.categories USING gin (description gin_trgm_ops);
CREATE INDEX ix_categories_name_trgm ON public.categories USING gin (name gin_trgm_ops);
CREATE INDEX ix_categories_parent_id ON public.categories USING btree (parent_id) WHERE (deleted_at IS NULL);
CREATE INDEX ix_categories_parent_sort ON public.categories USING btree (parent_id, sort_order, name) WHERE (deleted_at IS NULL);
CREATE INDEX ix_categories_tree_covering ON public.categories USING btree (parent_id, sort_order) INCLUDE (name, slug, depth, is_active) WHERE (deleted_at IS NULL);
CREATE UNIQUE INDEX ux_categories_parent_name ON public.categories USING btree (parent_id, lower((name)::text)) WHERE ((parent_id IS NOT NULL) AND (deleted_at IS NULL));
CREATE UNIQUE INDEX ux_categories_root_name ON public.categories USING btree (lower((name)::text)) WHERE ((parent_id IS NULL) AND (deleted_at IS NULL));
CREATE UNIQUE INDEX ux_categories_slug ON public.categories USING btree (lower(slug)) WHERE (deleted_at IS NULL);
CREATE UNIQUE INDEX coupon_redemptions_coupon_id_user_id_key ON public.coupon_redemptions USING btree (coupon_id, user_id);
CREATE UNIQUE INDEX coupon_redemptions_order_id_key ON public.coupon_redemptions USING btree (order_id);
CREATE UNIQUE INDEX coupon_redemptions_pkey ON public.coupon_redemptions USING btree (id);
CREATE INDEX coupon_redemptions_user_idx ON public.coupon_redemptions USING btree (user_id);
CREATE INDEX coupon_redemptions_workspace_idx ON public.coupon_redemptions USING btree (workspace_id);
CREATE INDEX coupons_created_by_idx ON public.coupons USING btree (created_by);
CREATE UNIQUE INDEX coupons_pkey ON public.coupons USING btree (id);
CREATE UNIQUE INDEX coupons_workspace_id_code_key ON public.coupons USING btree (workspace_id, code);
CREATE UNIQUE INDEX favorites_pkey ON public.favorites USING btree (user_id, product_id);
CREATE INDEX favorites_product_id_idx ON public.favorites USING btree (product_id);
CREATE INDEX idx_inventory_movements_branch_id ON public.inventory_movements USING btree (branch_id);
CREATE INDEX inventory_movements_actor_idx ON public.inventory_movements USING btree (actor_user_id, created_at DESC);
CREATE INDEX inventory_movements_order_idx ON public.inventory_movements USING btree (order_id);
CREATE UNIQUE INDEX inventory_movements_pkey ON public.inventory_movements USING btree (id);
CREATE INDEX inventory_movements_product_created_idx ON public.inventory_movements USING btree (product_id, created_at DESC);
CREATE INDEX inventory_movements_variant_idx ON public.inventory_movements USING btree (variant_id);
CREATE INDEX inventory_movements_workspace_created_idx ON public.inventory_movements USING btree (workspace_id, created_at DESC);
CREATE UNIQUE INDEX marketing_campaigns_campaign_code_key ON public.marketing_campaigns USING btree (campaign_code);
CREATE INDEX marketing_campaigns_created_by_idx ON public.marketing_campaigns USING btree (created_by);
CREATE UNIQUE INDEX marketing_campaigns_pkey ON public.marketing_campaigns USING btree (id);
CREATE INDEX marketing_campaigns_workspace_idx ON public.marketing_campaigns USING btree (workspace_id, status, created_at DESC);
CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id);
CREATE INDEX notifications_user_created_idx ON public.notifications USING btree (user_id, created_at DESC);
CREATE INDEX notifications_user_unread_idx ON public.notifications USING btree (user_id) WHERE (NOT is_read);
CREATE INDEX offers_created_by_idx ON public.offers USING btree (created_by);
CREATE UNIQUE INDEX offers_pkey ON public.offers USING btree (id);
CREATE INDEX offers_product_idx ON public.offers USING btree (product_id);
CREATE INDEX offers_workspace_active_idx ON public.offers USING btree (workspace_id, is_active, starts_at DESC);
CREATE INDEX idx_order_branch_allocations_assigned_by ON public.order_branch_allocations USING btree (assigned_by);
CREATE INDEX idx_order_branch_allocations_branch_id ON public.order_branch_allocations USING btree (branch_id);
CREATE INDEX idx_order_branch_allocations_order_id ON public.order_branch_allocations USING btree (order_id);
CREATE INDEX idx_order_branch_allocations_product_id ON public.order_branch_allocations USING btree (product_id);
CREATE INDEX idx_order_branch_allocations_variant_id ON public.order_branch_allocations USING btree (variant_id);
CREATE INDEX order_branch_allocations_pending_idx ON public.order_branch_allocations USING btree (workspace_id, product_id, variant_id, status) WHERE (status = 'pending'::text);
CREATE UNIQUE INDEX order_branch_allocations_pkey ON public.order_branch_allocations USING btree (order_item_id);
CREATE INDEX order_commissions_campaign_idx ON public.order_commissions USING btree (campaign_id);
CREATE INDEX order_commissions_marketer_idx ON public.order_commissions USING btree (marketer_id, created_at DESC);
CREATE UNIQUE INDEX order_commissions_order_id_marketer_id_campaign_id_key ON public.order_commissions USING btree (order_id, marketer_id, campaign_id);
CREATE UNIQUE INDEX order_commissions_pkey ON public.order_commissions USING btree (id);
CREATE INDEX order_commissions_workspace_idx ON public.order_commissions USING btree (workspace_id, created_at DESC);
CREATE INDEX order_events_actor_idx ON public.order_events USING btree (actor_user_id);
CREATE INDEX order_events_order_idx ON public.order_events USING btree (order_id, created_at);
CREATE UNIQUE INDEX order_events_pkey ON public.order_events USING btree (id);
CREATE INDEX order_items_order_idx ON public.order_items USING btree (order_id);
CREATE UNIQUE INDEX order_items_pkey ON public.order_items USING btree (id);
CREATE INDEX order_items_product_id_idx ON public.order_items USING btree (product_id);
CREATE INDEX order_items_store_idx ON public.order_items USING btree (store_id);
CREATE INDEX order_items_variant_id_idx ON public.order_items USING btree (variant_id);
CREATE INDEX idx_order_payments_collected_by ON public.order_payments USING btree (collected_by);
CREATE INDEX idx_order_payments_order_id ON public.order_payments USING btree (order_id);
CREATE INDEX idx_order_payments_workspace_id ON public.order_payments USING btree (workspace_id);
CREATE UNIQUE INDEX order_payments_pkey ON public.order_payments USING btree (id);
CREATE UNIQUE INDEX order_payments_proof_reference_uq ON public.order_payments USING btree (order_id, reference) WHERE (reference ~~ 'proof:%'::text);
CREATE INDEX order_return_items_order_item_idx ON public.order_return_items USING btree (order_item_id);
CREATE UNIQUE INDEX order_return_items_pkey ON public.order_return_items USING btree (return_id, order_item_id);
CREATE INDEX idx_order_returns_refund_marked_by ON public.order_returns USING btree (refund_marked_by);
CREATE INDEX idx_order_returns_reviewed_by ON public.order_returns USING btree (reviewed_by);
CREATE INDEX idx_order_returns_user_id ON public.order_returns USING btree (user_id);
CREATE INDEX order_returns_order_status_idx ON public.order_returns USING btree (order_id, status, requested_at DESC);
CREATE UNIQUE INDEX order_returns_pkey ON public.order_returns USING btree (id);
CREATE INDEX order_returns_store_status_idx ON public.order_returns USING btree (store_id, status, requested_at DESC);
CREATE INDEX idx_orders_fulfillment_branch_id ON public.orders USING btree (fulfillment_branch_id);
CREATE UNIQUE INDEX orders_order_number_key ON public.orders USING btree (order_number);
CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (id);
CREATE INDEX orders_store_created_idx ON public.orders USING btree (store_id, created_at DESC);
CREATE INDEX orders_tracking_idx ON public.orders USING btree (order_number, user_id);
CREATE INDEX orders_user_created_idx ON public.orders USING btree (user_id, created_at DESC);
CREATE UNIQUE INDEX payment_proofs_one_pending_per_order_idx ON public.payment_proofs USING btree (order_id) WHERE (status = 'pending'::text);
CREATE INDEX payment_proofs_order_idx ON public.payment_proofs USING btree (order_id);
CREATE UNIQUE INDEX payment_proofs_pkey ON public.payment_proofs USING btree (id);
CREATE INDEX payment_proofs_store_status_idx ON public.payment_proofs USING btree (store_id, status);
CREATE UNIQUE INDEX permission_catalog_pkey ON public.permission_catalog USING btree (code);
CREATE INDEX idx_commissions_created ON public.platform_commissions USING btree (created_at DESC);
CREATE INDEX idx_commissions_workspace ON public.platform_commissions USING btree (workspace_id);
CREATE INDEX idx_platform_commissions_order_id ON public.platform_commissions USING btree (order_id);
CREATE UNIQUE INDEX platform_commissions_one_per_order ON public.platform_commissions USING btree (order_id) WHERE (order_id IS NOT NULL);
CREATE UNIQUE INDEX platform_commissions_pkey ON public.platform_commissions USING btree (id);
CREATE INDEX idx_platform_fee_adjustments_fee_id ON public.platform_fee_adjustments USING btree (fee_id);
CREATE INDEX idx_platform_fee_adjustments_workspace_id ON public.platform_fee_adjustments USING btree (workspace_id);
CREATE INDEX platform_fee_adjustments_pending_workspace_idx ON public.platform_fee_adjustments USING btree (workspace_id, created_at, id) WHERE (settled_fee_reversal_yer < fee_reversal_yer);
CREATE UNIQUE INDEX platform_fee_adjustments_pkey ON public.platform_fee_adjustments USING btree (id);
CREATE UNIQUE INDEX platform_fee_adjustments_return_id_key ON public.platform_fee_adjustments USING btree (return_id);
CREATE INDEX idx_platform_fees_settlement_id ON public.platform_fees USING btree (settlement_id);
CREATE INDEX idx_platform_fees_workspace_id ON public.platform_fees USING btree (workspace_id);
CREATE UNIQUE INDEX platform_fees_order_id_key ON public.platform_fees USING btree (order_id);
CREATE UNIQUE INDEX platform_fees_pkey ON public.platform_fees USING btree (id);
CREATE INDEX platform_fees_workspace_date_idx ON public.platform_fees USING btree (workspace_id, created_at DESC);
CREATE UNIQUE INDEX platform_permission_grants_pkey ON public.platform_permission_grants USING btree (user_id, permission_code);
CREATE UNIQUE INDEX platform_policy_pkey ON public.platform_policy USING btree (id);
CREATE UNIQUE INDEX product_media_pkey ON public.product_media USING btree (id);
CREATE INDEX product_media_product_idx ON public.product_media USING btree (product_id, sort_order);
CREATE INDEX product_media_variant_idx ON public.product_media USING btree (variant_id) WHERE (variant_id IS NOT NULL);
CREATE UNIQUE INDEX product_variants_pkey ON public.product_variants USING btree (id);
CREATE UNIQUE INDEX product_variants_product_id_size_label_color_label_key ON public.product_variants USING btree (product_id, size_label, color_label);
CREATE INDEX product_variants_product_idx ON public.product_variants USING btree (product_id, is_active);
CREATE UNIQUE INDEX product_variants_sku_key ON public.product_variants USING btree (sku);
CREATE UNIQUE INDEX product_variants_unique_combo_idx ON public.product_variants USING btree (product_id, lower(COALESCE(size_label, ''::text)), lower(COALESCE(color_label, ''::text))) WHERE is_active;
CREATE UNIQUE INDEX product_variants_unique_option_idx ON public.product_variants USING btree (product_id, COALESCE(btrim(size_label), ''::text), COALESCE(btrim(color_label), ''::text)) WHERE is_active;
CREATE INDEX idx_products_published ON public.products USING btree (is_published);
CREATE INDEX products_brand_trgm_idx ON public.products USING gin (brand gin_trgm_ops);
CREATE INDEX products_catalog_idx ON public.products USING btree (is_published, category_id, created_at DESC);
CREATE INDEX products_category_id_idx ON public.products USING btree (category_id);
CREATE INDEX products_gender_idx ON public.products USING btree (gender) WHERE is_published;
CREATE INDEX products_name_en_trgm_idx ON public.products USING gin (lower(name_en) gin_trgm_ops);
CREATE INDEX products_name_norm_trgm_idx ON public.products USING gin (normalize_ar(name_ar) gin_trgm_ops);
CREATE INDEX products_name_trgm_idx ON public.products USING gin (name_ar gin_trgm_ops);
CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id);
CREATE INDEX products_price_idx ON public.products USING btree (price_yer) WHERE is_published;
CREATE UNIQUE INDEX products_slug_key ON public.products USING btree (slug);
CREATE INDEX products_store_created_idx ON public.products USING btree (store_id, created_at DESC);
CREATE INDEX idx_profiles_primary_workspace_id ON public.profiles USING btree (primary_workspace_id);
CREATE INDEX profiles_account_status_idx ON public.profiles USING btree (account_status);
CREATE UNIQUE INDEX profiles_email_lower_uidx ON public.profiles USING btree (lower(email)) WHERE (email IS NOT NULL);
CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id);
CREATE INDEX reviews_order_id_idx ON public.reviews USING btree (order_id);
CREATE UNIQUE INDEX reviews_pkey ON public.reviews USING btree (id);
CREATE INDEX reviews_product_public_idx ON public.reviews USING btree (product_id, created_at DESC) WHERE is_published;
CREATE UNIQUE INDEX reviews_user_id_product_id_order_id_key ON public.reviews USING btree (user_id, product_id, order_id);
CREATE INDEX shipping_zones_lookup ON public.shipping_zones USING btree (workspace_id, lower(btrim(city)), lower(btrim(district))) WHERE is_active;
CREATE UNIQUE INDEX shipping_zones_pkey ON public.shipping_zones USING btree (id);
CREATE UNIQUE INDEX shipping_zones_store_city_district_key ON public.shipping_zones USING btree (workspace_id, lower(btrim(city)), lower(btrim(district)));
CREATE INDEX stock_alerts_pending_idx ON public.stock_alerts USING btree (triggered_at) WHERE ((triggered_at IS NOT NULL) AND (notified_at IS NULL));
CREATE UNIQUE INDEX stock_alerts_pkey ON public.stock_alerts USING btree (id);
CREATE UNIQUE INDEX stock_alerts_unique_idx ON public.stock_alerts USING btree (user_id, product_id, COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX idx_store_branch_inventory_product_id ON public.store_branch_inventory USING btree (product_id);
CREATE INDEX idx_store_branch_inventory_variant_id ON public.store_branch_inventory USING btree (variant_id);
CREATE UNIQUE INDEX store_branch_inventory_pkey ON public.store_branch_inventory USING btree (id);
CREATE UNIQUE INDEX store_branch_inventory_product_idx ON public.store_branch_inventory USING btree (branch_id, product_id) WHERE (variant_id IS NULL);
CREATE UNIQUE INDEX store_branch_inventory_variant_idx ON public.store_branch_inventory USING btree (branch_id, product_id, variant_id) WHERE (variant_id IS NOT NULL);
CREATE INDEX store_branch_inventory_workspace_product_idx ON public.store_branch_inventory USING btree (workspace_id, product_id);
CREATE INDEX idx_store_branches_created_by ON public.store_branches USING btree (created_by);
CREATE UNIQUE INDEX store_branches_one_primary_per_workspace ON public.store_branches USING btree (workspace_id) WHERE is_primary;
CREATE UNIQUE INDEX store_branches_pkey ON public.store_branches USING btree (id);
CREATE INDEX store_branches_workspace_active_idx ON public.store_branches USING btree (workspace_id, is_active, name);
CREATE UNIQUE INDEX store_settings_pkey ON public.store_settings USING btree (key);
CREATE INDEX idx_store_settlements_settled_by ON public.store_settlements USING btree (settled_by);
CREATE INDEX idx_store_settlements_workspace_id ON public.store_settlements USING btree (workspace_id);
CREATE UNIQUE INDEX store_settlements_pkey ON public.store_settlements USING btree (id);
CREATE UNIQUE INDEX subscription_plans_pkey ON public.subscription_plans USING btree (code);
CREATE UNIQUE INDEX support_tickets_pkey ON public.support_tickets USING btree (id);
CREATE INDEX support_tickets_user_idx ON public.support_tickets USING btree (user_id, created_at DESC);
CREATE UNIQUE INDEX workspace_member_permissions_pkey ON public.workspace_member_permissions USING btree (membership_id, permission_code);
CREATE INDEX workspace_permissions_code_idx ON public.workspace_member_permissions USING btree (permission_code);
CREATE INDEX workspace_permissions_granted_by_idx ON public.workspace_member_permissions USING btree (granted_by);
CREATE INDEX idx_workspace_members_user ON public.workspace_members USING btree (user_id);
CREATE INDEX workspace_members_invited_by_idx ON public.workspace_members USING btree (invited_by);
CREATE UNIQUE INDEX workspace_members_pkey ON public.workspace_members USING btree (id);
CREATE INDEX workspace_members_user_status_idx ON public.workspace_members USING btree (user_id, status, workspace_id);
CREATE UNIQUE INDEX workspace_members_workspace_id_user_id_key ON public.workspace_members USING btree (workspace_id, user_id);
CREATE INDEX workspace_role_permissions_code_idx ON public.workspace_role_permissions USING btree (permission_code);
CREATE UNIQUE INDEX workspace_role_permissions_pkey ON public.workspace_role_permissions USING btree (member_role, permission_code);
CREATE INDEX workspaces_owner_idx ON public.workspaces USING btree (owner_user_id);
CREATE UNIQUE INDEX workspaces_pkey ON public.workspaces USING btree (id);
CREATE UNIQUE INDEX workspaces_slug_key ON public.workspaces USING btree (slug);
