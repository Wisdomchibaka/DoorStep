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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_at: string
          id: boolean
          is_free_launch_mode: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          is_free_launch_mode?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: boolean
          is_free_launch_mode?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          created_at: string
          id: string
          market_listing_id: string | null
          product_id: string
          qty: number
          updated_at: string
          user_id: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          market_listing_id?: string | null
          product_id: string
          qty: number
          updated_at?: string
          user_id: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          market_listing_id?: string | null
          product_id?: string
          qty?: number
          updated_at?: string
          user_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_product_id_fkey"
            columns: ["variant_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id", "product_id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          shop_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          shop_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          shop_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_rating_stats: {
        Row: {
          average_rating: number
          created_at: string
          driver_id: string
          rating_group: string
          review_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          average_rating: number
          created_at?: string
          driver_id: string
          rating_group: string
          review_count: number
          updated_at?: string
        }
        Update: {
          average_rating?: number
          created_at?: string
          driver_id?: string
          rating_group?: string
          review_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "driver_rating_stats_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          shop_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          shop_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          shop_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          customer_id: string
          driver_id: string
          id: string
          listing_id: string | null
          price_mwk: number
          qty: number
          request_id: string | null
          status: Database["public"]["Enums"]["job_status"]
          updated_at: string
          vehicle_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          customer_id: string
          driver_id: string
          id?: string
          listing_id?: string | null
          price_mwk: number
          qty?: number
          request_id?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          updated_at?: string
          vehicle_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          customer_id?: string
          driver_id?: string
          id?: string
          listing_id?: string | null
          price_mwk?: number
          qty?: number
          request_id?: string | null
          status?: Database["public"]["Enums"]["job_status"]
          updated_at?: string
          vehicle_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"]
        }
        Relationships: [
          {
            foreignKeyName: "jobs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "active_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_vehicle_id_vehicle_type_fkey"
            columns: ["vehicle_id", "vehicle_type"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "vehicle_type"]
          },
        ]
      }
      listings: {
        Row: {
          created_at: string
          departure_at: string | null
          destination: string
          id: string
          is_negotiable: boolean
          is_pinned: boolean
          listing_mode: Database["public"]["Enums"]["listing_mode"]
          origin_rank: string
          pinned_until: string | null
          price_mwk: number
          status: Database["public"]["Enums"]["listing_status"]
          updated_at: string
          vehicle_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          departure_at?: string | null
          destination: string
          id?: string
          is_negotiable?: boolean
          is_pinned?: boolean
          listing_mode: Database["public"]["Enums"]["listing_mode"]
          origin_rank: string
          pinned_until?: string | null
          price_mwk: number
          status?: Database["public"]["Enums"]["listing_status"]
          updated_at?: string
          vehicle_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        Update: {
          created_at?: string
          departure_at?: string | null
          destination?: string
          id?: string
          is_negotiable?: boolean
          is_pinned?: boolean
          listing_mode?: Database["public"]["Enums"]["listing_mode"]
          origin_rank?: string
          pinned_until?: string | null
          price_mwk?: number
          status?: Database["public"]["Enums"]["listing_status"]
          updated_at?: string
          vehicle_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"]
        }
        Relationships: [
          {
            foreignKeyName: "listings_vehicle_id_vehicle_type_fkey"
            columns: ["vehicle_id", "vehicle_type"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "vehicle_type"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          data: NonNullable<Json>
          id: string
          read_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          read_at?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          read_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_id: string | null
          product_title: string
          qty: number
          resale_order_item_id: string | null
          unit_price_mwk: number
          updated_at: string
          variant_id: string | null
          variant_label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_id?: string | null
          product_title: string
          qty: number
          resale_order_item_id?: string | null
          unit_price_mwk: number
          updated_at?: string
          variant_id?: string | null
          variant_label?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string | null
          product_title?: string
          qty?: number
          resale_order_item_id?: string | null
          unit_price_mwk?: number
          updated_at?: string
          variant_id?: string | null
          variant_label?: string | null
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
            referencedRelation: "product_storefront"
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
            foreignKeyName: "order_items_resale_order_item_id_fkey"
            columns: ["resale_order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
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
      orders: {
        Row: {
          address: NonNullable<Json>
          buyer_id: string
          checkout_key: string
          created_at: string
          delivery_fee_mwk: number
          id: string
          order_kind: string
          parent_order_id: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          shop_id: string
          status: Database["public"]["Enums"]["order_stage"]
          subtotal_mwk: number
          supplier_acceptance: string
          total_mwk: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: NonNullable<Json>
          buyer_id: string
          checkout_key?: string
          created_at?: string
          delivery_fee_mwk?: number
          id?: string
          order_kind?: string
          parent_order_id?: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          shop_id: string
          status?: Database["public"]["Enums"]["order_stage"]
          subtotal_mwk: number
          supplier_acceptance?: string
          total_mwk?: never
          updated_at?: string
        }
        Update: {
          address?: NonNullable<Json>
          buyer_id?: string
          checkout_key?: string
          created_at?: string
          delivery_fee_mwk?: number
          id?: string
          order_kind?: string
          parent_order_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          shop_id?: string
          status?: Database["public"]["Enums"]["order_stage"]
          subtotal_mwk?: number
          supplier_acceptance?: string
          total_mwk?: never
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_parent_order_id_fkey"
            columns: ["parent_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_mwk: number
          created_at: string
          expires_at: string | null
          id: string
          listing_id: string | null
          order_id: string | null
          paid_at: string | null
          provider_reference: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          shop_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          target_profile_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_mwk: number
          created_at?: string
          expires_at?: string | null
          id?: string
          listing_id?: string | null
          order_id?: string | null
          paid_at?: string | null
          provider_reference?: string | null
          purpose: Database["public"]["Enums"]["payment_purpose"]
          shop_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          target_profile_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_mwk?: number
          created_at?: string
          expires_at?: string | null
          id?: string
          listing_id?: string | null
          order_id?: string | null
          paid_at?: string | null
          provider_reference?: string | null
          purpose?: Database["public"]["Enums"]["payment_purpose"]
          shop_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          target_profile_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "active_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_target_profile_id_fkey"
            columns: ["target_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_photos: {
        Row: {
          created_at: string
          id: string
          product_id: string
          sort_order: number
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          sort_order: number
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          sort_order?: number
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_photos_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_photos_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_price_tiers: {
        Row: {
          created_at: string
          id: string
          min_qty: number
          price_mwk: number
          product_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          min_qty: number
          price_mwk: number
          product_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          min_qty?: number
          price_mwk?: number
          product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_price_tiers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_price_tiers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          buyer_id: string
          comment: string | null
          created_at: string
          id: string
          is_hidden: boolean
          order_item_id: string
          product_id: string
          rating: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          comment?: string | null
          created_at?: string
          id?: string
          is_hidden?: boolean
          order_item_id: string
          product_id: string
          rating: number
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          is_hidden?: boolean
          order_item_id?: string
          product_id?: string
          rating?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: true
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          created_at: string
          id: string
          label: string
          price_mwk: number
          product_id: string
          source_variant_id: string | null
          stock: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          price_mwk: number
          product_id: string
          source_variant_id?: string | null
          stock?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          price_mwk?: number
          product_id?: string
          source_variant_id?: string | null
          stock?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_source_variant_id_fkey"
            columns: ["source_variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          allow_resale: boolean
          category_id: string | null
          created_at: string
          description: string
          id: string
          min_order_qty: number
          min_resale_price_mwk: number | null
          price_mwk: number
          resale_fulfillment: Database["public"]["Enums"]["resale_fulfillment_mode"]
          resale_paused: boolean
          shop_id: string
          show_supplier: boolean
          source_product_id: string | null
          source_shop_id: string | null
          status: Database["public"]["Enums"]["product_status"]
          stock: number
          title: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_resale?: boolean
          category_id?: string | null
          created_at?: string
          description?: string
          id?: string
          min_order_qty?: number
          min_resale_price_mwk?: number | null
          price_mwk: number
          resale_fulfillment?: Database["public"]["Enums"]["resale_fulfillment_mode"]
          resale_paused?: boolean
          shop_id: string
          show_supplier?: boolean
          source_product_id?: string | null
          source_shop_id?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock?: number
          title: string
          unit?: string
          updated_at?: string
        }
        Update: {
          allow_resale?: boolean
          category_id?: string | null
          created_at?: string
          description?: string
          id?: string
          min_order_qty?: number
          min_resale_price_mwk?: number | null
          price_mwk?: number
          resale_fulfillment?: Database["public"]["Enums"]["resale_fulfillment_mode"]
          resale_paused?: boolean
          shop_id?: string
          show_supplier?: boolean
          source_product_id?: string | null
          source_shop_id?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock?: number
          title?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_shop_id_fkey"
            columns: ["category_id", "shop_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "shop_id"]
          },
          {
            foreignKeyName: "products_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_source_fk"
            columns: ["source_product_id", "source_shop_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id", "shop_id"]
          },
          {
            foreignKeyName: "products_source_fk"
            columns: ["source_product_id", "source_shop_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id", "shop_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          home_area: string | null
          id: string
          is_admin: boolean
          is_verified: boolean
          pass_expires_at: string | null
          phone_whatsapp: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          home_area?: string | null
          id: string
          is_admin?: boolean
          is_verified?: boolean
          pass_expires_at?: string | null
          phone_whatsapp?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          home_area?: string | null
          id?: string
          is_admin?: boolean
          is_verified?: boolean
          pass_expires_at?: string | null
          phone_whatsapp?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      promotions: {
        Row: {
          created_at: string
          discount_pct: number
          ends_at: string
          id: string
          is_active: boolean
          product_id: string | null
          shop_id: string
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discount_pct: number
          ends_at: string
          id?: string
          is_active?: boolean
          product_id?: string | null
          shop_id: string
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_pct?: number
          ends_at?: string
          id?: string
          is_active?: boolean
          product_id?: string | null
          shop_id?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotions_product_id_shop_id_fkey"
            columns: ["product_id", "shop_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id", "shop_id"]
          },
          {
            foreignKeyName: "promotions_product_id_shop_id_fkey"
            columns: ["product_id", "shop_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id", "shop_id"]
          },
          {
            foreignKeyName: "promotions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotions_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      public_profile_cards: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          home_area: string | null
          id: string
          is_verified: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name: string
          home_area?: string | null
          id: string
          is_verified: boolean
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          home_area?: string | null
          id?: string
          is_verified?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_profile_cards_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          created_at: string
          destination: string
          details: string
          id: string
          needed_at: string
          offer_price_mwk: number
          origin: string
          passengers: number
          proposed_price_mwk: number | null
          accepted_offer_id: string | null
          request_type: Database["public"]["Enums"]["request_type"]
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination: string
          details?: string
          id?: string
          needed_at: string
          offer_price_mwk: number
          origin: string
          passengers?: number
          proposed_price_mwk?: number | null
          accepted_offer_id?: string | null
          request_type: Database["public"]["Enums"]["request_type"]
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          destination?: string
          details?: string
          id?: string
          needed_at?: string
          offer_price_mwk?: number
          origin?: string
          passengers?: number
          proposed_price_mwk?: number | null
          accepted_offer_id?: string | null
          request_type?: Database["public"]["Enums"]["request_type"]
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ride_offers: {
        Row: {
          amount_mwk: number
          created_at: string
          id: string
          message: string
          parent_offer_id: string | null
          provider_id: string
          request_id: string
          status: "proposed" | "countered" | "accepted" | "rejected" | "cancelled" | "expired"
          updated_at: string
          vehicle_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        Insert: {
          amount_mwk: number
          created_at?: string
          id?: string
          message?: string
          parent_offer_id?: string | null
          provider_id: string
          request_id: string
          status?: "proposed" | "countered" | "accepted" | "rejected" | "cancelled" | "expired"
          updated_at?: string
          vehicle_id: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        Update: {
          amount_mwk?: number
          created_at?: string
          id?: string
          message?: string
          parent_offer_id?: string | null
          provider_id?: string
          request_id?: string
          status?: "proposed" | "countered" | "accepted" | "rejected" | "cancelled" | "expired"
          updated_at?: string
          vehicle_id?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"]
        }
        Relationships: []
        ComputedFields: never
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          is_hidden: boolean
          job_id: string
          rating: number
          replied_at: string | null
          reply: string | null
          reviewee_id: string
          reviewer_id: string
          tags: Database["public"]["Enums"]["review_tag"][]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          is_hidden?: boolean
          job_id: string
          rating: number
          replied_at?: string | null
          reply?: string | null
          reviewee_id: string
          reviewer_id: string
          tags?: Database["public"]["Enums"]["review_tag"][]
          updated_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          is_hidden?: boolean
          job_id?: string
          rating?: number
          replied_at?: string | null
          reply?: string | null
          reviewee_id?: string
          reviewer_id?: string
          tags?: Database["public"]["Enums"]["review_tag"][]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: true
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_reviewee_id_fkey"
            columns: ["reviewee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_items: {
        Row: {
          created_at: string
          product_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          product_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          product_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shipment_events: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_value: Json | null
          old_value: Json | null
          shipment_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          shipment_id: string
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          shipment_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_events_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          assigned_checker_id: string | null
          checked_at: string | null
          checker_notes: string | null
          courier_name: string
          created_at: string
          id: string
          order_id: string
          receipt_amount_mwk: number
          receipt_path: string
          status: Database["public"]["Enums"]["shipment_status"]
          tracking_no: string
          updated_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          assigned_checker_id?: string | null
          checked_at?: string | null
          checker_notes?: string | null
          courier_name: string
          created_at?: string
          id?: string
          order_id: string
          receipt_amount_mwk: number
          receipt_path: string
          status?: Database["public"]["Enums"]["shipment_status"]
          tracking_no: string
          updated_at?: string
          uploaded_by: string
        }
        Update: {
          assigned_checker_id?: string | null
          checked_at?: string | null
          checker_notes?: string | null
          courier_name?: string
          created_at?: string
          id?: string
          order_id?: string
          receipt_amount_mwk?: number
          receipt_path?: string
          status?: Database["public"]["Enums"]["shipment_status"]
          tracking_no?: string
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipments_assigned_checker_id_fkey"
            columns: ["assigned_checker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_staff: {
        Row: {
          created_at: string
          shop_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          shop_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          shop_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_staff_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_staff_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shops: {
        Row: {
          cover_url: string | null
          created_at: string
          email: string | null
          id: string
          is_pinned: boolean
          location: string
          logo_url: string | null
          name: string
          owner_id: string
          phone: string | null
          pinned_until: string | null
          published_at: string | null
          shop_type: string
          show_email: boolean
          show_phone: boolean
          show_whatsapp: boolean
          slug: string
          sourcing_note: string
          status: string
          story: string
          tagline: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_pinned?: boolean
          location: string
          logo_url?: string | null
          name: string
          owner_id: string
          phone?: string | null
          pinned_until?: string | null
          published_at?: string | null
          shop_type?: string
          show_email?: boolean
          show_phone?: boolean
          show_whatsapp?: boolean
          slug: string
          sourcing_note?: string
          status?: string
          story?: string
          tagline?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_pinned?: boolean
          location?: string
          logo_url?: string | null
          name?: string
          owner_id?: string
          phone?: string | null
          pinned_until?: string | null
          published_at?: string | null
          shop_type?: string
          show_email?: boolean
          show_phone?: boolean
          show_whatsapp?: boolean
          slug?: string
          sourcing_note?: string
          status?: string
          story?: string
          tagline?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shops_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          capacity: number
          capacity_note: string
          created_at: string
          id: string
          owner_id: string
          photo_url: string | null
          plate: string
          updated_at: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        ComputedFields: never
        Insert: {
          capacity: number
          capacity_note?: string
          created_at?: string
          id?: string
          owner_id: string
          photo_url?: string | null
          plate: string
          updated_at?: string
          vehicle_type: Database["public"]["Enums"]["vehicle_type"]
        }
        Update: {
          capacity?: number
          capacity_note?: string
          created_at?: string
          id?: string
          owner_id?: string
          photo_url?: string | null
          plate?: string
          updated_at?: string
          vehicle_type?: Database["public"]["Enums"]["vehicle_type"]
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      active_listings: {
        Row: {
          capacity: number | null
          capacity_note: string | null
          departure_at: string | null
          destination: string | null
          id: string | null
          is_negotiable: boolean | null
          is_pinned: boolean | null
          listing_mode: Database["public"]["Enums"]["listing_mode"] | null
          origin_rank: string | null
          owner_id: string | null
          photo_url: string | null
          plate: string | null
          price_mwk: number | null
          vehicle_id: string | null
          vehicle_type: Database["public"]["Enums"]["vehicle_type"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "listings_vehicle_id_vehicle_type_fkey"
            columns: ["vehicle_id", "vehicle_type"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "vehicle_type"]
          },
          {
            foreignKeyName: "vehicles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      driver_rating_summary: {
        Row: {
          average_rating: number | null
          driver_id: string | null
          rating_group: string | null
          review_count: number | null
        }
        ComputedFields: never
        Insert: {
          average_rating?: number | null
          driver_id?: string | null
          rating_group?: string | null
          review_count?: number | null
        }
        Update: {
          average_rating?: number | null
          driver_id?: string | null
          rating_group?: string | null
          review_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "driver_rating_stats_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_catalog_prices: {
        Row: {
          base_price_mwk: number | null
          price_mwk: number | null
          product_id: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      product_storefront: {
        Row: {
          allow_resale: boolean | null
          bulk_prices: Json | null
          category_id: string | null
          created_at: string | null
          description: string | null
          id: string | null
          min_order_qty: number | null
          min_resale_price_mwk: number | null
          price_mwk: number | null
          resale_fulfillment:
            | Database["public"]["Enums"]["resale_fulfillment_mode"]
            | null
          resale_paused: boolean | null
          shop_id: string | null
          show_supplier: boolean | null
          status: Database["public"]["Enums"]["product_status"] | null
          stock: number | null
          supplier_name: string | null
          title: string | null
          unit: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_category_id_shop_id_fkey"
            columns: ["category_id", "shop_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "shop_id"]
          },
          {
            foreignKeyName: "products_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          full_name: string | null
          home_area: string | null
          id: string | null
          is_verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          full_name?: string | null
          home_area?: string | null
          id?: string | null
          is_verified?: boolean | null
        }
        Update: {
          avatar_url?: string | null
          full_name?: string | null
          home_area?: string | null
          id?: string | null
          is_verified?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "public_profile_cards_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_rating_summary: {
        Row: {
          average_rating: number | null
          review_count: number | null
          shop_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "products_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_storefront"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_storefront: {
        Row: {
          cover_url: string | null
          created_at: string | null
          email: string | null
          id: string | null
          location: string | null
          logo_url: string | null
          name: string | null
          owner_id: string | null
          phone: string | null
          published_at: string | null
          shop_type: string | null
          show_email: boolean | null
          show_phone: boolean | null
          show_whatsapp: boolean | null
          slug: string | null
          sourcing_note: string | null
          status: string | null
          story: string | null
          tagline: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string | null
          email?: never
          id?: string | null
          location?: string | null
          logo_url?: string | null
          name?: string | null
          owner_id?: string | null
          phone?: never
          published_at?: string | null
          shop_type?: string | null
          show_email?: boolean | null
          show_phone?: boolean | null
          show_whatsapp?: boolean | null
          slug?: string | null
          sourcing_note?: string | null
          status?: string | null
          story?: string | null
          tagline?: string | null
          whatsapp?: string | null
        }
        Update: {
          cover_url?: string | null
          created_at?: string | null
          email?: never
          id?: string | null
          location?: string | null
          logo_url?: string | null
          name?: string | null
          owner_id?: string | null
          phone?: never
          published_at?: string | null
          shop_type?: string | null
          show_email?: boolean | null
          show_phone?: boolean | null
          show_whatsapp?: boolean | null
          slug?: string | null
          sourcing_note?: string | null
          status?: string | null
          story?: string | null
          tagline?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shops_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      offer_ride: {
        Args: { p_request: string; p_vehicle: string; p_amount: number; p_message?: string }
        Returns: string
      }
      accept_ride_offer: {
        Args: { p_offer: string }
        Returns: string
      }
      counter_ride_offer: {
        Args: { p_offer: string; p_amount: number; p_message?: string }
        Returns: string
      }
      accept_request: {
        Args: { p_request: string; p_vehicle: string }
        Returns: string
      }
      advance_order: {
        Args: {
          p_order: string
          p_stage: Database["public"]["Enums"]["order_stage"]
        }
        Returns: undefined
      }
      assign_checker: {
        Args: { p_checker: string; p_shipment: string }
        Returns: undefined
      }
      book_listing: {
        Args: { p_listing: string; p_qty?: number }
        Returns: string
      }
      complete_job: { Args: { p_job: string }; Returns: undefined }
      contact_for: { Args: { p_profile: string }; Returns: string }
      create_resale_listing: {
        Args: {
          p_fulfillment: Database["public"]["Enums"]["resale_fulfillment_mode"]
          p_price: number
          p_reseller_shop: string
          p_show_supplier: boolean
          p_source_product: string
          p_stock: number
          p_tiers?: Json
          p_variants?: Json
        }
        Returns: string
      }
      fulfill_payment: {
        Args: { p_amount: number; p_payment: string; p_reference: string }
        Returns: undefined
      }
      moderate_product_review: {
        Args: { p_hidden: boolean; p_review: string }
        Returns: undefined
      }
      moderate_review: {
        Args: { p_hidden: boolean; p_review: string }
        Returns: undefined
      }
      place_order: {
        Args: {
          p_address: Json
          p_key: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_shop: string
        }
        Returns: string
      }
      product_price_tier: {
        Args: { p_base: number; p_product: string; p_qty: number }
        Returns: number
      }
      publish_resale_listing: {
        Args: { p_product: string }
        Returns: undefined
      }
      publish_shop: { Args: { p_shop: string }; Returns: undefined }
      reply_review: {
        Args: { p_reply: string; p_review: string }
        Returns: undefined
      }
      respond_to_supplier_order: {
        Args: { p_accept: boolean; p_order: string }
        Returns: undefined
      }
      review_shipment: {
        Args: {
          p_amount: number
          p_approve: boolean
          p_notes: string
          p_shipment: string
        }
        Returns: undefined
      }
      set_launch_mode: { Args: { p_free: boolean }; Returns: undefined }
      set_profile_verified: {
        Args: { p_user: string; p_verified: boolean }
        Returns: undefined
      }
      set_shop_status: {
        Args: { p_shop: string; p_status: string }
        Returns: undefined
      }
      start_job: { Args: { p_job: string }; Returns: undefined }
      submit_product_review: {
        Args: { p_comment: string; p_item: string; p_rating: number }
        Returns: string
      }
      submit_review: {
        Args: {
          p_comment: string
          p_job: string
          p_rating: number
          p_tags: Database["public"]["Enums"]["review_tag"][]
        }
        Returns: string
      }
      submit_shipment: {
        Args: {
          p_amount: number
          p_courier: string
          p_order: string
          p_path: string
          p_tracking: string
        }
        Returns: string
      }
    }
    Enums: {
      job_status: "accepted" | "in_progress" | "completed" | "cancelled"
      listing_mode: "scheduled" | "standing_rank"
      listing_status: "draft" | "active" | "paused" | "closed"
      order_stage:
        | "ordered"
        | "packed"
        | "with_courier"
        | "arrived"
        | "received"
        | "cancelled"
      payment_method: "pay_on_delivery" | "airtel_money" | "tnm_mpamba"
      payment_purpose:
        | "order"
        | "contact_unlock"
        | "weekly_pass"
        | "pin_shop"
        | "pin_listing"
      payment_status: "pending" | "paid" | "failed" | "refunded"
      product_status: "draft" | "active" | "archived"
      request_status: "open" | "accepted" | "closed" | "cancelled"
      request_type:
        | "kabaza_ride"
        | "intercity_lift"
        | "parcel"
        | "cargo_1t"
        | "cargo_2t"
        | "cargo_3t"
      resale_fulfillment_mode: "hold_stock" | "order_on_request"
      review_tag: "on_time" | "safe" | "careful_with_goods"
      shipment_status: "pending" | "approved" | "rejected"
      vehicle_type:
        | "kabaza"
        | "car"
        | "minibus"
        | "truck_1t"
        | "truck_2t"
        | "truck_3t"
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
    Enums: {
      job_status: ["accepted", "in_progress", "completed", "cancelled"],
      listing_mode: ["scheduled", "standing_rank"],
      listing_status: ["draft", "active", "paused", "closed"],
      order_stage: [
        "ordered",
        "packed",
        "with_courier",
        "arrived",
        "received",
        "cancelled",
      ],
      payment_method: ["pay_on_delivery", "airtel_money", "tnm_mpamba"],
      payment_purpose: [
        "order",
        "contact_unlock",
        "weekly_pass",
        "pin_shop",
        "pin_listing",
      ],
      payment_status: ["pending", "paid", "failed", "refunded"],
      product_status: ["draft", "active", "archived"],
      request_status: ["open", "accepted", "closed", "cancelled"],
      request_type: [
        "kabaza_ride",
        "intercity_lift",
        "parcel",
        "cargo_1t",
        "cargo_2t",
        "cargo_3t",
      ],
      resale_fulfillment_mode: ["hold_stock", "order_on_request"],
      review_tag: ["on_time", "safe", "careful_with_goods"],
      shipment_status: ["pending", "approved", "rejected"],
      vehicle_type: [
        "kabaza",
        "car",
        "minibus",
        "truck_1t",
        "truck_2t",
        "truck_3t",
      ],
    },
  },
} as const

