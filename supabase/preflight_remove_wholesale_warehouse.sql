-- Read-only preflight for production project zqsbbghwyuunsflirzpo.
-- Run after migrations through 20261222000000 and before the cleanup migration.
select 'wholesale_shops' as record_type, count(*)::bigint as rows
from public.shops where shop_type='wholesale'
union all
select 'wholesale_shop_products', count(*)::bigint
from public.products p join public.shops s on s.id=p.shop_id where s.shop_type='wholesale'
union all
select 'resale_copy_products', count(*)::bigint
from public.products where source_product_id is not null
union all
select 'wholesale_supplier_orders', count(*)::bigint
from public.orders where order_kind='supplier'
union all
select 'orders_from_wholesale_shops', count(*)::bigint
from public.orders o join public.shops s on s.id=o.shop_id where s.shop_type='wholesale'
union all
select 'wholesale_or_supplier_order_items', count(*)::bigint
from public.order_items i
join public.orders o on o.id=i.order_id
left join public.shops s on s.id=o.shop_id
where o.order_kind='supplier' or s.shop_type='wholesale'
union all
select 'retail_order_items_for_resale_copies', count(*)::bigint
from public.order_items i join public.products p on p.id=i.product_id
where p.source_product_id is not null
union all
select 'product_price_tiers', count(*)::bigint from public.product_price_tiers
union all
select 'market_skus', count(*)::bigint from public.market_skus
union all
select 'market_offers', count(*)::bigint from public.market_offers
union all
select 'market_offer_tiers', count(*)::bigint from public.market_offer_tiers
union all
select 'market_listings', count(*)::bigint from public.market_listings
union all
select 'market_shop_terms', count(*)::bigint from public.market_shop_terms
union all
select 'market_balances', count(*)::bigint from public.market_balances
union all
select 'market_movements', count(*)::bigint from public.market_movements
union all
select 'market_purchases', count(*)::bigint from public.market_purchases
union all
select 'market_shipments', count(*)::bigint from public.market_shipments
union all
select 'market_receipts', count(*)::bigint from public.market_receipts
union all
select 'market_lots', count(*)::bigint from public.market_lots
union all
select 'market_sales', count(*)::bigint from public.market_sales
union all
select 'market_sale_lines', count(*)::bigint from public.market_sale_lines
union all
select 'market_lot_allocations', count(*)::bigint from public.market_lot_allocations
union all
select 'market_money_events', count(*)::bigint from public.market_money_events
union all
select 'market_journal_entries', count(*)::bigint from public.market_journal_entries
union all
select 'market_sale_returns', count(*)::bigint from public.market_sale_returns
union all
select 'market_return_allocations', count(*)::bigint from public.market_return_allocations
union all
select 'market_paychangu_transactions', count(*)::bigint from public.market_paychangu_txs
union all
select 'cart_items_with_market_listing', count(*)::bigint
from public.cart_items where market_listing_id is not null
union all
select 'wholesale_product_reviews', count(*)::bigint
from public.product_reviews r
join public.products p on p.id=r.product_id
where p.source_product_id is not null
   or p.shop_id in (select id from public.shops where shop_type='wholesale')
union all
select 'wholesale_shop_media_objects', count(*)::bigint
from storage.objects o
join public.shops s on s.shop_type='wholesale' and o.bucket_id='shop-media'
  and (position('/shop-media/'||o.name in coalesce(s.logo_url,''))>0
    or position('/shop-media/'||o.name in coalesce(s.cover_url,''))>0)
union all
select 'wholesale_product_photo_objects', count(*)::bigint
from storage.objects o
join public.product_photos ph on o.bucket_id='product-photos'
  and position('/product-photos/'||o.name in ph.url)>0
join public.products p on p.id=ph.product_id
where p.source_product_id is not null
   or p.shop_id in (select id from public.shops where shop_type='wholesale');
