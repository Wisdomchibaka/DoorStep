-- Connected marketplace schema, inventory/accounting invariants, and RLS/RPC authorization.
create table public.market_skus (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  base_unit text not null check (char_length(base_unit) between 1 and 40),
  description text not null default '',
  photo_url text,
  photo_urls text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.market_offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products(id),
  shop_id uuid not null references public.shops(id),
  sku_id uuid not null references public.market_skus(id),
  pack_unit text not null check (char_length(pack_unit) between 1 and 40),
  units_per_pack integer not null check (units_per_pack between 1 and 1000000),
  min_packs integer not null check (min_packs between 1 and 1000000),
  price_mwk bigint not null check (price_mwk > 0),
  delivery_fee_mwk bigint not null default 0 check (delivery_fee_mwk >= 0),
  active boolean not null default true
);
create index market_offers_shop_idx on public.market_offers(shop_id);
create index market_offers_sku_idx on public.market_offers(sku_id);

create table public.market_offer_tiers (
  offer_id uuid not null references public.market_offers(id),
  min_packs integer not null check (min_packs >= 2),
  price_mwk bigint not null check (price_mwk > 0),
  primary key (offer_id, min_packs)
);

create table public.market_listings (
  product_id uuid primary key references public.products(id),
  shop_id uuid not null references public.shops(id),
  sku_id uuid not null references public.market_skus(id),
  unique (shop_id, sku_id)
);
create index market_listings_sku_idx on public.market_listings(sku_id);

create table public.market_shop_terms (
  shop_id uuid primary key references public.shops(id),
  retail_delivery_fee_mwk bigint not null default 0 check (retail_delivery_fee_mwk >= 0)
);

create table public.market_balances (
  shop_id uuid not null references public.shops(id),
  sku_id uuid not null references public.market_skus(id),
  on_hand integer not null default 0,
  reserved integer not null default 0,
  primary key (shop_id, sku_id),
  check (on_hand between 0 and 1000000000 and reserved between 0 and on_hand)
);

create table public.market_movements (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  sku_id uuid not null references public.market_skus(id),
  on_hand_delta integer not null,
  reserved_delta integer not null,
  kind text not null,
  reference_id uuid not null,
  operation_key text not null unique,
  created_at timestamptz not null default now()
);
create index market_movements_balance_idx on public.market_movements(shop_id, sku_id, created_at);

create table public.market_purchases (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  buyer_shop_id uuid not null references public.shops(id),
  supplier_shop_id uuid not null references public.shops(id),
  offer_id uuid not null references public.market_offers(id),
  sku_id uuid not null references public.market_skus(id),
  packs integer not null check (packs > 0),
  units_per_pack integer not null check (units_per_pack > 0),
  base_units integer not null check (base_units > 0),
  pack_price_mwk bigint not null check (pack_price_mwk > 0),
  subtotal_mwk bigint not null check (subtotal_mwk > 0),
  delivery_fee_mwk bigint not null default 0 check (delivery_fee_mwk >= 0),
  state text not null default 'ordered' check (state in
    ('ordered','part_dispatched','dispatched','part_received','received','cancelled')),
  payment_state text not null default 'pending' check (payment_state in
    ('pending','paid','failed','part_refunded','refunded')),
  dispatched_units integer not null default 0,
  resolved_units integer not null default 0,
  cancelled_units integer not null default 0,
  created_at timestamptz not null default now(),
  check (cancelled_units between 0 and base_units and dispatched_units between 0 and base_units-cancelled_units
    and resolved_units between 0 and dispatched_units)
);
create index market_purchases_buyer_idx on public.market_purchases(buyer_shop_id, created_at desc);
create index market_purchases_supplier_idx on public.market_purchases(supplier_shop_id, created_at desc);
create index market_purchases_offer_idx on public.market_purchases(offer_id);

create table public.market_shipments (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.market_purchases(id),
  request_key uuid not null unique,
  units integer not null check (units > 0),
  resolved_units integer not null default 0 check (resolved_units between 0 and units),
  carrier text,
  tracking_reference text,
  created_at timestamptz not null default now()
);
create index market_shipments_purchase_idx on public.market_shipments(purchase_id);

create table public.market_receipts (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.market_shipments(id),
  request_key uuid not null unique,
  accepted_units integer not null check (accepted_units >= 0),
  damaged_units integer not null check (damaged_units >= 0),
  created_at timestamptz not null default now(),
  check (accepted_units + damaged_units > 0)
);
create index market_receipts_shipment_idx on public.market_receipts(shipment_id);

create table public.market_lots (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null unique references public.market_receipts(id),
  shop_id uuid not null references public.shops(id),
  sku_id uuid not null references public.market_skus(id),
  original_units integer not null check (original_units > 0),
  remaining_units integer not null check (remaining_units between 0 and original_units),
  original_cost_mwk bigint not null check (original_cost_mwk >= 0),
  remaining_cost_mwk bigint not null check (remaining_cost_mwk between 0 and original_cost_mwk),
  created_at timestamptz not null default now()
);
create index market_lots_fifo_idx on public.market_lots(shop_id, sku_id, created_at, id);

create table public.market_sales (
  order_id uuid primary key references public.orders(id),
  shop_id uuid not null references public.shops(id),
  fulfilled_at timestamptz,
  cancelled_at timestamptz,
  carrier text,
  tracking_reference text
);
create index market_sales_shop_idx on public.market_sales(shop_id);

create table public.market_sale_lines (
  order_item_id uuid primary key references public.order_items(id),
  order_id uuid not null references public.market_sales(order_id),
  sku_id uuid not null references public.market_skus(id),
  units integer not null check (units > 0)
);
create index market_sale_lines_order_idx on public.market_sale_lines(order_id);

create table public.market_lot_allocations (
  order_item_id uuid not null references public.market_sale_lines(order_item_id),
  lot_id uuid not null references public.market_lots(id),
  units integer not null check (units > 0),
  cost_mwk bigint not null check (cost_mwk >= 0),
  primary key (order_item_id, lot_id)
);
create index market_lot_allocations_lot_idx on public.market_lot_allocations(lot_id);

