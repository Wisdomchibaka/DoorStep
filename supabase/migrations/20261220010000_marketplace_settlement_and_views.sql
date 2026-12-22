-- Convert public storefront views to security_invoker and add PayChangu transaction tracking.
alter view public.shop_storefront set (security_invoker = true);
alter view public.shop_rating_summary set (security_invoker = true);
alter view public.product_storefront set (security_invoker = true);

alter table public.market_shop_terms
  add column if not exists platform_fee_bps integer not null default 0 check (platform_fee_bps between 0 and 2000);

create table if not exists public.market_paychangu_txs (
  tx_ref uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('purchase','sale')),
  purchase_id uuid references public.market_purchases(id),
  order_id uuid references public.market_sales(order_id),
  buyer_id uuid not null references auth.users(id),
  amount_mwk bigint not null check (amount_mwk > 0),
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  checkout_url text,
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'purchase' and purchase_id is not null and order_id is null)
      or (kind = 'sale' and order_id is not null and purchase_id is null))
);
create index if not exists market_paychangu_txs_purchase_idx on public.market_paychangu_txs(purchase_id) where purchase_id is not null;
create index if not exists market_paychangu_txs_order_idx on public.market_paychangu_txs(order_id) where order_id is not null;

alter table public.market_paychangu_txs enable row level security;
revoke all on table public.market_paychangu_txs from public, anon, authenticated;
grant all on table public.market_paychangu_txs to service_role;
grant select on public.market_paychangu_txs to authenticated;

create policy market_paychangu_txs_read on public.market_paychangu_txs for select to authenticated
  using (buyer_id = (select auth.uid())
    or (purchase_id is not null and doorstep_private.market_purchase_access(purchase_id))
    or (order_id is not null and doorstep_private.order_access(order_id)));

create or replace function public.market_record_paychangu_tx(
  p_kind text, p_target uuid, p_tx_ref uuid, p_amount bigint, p_checkout_url text
) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := (select auth.uid()); p public.market_purchases%rowtype; o public.orders%rowtype;
begin
  if u is null then raise exception 'Authentication required'; end if;
  if p_kind = 'purchase' then
    select * into strict p from public.market_purchases where id = p_target;
    if not (doorstep_private.is_service_or_admin() or doorstep_private.shop_team(p.buyer_shop_id)) then
      raise exception 'Not permitted';
    end if;
    if p.payment_state <> 'pending' or p.state = 'cancelled' or p_amount <> p.subtotal_mwk + p.delivery_fee_mwk then
      raise exception 'Purchase is not payable';
    end if;
    insert into public.market_paychangu_txs(tx_ref, kind, purchase_id, buyer_id, amount_mwk, checkout_url)
      values(p_tx_ref, 'purchase', p_target, u, p_amount, p_checkout_url);
  elsif p_kind = 'sale' then
    select * into strict o from public.orders where id = p_target;
    if not (doorstep_private.is_service_or_admin() or o.buyer_id = u) then
      raise exception 'Not permitted';
    end if;
    if o.payment_status = 'paid' or o.status = 'cancelled' or p_amount <> o.total_mwk then
      raise exception 'Order is not payable';
    end if;
    insert into public.market_paychangu_txs(tx_ref, kind, order_id, buyer_id, amount_mwk, checkout_url)
      values(p_tx_ref, 'sale', p_target, u, p_amount, p_checkout_url);
  else
    raise exception 'Invalid PayChangu transaction kind';
  end if;
end $$;
revoke all on function public.market_record_paychangu_tx(text,uuid,uuid,bigint,text) from public, anon;
grant execute on function public.market_record_paychangu_tx(text,uuid,uuid,bigint,text) to authenticated, service_role;
