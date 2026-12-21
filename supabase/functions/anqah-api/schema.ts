import { pgTable, uuid, text, timestamp, integer, boolean, bigint, numeric, jsonb, smallint } from "npm:drizzle-orm@0.45.2/pg-core";

/**
 * أناقة (ANQAH) — Drizzle schema mirrored to the Supabase PostgreSQL project
 * cceszlvajepbwfqfzphj (public schema). Existing tables from the previous
 * souq app are reused and extended additively:
 *  - profiles.role: developer | admin | system_admin | merchant | customer | sales_* | marketing_*
 *  - workspaces = independent merchant spaces (stores) with trial + commission
 *  - workspace_members / workspace_role_permissions / workspace_member_permissions = permission inheritance
 *  - platform_commissions = developer/owner 1% commission ledger (0 during trial)
 */

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  displayName: text("display_name").notNull().default(""),
  phone: text("phone"),
  preferredCurrency: text("preferred_currency").notNull().default("YER"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  email: text("email"),
  role: text("role").notNull().default("customer"),
  accountStatus: text("account_status").notNull().default("active"),
  isVerified: boolean("is_verified").notNull().default(false),
  accountType: text("account_type").notNull().default("individual"),
  passwordHash: text("password_hash"),
  avatarColor: text("avatar_color").notNull().default("#9D2C4A"),
  primaryWorkspaceId: uuid("primary_workspace_id"),
  createdBy: uuid("created_by"),
  approvedBy: uuid("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
});