create table public.market_money_events (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid references public.market_purchases(id),
  order_id uuid references public.market_sales(order_id),
  request_key uuid not null unique,
  kind text not null check (kind in ('paid','failed','refund')),
  amount_mwk bigint not null check (amount_mwk >= 0),
  reference text not null,
  created_at timestamptz not null default now(),
  check ((purchase_id is null) <> (order_id is null))
);
create index market_money_events_purchase_idx on public.market_money_events(purchase_id) where purchase_id is not null;
create index market_money_events_order_idx on public.market_money_events(order_id) where order_id is not null;

-- Each entry records equal debit and credit amounts in MWK.
create table public.market_journal_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  reference_id uuid not null,
  event_key text not null unique,
  kind text not null,
  debit_account text not null,
  credit_account text not null,
  amount_mwk bigint not null check (amount_mwk > 0),
  created_at timestamptz not null default now(),
  check (debit_account <> credit_account)
);
create index market_journal_shop_idx on public.market_journal_entries(shop_id,created_at);

create table public.market_sale_returns (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  order_item_id uuid not null references public.market_sale_lines(order_item_id),
  units integer not null check (units > 0),
  sellable_units integer not null check (sellable_units between 0 and units),
  reason text not null,
  created_at timestamptz not null default now()
);
create index market_sale_returns_item_idx on public.market_sale_returns(order_item_id);

create table public.market_return_allocations (
  return_id uuid not null references public.market_sale_returns(id),
  order_item_id uuid not null,
  lot_id uuid not null,
  units integer not null check (units > 0),
  cost_mwk bigint not null check (cost_mwk >= 0),
  sellable_units integer not null check (sellable_units between 0 and units),
  sellable_cost_mwk bigint not null check (sellable_cost_mwk between 0 and cost_mwk),
  primary key (return_id,lot_id),
  foreign key (order_item_id,lot_id) references public.market_lot_allocations(order_item_id,lot_id)
);

-- Private authorization helpers for marketplace workflows.
create or replace function doorstep_private.is_service_or_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), '') = 'service_role'
      or doorstep_private.is_admin()
$$;

create or replace function doorstep_private.market_purchase_access(p_purchase uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.market_purchases p
    where p.id = p_purchase
      and (doorstep_private.shop_team(p.buyer_shop_id)
        or doorstep_private.shop_team(p.supplier_shop_id)
        or doorstep_private.is_admin())
  )
$$;

-- Internal ledger & stock mutation helpers (not directly callable by clients).
create function public.market_post_pair(p_shop uuid,p_reference uuid,p_key text,p_kind text,
  p_debit text,p_credit text,p_amount bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_amount=0 then return; end if;
  insert into public.market_journal_entries(shop_id,reference_id,event_key,kind,debit_account,credit_account,amount_mwk)
    values(p_shop,p_reference,p_key,p_kind,p_debit,p_credit,p_amount);
end $$;
revoke all on function public.market_post_pair(uuid,uuid,text,text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.market_post_pair(uuid,uuid,text,text,text,text,bigint) to service_role;

create function public.market_change_stock(
  p_shop uuid, p_sku uuid, p_hand integer, p_reserved integer,
  p_kind text, p_reference uuid, p_key text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.market_balances(shop_id,sku_id) values(p_shop,p_sku)
    on conflict do nothing;
  update public.market_balances
     set on_hand=on_hand+p_hand, reserved=reserved+p_reserved
   where shop_id=p_shop and sku_id=p_sku
     and on_hand::bigint+p_hand between 0 and 1000000000
     and reserved::bigint+p_reserved between 0 and on_hand::bigint+p_hand;
  if not found then raise exception 'Insufficient available stock or invalid stock movement'; end if;
  insert into public.market_movements(shop_id,sku_id,on_hand_delta,reserved_delta,kind,reference_id,operation_key)
    values(p_shop,p_sku,p_hand,p_reserved,p_kind,p_reference,p_key);
  update public.products p set stock=b.on_hand-b.reserved, updated_at=now()
    from public.market_listings l join public.market_balances b
      on b.shop_id=l.shop_id and b.sku_id=l.sku_id
   where p.id=l.product_id and l.shop_id=p_shop and l.sku_id=p_sku;
end $$;
revoke all on function public.market_change_stock(uuid,uuid,integer,integer,text,uuid,text) from public, anon, authenticated;
grant execute on function public.market_change_stock(uuid,uuid,integer,integer,text,uuid,text) to service_role;

-- Shop owner marketplace workflows.
create function public.market_set_delivery_fee(p_shop uuid,p_fee bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p_shop)) then
    raise exception 'Not permitted';
  end if;
  if p_fee<0 then raise exception 'Delivery fee must be nonnegative'; end if;
  insert into public.market_shop_terms(shop_id,retail_delivery_fee_mwk) values(p_shop,p_fee)
    on conflict(shop_id) do update set retail_delivery_fee_mwk=excluded.retail_delivery_fee_mwk;
end $$;
revoke all on function public.market_set_delivery_fee(uuid,bigint) from public, anon;
grant execute on function public.market_set_delivery_fee(uuid,bigint) to authenticated, service_role;

create function public.market_add_listing(p_shop uuid,p_sku uuid,p_price bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.market_skus%rowtype; b public.market_balances%rowtype; v_product uuid; v_photo text; v_index integer:=0;
begin
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p_shop)) then
    raise exception 'Not permitted';
  end if;
  if p_price<1 then raise exception 'Retail price must be positive'; end if;
  select * into strict s from public.market_skus where id=p_sku;
  select * into strict b from public.market_balances where shop_id=p_shop and sku_id=p_sku for update;
  if not exists(select 1 from public.market_lots where shop_id=p_shop and sku_id=p_sku and remaining_units>0) then
    raise exception 'Receive stock before adding a retail listing';
  end if;
  select product_id into v_product from public.market_listings where shop_id=p_shop and sku_id=p_sku;
  if found then raise exception 'This SKU already has a retail listing'; end if;
  insert into public.products(shop_id,title,description,price_mwk,stock,status,unit)
    values(p_shop,s.title,s.description,p_price,b.on_hand-b.reserved,'active',s.base_unit) returning id into v_product;
  insert into public.market_listings(product_id,shop_id,sku_id) values(v_product,p_shop,p_sku);
  foreach v_photo in array s.photo_urls loop
    insert into public.product_photos(product_id,url,sort_order) values(v_product,v_photo,v_index);
    v_index:=v_index+1;
  end loop;
  if v_index=0 and s.photo_url is not null and s.photo_url<>'' then
    insert into public.product_photos(product_id,url,sort_order) values(v_product,s.photo_url,0);
  end if;
  return v_product;
end $$;
revoke all on function public.market_add_listing(uuid,uuid,bigint) from public, anon;
grant execute on function public.market_add_listing(uuid,uuid,bigint) to authenticated, service_role;

create function public.market_set_retail_price(p_product uuid,p_price bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_shop uuid;
begin
  select l.shop_id into strict v_shop from public.market_listings l where l.product_id=p_product;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(v_shop)) then
    raise exception 'Not permitted';
  end if;
  if p_price<1 then raise exception 'Retail price must be positive'; end if;
  update public.products p set price_mwk=p_price,updated_at=now()
    from public.market_listings l where p.id=l.product_id and p.id=p_product;
  if not found then raise exception 'Retail listing not found'; end if;
end $$;
revoke all on function public.market_set_retail_price(uuid,bigint) from public, anon;
grant execute on function public.market_set_retail_price(uuid,bigint) to authenticated, service_role;

create function public.market_update_offer(p_offer uuid,p_price bigint,p_min integer,p_tiers jsonb,p_active boolean,p_delivery bigint default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_offers%rowtype; t jsonb;
begin
  select * into strict o from public.market_offers where id=p_offer for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(o.shop_id)) then
    raise exception 'Not permitted';
  end if;
  if p_price<1 or p_min<1 or p_delivery<0 or jsonb_typeof(p_tiers)<>'array' then raise exception 'Invalid offer terms'; end if;
  update public.market_offers set price_mwk=p_price,min_packs=p_min,active=p_active,delivery_fee_mwk=p_delivery where id=p_offer;
  update public.products set price_mwk=p_price,updated_at=now() where id=o.product_id;
  delete from public.market_offer_tiers where offer_id=p_offer;
  for t in select value from jsonb_array_elements(p_tiers) loop
    insert into public.market_offer_tiers(offer_id,min_packs,price_mwk)
      values(p_offer,(t->>'min_packs')::integer,(t->>'price_mwk')::bigint);
  end loop;
end $$;
revoke all on function public.market_update_offer(uuid,bigint,integer,jsonb,boolean,bigint) from public, anon;
grant execute on function public.market_update_offer(uuid,bigint,integer,jsonb,boolean,bigint) to authenticated, service_role;

create function public.market_adjust_supplier_stock(p_offer uuid,p_units integer,p_reason text,p_key uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.market_offers%rowtype;
begin
  select * into strict o from public.market_offers where id=p_offer;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(o.shop_id)) then
    raise exception 'Not permitted';
  end if;
  if p_units=0 or char_length(btrim(p_reason))=0 then raise exception 'Enter a quantity and reason'; end if;
  if exists(select 1 from public.market_movements where operation_key=p_key::text||':adjust') then return; end if;
  perform public.market_change_stock(o.shop_id,o.sku_id,p_units,0,'supplier_adjustment:'||p_reason,o.id,p_key::text||':adjust');
end $$;
revoke all on function public.market_adjust_supplier_stock(uuid,integer,text,uuid) from public, anon;
grant execute on function public.market_adjust_supplier_stock(uuid,integer,text,uuid) to authenticated, service_role;

-- Keep the existing storefront stock projection and order stages aligned with the inventory workflow.
create function public.market_check_stock_projection()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.market_listings where product_id=new.id)
    and new.stock is distinct from (select b.on_hand-b.reserved from public.market_listings l
      join public.market_balances b on b.shop_id=l.shop_id and b.sku_id=l.sku_id where l.product_id=new.id) then
    raise exception 'Managed stock changes must use the marketplace inventory workflow';
  end if;
  return new;
