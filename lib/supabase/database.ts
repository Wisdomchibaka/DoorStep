import type { Database as Generated } from '@/src/types/database'

type RequiredView<V extends { Row: object }, K extends keyof V['Row']> = Omit<V,'Row'> & {
  Row: Omit<V['Row'],K> & { [P in K]: NonNullable<V['Row'][P]> }
}
type Public = Generated['public']
type Views = Public['Views']

type ShopStorefront = {
  Row: {
    id: string
    name: string
    slug: string
    story: string
    tagline: string
    logo_url: string | null
    cover_url: string | null
    location: string
    phone: string | null
    whatsapp: string | null
    email: string | null
    published_at: string | null
    created_at: string
    opening_hours: string
    opening_hours_json: string
    low_stock_threshold: number
    warranty_note: string
    pickup_note: string
  }
  Relationships: []
}

type ShopOwnerDetails = {
  Row: {
    id: string
    owner_id: string
    name: string
    slug: string
    story: string
    tagline: string
    logo_url: string | null
    cover_url: string | null
    location: string
    status: string
    approval_status: 'pending' | 'approved' | 'rejected'
    phone: string | null
    whatsapp: string | null
    email: string | null
    show_phone: boolean
    show_whatsapp: boolean
    show_email: boolean
    reviewed_at: string | null
    reviewed_by: string | null
    published_at: string | null
    created_at: string
    opening_hours: string
    opening_hours_json: string
    low_stock_threshold: number
    warranty_note: string
    pickup_note: string
  }
  Relationships: []
}

export type Database = Omit<Generated,'public'> & {
  public: Omit<Public,'Views'> & {
    Views: Omit<Views,'shop_storefront'|'shop_owner_details'|'product_storefront'|'product_catalog_prices'|'active_listings'> & {
      shop_storefront: ShopStorefront
      shop_owner_details: ShopOwnerDetails
      product_storefront: RequiredView<Views['product_storefront'],'id'|'shop_id'|'title'|'description'|'price_mwk'|'stock'|'status'|'created_at'|'updated_at'|'unit'|'brand'>
      product_catalog_prices: RequiredView<Views['product_catalog_prices'],'product_id'|'base_price_mwk'|'price_mwk'>
      active_listings: RequiredView<Views['active_listings'],'id'|'vehicle_id'|'vehicle_type'|'listing_mode'|'origin_rank'|'destination'|'price_mwk'|'owner_id'|'plate'|'capacity'|'capacity_note'|'is_negotiable'|'is_pinned'>
    }
  }
}
