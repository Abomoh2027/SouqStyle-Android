export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_requests: {
        Row: {
          created_at: string
          full_name: string
          id: string
          note: string
          phone: string | null
          requested_role: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          id?: string
          note?: string
          phone?: string | null
          requested_role: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          note?: string
          phone?: string | null
          requested_role?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_requests_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      account_subscriptions: {
        Row: {
          cancelled_at: string | null
          created_at: string
          ends_at: string
          id: string
          plan_code: string
          started_at: string
          status: string
          trial_ends_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          ends_at: string
          id?: string
          plan_code: string
          started_at?: string
          status?: string
          trial_ends_at?: string | null
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          plan_code?: string
          started_at?: string
          status?: string
          trial_ends_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["code"]
          },
        ]
      }
      addresses: {
        Row: {
          address_line: string
          city: string
          created_at: string
          district: string
          id: string
          is_default: boolean
          landmark: string
          phone: string
          recipient_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          city: string
          created_at?: string
          district?: string
          id?: string
          is_default?: boolean
          landmark?: string
          phone: string
          recipient_name: string
          user_id: string
        }
        Update: {
          address_line?: string
          city?: string
          created_at?: string
          district?: string
          id?: string
          is_default?: boolean
          landmark?: string
          phone?: string
          recipient_name?: string
          user_id?: string
        }
        Relationships: []
      }
      app_crash_reports: {
        Row: {
          android_version: string | null
          app_version: string | null
          created_at: string
          device: string | null
          id: string
          kind: string
          message: string | null
          stack: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          android_version?: string | null
          app_version?: string | null
          created_at?: string
          device?: string | null
          id?: string
          kind?: string
          message?: string | null
          stack?: string | null
          user_id?: string | null
        }
        Update: {
          android_version?: string | null
          app_version?: string | null
          created_at?: string
          device?: string | null
          id?: string
          kind?: string
          message?: string | null
          stack?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_login_attempts: {
        Row: {
          fails: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          fails?: number
          key: string
          window_start?: string
        }
        Update: {
          fails?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      app_sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: number
          target_id: string | null
          target_type: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          target_id?: string | null
          target_type: string
          workspace_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          target_id?: string | null
          target_type?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          color_label: string
          created_at: string
          id: string
          product_id: string
          quantity: number
          size_label: string
          updated_at: string
          user_id: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          color_label?: string
          created_at?: string
          id?: string
          product_id: string
          quantity: number
          size_label?: string
          updated_at?: string
          user_id: string
          variant_id?: string | null
        }
        Update: {
          color_label?: string
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          size_label?: string
          updated_at?: string
          user_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          deleted_at: string | null
          depth: number
          description: string | null
          id: string
          is_active: boolean
          name: string
          name_ar: string
          parent_id: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          depth?: number
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          name_ar: string
          parent_id?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          depth?: number
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          name_ar?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "vw_categories_with_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string
          discount_yer: number
          id: string
          order_id: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          coupon_id: string
          created_at?: string
          discount_yer: number
          id?: string
          order_id: string
          user_id: string
          workspace_id: string
        }
        Update: {
          coupon_id?: string
          created_at?: string
          discount_yer?: number
          id?: string
          order_id?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          created_at: string
          created_by: string
          discount_percent: number
          ends_at: string | null
          id: string
          is_active: boolean
          max_discount_yer: number | null
          min_subtotal_yer: number
          starts_at: string
          usage_limit: number | null
          used_count: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          discount_percent: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_yer?: number | null
          min_subtotal_yer?: number
          starts_at?: string
          usage_limit?: number | null
          used_count?: number
          workspace_id: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          discount_percent?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_yer?: number | null
          min_subtotal_yer?: number
          starts_at?: string
          usage_limit?: number | null
          used_count?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupons_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          product_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          actor_user_id: string | null
          branch_id: string | null
          created_at: string
          id: string
          note: string
          order_id: string | null
          product_id: string
          quantity_delta: number
          reason: string
          variant_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          branch_id?: string | null
          created_at?: string
          id?: string
          note?: string
          order_id?: string | null
          product_id: string
          quantity_delta: number
          reason: string
          variant_id?: string | null
          workspace_id: string
        }
        Update: {
          actor_user_id?: string | null
          branch_id?: string | null
          created_at?: string
          id?: string
          note?: string
          order_id?: string | null
          product_id?: string
          quantity_delta?: number
          reason?: string
          variant_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "store_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_campaigns: {
        Row: {
          campaign_code: string
          click_count: number
          created_at: string
          created_by: string
          ends_at: string | null
          id: string
          starts_at: string
          status: string
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_code: string
          click_count?: number
          created_at?: string
          created_by: string
          ends_at?: string | null
          id?: string
          starts_at?: string
          status?: string
          title: string
          workspace_id: string
        }
        Update: {
          campaign_code?: string
          click_count?: number
          created_at?: string
          created_by?: string
          ends_at?: string | null
          id?: string
          starts_at?: string
          status?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body_ar: string
          body_en: string | null
          created_at: string
          id: string
          is_read: boolean
          target_id: string | null
          target_type: string | null
          title_ar: string
          title_en: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body_ar?: string
          body_en?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          target_id?: string | null
          target_type?: string | null
          title_ar: string
          title_en?: string | null
          type?: string
          user_id: string
        }
        Update: {
          body_ar?: string
          body_en?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          target_id?: string | null
          target_type?: string | null
          title_ar?: string
          title_en?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          created_at: string
          created_by: string
          discount_percent: number
          ends_at: string | null
          id: string
          is_active: boolean
          product_id: string
          starts_at: string
          title_ar: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          discount_percent: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          product_id: string
          starts_at?: string
          title_ar: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          discount_percent?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          product_id?: string
          starts_at?: string
          title_ar?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      order_branch_allocations: {
        Row: {
          assigned_at: string | null
          assigned_by: string | null
          branch_id: string | null
          branch_stock_deducted: boolean
          created_at: string
          is_legacy: boolean
          order_id: string
          order_item_id: string
          product_id: string
          quantity: number
          status: string
          variant_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_by?: string | null
          branch_id?: string | null
          branch_stock_deducted?: boolean
          created_at?: string
          is_legacy?: boolean
          order_id: string
          order_item_id: string
          product_id: string
          quantity: number
          status?: string
          variant_id?: string | null
          workspace_id: string
        }
        Update: {
          assigned_at?: string | null
          assigned_by?: string | null
          branch_id?: string | null
          branch_stock_deducted?: boolean
          created_at?: string
          is_legacy?: boolean
          order_id?: string
          order_item_id?: string
          product_id?: string
          quantity?: number
          status?: string
          variant_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_branch_allocations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "store_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_branch_allocations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_branch_allocations_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_branch_allocations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_branch_allocations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_branch_allocations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_branch_allocations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      order_commissions: {
        Row: {
          campaign_id: string | null
          commission_amount_yer: number
          commission_percent: number
          created_at: string
          id: string
          marketer_id: string
          order_id: string
          status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          commission_amount_yer?: number
          commission_percent?: number
          created_at?: string
          id?: string
          marketer_id: string
          order_id: string
          status?: string
          workspace_id: string
        }
        Update: {
          campaign_id?: string | null
          commission_amount_yer?: number
          commission_percent?: number
          created_at?: string
          id?: string
          marketer_id?: string
          order_id?: string
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_commissions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_commissions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_commissions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_user_id: string | null
          created_at: string
          event_type: string
          id: number
          note: string
          order_id: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          event_type: string
          id?: never
          note?: string
          order_id: string
          status?: string | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          event_type?: string
          id?: never
          note?: string
          order_id?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          image_url: string | null
          line_total_yer: number | null
          order_id: string
          product_id: string | null
          product_name_ar: string
          quantity: number
          store_id: string | null
          unit_price_yer: number
          variant_id: string | null
          variant_label: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          image_url?: string | null
          line_total_yer?: never
          order_id: string
          product_id?: string | null
          product_name_ar: string
          quantity: number
          store_id?: string | null
          unit_price_yer: number
          variant_id?: string | null
          variant_label?: string
        }
        Update: {
          id?: string
          image_url?: string | null
          line_total_yer?: never
          order_id?: string
          product_id?: string | null
          product_name_ar?: string
          quantity?: number
          store_id?: string | null
          unit_price_yer?: number
          variant_id?: string | null
          variant_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          amount_yer: number
          collected_at: string
          collected_by: string | null
          created_at: string
          id: string
          method: string
          order_id: string
          reference: string
          status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_yer: number
          collected_at?: string
          collected_by?: string | null
          created_at?: string
          id?: string
          method: string
          order_id: string
          reference?: string
          status?: string
          workspace_id: string
        }
        Update: {
          amount_yer?: number
          collected_at?: string
          collected_by?: string | null
          created_at?: string
          id?: string
          method?: string
          order_id?: string
          reference?: string
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_payments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      order_return_items: {
        Row: {
          order_item_id: string
          quantity: number
          refund_amount_yer: number
          return_id: string
        }
        ComputedFields: never
        Insert: {
          order_item_id: string
          quantity: number
          refund_amount_yer: number
          return_id: string
        }
        Update: {
          order_item_id?: string
          quantity?: number
          refund_amount_yer?: number
          return_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_return_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "order_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      order_returns: {
        Row: {
          customer_note: string
          id: string
          order_id: string
          reason: string
          refund_amount_yer: number
          refund_marked_at: string | null
          refund_marked_by: string | null
          refund_reference: string | null
          refund_status: string
          requested_at: string
          review_note: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          store_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          customer_note?: string
          id?: string
          order_id: string
          reason: string
          refund_amount_yer?: number
          refund_marked_at?: string | null
          refund_marked_by?: string | null
          refund_reference?: string | null
          refund_status?: string
          requested_at?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          store_id: string
          user_id: string
        }
        Update: {
          customer_note?: string
          id?: string
          order_id?: string
          reason?: string
          refund_amount_yer?: number
          refund_marked_at?: string | null
          refund_marked_by?: string | null
          refund_reference?: string | null
          refund_status?: string
          requested_at?: string
          review_note?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          store_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_returns_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          carrier: string | null
          coupon_code: string | null
          created_at: string
          currency: string
          customer_note: string
          discount_yer: number
          fulfillment_branch_id: string | null
          id: string
          order_number: string
          payment_method: string
          shipping_address: NonNullable<Json>
          shipping_yer: number | null
          status: string
          store_id: string | null
          subtotal_yer: number
          total_yer: number | null
          tracking_number: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          coupon_code?: string | null
          created_at?: string
          currency?: string
          customer_note?: string
          discount_yer?: number
          fulfillment_branch_id?: string | null
          id?: string
          order_number: string
          payment_method?: string
          shipping_address: NonNullable<Json>
          shipping_yer?: number | null
          status?: string
          store_id?: string | null
          subtotal_yer: number
          total_yer?: number | null
          tracking_number?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          carrier?: string | null
          coupon_code?: string | null
          created_at?: string
          currency?: string
          customer_note?: string
          discount_yer?: number
          fulfillment_branch_id?: string | null
          id?: string
          order_number?: string
          payment_method?: string
          shipping_address?: NonNullable<Json>
          shipping_yer?: number | null
          status?: string
          store_id?: string | null
          subtotal_yer?: number
          total_yer?: number | null
          tracking_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_fulfillment_branch_id_fkey"
            columns: ["fulfillment_branch_id"]
            isOneToOne: false
            referencedRelation: "store_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_proofs: {
        Row: {
          amount_yer: number
          created_at: string
          id: string
          image_path: string
          method: string | null
          order_id: string
          reference: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          store_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_yer: number
          created_at?: string
          id?: string
          image_path: string
          method?: string | null
          order_id: string
          reference?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          store_id?: string | null
          user_id: string
        }
        Update: {
          amount_yer?: number
          created_at?: string
          id?: string
          image_path?: string
          method?: string | null
          order_id?: string
          reference?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          store_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_proofs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      permission_catalog: {
        Row: {
          code: string
          delegable: boolean
          description_ar: string
          is_active: boolean
          title_ar: string
        }
        ComputedFields: never
        Insert: {
          code: string
          delegable?: boolean
          description_ar?: string
          is_active?: boolean
          title_ar: string
        }
        Update: {
          code?: string
          delegable?: boolean
          description_ar?: string
          is_active?: boolean
          title_ar?: string
        }
        Relationships: []
      }
      platform_commissions: {
        Row: {
          commission_amount_yer: number
          commission_percent: number
          created_at: string
          during_trial: boolean
          gross_amount_yer: number
          id: string
          merchant_user_id: string | null
          notes: string
          order_id: string | null
          status: string
          trial_ends_at: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          commission_amount_yer?: number
          commission_percent?: number
          created_at?: string
          during_trial?: boolean
          gross_amount_yer?: number
          id?: string
          merchant_user_id?: string | null
          notes?: string
          order_id?: string | null
          status?: string
          trial_ends_at?: string | null
          workspace_id?: string | null
        }
        Update: {
          commission_amount_yer?: number
          commission_percent?: number
          created_at?: string
          during_trial?: boolean
          gross_amount_yer?: number
          id?: string
          merchant_user_id?: string | null
          notes?: string
          order_id?: string | null
          status?: string
          trial_ends_at?: string | null
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_commissions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_commissions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_fee_adjustments: {
        Row: {
          created_at: string
          fee_id: string
          fee_reversal_yer: number
          id: string
          refund_amount_yer: number
          return_id: string
          settled_fee_reversal_yer: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fee_id: string
          fee_reversal_yer: number
          id?: string
          refund_amount_yer: number
          return_id: string
          settled_fee_reversal_yer?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          fee_id?: string
          fee_reversal_yer?: number
          id?: string
          refund_amount_yer?: number
          return_id?: string
          settled_fee_reversal_yer?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_fee_adjustments_fee_id_fkey"
            columns: ["fee_id"]
            isOneToOne: false
            referencedRelation: "platform_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_fee_adjustments_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: true
            referencedRelation: "order_returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_fee_adjustments_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_fees: {
        Row: {
          commission_rate: number
          created_at: string
          fee_amount_yer: number
          id: string
          order_id: string
          sale_amount_yer: number
          settlement_id: string | null
          status: string
          trial_exempt: boolean
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          commission_rate: number
          created_at?: string
          fee_amount_yer: number
          id?: string
          order_id: string
          sale_amount_yer: number
          settlement_id?: string | null
          status?: string
          trial_exempt?: boolean
          workspace_id: string
        }
        Update: {
          commission_rate?: number
          created_at?: string
          fee_amount_yer?: number
          id?: string
          order_id?: string
          sale_amount_yer?: number
          settlement_id?: string | null
          status?: string
          trial_exempt?: boolean
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_fees_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_fees_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "store_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_fees_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_permission_grants: {
        Row: {
          allowed: boolean
          granted_at: string
          granted_by: string | null
          permission_code: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          granted_at?: string
          granted_by?: string | null
          permission_code: string
          user_id: string
        }
        Update: {
          allowed?: boolean
          granted_at?: string
          granted_by?: string | null
          permission_code?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_permission_grants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_policy: {
        Row: {
          commission_rate: number
          id: boolean
          trial_months: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_rate?: number
          id?: boolean
          trial_months?: number
          updated_at?: string
        }
        Update: {
          commission_rate?: number
          id?: boolean
          trial_months?: number
          updated_at?: string
        }
        Relationships: []
      }
      product_media: {
        Row: {
          color_label: string | null
          created_at: string
          id: string
          media_type: string
          product_id: string
          sort_order: number
          url: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          color_label?: string | null
          created_at?: string
          id?: string
          media_type?: string
          product_id: string
          sort_order?: number
          url: string
          variant_id?: string | null
        }
        Update: {
          color_label?: string | null
          created_at?: string
          id?: string
          media_type?: string
          product_id?: string
          sort_order?: number
          url?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          barcode: string | null
          color_hex: string | null
          color_label: string | null
          id: string
          image_url: string | null
          is_active: boolean
          product_id: string
          size_label: string | null
          sku: string | null
          stock_quantity: number
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          color_hex?: string | null
          color_label?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          product_id: string
          size_label?: string | null
          sku?: string | null
          stock_quantity?: number
        }
        Update: {
          barcode?: string | null
          color_hex?: string | null
          color_label?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          product_id?: string
          size_label?: string | null
          sku?: string | null
          stock_quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          archived_at: string | null
          archived_stock: number | null
          average_rating: number
          brand: string | null
          care_instructions: string | null
          category_id: string
          colors: string
          compare_at_price_yer: number | null
          condition: string
          created_at: string
          description_ar: string
          description_en: string | null
          gender: string | null
          id: string
          images: string[]
          is_featured: boolean
          is_published: boolean
          material: string | null
          name_ar: string
          name_en: string | null
          price_yer: number
          product_type: string | null
          review_count: number
          sales_count: number
          size_chart: Json | null
          sizes: string
          slug: string
          stock_quantity: number
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_stock?: number | null
          average_rating?: number
          brand?: string | null
          care_instructions?: string | null
          category_id: string
          colors?: string
          compare_at_price_yer?: number | null
          condition?: string
          created_at?: string
          description_ar?: string
          description_en?: string | null
          gender?: string | null
          id?: string
          images?: string[]
          is_featured?: boolean
          is_published?: boolean
          material?: string | null
          name_ar: string
          name_en?: string | null
          price_yer: number
          product_type?: string | null
          review_count?: number
          sales_count?: number
          size_chart?: Json | null
          sizes?: string
          slug: string
          stock_quantity?: number
          store_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          archived_stock?: number | null
          average_rating?: number
          brand?: string | null
          care_instructions?: string | null
          category_id?: string
          colors?: string
          compare_at_price_yer?: number | null
          condition?: string
          created_at?: string
          description_ar?: string
          description_en?: string | null
          gender?: string | null
          id?: string
          images?: string[]
          is_featured?: boolean
          is_published?: boolean
          material?: string | null
          name_ar?: string
          name_en?: string | null
          price_yer?: number
          product_type?: string | null
          review_count?: number
          sales_count?: number
          size_chart?: Json | null
          sizes?: string
          slug?: string
          stock_quantity?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "vw_categories_with_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: string
          account_type: string
          approved_at: string | null
          approved_by: string | null
          avatar_color: string
          created_at: string
          created_by: string | null
          display_name: string
          email: string | null
          id: string
          is_verified: boolean
          last_login_at: string | null
          must_change_password: boolean
          password_hash: string | null
          phone: string | null
          preferred_currency: string
          primary_workspace_id: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          account_type?: string
          approved_at?: string | null
          approved_by?: string | null
          avatar_color?: string
          created_at?: string
          created_by?: string | null
          display_name?: string
          email?: string | null
          id: string
          is_verified?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          password_hash?: string | null
          phone?: string | null
          preferred_currency?: string
          primary_workspace_id?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          account_status?: string
          account_type?: string
          approved_at?: string | null
          approved_by?: string | null
          avatar_color?: string
          created_at?: string
          created_by?: string | null
          display_name?: string
          email?: string | null
          id?: string
          is_verified?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          password_hash?: string | null
          phone?: string | null
          preferred_currency?: string
          primary_workspace_id?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_primary_workspace_id_fkey"
            columns: ["primary_workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          created_at: string
          id: string
          images: NonNullable<Json>
          is_published: boolean
          merchant_reply: string | null
          merchant_reply_at: string | null
          merchant_reply_by: string | null
          order_id: string
          product_id: string
          rating: number
          review_text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          images?: NonNullable<Json>
          is_published?: boolean
          merchant_reply?: string | null
          merchant_reply_at?: string | null
          merchant_reply_by?: string | null
          order_id: string
          product_id: string
          rating: number
          review_text?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          images?: NonNullable<Json>
          is_published?: boolean
          merchant_reply?: string | null
          merchant_reply_at?: string | null
          merchant_reply_by?: string | null
          order_id?: string
          product_id?: string
          rating?: number
          review_text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_zones: {
        Row: {
          city: string
          created_at: string
          days_max: number | null
          days_min: number | null
          district: string
          fee_yer: number
          id: string
          is_active: boolean
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          days_max?: number | null
          days_min?: number | null
          district?: string
          fee_yer: number
          id?: string
          is_active?: boolean
          workspace_id: string
        }
        Update: {
          city?: string
          created_at?: string
          days_max?: number | null
          days_min?: number | null
          district?: string
          fee_yer?: number
          id?: string
          is_active?: boolean
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipping_zones_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_alerts: {
        Row: {
          created_at: string
          id: string
          notified_at: string | null
          product_id: string
          triggered_at: string | null
          user_id: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notified_at?: string | null
          product_id: string
          triggered_at?: string | null
          user_id: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          notified_at?: string | null
          product_id?: string
          triggered_at?: string | null
          user_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      store_branch_inventory: {
        Row: {
          branch_id: string
          id: string
          product_id: string
          quantity: number
          updated_at: string
          variant_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          id?: string
          product_id: string
          quantity?: number
          updated_at?: string
          variant_id?: string | null
          workspace_id: string
        }
        Update: {
          branch_id?: string
          id?: string
          product_id?: string
          quantity?: number
          updated_at?: string
          variant_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_branch_inventory_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "store_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_branch_inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_branch_inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products_priced"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_branch_inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_branch_inventory_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      store_branches: {
        Row: {
          address: string
          city: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_primary: boolean
          name: string
          phone: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          city?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_primary?: boolean
          name: string
          phone?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_primary?: boolean
          name?: string
          phone?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_branches_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      store_settlements: {
        Row: {
          fee_count: number
          id: string
          net_fee_yer: number
          reference: string
          settled_at: string
          settled_by: string | null
          total_fee_yer: number
          total_reversal_yer: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          fee_count: number
          id?: string
          net_fee_yer: number
          reference: string
          settled_at?: string
          settled_by?: string | null
          total_fee_yer: number
          total_reversal_yer?: number
          workspace_id: string
        }
        Update: {
          fee_count?: number
          id?: string
          net_fee_yer?: number
          reference?: string
          settled_at?: string
          settled_by?: string | null
          total_fee_yer?: number
          total_reversal_yer?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_settlements_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          code: string
          created_at: string
          description_ar: string
          interval_days: number
          is_active: boolean
          name_ar: string
          price_yer: number
          sort_order: number
          trial_days: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description_ar?: string
          interval_days?: number
          is_active?: boolean
          name_ar: string
          price_yer?: number
          sort_order?: number
          trial_days?: number
        }
        Update: {
          code?: string
          created_at?: string
          description_ar?: string
          interval_days?: number
          is_active?: boolean
          name_ar?: string
          price_yer?: number
          sort_order?: number
          trial_days?: number
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          message: string
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workspace_member_permissions: {
        Row: {
          allowed: boolean
          granted_by: string
          membership_id: string
          permission_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed: boolean
          granted_by: string
          membership_id: string
          permission_code: string
          updated_at?: string
        }
        Update: {
          allowed?: boolean
          granted_by?: string
          membership_id?: string
          permission_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_member_permissions_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "workspace_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_member_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permission_catalog"
            referencedColumns: ["code"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          member_role: string
          status: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          member_role: string
          status?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          member_role?: string
          status?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_role_permissions: {
        Row: {
          member_role: string
          permission_code: string
        }
        ComputedFields: never
        Insert: {
          member_role: string
          permission_code: string
        }
        Update: {
          member_role?: string
          permission_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_role_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permission_catalog"
            referencedColumns: ["code"]
          },
        ]
      }
      workspaces: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          city: string | null
          commission_percent: number
          cover_url: string | null
          created_at: string
          id: string
          logo_url: string | null
          metadata: NonNullable<Json>
          name: string
          owner_user_id: string
          slug: string | null
          status: string
          trial_ends_at: string | null
          trial_started_at: string | null
          trial_starts_at: string | null
          updated_at: string
          workspace_type: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          city?: string | null
          commission_percent?: number
          cover_url?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          metadata?: NonNullable<Json>
          name: string
          owner_user_id: string
          slug?: string | null
          status?: string
          trial_ends_at?: string | null
          trial_started_at?: string | null
          trial_starts_at?: string | null
          updated_at?: string
          workspace_type: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          city?: string | null
          commission_percent?: number
          cover_url?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          metadata?: NonNullable<Json>
          name?: string
          owner_user_id?: string
          slug?: string | null
          status?: string
          trial_ends_at?: string | null
          trial_started_at?: string | null
          trial_starts_at?: string | null
          updated_at?: string
          workspace_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      products_priced: {
        Row: {
          average_rating: number | null
          brand: string | null
          category_id: string | null
          colors: string | null
          compare_at_price_yer: number | null
          condition: string | null
          created_at: string | null
          description_ar: string | null
          description_en: string | null
          discount_percent: number | null
          final_price_yer: number | null
          gender: string | null
          id: string | null
          images: string[] | null
          is_featured: boolean | null
          is_published: boolean | null
          material: string | null
          name_ar: string | null
          name_en: string | null
          price_yer: number | null
          review_count: number | null
          sales_count: number | null
          sizes: string | null
          slug: string | null
          stock_quantity: number | null
          store_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "vw_categories_with_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_categories_with_counts: {
        Row: {
          children_count: number | null
          depth: number | null
          id: string | null
          is_active: boolean | null
          name: string | null
          parent_id: string | null
          slug: string | null
        }
        ComputedFields: never
        Insert: {
          children_count?: never
          depth?: number | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          parent_id?: string | null
          slug?: string | null
        }
        Update: {
          children_count?: never
          depth?: number | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          parent_id?: string | null
          slug?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "vw_categories_with_counts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_workspace_member: {
        Args: { p_email: string; p_member_role: string; p_workspace_id: string }
        Returns: string
      }
      adjust_store_branch_inventory: {
        Args: {
          p_branch_id: string
          p_delta: number
          p_note?: string
          p_product_id: string
          p_variant_id: string
        }
        Returns: number
      }
      adjust_workspace_inventory: {
        Args: {
          p_delta: number
          p_note?: string
          p_product_id: string
          p_variant_id: string
        }
        Returns: number
      }
      assign_order_branch: {
        Args: { p_branch_id: string; p_order_id: string }
        Returns: boolean
      }
      cancel_my_order: { Args: { p_order_id: string }; Returns: boolean }
      create_store_branch: {
        Args: {
          p_address?: string
          p_city?: string
          p_name: string
          p_phone?: string
          p_workspace_id: string
        }
        Returns: string
      }
      create_store_workspace: {
        Args: { p_name: string; p_slug?: string }
        Returns: string
      }
      delete_my_account: { Args: { p_confirm?: string }; Returns: string }
      delete_product_permanently: {
        Args: { p_product_id: string }
        Returns: Json
      }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      fn_category_breadcrumb: {
        Args: { p_id: string }
        Returns: {
          id: string
          lvl: number
          name: string
        }[]
      }
      fn_category_subtree: {
        Args: { p_root_id?: string }
        Returns: {
          depth: number
          id: string
          lvl: number
          name: string
          parent_id: string
          path: string
          slug: string
        }[]
      }
      has_platform_permission: {
        Args: { p_permission: string }
        Returns: boolean
      }
      inventory_discrepancies: {
        Args: { p_workspace_id: string }
        Returns: {
          branch_stock: number
          catalog_stock: number
          product_id: string
          product_name: string
          variant_id: string
          variant_label: string
        }[]
      }
      is_backend_caller: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_active_stores: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          slug: string
        }[]
      }
      list_workspace_reviews: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          name: string
          owner_display_name: string
          owner_email: string
          owner_user_id: string
          status: string
          workspace_id: string
        }[]
      }
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      my_account_context: { Args: Record<PropertyKey, never>; Returns: Json }
      my_workspace_permissions: {
        Args: { p_workspace_id: string }
        Returns: string[]
      }
      my_workspaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          effective_permissions: string[]
          is_owner: boolean
          member_role: string
          name: string
          status: string
          workspace_id: string
          workspace_type: string
        }[]
      }
      normalize_ar: { Args: { p: string }; Returns: string }
      place_order: {
        Args: {
          p_address_id: string
          p_coupon_code?: string
          p_customer_note?: string
          p_payment_method?: string
        }
        Returns: string
      }
      preview_coupon: {
        Args: { p_code: string; p_store_id: string; p_subtotal: number }
        Returns: Json
      }
      record_app_activity: {
        Args: { p_action: string; p_target_id?: string; p_target_type?: string }
        Returns: boolean
      }
      record_order_payment: {
        Args: {
          p_amount_yer: number
          p_method: string
          p_order_id: string
          p_reference?: string
        }
        Returns: string
      }
      record_order_return_refund: {
        Args: { p_reference: string; p_return_id: string }
        Returns: boolean
      }
      related_products: {
        Args: { p_limit?: number; p_product_id: string }
        Returns: {
          average_rating: number | null
          brand: string | null
          category_id: string | null
          colors: string | null
          compare_at_price_yer: number | null
          condition: string | null
          created_at: string | null
          description_ar: string | null
          description_en: string | null
          discount_percent: number | null
          final_price_yer: number | null
          gender: string | null
          id: string | null
          images: string[] | null
          is_featured: boolean | null
          is_published: boolean | null
          material: string | null
          name_ar: string | null
          name_en: string | null
          price_yer: number | null
          review_count: number | null
          sales_count: number | null
          sizes: string | null
          slug: string | null
          stock_quantity: number | null
          store_id: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "products_priced"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      request_order_return: {
        Args: {
          p_customer_note?: string
          p_items: Json
          p_order_id: string
          p_reason: string
        }
        Returns: string
      }
      request_workspace_role: {
        Args: {
          p_full_name?: string
          p_note?: string
          p_phone?: string
          p_requested_role: string
          p_workspace_id?: string
        }
        Returns: string
      }
      review_account_request: {
        Args: { p_approve: boolean; p_note?: string; p_request_id: string }
        Returns: undefined
      }
      review_order_return: {
        Args: { p_decision: string; p_note?: string; p_return_id: string }
        Returns: boolean
      }
      review_payment_proof: {
        Args: { p_decision: string; p_note?: string; p_proof_id: string }
        Returns: boolean
      }
      review_workspace: {
        Args: { p_note?: string; p_status: string; p_workspace_id: string }
        Returns: undefined
      }
      search_products: {
        Args: {
          p_category?: string
          p_color?: string
          p_condition?: string
          p_gender?: string
          p_limit?: number
          p_max_price?: number
          p_min_price?: number
          p_offset?: number
          p_query?: string
          p_size?: string
          p_sort?: string
          p_store_id?: string
        }
        Returns: {
          average_rating: number | null
          brand: string | null
          category_id: string | null
          colors: string | null
          compare_at_price_yer: number | null
          condition: string | null
          created_at: string | null
          description_ar: string | null
          description_en: string | null
          discount_percent: number | null
          final_price_yer: number | null
          gender: string | null
          id: string | null
          images: string[] | null
          is_featured: boolean | null
          is_published: boolean | null
          material: string | null
          name_ar: string | null
          name_en: string | null
          price_yer: number | null
          review_count: number | null
          sales_count: number | null
          sizes: string | null
          slug: string | null
          stock_quantity: number | null
          store_id: string | null
          updated_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "products_priced"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_suggestions: {
        Args: { p_limit?: number; p_prefix: string }
        Returns: {
          kind: string
          suggestion: string
        }[]
      }
      set_order_shipping: {
        Args: { p_order_id: string; p_shipping_yer: number }
        Returns: boolean
      }
      set_order_tracking: {
        Args: {
          p_carrier: string
          p_order_id: string
          p_tracking_number: string
        }
        Returns: boolean
      }
      set_platform_role: {
        Args: { p_role: string; p_user_id: string }
        Returns: undefined
      }
      set_workspace_member_permission: {
        Args: {
          p_allowed: boolean
          p_membership_id: string
          p_permission_code: string
        }
        Returns: undefined
      }
      settle_platform_fees: {
        Args: { p_reference: string; p_workspace_id: string }
        Returns: string
      }
      shipping_fee_for: {
        Args: { p_city: string; p_store_id: string }
        Returns: number
      }
      store_public_profile: { Args: { p_store_id: string }; Returns: Json }
      store_sales_report: {
        Args: { p_days?: number; p_workspace_id: string }
        Returns: Json
      }
      track_campaign_click: {
        Args: { p_campaign_code: string }
        Returns: boolean
      }
      transfer_store_branch_inventory: {
        Args: {
          p_note?: string
          p_product_id: string
          p_quantity: number
          p_source_branch_id: string
          p_target_branch_id: string
          p_variant_id: string
        }
        Returns: boolean
      }
      update_workspace_order_status: {
        Args: { p_new_status: string; p_order_id: string }
        Returns: boolean
      }
      workspace_platform_fee_summary: {
        Args: { p_workspace_id: string }
        Returns: Json
      }
      workspace_summary: { Args: { p_workspace_id: string }; Returns: Json }
      workspace_team: {
        Args: { p_workspace_id: string }
        Returns: {
          display_name: string
          effective_permissions: string[]
          email: string
          member_role: string
          membership_id: string
          status: string
          user_id: string
        }[]
      }
      zy_account_context: { Args: Record<PropertyKey, never>; Returns: Json }
      zy_admin_audit: {
        Args: { p_limit?: number; p_target_type?: string }
        Returns: {
          action: string
          actor_email: string
          created_at: string
          id: number
          summary: string
          target_id: string
          target_type: string
        }[]
      }
      zy_admin_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name_ar: string
          parent_id: string
        }[]
      }
      zy_admin_categories_all: {
        Args: Record<PropertyKey, never>
        Returns: {
          depth: number
          id: string
          is_active: boolean
          name_ar: string
          parent_id: string
        }[]
      }
      zy_admin_coupons: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          coupon_id: string
          discount_percent: number
          ends_at: string
          is_active: boolean
          max_discount_yer: number
          min_subtotal_yer: number
          store_id: string
          store_name: string
          usage_limit: number
          used_count: number
        }[]
      }
      zy_admin_notify_user: {
        Args: { p_body: string; p_title: string; p_user_id: string }
        Returns: string
      }
      zy_admin_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      zy_admin_orders: {
        Args: { p_limit?: number }
        Returns: {
          buyer_email: string
          created_at: string
          id: string
          order_number: string
          status: string
          store_name: string
          total_yer: number
        }[]
      }
      zy_admin_product_detail: { Args: { p_product_id: string }; Returns: Json }
      zy_admin_products: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          id: string
          image: string
          is_featured: boolean
          is_published: boolean
          name_ar: string
          price_yer: number
          stock_quantity: number
          store_name: string
        }[]
      }
      zy_admin_reports: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          id: string
          message: string
          status: string
          subject: string
          user_email: string
        }[]
      }
      zy_admin_resolve_ticket: {
        Args: { p_status: string; p_ticket_id: string }
        Returns: string
      }
      zy_admin_returns: {
        Args: Record<PropertyKey, never>
        Returns: {
          customer_name: string
          customer_note: string
          order_id: string
          order_number: string
          reason: string
          refund_amount_yer: number
          refund_status: string
          requested_at: string
          return_id: string
          review_note: string
          status: string
          store_name: string
        }[]
      }
      zy_admin_save_category: {
        Args: {
          p_category_id?: string
          p_is_active?: boolean
          p_name_ar?: string
          p_parent_id?: string
          p_sort_order?: number
        }
        Returns: string
      }
      zy_admin_set_category_active: {
        Args: { p_active: boolean; p_category_id: string }
        Returns: string
      }
      zy_admin_set_order_status: {
        Args: { p_order_id: string; p_status: string }
        Returns: string
      }
      zy_admin_set_product_featured: {
        Args: { p_featured: boolean; p_product_id: string }
        Returns: string
      }
      zy_admin_set_store_status: {
        Args: { p_status: string; p_workspace_id: string }
        Returns: string
      }
      zy_admin_set_user_status: {
        Args: { p_status: string; p_user_id: string }
        Returns: string
      }
      zy_admin_shipping_zones: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          days_max: number
          days_min: number
          district: string
          fee_yer: number
          is_active: boolean
          store_id: string
          store_name: string
          zone_id: string
        }[]
      }
      zy_admin_stats: { Args: { p_days?: number }; Returns: Json }
      zy_admin_stores: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          name: string
          orders_count: number
          owner_email: string
          products_count: number
          status: string
        }[]
      }
      zy_admin_update_user: {
        Args: {
          p_account_status?: string
          p_account_type?: string
          p_display_name?: string
          p_phone?: string
          p_role?: string
          p_user_id: string
        }
        Returns: string
      }
      zy_admin_users: {
        Args: { p_limit?: number }
        Returns: {
          account_status: string
          account_type: string
          created_at: string
          display_name: string
          email: string
          role: string
          user_id: string
        }[]
      }
      zy_am_i_developer: { Args: Record<PropertyKey, never>; Returns: boolean }
      zy_app_crashes: {
        Args: { p_limit?: number }
        Returns: {
          android_version: string | null
          app_version: string | null
          created_at: string
          device: string | null
          id: string
          kind: string
          message: string | null
          stack: string | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "app_crash_reports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      zy_assistant_reply: { Args: { p_message: string }; Returns: Json }
      zy_bootstrap_admin: {
        Args: { p_email: string; p_role?: string }
        Returns: string
      }
      zy_can_manage_team: { Args: { p_workspace_id: string }; Returns: boolean }
      zy_can_review: { Args: { p_product_id: string }; Returns: boolean }
      zy_cancel_subscription: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      zy_category_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_id: string
          product_count: number
        }[]
      }
      zy_create_product: {
        Args: {
          p_brand?: string
          p_category_id?: string
          p_description_ar?: string
          p_images?: string[]
          p_name_ar: string
          p_price_yer: number
          p_stock_quantity?: number
          p_store_id: string
        }
        Returns: string
      }
      zy_delete_product: { Args: { p_product_id: string }; Returns: string }
      zy_delete_shipping_zone: { Args: { p_zone_id: string }; Returns: boolean }
      zy_featured_stores: {
        Args: { p_limit?: number }
        Returns: {
          city: string
          id: string
          min_price: number
          name: string
          product_count: number
        }[]
      }
      zy_list_active_stores: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      zy_list_branch_inventory: {
        Args: { p_branch_id: string }
        Returns: {
          product_id: string
          product_name: string
          quantity: number
          variant_id: string
          variant_label: string
        }[]
      }
      zy_list_platform_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          display_name: string
          email: string
          id: string
          is_verified: boolean
          role: string
        }[]
      }
      zy_list_store_branches: {
        Args: { p_workspace_id: string }
        Returns: {
          address: string
          city: string
          created_at: string
          id: string
          is_active: boolean
          is_primary: boolean
          name: string
          phone: string
        }[]
      }
      zy_list_subscription_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          description_ar: string
          interval_days: number
          name_ar: string
          price_yer: number
          trial_days: number
        }[]
      }
      zy_mark_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      zy_my_manageable_stores: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      zy_my_notifications: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          created_at: string
          id: string
          is_read: boolean
          target_id: string
          target_type: string
          title: string
          type: string
        }[]
      }
      zy_my_payment_proofs: {
        Args: { p_order_id?: string }
        Returns: {
          amount_yer: number
          created_at: string
          method: string
          order_id: string
          proof_id: string
          reference: string
          review_note: string
          status: string
        }[]
      }
      zy_my_platform_permissions: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      zy_my_returns: {
        Args: Record<PropertyKey, never>
        Returns: {
          customer_note: string
          order_id: string
          order_number: string
          reason: string
          refund_amount_yer: number
          refund_status: string
          requested_at: string
          return_id: string
          review_note: string
          status: string
          store_name: string
        }[]
      }
      zy_my_subscription: {
        Args: Record<PropertyKey, never>
        Returns: {
          ends_at: string
          plan_code: string
          plan_name_ar: string
          started_at: string
          status: string
          trial_ends_at: string
        }[]
      }
      zy_owns_store: { Args: { p_store_id: string }; Returns: boolean }
      zy_payment_options: { Args: Record<PropertyKey, never>; Returns: Json }
      zy_pending_account_requests: {
        Args: { p_workspace_id?: string }
        Returns: {
          created_at: string
          full_name: string
          id: string
          note: string
          phone: string
          requested_role: string
          user_id: string
          workspace_id: string
        }[]
      }
      zy_permission_catalog: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          label_ar: string
        }[]
      }
      zy_platform_admins: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          display_name: string
          email: string
          is_developer: boolean
          permissions: string[]
          role: string
          user_id: string
        }[]
      }
      zy_product_reviews: {
        Args: { p_limit?: number; p_product_id: string }
        Returns: {
          created_at: string
          id: string
          images: Json
          is_mine: boolean
          merchant_reply: string
          rating: number
          review_text: string
          reviewer: string
          verified: boolean
        }[]
      }
      zy_promote_admin_by_email: { Args: { p_email: string }; Returns: string }
      zy_refund_return: {
        Args: { p_reference: string; p_return_id: string }
        Returns: boolean
      }
      zy_register_account: {
        Args: {
          p_account_type?: string
          p_full_name?: string
          p_phone?: string
        }
        Returns: Json
      }
      zy_remove_member: { Args: { p_membership_id: string }; Returns: string }
      zy_reply_review: {
        Args: { p_reply: string; p_review_id: string }
        Returns: string
      }
      zy_report_app_event: {
        Args: {
          p_android_version?: string
          p_app_version?: string
          p_device?: string
          p_kind: string
          p_message?: string
          p_stack?: string
        }
        Returns: undefined
      }
      zy_reset_member_permissions: {
        Args: { p_membership_id: string }
        Returns: string
      }
      zy_restore_product: { Args: { p_product_id: string }; Returns: string }
      zy_review_account_request: {
        Args: { p_approve: boolean; p_note?: string; p_request_id: string }
        Returns: Json
      }
      zy_review_payment_proof: {
        Args: { p_decision: string; p_note?: string; p_proof_id: string }
        Returns: string
      }
      zy_review_return: {
        Args: { p_decision: string; p_note: string; p_return_id: string }
        Returns: boolean
      }
      zy_save_coupon: {
        Args: {
          p_code: string
          p_coupon_id: string
          p_days_valid: number
          p_discount_percent: number
          p_max_discount_yer: number
          p_min_subtotal_yer: number
          p_usage_limit: number
          p_workspace_id: string
        }
        Returns: string
      }
      zy_save_shipping_zone: {
        Args: {
          p_city: string
          p_days_max: number
          p_days_min: number
          p_district: string
          p_fee_yer: number
          p_is_active: boolean
          p_workspace_id: string
          p_zone_id: string
        }
        Returns: string
      }
      zy_set_admin_role: {
        Args: { p_make_admin: boolean; p_user_id: string }
        Returns: string
      }
      zy_set_coupon_active: {
        Args: { p_active: boolean; p_coupon_id: string }
        Returns: boolean
      }
      zy_set_platform_permission: {
        Args: {
          p_allowed: boolean
          p_permission_code: string
          p_user_id: string
        }
        Returns: string
      }
      zy_set_product_size_chart: {
        Args: { p_product_id: string; p_size_chart: Json }
        Returns: boolean
      }
      zy_shipping_quote:
        | {
            Args: { p_city: string; p_store_id: string; p_subtotal?: number }
            Returns: Json
          }
        | {
            Args: {
              p_city: string
              p_district: string
              p_store_id: string
              p_subtotal: number
            }
            Returns: Json
          }
      zy_store_coupons: {
        Args: { p_workspace_id: string }
        Returns: {
          code: string
          discount_percent: number
          ends_at: string
          id: string
          is_active: boolean
          max_discount_yer: number
          min_subtotal_yer: number
          usage_limit: number
          used_count: number
        }[]
      }
      zy_store_payment_proofs: {
        Args: { p_workspace_id: string }
        Returns: {
          amount_yer: number
          created_at: string
          customer_name: string
          customer_phone: string
          image_path: string
          method: string
          order_id: string
          order_number: string
          order_total: number
          proof_id: string
          reference: string
          review_note: string
          status: string
        }[]
      }
      zy_store_returns: {
        Args: { p_workspace_id: string }
        Returns: {
          customer_name: string
          customer_note: string
          order_id: string
          order_number: string
          reason: string
          refund_amount_yer: number
          refund_status: string
          requested_at: string
          return_id: string
          review_note: string
          status: string
          store_name: string
        }[]
      }
      zy_store_reviews: {
        Args: { p_workspace_id: string }
        Returns: {
          created_at: string
          images: Json
          merchant_reply: string
          product_id: string
          product_name: string
          rating: number
          review_id: string
          review_text: string
          reviewer: string
        }[]
      }
      zy_store_shipping_zones: {
        Args: { p_workspace_id: string }
        Returns: {
          city: string
          days_max: number
          days_min: number
          district: string
          fee_yer: number
          id: string
          is_active: boolean
        }[]
      }
      zy_submit_payment_proof: {
        Args: {
          p_amount_yer: number
          p_image_path?: string
          p_method?: string
          p_order_id: string
          p_reference?: string
        }
        Returns: string
      }
      zy_submit_review: {
        Args: {
          p_images?: Json
          p_product_id: string
          p_rating: number
          p_text?: string
        }
        Returns: string
      }
      zy_subscribe: {
        Args: { p_plan_code: string }
        Returns: {
          ends_at: string
          status: string
          trial_ends_at: string
        }[]
      }
      zy_unread_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      zy_update_member_role: {
        Args: {
          p_member_role?: string
          p_membership_id: string
          p_status?: string
        }
        Returns: string
      }
      zy_update_product: {
        Args: {
          p_brand?: string
          p_category_id?: string
          p_compare_at_price_yer?: number
          p_description_ar?: string
          p_images?: string[]
          p_is_featured?: boolean
          p_is_published?: boolean
          p_name_ar?: string
          p_price_yer?: number
          p_product_id: string
          p_stock_quantity?: number
        }
        Returns: string
      }
      zy_update_store: {
        Args: {
          p_city?: string
          p_logo_url?: string
          p_name?: string
          p_status?: string
          p_workspace_id: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