end $$;
revoke all on function public.market_check_stock_projection() from public, anon, authenticated;
create trigger market_stock_projection before update of stock on public.products
  for each row execute function public.market_check_stock_projection();

create function public.market_check_sale_stage()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.market_sales where order_id=new.id) then
    if new.status in ('with_courier','arrived','received')
      and not exists(select 1 from public.market_sales where order_id=new.id and fulfilled_at is not null) then
      raise exception 'Record marketplace fulfilment first';
    end if;
    if new.status='cancelled'
      and not exists(select 1 from public.market_sales where order_id=new.id and cancelled_at is not null) then
      raise exception 'Cancel through the marketplace workflow';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.market_check_sale_stage() from public, anon, authenticated;
create trigger market_sale_stage before update of status on public.orders
  for each row execute function public.market_check_sale_stage();

create function public.market_retail_unit_price(p_product uuid,p_shop uuid,p_base bigint)
returns bigint language sql stable security definer set search_path = '' as $$
  select greatest(1,round(p_base::numeric*(100-coalesce(max(discount_pct),0))/100)::bigint)
    from public.promotions where shop_id=p_shop and (product_id is null or product_id=p_product)
      and is_active and starts_at<=now() and ends_at>now()
$$;
revoke all on function public.market_retail_unit_price(uuid,uuid,bigint) from public;
grant execute on function public.market_retail_unit_price(uuid,uuid,bigint) to anon, authenticated, service_role;

