import type { Database as Generated } from '@/src/types/database'
import type { MarketTables, MarketFunctions } from '@/lib/marketplace/database-types'

// Postgres view columns are reported as nullable by the generator. These keys
// come from non-null columns in the underlying tables or expressions.
type RequiredView<V extends { Row: object }, K extends keyof V['Row']> = Omit<V,'Row'> & {
  Row: Omit<V['Row'],K> & { [P in K]: NonNullable<V['Row'][P]> }
}
type Public = Generated['public']
type Views = Public['Views']
export type Database = Omit<Generated,'public'> & {
  public: Omit<Public,'Views'> & {
    Tables: Public['Tables'] & MarketTables
    Functions: Public['Functions'] & MarketFunctions
    Views: Omit<Views,'shop_storefront'|'product_storefront'|'product_catalog_prices'|'active_listings'> & {
      shop_storefront: RequiredView<Views['shop_storefront'],'id'|'owner_id'|'name'|'slug'|'location'|'story'|'tagline'|'shop_type'|'status'|'created_at'|'show_phone'|'show_whatsapp'|'show_email'|'sourcing_note'>
      product_storefront: RequiredView<Views['product_storefront'],'id'|'shop_id'|'title'|'description'|'price_mwk'|'stock'|'status'|'created_at'|'updated_at'|'unit'|'min_order_qty'|'allow_resale'|'show_supplier'|'resale_fulfillment'|'resale_paused'>
      product_catalog_prices: RequiredView<Views['product_catalog_prices'],'product_id'|'base_price_mwk'|'price_mwk'>
      active_listings: RequiredView<Views['active_listings'],'id'|'vehicle_id'|'vehicle_type'|'listing_mode'|'origin_rank'|'destination'|'price_mwk'|'owner_id'|'plate'|'capacity'|'capacity_note'|'is_negotiable'|'is_pinned'>
    }
  }
}