export const addresses = pgTable("addresses", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  recipientName: text("recipient_name").notNull(),
  phone: text("phone").notNull(),
  city: text("city").notNull(),
  district: text("district").notNull().default(""),
  addressLine: text("address_line").notNull(),
  landmark: text("landmark").notNull().default(""),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const appSessions = pgTable("app_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceType: text("workspace_type").notNull(),
  name: text("name").notNull(),
  slug: text("slug"),
  ownerUserId: uuid("owner_user_id").notNull(),
  status: text("status").notNull().default("pending"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  trialStartedAt: timestamp("trial_started_at", { withTimezone: true }),
  trialStartsAt: timestamp("trial_starts_at", { withTimezone: true }),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  commissionPercent: numeric("commission_percent", { precision: 5, scale: 2, mode: "number" }).notNull().default(1),
  approvedBy: uuid("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  logoUrl: text("logo_url"),
  coverUrl: text("cover_url"),
  city: text("city"),
});

export const workspaceMembers = pgTable("workspace_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
  memberRole: text("member_role").notNull(),
  status: text("status").notNull().default("active"),
  invitedBy: uuid("invited_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const permissionCatalog = pgTable("permission_catalog", {
  code: text("code").primaryKey(),
  titleAr: text("title_ar").notNull().default(""),
  descriptionAr: text("description_ar").notNull().default(""),
  delegable: boolean("delegable").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
});

export const platformPermissionGrants = pgTable("platform_permission_grants", {
  userId: uuid("user_id").notNull(),
  permissionCode: text("permission_code").notNull(),
  allowed: boolean("allowed").notNull().default(true),
  grantedBy: uuid("granted_by"),
  grantedAt: timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
});

export const workspaceRolePermissions = pgTable("workspace_role_permissions", {
  memberRole: text("member_role").notNull(),
  permissionCode: text("permission_code").notNull(),
});

export const workspaceMemberPermissions = pgTable("workspace_member_permissions", {
  membershipId: uuid("membership_id").notNull().references(() => workspaceMembers.id, { onDelete: "cascade" }),
  permissionCode: text("permission_code").notNull(),
  allowed: boolean("allowed").notNull().default(true),
  grantedBy: uuid("granted_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentId: uuid("parent_id"),
  slug: text("slug").notNull(),
  nameAr: text("name_ar").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  name: text("name").notNull(),
  description: text("description"),
  depth: smallint("depth"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  slug: text("slug").notNull(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en"),
  descriptionAr: text("description_ar").notNull().default(""),
  descriptionEn: text("description_en"),
  priceYer: bigint("price_yer", { mode: "number" }).notNull(),
  compareAtPriceYer: bigint("compare_at_price_yer", { mode: "number" }),
  images: text("images").array().notNull().default([]),
  stockQuantity: integer("stock_quantity").notNull().default(0),
  averageRating: numeric("average_rating", { mode: "number" }).notNull().default(0),
  reviewCount: integer("review_count").notNull().default(0),
  isFeatured: boolean("is_featured").notNull().default(false),
  isPublished: boolean("is_published").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  storeId: uuid("store_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  brand: text("brand"),
  productType: text("product_type"),
  gender: text("gender"),
  condition: text("condition").notNull().default("new"),
  material: text("material"),
  salesCount: integer("sales_count").notNull().default(0),
  colors: text("colors").notNull().default(""),
  sizes: text("sizes").notNull().default(""),
});

export const productVariants = pgTable("product_variants", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  sku: text("sku"),
  sizeLabel: text("size_label"),
  colorLabel: text("color_label"),
  stockQuantity: integer("stock_quantity").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  colorHex: text("color_hex"),
  imageUrl: text("image_url"),
  barcode: text("barcode"),
});

export const cartItems = pgTable("cart_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  variantId: uuid("variant_id"),
  quantity: integer("quantity").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  sizeLabel: text("size_label").notNull().default(""),
  colorLabel: text("color_label").notNull().default(""),
});

export const favorites = pgTable("favorites", {
  userId: uuid("user_id").notNull(),
  productId: uuid("product_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderNumber: text("order_number").notNull(),
  userId: uuid("user_id").notNull(),
  status: text("status").notNull().default("awaiting_confirmation"),
  paymentMethod: text("payment_method").notNull().default("cash_on_delivery"),
  currency: text("currency").notNull().default("YER"),
  subtotalYer: bigint("subtotal_yer", { mode: "number" }),
  shippingYer: bigint("shipping_yer", { mode: "number" }),
  totalYer: bigint("total_yer", { mode: "number" }),
  shippingAddress: jsonb("shipping_address"),
  customerNote: text("customer_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  storeId: uuid("store_id"),
  discountYer: bigint("discount_yer", { mode: "number" }),
  couponCode: text("coupon_code"),
  carrier: text("carrier"),
  trackingNumber: text("tracking_number"),
  fulfillmentBranchId: uuid("fulfillment_branch_id"),
});

export const orderItems = pgTable("order_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  productId: uuid("product_id"),
  variantId: uuid("variant_id"),
  productNameAr: text("product_name_ar").notNull(),
  imageUrl: text("image_url"),
  variantLabel: text("variant_label"),
  unitPriceYer: bigint("unit_price_yer", { mode: "number" }).notNull(),
  quantity: integer("quantity").notNull().default(1),
  lineTotalYer: bigint("line_total_yer", { mode: "number" }),
  storeId: uuid("store_id"),
});

export const orderEvents = pgTable("order_events", {
  id: bigint("id", { mode: "number" }).primaryKey(),
  orderId: uuid("order_id").notNull(),
  eventType: text("event_type").notNull().default("status_changed"),
  status: text("status"),
  note: text("note"),
  actorUserId: uuid("actor_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const reviews = pgTable("reviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id"),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  orderId: uuid("order_id"),
  rating: smallint("rating").notNull().default(5),
  reviewText: text("review_text").notNull().default(""),
  images: jsonb("images").notNull().default([]),
  isPublished: boolean("is_published").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const reviewReports = pgTable("review_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reviewId: uuid("review_id").notNull(),
  reporterId: uuid("reporter_id").notNull(),
  reason: text("reason").notNull(),
  details: text("details"),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  resolvedBy: uuid("resolved_by"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  type: text("type").notNull().default("info"),
  titleAr: text("title_ar").notNull().default(""),
  bodyAr: text("body_ar").notNull().default(""),
  targetType: text("target_type"),
  targetId: uuid("target_id"),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const auditLog = pgTable("audit_log", {
  id: bigint("id", { mode: "number" }).primaryKey(),
  actorUserId: uuid("actor_user_id"),
  workspaceId: uuid("workspace_id"),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: uuid("target_id"),
  details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const accountRequests = pgTable("account_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id"),
  requestedRole: text("requested_role").notNull().default("merchant"),
  workspaceId: uuid("workspace_id"),
  fullName: text("full_name"),
  phone: text("phone"),
  note: text("note"),
  status: text("status").notNull().default("pending"),
  reviewedBy: uuid("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const storeSettings = pgTable("store_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const coupons = pgTable("coupons", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  code: text("code").notNull(),
  discountPercent: numeric("discount_percent", { precision: 5, scale: 2, mode: "number" }).notNull().default(10),
  maxDiscountYer: bigint("max_discount_yer", { mode: "number" }),
  minSubtotalYer: bigint("min_subtotal_yer", { mode: "number" }),
  usageLimit: integer("usage_limit"),
  usedCount: integer("used_count").notNull().default(0),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const couponRedemptions = pgTable("coupon_redemptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  couponId: uuid("coupon_id").references(() => coupons.id, { onDelete: "cascade" }),
  workspaceId: uuid("workspace_id"),
  orderId: uuid("order_id"),
  userId: uuid("user_id"),
  discountYer: bigint("discount_yer", { mode: "number" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const platformCommissions = pgTable("platform_commissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "set null" }),
  merchantUserId: uuid("merchant_user_id"),
  grossAmountYer: bigint("gross_amount_yer", { mode: "number" }).notNull().default(0),
  commissionPercent: numeric("commission_percent", { precision: 5, scale: 2, mode: "number" }).notNull().default(1),
  commissionAmountYer: bigint("commission_amount_yer", { mode: "number" }).notNull().default(0),
  duringTrial: boolean("during_trial").notNull().default(false),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  status: text("status").notNull().default("recorded"),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