create function public.market_place_sale(p_shop uuid,p_buyer uuid,p_address jsonb,p_key uuid,p_expected_total bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r record; v_total bigint:=0; v_fee bigint; v_order uuid; v_item uuid; v_count integer:=0; v_cart_ids uuid[]:='{}';
  v_prices jsonb:='{}'; v_price bigint;
begin
  if not (doorstep_private.is_service_or_admin() or p_buyer = (select auth.uid())) then
    raise exception 'Not permitted';
  end if;
  select id into v_order from public.orders where buyer_id=p_buyer and checkout_key=p_key;
  if found then
    if exists(select 1 from public.market_sales where order_id=v_order) then return v_order; end if;
    raise exception 'Checkout key already used';
  end if;
  for r in select c.id,c.qty,p.id as product_id,p.title,p.price_mwk,l.sku_id,c.variant_id
    from public.cart_items c join public.products p on p.id=c.product_id
    left join public.market_listings l on l.product_id=p.id
    where c.user_id=p_buyer and p.shop_id=p_shop order by p.id,c.id for update of c for share of p
  loop
    if r.sku_id is null or r.variant_id is not null then raise exception 'Check managed and legacy items out separately'; end if;
    if not exists(select 1 from public.products where id=r.product_id and status='active') then raise exception 'Listing is unavailable'; end if;
    v_price:=public.market_retail_unit_price(r.product_id,p_shop,r.price_mwk);
    v_total:=v_total+v_price*r.qty; v_count:=v_count+1; v_cart_ids:=array_append(v_cart_ids,r.id);
    v_prices:=v_prices||jsonb_build_object(r.id::text,v_price);
  end loop;
  if v_count=0 then raise exception 'Bag is empty'; end if;
  select coalesce((select retail_delivery_fee_mwk from public.market_shop_terms where shop_id=p_shop),0) into v_fee;
  v_total:=v_total+v_fee;
  if v_total is distinct from p_expected_total then raise exception 'Retail price changed; review the bag'; end if;
  insert into public.orders(buyer_id,shop_id,subtotal_mwk,delivery_fee_mwk,payment_method,address,checkout_key)
    values(p_buyer,p_shop,v_total-v_fee,v_fee,'pay_on_delivery',p_address,p_key) returning id into v_order;
  insert into public.market_sales(order_id,shop_id) values(v_order,p_shop);
  for r in select c.id,c.qty,p.id as product_id,p.title,p.price_mwk,l.sku_id
    from public.cart_items c join public.products p on p.id=c.product_id
    join public.market_listings l on l.product_id=p.id
    where c.id=any(v_cart_ids) order by p.id,c.id
  loop
    insert into public.order_items(order_id,product_id,product_title,qty,unit_price_mwk)
      values(v_order,r.product_id,r.title,r.qty,(v_prices->>r.id::text)::bigint) returning id into v_item;
    insert into public.market_sale_lines(order_item_id,order_id,sku_id,units) values(v_item,v_order,r.sku_id,r.qty);
    perform public.market_change_stock(p_shop,r.sku_id,0,r.qty,'reserve_sale',v_item,v_item::text||':reserve');
    delete from public.cart_items where id=r.id;
  end loop;
  return v_order;
end $$;
revoke all on function public.market_place_sale(uuid,uuid,jsonb,uuid,bigint) from public, anon;
grant execute on function public.market_place_sale(uuid,uuid,jsonb,uuid,bigint) to authenticated, service_role;

create function public.market_fulfil_sale(p_order uuid,p_carrier text default null,p_tracking text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.market_sales%rowtype; o public.orders%rowtype; r record; l public.market_lots%rowtype;
  v_needed integer; v_take integer; v_cost bigint; v_line_cost bigint;
begin
  select * into strict s from public.market_sales where order_id=p_order for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(s.shop_id)) then
    raise exception 'Not permitted';
  end if;
  if s.fulfilled_at is not null then return; end if;
  if s.cancelled_at is not null then raise exception 'Order is cancelled'; end if;
  select * into strict o from public.orders where id=p_order;
  for r in select * from public.market_sale_lines where order_id=p_order order by sku_id,order_item_id loop
    v_needed:=r.units; v_line_cost:=0;
    -- Serialize lot consumption and stock changes for this shop and SKU.
    perform 1 from public.market_balances where shop_id=s.shop_id and sku_id=r.sku_id for update;
    for l in select * from public.market_lots where shop_id=s.shop_id and sku_id=r.sku_id and remaining_units>0
      order by created_at,id for update
    loop
      exit when v_needed=0;
      v_take:=least(v_needed,l.remaining_units);
      v_cost:=floor(l.remaining_cost_mwk::numeric*v_take/l.remaining_units);
      v_line_cost:=v_line_cost+v_cost;
      insert into public.market_lot_allocations(order_item_id,lot_id,units,cost_mwk)
        values(r.order_item_id,l.id,v_take,v_cost);
      update public.market_lots set remaining_units=remaining_units-v_take,remaining_cost_mwk=remaining_cost_mwk-v_cost where id=l.id;
      v_needed:=v_needed-v_take;
    end loop;
    if v_needed<>0 then raise exception 'Receipt lots do not cover the reserved sale'; end if;
    perform public.market_change_stock(s.shop_id,r.sku_id,-r.units,-r.units,'fulfil_sale',r.order_item_id,r.order_item_id::text||':fulfil');
    perform public.market_post_pair(s.shop_id,r.order_item_id,r.order_item_id::text||':cogs',
      'cost_of_goods','cost_of_goods','inventory',v_line_cost);
  end loop;
  perform public.market_post_pair(s.shop_id,p_order,p_order::text||':retail_revenue',
    'retail_sale','customer_receivable','retail_revenue',o.subtotal_mwk);
  perform public.market_post_pair(s.shop_id,p_order,p_order::text||':delivery',
    'delivery_fee','customer_receivable','delivery_fee_payable',o.delivery_fee_mwk);
  update public.market_sales set fulfilled_at=now(),carrier=p_carrier,tracking_reference=p_tracking where order_id=p_order;
  update public.orders set status='with_courier',updated_at=now() where id=p_order;
end $$;
revoke all on function public.market_fulfil_sale(uuid,text,text) from public, anon;
grant execute on function public.market_fulfil_sale(uuid,text,text) to authenticated, service_role;

create function public.market_advance_sale(p_order uuid,p_stage public.order_stage)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype;
begin
  select * into strict o from public.orders where id=p_order for update;
  if not exists(select 1 from public.market_sales where order_id=p_order and fulfilled_at is not null) then
    raise exception 'Record marketplace fulfilment first';
  end if;
  if o.status='with_courier' and p_stage='arrived' then
    if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(o.shop_id)) then
      raise exception 'Not permitted';
    end if;
  elsif o.status='arrived' and p_stage='received' then
    if not (doorstep_private.is_service_or_admin() or o.buyer_id = (select auth.uid())) then
      raise exception 'Not permitted';
    end if;
  else
    raise exception 'Invalid delivery stage';
  end if;
  update public.orders set status=p_stage,updated_at=now() where id=p_order;
end $$;
revoke all on function public.market_advance_sale(uuid,public.order_stage) from public, anon;
grant execute on function public.market_advance_sale(uuid,public.order_stage) to authenticated, service_role;

