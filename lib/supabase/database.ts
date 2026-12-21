import type { Database as Generated } from '@/src/types/database'
import type { MarketTables, MarketFunctions } from '@/lib/marketplace/database-types'

// Postgres view columns are reported as nullable by the generator. These keys
// come from non-null columns in the underlying tables or expressions.
type RequiredView<V extends { Row: object }, K extends keyof V['Row']> = Omit<V,'Row'> & {
  Row: Omit<V['Row'],K> & { [P in K]: NonNullable<V['Row'][P]> }
}
type Public = Generated['public']
type Views = Public['Views']
type MarketOfferAvailability = {
  Row: {
    offer_id: string
    shop_id: string
    sku_id: string
    product_id: string
    available_units: number
    available_packs: number
  }
  Relationships: []
}
type StageDRetailListings = {
  Row: {
    listing_id: string
    product_id: string
    shop_id: string
    sku_id: string
    retail_price_mwk: number
    description: string
    title: string
    unit: string | null
    category_id: string | null
    min_order_qty: number | null
    stock: number
    photo: string | null
  }
  Relationships: []
}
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
    shop_type: string
    phone: string | null
    whatsapp: string | null
    email: string | null
    sourcing_note: string
    published_at: string | null
    created_at: string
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
    shop_type: string
    status: string
    approval_status: 'pending' | 'approved' | 'rejected'
    phone: string | null
    whatsapp: string | null
    email: string | null
    show_phone: boolean
    show_whatsapp: boolean
    show_email: boolean
    sourcing_note: string
    published_at: string | null
    created_at: string
  }
  Relationships: []
}
export type Database = Omit<Generated,'public'> & {
  public: Omit<Public,'Views'> & {
    Tables: Public['Tables'] & MarketTables
    Functions: Public['Functions'] & MarketFunctions
    Views: Omit<Views,'shop_storefront'|'shop_owner_details'|'product_storefront'|'product_catalog_prices'|'active_listings'|'market_offer_availability'|'stage_d_retail_listings'> & {
      shop_storefront: ShopStorefront
      shop_owner_details: ShopOwnerDetails
      product_storefront: RequiredView<Views['product_storefront'],'id'|'shop_id'|'title'|'description'|'price_mwk'|'stock'|'status'|'created_at'|'updated_at'|'unit'|'min_order_qty'|'allow_resale'|'show_supplier'|'resale_fulfillment'|'resale_paused'>
      product_catalog_prices: RequiredView<Views['product_catalog_prices'],'product_id'|'base_price_mwk'|'price_mwk'>
      active_listings: RequiredView<Views['active_listings'],'id'|'vehicle_id'|'vehicle_type'|'listing_mode'|'origin_rank'|'destination'|'price_mwk'|'owner_id'|'plate'|'capacity'|'capacity_note'|'is_negotiable'|'is_pinned'>
      market_offer_availability: MarketOfferAvailability
      stage_d_retail_listings: StageDRetailListings
    }
  }
}
