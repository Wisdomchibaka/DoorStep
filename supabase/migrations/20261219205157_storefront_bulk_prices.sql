-- Include the published product's bulk prices in the storefront projection.
create or replace view public.product_storefront with (security_barrier=true) as
 select p.id,p.shop_id,p.category_id,p.title,p.description,p.price_mwk,p.stock,p.status,
  p.created_at,p.updated_at,p.unit,p.min_order_qty,p.allow_resale,p.min_resale_price_mwk,
  p.show_supplier,p.resale_fulfillment,p.resale_paused,
  case when p.show_supplier then source_shop.name else null end as supplier_name,
  coalesce((select jsonb_agg(jsonb_build_object('min_qty',t.min_qty,'price_mwk',t.price_mwk) order by t.min_qty)
   from public.product_price_tiers t where t.product_id=p.id),'[]'::jsonb) as bulk_prices
 from public.products p
 join public.shops selling_shop on selling_shop.id=p.shop_id
 left join public.shops source_shop on source_shop.id=p.source_shop_id
 where (p.status='active' and not p.resale_paused and selling_shop.status='published')
  or selling_shop.owner_id=auth.uid();