create function public.market_cancel_sale(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.market_sales%rowtype; o public.orders%rowtype; r record;
begin
  select * into strict s from public.market_sales where order_id=p_order for update;
  select * into strict o from public.orders where id=p_order;
  if not (doorstep_private.is_service_or_admin() or o.buyer_id = (select auth.uid()) or doorstep_private.shop_team(s.shop_id)) then
    raise exception 'Not permitted';
  end if;
  if s.cancelled_at is not null then return; end if;
  if s.fulfilled_at is not null then raise exception 'Fulfilled orders require a return'; end if;
  for r in select * from public.market_sale_lines where order_id=p_order order by sku_id,order_item_id loop
    perform public.market_change_stock(s.shop_id,r.sku_id,0,-r.units,'release_sale',r.order_item_id,r.order_item_id::text||':cancel');
  end loop;
  update public.market_sales set cancelled_at=now() where order_id=p_order;
  update public.orders set status='cancelled',updated_at=now() where id=p_order;
end $$;
revoke all on function public.market_cancel_sale(uuid) from public, anon;
grant execute on function public.market_cancel_sale(uuid) to authenticated, service_role;

create function public.market_sale_payment(p_order uuid,p_kind text,p_amount bigint,p_reference text,p_key uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.market_sales%rowtype; o public.orders%rowtype; v_paid bigint; v_refund bigint;
begin
  select * into strict s from public.market_sales where order_id=p_order for update;
  select * into strict o from public.orders where id=p_order;
  if not (doorstep_private.is_service_or_admin() or o.buyer_id = (select auth.uid()) or doorstep_private.shop_team(s.shop_id)) then
    raise exception 'Not permitted';
  end if;
  if exists(select 1 from public.market_money_events where request_key=p_key) then return; end if;
  select coalesce(sum(amount_mwk) filter(where kind='paid'),0),coalesce(sum(amount_mwk) filter(where kind='refund'),0)
    into v_paid,v_refund from public.market_money_events where order_id=p_order;
  if p_kind='paid' then
    if v_paid<>0 or p_amount<>o.total_mwk or s.cancelled_at is not null then raise exception 'Payment does not match the order'; end if;
    update public.orders set payment_status='paid',updated_at=now() where id=p_order;
  elsif p_kind='failed' then
    if v_paid<>0 then raise exception 'Payment already confirmed'; end if;
    perform public.market_cancel_sale(p_order);
    update public.orders set payment_status='failed',updated_at=now() where id=p_order; p_amount:=0;
  elsif p_kind='refund' then
    if p_amount<1 or v_refund+p_amount>v_paid then raise exception 'Refund exceeds the confirmed payment'; end if;
    if v_refund+p_amount=v_paid then update public.orders set payment_status='refunded',updated_at=now() where id=p_order; end if;
  else raise exception 'Unknown payment outcome'; end if;
  insert into public.market_money_events(order_id,request_key,kind,amount_mwk,reference)
    values(p_order,p_key,p_kind,p_amount,p_reference);
  if p_kind='paid' then
    perform public.market_post_pair(s.shop_id,p_order,p_key::text||':payment','payment',
      'cash_clearing','customer_receivable',p_amount);
  elsif p_kind='refund' then
    perform public.market_post_pair(s.shop_id,p_order,p_key::text||':refund','refund',
      'refund_clearing','cash_clearing',p_amount);
  end if;
end $$;
revoke all on function public.market_sale_payment(uuid,text,bigint,text,uuid) from public, anon;
grant execute on function public.market_sale_payment(uuid,text,bigint,text,uuid) to authenticated, service_role;

create function public.market_create_offer(
  p_shop uuid, p_sku uuid, p_title text, p_base_unit text, p_description text,
  p_photo text, p_pack_unit text, p_units integer, p_min integer,
  p_price bigint, p_opening_packs integer, p_tiers jsonb, p_key uuid, p_delivery bigint default 0,
  p_photos text[] default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_sku uuid; v_product uuid; v_offer uuid; v_tier jsonb; v_units bigint; v_photo text; v_index integer:=0;
begin
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p_shop)) then
    raise exception 'Not permitted';
  end if;
  select id into v_offer from public.market_offers where id=p_key;
  if found then return v_offer; end if;
  if p_units not between 1 and 1000000 or p_min not between 1 and 1000000
     or p_price <= 0 or p_opening_packs < 0 or p_delivery < 0 or jsonb_typeof(p_tiers)<>'array' then
    raise exception 'Invalid wholesale offer';
  end if;
  v_units := p_units::bigint*p_opening_packs;
  if v_units > 1000000000 then raise exception 'Opening stock is too large'; end if;
  if p_sku is null then
    if cardinality(p_photos)>8 then raise exception 'Use at most eight photos'; end if;
    insert into public.market_skus(title,base_unit,description,photo_url,photo_urls)
      values(p_title,p_base_unit,coalesce(p_description,''),p_photo,coalesce(p_photos,'{}')) returning id into v_sku;
  else
    select id into strict v_sku from public.market_skus where id=p_sku;
  end if;
  insert into public.products(shop_id,title,description,price_mwk,stock,status)
    values(p_shop,p_title,coalesce(p_description,''),p_price,0,'draft') returning id into v_product;
  insert into public.market_offers(id,product_id,shop_id,sku_id,pack_unit,units_per_pack,min_packs,price_mwk,delivery_fee_mwk)
    values(p_key,v_product,p_shop,v_sku,p_pack_unit,p_units,p_min,p_price,p_delivery) returning id into v_offer;
  for v_tier in select value from jsonb_array_elements(p_tiers) loop
    insert into public.market_offer_tiers(offer_id,min_packs,price_mwk)
      values(v_offer,(v_tier->>'min_packs')::integer,(v_tier->>'price_mwk')::bigint);
  end loop;
  if v_units > 0 then
    perform public.market_change_stock(p_shop,v_sku,v_units::integer,0,'opening',v_offer,v_offer::text||':opening');
  end if;
  foreach v_photo in array coalesce(p_photos,'{}') loop
    insert into public.product_photos(product_id,url,sort_order) values(v_product,v_photo,v_index);
    v_index:=v_index+1;
  end loop;
  if v_index=0 and p_photo is not null and p_photo<>'' then
    insert into public.product_photos(product_id,url,sort_order) values(v_product,p_photo,0);
  end if;
  return v_offer;
end $$;
revoke all on function public.market_create_offer(uuid,uuid,text,text,text,text,text,integer,integer,bigint,integer,jsonb,uuid,bigint,text[]) from public, anon;
grant execute on function public.market_create_offer(uuid,uuid,text,text,text,text,text,integer,integer,bigint,integer,jsonb,uuid,bigint,text[]) to authenticated, service_role;

create function public.market_quote_offer(p_offer uuid, p_packs integer)
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v_offer public.market_offers%rowtype; v_price bigint;
begin
  select * into strict v_offer from public.market_offers where id=p_offer and active;
  if p_packs < v_offer.min_packs or p_packs > 1000000 then raise exception 'Quantity is outside the offer minimum'; end if;
  select price_mwk into v_price from public.market_offer_tiers
    where offer_id=p_offer and min_packs<=p_packs order by min_packs desc limit 1;
  return coalesce(v_price,v_offer.price_mwk);
end $$;
revoke all on function public.market_quote_offer(uuid,integer) from public, anon;
grant execute on function public.market_quote_offer(uuid,integer) to authenticated, service_role;

create function public.market_place_purchase(p_buyer_shop uuid,p_offer uuid,p_packs integer,p_key uuid,p_expected_price bigint,p_expected_delivery bigint default 0)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.market_offers%rowtype; v_price bigint; v_units bigint; v_id uuid;
begin
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p_buyer_shop)) then
    raise exception 'Not permitted';
  end if;
  select id into v_id from public.market_purchases where request_key=p_key;
  if found then return v_id; end if;
  select * into strict o from public.market_offers where id=p_offer and active for share;
  if o.shop_id=p_buyer_shop then raise exception 'Choose an offer from another shop'; end if;
  v_price := public.market_quote_offer(p_offer,p_packs);
  if v_price is distinct from p_expected_price or o.delivery_fee_mwk is distinct from p_expected_delivery then
    raise exception 'Offer price changed; review the current quote';
  end if;
  v_units := p_packs::bigint*o.units_per_pack;
  if v_units > 1000000000 then raise exception 'Order quantity is too large'; end if;
  insert into public.market_purchases(request_key,buyer_shop_id,supplier_shop_id,offer_id,sku_id,
    packs,units_per_pack,base_units,pack_price_mwk,subtotal_mwk,delivery_fee_mwk)
    values(p_key,p_buyer_shop,o.shop_id,o.id,o.sku_id,p_packs,o.units_per_pack,v_units::integer,v_price,v_price*p_packs,o.delivery_fee_mwk)
    returning id into v_id;
  perform public.market_change_stock(o.shop_id,o.sku_id,0,v_units::integer,'reserve_purchase',v_id,v_id::text||':reserve');
  return v_id;
