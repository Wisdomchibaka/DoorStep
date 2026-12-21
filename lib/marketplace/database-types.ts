import type { Json } from '@/src/types/database'

type Table<Row extends object> = {
  Row: Row
  Insert: Partial<Row>
  Update: Partial<Row>
  Relationships: []
}
type Fn<Args, Returns> = { Args: Args; Returns: Returns }
type Id = { id: string }
type Offer = Id & {
  product_id: string; shop_id: string; sku_id: string; pack_unit: string
  units_per_pack: number; min_packs: number; price_mwk: number; delivery_fee_mwk: number; active: boolean
}
export type MarketTables = {
  market_skus: Table<Id & { title: string; base_unit: string; description: string; photo_url: string | null; photo_urls: string[]; product_id: string | null; created_at: string }>
  market_offers: Table<Offer>
  market_offer_tiers: Table<{ offer_id: string; min_packs: number; price_mwk: number }>
  market_listings: Table<{ listing_id: string; product_id: string; shop_id: string; sku_id: string; retail_price_mwk: number; retail_description: string; active: boolean }>
  market_shop_terms: Table<{ shop_id: string; retail_delivery_fee_mwk: number }>
  market_balances: Table<{ shop_id: string; sku_id: string; product_id: string | null; on_hand: number; reserved: number }>
  market_movements: Table<Id & { shop_id: string; sku_id: string; product_id: string | null; actor_id: string | null; reason: string; on_hand_delta: number; reserved_delta: number; kind: string; reference_id: string; operation_key: string; created_at: string }>
  market_purchases: Table<Id & {
    request_key: string; buyer_shop_id: string; supplier_shop_id: string; offer_id: string; sku_id: string
    packs: number; units_per_pack: number; base_units: number; pack_price_mwk: number; subtotal_mwk: number
    delivery_fee_mwk: number; state: string; payment_state: string; dispatched_units: number
    resolved_units: number; cancelled_units: number; created_at: string
  }>
  market_shipments: Table<Id & { purchase_id: string; request_key: string; units: number; resolved_units: number; carrier: string | null; tracking_reference: string | null; created_at: string }>
  market_receipts: Table<Id & { shipment_id: string; request_key: string; accepted_units: number; damaged_units: number; created_at: string }>
  market_lots: Table<Id & { receipt_id: string; shop_id: string; sku_id: string; product_id: string | null; original_units: number; remaining_units: number; original_cost_mwk: number; remaining_cost_mwk: number; created_at: string }>
  market_sales: Table<{ order_id: string; shop_id: string; fulfilled_at: string | null; cancelled_at: string | null; carrier: string | null; tracking_reference: string | null }>
  market_sale_lines: Table<{ order_item_id: string; order_id: string; sku_id: string; units: number; listing_id: string | null }>
  market_lot_allocations: Table<{ order_item_id: string; lot_id: string; units: number; cost_mwk: number }>
  market_money_events: Table<Id & { purchase_id: string | null; order_id: string | null; request_key: string; kind: string; amount_mwk: number; reference: string; created_at: string }>
  market_sale_returns: Table<Id & { request_key: string; order_item_id: string; units: number; sellable_units: number; reason: string; created_at: string }>
  market_return_allocations: Table<{ return_id: string; order_item_id: string; lot_id: string; units: number; cost_mwk: number; sellable_units: number; sellable_cost_mwk: number }>
  market_journal_entries: Table<Id & { shop_id: string; reference_id: string; event_key: string; kind: string; debit_account: string; credit_account: string; amount_mwk: number; created_at: string }>
}
export type MarketFunctions = {
  market_create_offer: Fn<{ p_shop: string; p_sku: string | null; p_title: string; p_base_unit: string; p_description: string; p_photo: string | null; p_pack_unit: string; p_units: number; p_min: number; p_price: number; p_opening_packs: number; p_tiers: Json; p_key: string; p_delivery?: number; p_photos?: string[] }, string>
  market_quote_offer: Fn<{ p_offer: string; p_packs: number }, number>
  market_place_purchase: Fn<{ p_buyer_shop: string; p_offer: string; p_packs: number; p_key: string; p_expected_price: number; p_expected_delivery?: number }, string>
  market_purchase_payment: Fn<{ p_purchase: string; p_kind: string; p_amount: number; p_reference: string; p_key: string }, undefined>
  market_cancel_purchase: Fn<{ p_purchase: string }, undefined>
  market_dispatch: Fn<{ p_purchase: string; p_packs: number; p_key: string; p_carrier?: string; p_tracking?: string }, string>
  market_receive: Fn<{ p_shipment: string; p_accepted: number; p_damaged: number; p_key: string }, string>
  market_add_listing: Fn<{ p_shop: string; p_sku: string; p_price: number }, string>
  market_set_delivery_fee: Fn<{ p_shop: string; p_fee: number }, undefined>
  market_set_retail_price: Fn<{ p_product: string; p_price: number }, undefined>
  market_update_offer: Fn<{ p_offer: string; p_price: number; p_min: number; p_tiers: Json; p_active: boolean; p_delivery?: number }, undefined>
  market_adjust_supplier_stock: Fn<{ p_offer: string; p_units: number; p_reason: string; p_key: string }, undefined>
  market_place_sale: Fn<{ p_shop: string; p_buyer: string; p_address: Json; p_key: string; p_expected_total: number }, string>
  market_fulfil_sale: Fn<{ p_order: string; p_carrier?: string; p_tracking?: string }, undefined>
  market_advance_sale: Fn<{ p_order: string; p_stage: 'arrived' | 'received' }, undefined>
  market_cancel_sale: Fn<{ p_order: string }, undefined>
  market_sale_payment: Fn<{ p_order: string; p_kind: string; p_amount: number; p_reference: string; p_key: string }, undefined>
  market_return_sale: Fn<{ p_item: string; p_units: number; p_sellable: number; p_reason: string; p_key: string }, string>
}