end $$;
revoke all on function public.market_place_purchase(uuid,uuid,integer,uuid,bigint,bigint) from public, anon;
grant execute on function public.market_place_purchase(uuid,uuid,integer,uuid,bigint,bigint) to authenticated, service_role;

create function public.market_return_sale(p_item uuid,p_units integer,p_sellable integer,p_reason text,p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare line public.market_sale_lines%rowtype; sale public.market_sales%rowtype; a record;
  v_id uuid; v_left integer:=p_units; v_good integer:=p_sellable; v_take integer; v_sell integer;
  v_cost bigint; v_sell_cost bigint; v_total_sell_cost bigint:=0;
begin
  select * into strict line from public.market_sale_lines where order_item_id=p_item;
  select * into strict sale from public.market_sales where order_id=line.order_id for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(sale.shop_id)) then
    raise exception 'Not permitted';
  end if;
  select id into v_id from public.market_sale_returns where request_key=p_key;
  if found then return v_id; end if;
  if sale.fulfilled_at is null or p_units<1 or p_sellable<0 or p_sellable>p_units or coalesce(btrim(p_reason),'')='' then
    raise exception 'Invalid inspected return';
  end if;
  if p_units+coalesce((select sum(units) from public.market_sale_returns where order_item_id=p_item),0)>line.units then
    raise exception 'Return exceeds sold quantity';
  end if;
  insert into public.market_sale_returns(request_key,order_item_id,units,sellable_units,reason)
    values(p_key,p_item,p_units,p_sellable,p_reason) returning id into v_id;
  perform 1 from public.market_balances where shop_id=sale.shop_id and sku_id=line.sku_id for update;
  for a in select x.*,coalesce((select sum(y.units) from public.market_return_allocations y
      where y.order_item_id=x.order_item_id and y.lot_id=x.lot_id),0) as used_units,
    coalesce((select sum(y.cost_mwk) from public.market_return_allocations y
      where y.order_item_id=x.order_item_id and y.lot_id=x.lot_id),0) as used_cost
    from public.market_lot_allocations x join public.market_lots l on l.id=x.lot_id
    where x.order_item_id=p_item order by l.created_at,l.id
  loop
    exit when v_left=0;
    v_take:=least(v_left,a.units-a.used_units);
    if v_take=0 then continue; end if;
    v_sell:=least(v_good,v_take);
    v_cost:=floor((a.cost_mwk-a.used_cost)::numeric*v_take/(a.units-a.used_units));
    v_sell_cost:=floor(v_cost::numeric*v_sell/v_take);
    v_total_sell_cost:=v_total_sell_cost+v_sell_cost;
    insert into public.market_return_allocations(return_id,order_item_id,lot_id,units,cost_mwk,sellable_units,sellable_cost_mwk)
      values(v_id,p_item,a.lot_id,v_take,v_cost,v_sell,v_sell_cost);
    update public.market_lots set remaining_units=remaining_units+v_sell,
      remaining_cost_mwk=remaining_cost_mwk+v_sell_cost where id=a.lot_id;
    v_left:=v_left-v_take; v_good:=v_good-v_sell;
  end loop;
  if v_left<>0 then raise exception 'Return allocations do not cover the quantity'; end if;
  perform public.market_change_stock(sale.shop_id,line.sku_id,p_sellable,0,'inspected_return',v_id,v_id::text||':return');
  perform public.market_post_pair(sale.shop_id,v_id,v_id::text||':inventory_return','inventory_return',
    'inventory','cost_of_goods',v_total_sell_cost);
  return v_id;
end $$;
revoke all on function public.market_return_sale(uuid,integer,integer,text,uuid) from public, anon;
grant execute on function public.market_return_sale(uuid,integer,integer,text,uuid) to authenticated, service_role;

-- Records a payment outcome supplied by the caller. Provider integration is separate.
create function public.market_purchase_payment(p_purchase uuid,p_kind text,p_amount bigint,p_reference text,p_key uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.market_purchases%rowtype; v_refunded bigint;
begin
  select * into strict p from public.market_purchases where id=p_purchase for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p.buyer_shop_id)) then
    raise exception 'Not permitted';
  end if;
  if exists(select 1 from public.market_money_events where request_key=p_key) then return; end if;
  if p_kind='paid' then
    if p.payment_state<>'pending' or p.state='cancelled' or p_amount<>p.subtotal_mwk+p.delivery_fee_mwk then
      raise exception 'Payment does not match the outstanding purchase';
    end if;
    update public.market_purchases set payment_state='paid' where id=p.id;
  elsif p_kind='failed' then
    if p.payment_state<>'pending' or p.dispatched_units<>0 or p.state='cancelled' then raise exception 'Payment cannot fail in this state'; end if;
    perform public.market_change_stock(p.supplier_shop_id,p.sku_id,0,-p.base_units,'release_purchase',p.id,p.id::text||':failed');
    update public.market_purchases set payment_state='failed',state='cancelled' where id=p.id;
    p_amount := 0;
  elsif p_kind='refund' then
    select coalesce(sum(amount_mwk),0) into v_refunded from public.market_money_events where purchase_id=p.id and kind='refund';
    if p.payment_state not in ('paid','part_refunded') or p_amount<=0 or v_refunded+p_amount>p.subtotal_mwk+p.delivery_fee_mwk then
      raise exception 'Refund exceeds the confirmed payment';
    end if;
    update public.market_purchases set payment_state=case when v_refunded+p_amount=p.subtotal_mwk+p.delivery_fee_mwk
      then 'refunded' else 'part_refunded' end where id=p.id;
  else raise exception 'Unknown payment outcome'; end if;
  insert into public.market_money_events(purchase_id,request_key,kind,amount_mwk,reference)
    values(p.id,p_key,p_kind,p_amount,p_reference);
  if p_kind='paid' then
    perform public.market_post_pair(p.buyer_shop_id,p.id,p_key::text||':payment','payment',
      'purchase_prepayments','cash_clearing',p_amount);
  elsif p_kind='refund' then
    perform public.market_post_pair(p.buyer_shop_id,p.id,p_key::text||':refund','refund',
      'cash_clearing','refund_clearing',p_amount);
  end if;
end $$;
revoke all on function public.market_purchase_payment(uuid,text,bigint,text,uuid) from public, anon;
grant execute on function public.market_purchase_payment(uuid,text,bigint,text,uuid) to authenticated, service_role;

create function public.market_cancel_purchase(p_purchase uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.market_purchases%rowtype; v_remaining integer;
begin
  select * into strict p from public.market_purchases where id=p_purchase for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p.buyer_shop_id) or doorstep_private.shop_team(p.supplier_shop_id)) then
    raise exception 'Not permitted';
  end if;
  if p.state='cancelled' then return; end if;
  v_remaining := p.base_units-p.dispatched_units-p.cancelled_units;
  if v_remaining=0 then raise exception 'All units have been dispatched'; end if;
  perform public.market_change_stock(p.supplier_shop_id,p.sku_id,0,-v_remaining,'release_purchase',p.id,p.id::text||':cancel');
  update public.market_purchases set cancelled_units=cancelled_units+v_remaining,
    state=case when dispatched_units=0 then 'cancelled' when resolved_units=dispatched_units then 'received'
      when resolved_units>0 then 'part_received' else 'dispatched' end where id=p.id;
end $$;
revoke all on function public.market_cancel_purchase(uuid) from public, anon;
grant execute on function public.market_cancel_purchase(uuid) to authenticated, service_role;

create function public.market_dispatch(p_purchase uuid,p_packs integer,p_key uuid,p_carrier text default null,p_tracking text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.market_purchases%rowtype; v_units bigint; v_id uuid;
begin
  select * into strict p from public.market_purchases where id=p_purchase for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p.supplier_shop_id)) then
    raise exception 'Not permitted';
  end if;
  select id into v_id from public.market_shipments where request_key=p_key;
  if found then return v_id; end if;
  if p.payment_state<>'paid' or p.state in ('cancelled','received') or p_packs<1 then raise exception 'Purchase is not ready for dispatch'; end if;
  v_units := p_packs::bigint*p.units_per_pack;
  if v_units>p.base_units-p.dispatched_units-p.cancelled_units then raise exception 'Dispatch exceeds outstanding units'; end if;
  insert into public.market_shipments(purchase_id,request_key,units,carrier,tracking_reference)
    values(p.id,p_key,v_units::integer,p_carrier,p_tracking) returning id into v_id;
  perform public.market_change_stock(p.supplier_shop_id,p.sku_id,-v_units::integer,-v_units::integer,
    'dispatch_purchase',v_id,v_id::text||':dispatch');
  update public.market_purchases set dispatched_units=dispatched_units+v_units::integer,
    state=case when dispatched_units+v_units+cancelled_units=p.base_units then 'dispatched' else 'part_dispatched' end where id=p.id;
  return v_id;
end $$;
revoke all on function public.market_dispatch(uuid,integer,uuid,text,text) from public, anon;
grant execute on function public.market_dispatch(uuid,integer,uuid,text,text) to authenticated, service_role;

create function public.market_receive(p_shipment uuid,p_accepted integer,p_damaged integer,p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s public.market_shipments%rowtype; p public.market_purchases%rowtype;
  v_id uuid; v_total bigint; v_cost bigint; v_previous integer;
begin
  select * into strict s from public.market_shipments where id=p_shipment for update;
  select * into strict p from public.market_purchases where id=s.purchase_id for update;
  if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p.buyer_shop_id)) then
    raise exception 'Not permitted';
  end if;
  select id into v_id from public.market_receipts where request_key=p_key;
  if found then return v_id; end if;
  v_total := p_accepted::bigint+p_damaged;
  if p_accepted<0 or p_damaged<0 or v_total<1 or v_total>s.units-s.resolved_units then
    raise exception 'Receipt exceeds dispatched units';
  end if;
  insert into public.market_receipts(shipment_id,request_key,accepted_units,damaged_units)
    values(s.id,p_key,p_accepted,p_damaged) returning id into v_id;
  update public.market_shipments set resolved_units=resolved_units+v_total::integer where id=s.id;
  if p_accepted>0 then
    -- Allocate the purchase cost cumulatively to keep rounding consistent across receipts.
    select coalesce(sum(l.original_units),0) into v_previous from public.market_lots l
      join public.market_receipts r on r.id=l.receipt_id join public.market_shipments sh on sh.id=r.shipment_id
      where sh.purchase_id=p.id;
    v_cost := floor(p.subtotal_mwk::numeric*(v_previous+p_accepted)/p.base_units)
      - floor(p.subtotal_mwk::numeric*v_previous/p.base_units);
    insert into public.market_lots(receipt_id,shop_id,sku_id,original_units,remaining_units,original_cost_mwk,remaining_cost_mwk)
      values(v_id,p.buyer_shop_id,p.sku_id,p_accepted,p_accepted,v_cost,v_cost);
    perform public.market_change_stock(p.buyer_shop_id,p.sku_id,p_accepted,0,'receive_purchase',v_id,v_id::text||':receive');
    perform public.market_post_pair(p.buyer_shop_id,v_id,v_id::text||':inventory','inventory_receipt',
      'inventory','purchase_prepayments',v_cost);
    perform public.market_post_pair(p.supplier_shop_id,v_id,v_id::text||':wholesale_revenue','wholesale_sale',
      'wholesale_receivable','wholesale_revenue',v_cost);
  end if;
  update public.market_purchases set resolved_units=resolved_units+v_total::integer,
    state=case when resolved_units+v_total+cancelled_units=base_units then 'received'
      else 'part_received' end where id=p.id;
  return v_id;
end $$;
revoke all on function public.market_receive(uuid,integer,integer,uuid) from public, anon;
grant execute on function public.market_receive(uuid,integer,integer,uuid) to authenticated, service_role;

-- Deny-by-default RLS and explicit read-only client grants on all marketplace tables.
do $$ declare t text; begin
  foreach t in array array[
    'market_skus','market_offers','market_offer_tiers','market_listings','market_shop_terms',
    'market_balances','market_movements','market_purchases','market_shipments','market_receipts',
    'market_lots','market_sales','market_sale_lines','market_lot_allocations',
    'market_money_events','market_journal_entries','market_sale_returns','market_return_allocations'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

grant select on public.market_skus, public.market_offers, public.market_offer_tiers,
  public.market_listings, public.market_shop_terms, public.market_balances,
  public.market_movements, public.market_purchases, public.market_shipments,
  public.market_receipts, public.market_lots, public.market_sales,
  public.market_sale_lines, public.market_lot_allocations, public.market_money_events,
  public.market_journal_entries, public.market_sale_returns, public.market_return_allocations
  to authenticated;

create policy market_skus_read on public.market_skus for select to authenticated using (true);

create policy market_offers_read on public.market_offers for select to authenticated
  using (active or doorstep_private.shop_team(shop_id) or doorstep_private.is_admin());

create policy market_offer_tiers_read on public.market_offer_tiers for select to authenticated
  using (exists (
    select 1 from public.market_offers o
    where o.id = offer_id and (o.active or doorstep_private.shop_team(o.shop_id) or doorstep_private.is_admin())
  ));

create policy market_listings_read on public.market_listings for select to authenticated
  using (doorstep_private.shop_team(shop_id) or doorstep_private.is_admin()
    or exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));

create policy market_shop_terms_read on public.market_shop_terms for select to authenticated using (true);

create policy market_balances_read on public.market_balances for select to authenticated
  using (doorstep_private.shop_team(shop_id) or doorstep_private.is_admin()
    or exists (select 1 from public.market_offers o where o.shop_id = market_balances.shop_id and o.sku_id = market_balances.sku_id and o.active));

create policy market_movements_read on public.market_movements for select to authenticated
  using (doorstep_private.shop_team(shop_id) or doorstep_private.is_admin());

create policy market_purchases_read on public.market_purchases for select to authenticated
  using (doorstep_private.shop_team(buyer_shop_id) or doorstep_private.shop_team(supplier_shop_id) or doorstep_private.is_admin());

create policy market_shipments_read on public.market_shipments for select to authenticated
  using (doorstep_private.market_purchase_access(purchase_id));

create policy market_receipts_read on public.market_receipts for select to authenticated
  using (exists (select 1 from public.market_shipments s where s.id = shipment_id and doorstep_private.market_purchase_access(s.purchase_id)));

create policy market_lots_read on public.market_lots for select to authenticated
  using (doorstep_private.shop_team(shop_id) or doorstep_private.is_admin());

create policy market_sales_read on public.market_sales for select to authenticated
  using (doorstep_private.order_access(order_id));

create policy market_sale_lines_read on public.market_sale_lines for select to authenticated
  using (doorstep_private.order_access(order_id));

create policy market_lot_allocations_read on public.market_lot_allocations for select to authenticated
  using (doorstep_private.is_admin() or exists (
    select 1 from public.market_sale_lines l join public.market_sales s on s.order_id = l.order_id
    where l.order_item_id = market_lot_allocations.order_item_id and doorstep_private.shop_team(s.shop_id)
  ));

create policy market_money_events_read on public.market_money_events for select to authenticated
  using ((purchase_id is not null and doorstep_private.market_purchase_access(purchase_id))
    or (order_id is not null and doorstep_private.order_access(order_id)));

create policy market_journal_entries_read on public.market_journal_entries for select to authenticated
  using (doorstep_private.shop_team(shop_id) or doorstep_private.is_admin());

create policy market_sale_returns_read on public.market_sale_returns for select to authenticated
  using (exists (
    select 1 from public.market_sale_lines l
    where l.order_item_id = market_sale_returns.order_item_id and doorstep_private.order_access(l.order_id)
  ));

create policy market_return_allocations_read on public.market_return_allocations for select to authenticated
  using (doorstep_private.is_admin() or exists (
    select 1 from public.market_sale_lines l join public.market_sales s on s.order_id = l.order_id
    where l.order_item_id = market_return_allocations.order_item_id and doorstep_private.shop_team(s.shop_id)
  ));
