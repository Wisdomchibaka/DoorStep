-- Private helpers run with a fixed empty search path and fully qualified references.
create or replace function doorstep_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_admin)
$$;
create or replace function doorstep_private.owns_shop(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.shops where id=s and owner_id=(select auth.uid()))
$$;
create or replace function doorstep_private.shop_team(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select doorstep_private.owns_shop(s) or exists(
   select 1 from public.shop_staff where shop_id=s and user_id=(select auth.uid()))
$$;
create or replace function doorstep_private.owns_product(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.products where id=p and doorstep_private.owns_shop(shop_id))
$$;
create or replace function doorstep_private.owns_vehicle(v uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.vehicles where id=v and owner_id=(select auth.uid()))
$$;
create or replace function doorstep_private.order_access(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.orders x where x.id=o and
 (x.buyer_id=(select auth.uid()) or doorstep_private.shop_team(x.shop_id)
 or doorstep_private.is_admin() or exists(select 1 from public.shipments s
 where s.order_id=x.id and s.assigned_checker_id=(select auth.uid()))))
$$;
create or replace function doorstep_private.shipment_access(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.shipments x where x.id=s and doorstep_private.order_access(x.order_id))
$$;
create or replace function doorstep_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at=now(); return new; end $$;
create or replace function doorstep_private.profile_on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.profiles(id,full_name,phone_whatsapp)
 values(new.id,coalesce(nullif(left(new.raw_user_meta_data->>'full_name',120),''),'Doorstep member'),new.phone)
 on conflict(id) do nothing;
 return new;
end $$;
drop trigger if exists doorstep_profile_created on auth.users;
create trigger doorstep_profile_created after insert on auth.users
 for each row execute function doorstep_private.profile_on_signup();
insert into public.profiles(id,full_name,phone_whatsapp)
select id,coalesce(nullif(left(raw_user_meta_data->>'full_name',120),''),'Doorstep member'),phone
from auth.users on conflict(id) do nothing;
create or replace function doorstep_private.sync_auth_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin update public.profiles set phone_whatsapp=new.phone where id=new.id; return new; end $$;
drop trigger if exists doorstep_phone_sync on auth.users;
create trigger doorstep_phone_sync after update of phone on auth.users
 for each row when (old.phone is distinct from new.phone) execute function doorstep_private.sync_auth_phone();

-- A single trigger maintains timestamps consistently across all application tables.
do $$ declare t text; begin
 foreach t in array array['profiles','shops','shop_staff','categories','products','product_photos',
 'product_variants','promotions','product_reviews','follows','saved_items','cart_items','orders','order_items','shipments',
 'shipment_events','vehicles','listings','requests','jobs','reviews','payments','notifications','app_settings']
 loop
  execute format('drop trigger if exists touch_updated_at on public.%I',t);
  execute format('create trigger touch_updated_at before update on public.%I for each row execute function doorstep_private.touch_updated_at()',t);
 end loop;
end $$;
create or replace function doorstep_private.audit_shipment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 insert into public.shipment_events(shipment_id,actor_id,action,old_value,new_value)
 values(new.id,auth.uid(),case when tg_op='INSERT' then 'uploaded' else 'updated' end,
 case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
 return new;
end $$;
drop trigger if exists audit_shipment on public.shipments;
create trigger audit_shipment after insert or update on public.shipments
 for each row execute function doorstep_private.audit_shipment();

create or replace function doorstep_private.discounted_price(p_product uuid,p_base bigint)
returns bigint language sql stable security definer set search_path = '' as $$
 select greatest(1,round(p_base*(100-coalesce(max(x.discount_pct),0))/100.0)::bigint)
 from public.promotions x join public.products p on p.shop_id=x.shop_id
 where p.id=p_product and (x.product_id is null or x.product_id=p.id)
 and x.is_active and x.starts_at<=now() and x.ends_at>now()
$$;
-- One shop per checkout. Locks are acquired in product/variant order to avoid overselling.
create or replace function public.place_order(p_shop uuid,p_address jsonb,p_method public.payment_method,p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); r record; p public.products%rowtype; cart_ids uuid[]; prices jsonb:='{}';
 v public.product_variants%rowtype; total bigint:=0; price bigint; label text; oid uuid;
begin
 if u is null then raise exception 'Authentication required'; end if;
 if p_key is null or p_address is null or jsonb_typeof(p_address)<>'object'
 or coalesce(length(trim(p_address->>'address')),0)<3 or p_method is null then
  raise exception 'Checkout key, address and payment method required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||':'||p_key::text,0));
 select id into oid from public.orders where buyer_id=u and checkout_key=p_key;
 if found then return oid; end if;
 if not exists(select 1 from public.cart_items c join public.products x on x.id=c.product_id
 where c.user_id=u and x.shop_id=p_shop) then raise exception 'Cart is empty for this shop'; end if;
 -- Freeze cart rows for this checkout. Concurrent cart edits wait for these locks.
 perform 1 from public.cart_items where user_id=u order by id for update;
 select array_agg(c.id) into cart_ids from public.cart_items c join public.products x on x.id=c.product_id
 where c.user_id=u and x.shop_id=p_shop;
 for r in select c.* from public.cart_items c join public.products x on x.id=c.product_id
 where c.id=any(cart_ids) order by c.product_id,c.variant_id nulls first loop
  select * into strict p from public.products where id=r.product_id for update;
  if p.status<>'active' then raise exception 'Product unavailable'; end if;
  if r.variant_id is null then
   if exists(select 1 from public.product_variants where product_id=p.id) then raise exception 'Select a variant'; end if;
   if p.stock<r.qty then raise exception 'Insufficient stock'; end if;
   price:=p.price_mwk;
  else
   select * into strict v from public.product_variants where id=r.variant_id and product_id=p.id for update;
   if v.stock<r.qty then raise exception 'Insufficient variant stock'; end if;
   price:=v.price_mwk;
  end if;
  price:=doorstep_private.discounted_price(p.id,price);
  prices:=jsonb_set(prices,array[r.id::text],to_jsonb(price));
  total:=total+price*r.qty;
 end loop;
 if total<=0 then raise exception 'Cart changed during checkout'; end if;
 insert into public.orders(buyer_id,shop_id,subtotal_mwk,payment_method,address,checkout_key)
 values(u,p_shop,total,p_method,p_address,p_key) returning id into oid;
 for r in select c.* from public.cart_items c join public.products x on x.id=c.product_id
 where c.id=any(cart_ids) order by c.product_id,c.variant_id nulls first loop
  select * into strict p from public.products where id=r.product_id;
  price:=(prices->>r.id::text)::bigint;
  if r.variant_id is null then
   label:=null;
   update public.products set stock=stock-r.qty where id=p.id;
  else
   select product_variants.label into strict label from public.product_variants where id=r.variant_id;
   update public.product_variants set stock=stock-r.qty where id=r.variant_id;
  end if;
  insert into public.order_items(order_id,product_id,variant_id,product_title,variant_label,qty,unit_price_mwk)
  values(oid,p.id,r.variant_id,p.title,label,r.qty,price);
  delete from public.cart_items where id=r.id;
 end loop;
 insert into public.notifications(user_id,title,body,data)
 select owner_id,'New order','A new order was placed.',jsonb_build_object('order_id',oid)
 from public.shops where id=p_shop;
 return oid;
end $$;

create or replace function public.submit_product_review(p_item uuid,p_rating smallint,p_comment text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.order_items%rowtype; o public.orders%rowtype; rid uuid; u uuid:=(select auth.uid());
begin
 select * into strict i from public.order_items where id=p_item;
 select * into strict o from public.orders where id=i.order_id;
 if u is null or o.buyer_id<>u or o.status<>'received' or i.product_id is null then
  raise exception 'Only the buyer of a received item may review'; end if;
 insert into public.product_reviews(order_item_id,product_id,buyer_id,rating,comment)
 values(i.id,i.product_id,u,p_rating,p_comment) returning id into rid;
 return rid;
end $$;
create or replace function public.moderate_product_review(p_review uuid,p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not doorstep_private.is_admin() then raise exception 'Admin required'; end if;
 update public.product_reviews set is_hidden=p_hidden where id=p_review;
end $$;

-- Stage changes are explicit; clients cannot write order totals or status directly.
create or replace function public.advance_order(p_order uuid,p_stage public.order_stage) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; u uuid:=(select auth.uid());
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict o from public.orders where id=p_order for update;
 if not ((o.status='ordered' and p_stage='packed' and doorstep_private.shop_team(o.shop_id))
 or (o.status='with_courier' and p_stage='arrived' and doorstep_private.shop_team(o.shop_id))
 or (o.status='arrived' and p_stage='received' and o.buyer_id=u)) then
  raise exception 'Order transition not permitted'; end if;
 update public.orders set status=p_stage where id=p_order;
end $$;
create or replace function public.submit_shipment(p_order uuid,p_courier text,p_tracking text,p_path text,p_amount bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.orders%rowtype; sid uuid; u uuid:=(select auth.uid());
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict o from public.orders where id=p_order for update;
 if not doorstep_private.shop_team(o.shop_id) or o.status<>'packed' then raise exception 'Not allowed'; end if;
 if nullif(trim(p_courier),'') is null or nullif(trim(p_tracking),'') is null
 or p_amount is null or p_amount<0 or split_part(p_path,'/',1)<>u::text
 or p_path is null or position('/' in p_path)=0
 or not exists(select 1 from storage.objects where bucket_id='receipts' and name=p_path)
 then raise exception 'Invalid or missing receipt'; end if;
 insert into public.shipments(order_id,courier_name,tracking_no,receipt_path,receipt_amount_mwk,uploaded_by)
 values(p_order,p_courier,p_tracking,p_path,p_amount,u)
 on conflict(order_id) do update set courier_name=excluded.courier_name,tracking_no=excluded.tracking_no,
 receipt_path=excluded.receipt_path,receipt_amount_mwk=excluded.receipt_amount_mwk,
 uploaded_by=u,status='pending',checked_at=null,checker_notes=null
 where public.shipments.status<>'approved' returning id into sid;
 if sid is null then raise exception 'Approved receipt cannot be replaced'; end if;
 return sid;
end $$;
create or replace function public.assign_checker(p_shipment uuid,p_checker uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.shipments%rowtype; o public.orders%rowtype; u uuid:=(select auth.uid());
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict s from public.shipments where id=p_shipment for update;
 select * into strict o from public.orders where id=s.order_id;
 if not (u=o.buyer_id or doorstep_private.shop_team(o.shop_id) or doorstep_private.is_admin()) then
  raise exception 'Not permitted'; end if;
 if s.status='approved' or p_checker is null or (p_checker=u and not doorstep_private.is_admin())
 or not exists(select 1 from public.profiles p
 where p.id=p_checker and (p.is_admin or p.id=o.buyer_id
 or exists(select 1 from public.shops sh where sh.id=o.shop_id and sh.owner_id=p.id)
 or exists(select 1 from public.shop_staff st where st.shop_id=o.shop_id and st.user_id=p.id))) then
  raise exception 'Checker must be an admin or order party'; end if;
 update public.shipments set assigned_checker_id=p_checker where id=p_shipment;
end $$;
create or replace function public.review_shipment(p_shipment uuid,p_approve boolean,p_amount bigint,p_notes text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.shipments%rowtype; o public.orders%rowtype; u uuid:=(select auth.uid());
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict s from public.shipments where id=p_shipment;
 select * into strict o from public.orders where id=s.order_id for update;
 select * into strict s from public.shipments where id=p_shipment for update;
 if not (coalesce(s.assigned_checker_id=u,false) or doorstep_private.is_admin()) or s.status<>'pending'
 or o.status<>'packed' then raise exception 'Not permitted or already reviewed'; end if;
 if p_approve is null or p_amount is null or p_amount<0 then raise exception 'Invalid review'; end if;
 update public.shipments set receipt_amount_mwk=p_amount,checker_notes=p_notes,
 status=case when p_approve then 'approved'::public.shipment_status else 'rejected'::public.shipment_status end,
 checked_at=now() where id=s.id;
 if p_approve then
  update public.orders set delivery_fee_mwk=p_amount,status='with_courier',
  payment_status=case when payment_status='paid' and p_amount>0 then 'pending'::public.payment_status
   else payment_status end where id=o.id;
  insert into public.notifications(user_id,title,body,data)
  values(o.buyer_id,'Delivery fee approved','Your parcel is with the courier.',
  jsonb_build_object('order_id',o.id,'delivery_fee_mwk',p_amount));
 end if;
end $$;

-- Booking locks the listing or request before reserving capacity or accepting an offer.
create or replace function public.book_listing(p_listing uuid,p_qty integer default 1) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); l public.listings%rowtype; v public.vehicles%rowtype; used integer; jid uuid;
begin
 if u is null or p_qty is null or p_qty<1 then raise exception 'Invalid booking'; end if;
 select * into strict l from public.listings where id=p_listing for update;
 select * into strict v from public.vehicles where id=l.vehicle_id for share;
 if v.owner_id=u or l.status<>'active' or (l.listing_mode='scheduled' and l.departure_at<=now()) then
  raise exception 'Listing unavailable'; end if;
 select coalesce(sum(qty),0) into used from public.jobs
 where listing_id=l.id and (status in ('accepted','in_progress')
 or (l.listing_mode='scheduled' and status='completed'));
 if used+p_qty>v.capacity then raise exception 'Insufficient capacity'; end if;
 insert into public.jobs(customer_id,driver_id,vehicle_id,vehicle_type,listing_id,qty,price_mwk)
 values(u,v.owner_id,v.id,v.vehicle_type,l.id,p_qty,l.price_mwk*p_qty) returning id into jid;
 insert into public.notifications(user_id,title,body,data) values(v.owner_id,'New booking',
 'A customer booked your listing.',jsonb_build_object('job_id',jid));
 return jid;
end $$;
create or replace function public.accept_request(p_request uuid,p_vehicle uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); r public.requests%rowtype; v public.vehicles%rowtype; jid uuid;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into strict r from public.requests where id=p_request for update;
 select * into strict v from public.vehicles where id=p_vehicle and owner_id=u;
 if r.user_id=u or r.status<>'open' or r.needed_at<=now() then raise exception 'Request unavailable'; end if;
 if (r.request_type='kabaza_ride' and v.vehicle_type<>'kabaza')
 or (r.request_type='intercity_lift' and v.vehicle_type not in ('car','minibus'))
 or (r.request_type='cargo_1t' and v.vehicle_type not in ('truck_1t','truck_2t','truck_3t'))
 or (r.request_type='cargo_2t' and v.vehicle_type not in ('truck_2t','truck_3t'))
 or (r.request_type='cargo_3t' and v.vehicle_type<>'truck_3t') then
  raise exception 'Vehicle does not match request'; end if;
 insert into public.jobs(customer_id,driver_id,vehicle_id,vehicle_type,request_id,price_mwk)
 values(r.user_id,u,v.id,v.vehicle_type,r.id,r.offer_price_mwk) returning id into jid;
 update public.requests set status='accepted' where id=r.id;
 insert into public.notifications(user_id,title,body,data) values(r.user_id,'Request accepted',
 'A driver accepted your request.',jsonb_build_object('job_id',jid));
 return jid;
end $$;
create or replace function public.start_job(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
 update public.jobs set status='in_progress' where id=p_job and driver_id=(select auth.uid()) and status='accepted';
 if not found then raise exception 'Not permitted'; end if;
end $$;
create or replace function public.complete_job(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d uuid;
begin
 update public.jobs set status='completed',completed_at=now()
 where id=p_job and customer_id=(select auth.uid()) and status in ('accepted','in_progress')
 returning driver_id into d;
 if not found then raise exception 'Only the customer can confirm an active job'; end if;
 insert into public.notifications(user_id,title,body,data)
 values(d,'Job completed','The customer confirmed completion.',jsonb_build_object('job_id',p_job));
end $$;
create or replace function public.submit_review(p_job uuid,p_rating smallint,p_tags public.review_tag[],p_comment text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare j public.jobs%rowtype; rid uuid;
begin
 select * into strict j from public.jobs where id=p_job;
 if auth.uid() is null or j.customer_id<>auth.uid() or j.status<>'completed' then
  raise exception 'Only the customer of a completed job may review'; end if;
 insert into public.reviews(job_id,reviewer_id,reviewee_id,rating,tags,comment)
 values(j.id,j.customer_id,j.driver_id,p_rating,coalesce(p_tags,'{}'),p_comment) returning id into rid;
 return rid;
end $$;
create or replace function public.reply_review(p_review uuid,p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if nullif(trim(p_reply),'') is null then raise exception 'Reply required'; end if;
 update public.reviews set reply=p_reply,replied_at=now() where id=p_review
 and reviewee_id=(select auth.uid()) and replied_at is null;
 if not found then raise exception 'Reply not permitted'; end if;
end $$;
create or replace function public.set_profile_verified(p_user uuid,p_verified boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not doorstep_private.is_admin() then raise exception 'Admin required'; end if;
 update public.profiles set is_verified=p_verified where id=p_user;
end $$;
create or replace function public.set_launch_mode(p_free boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not doorstep_private.is_admin() then raise exception 'Admin required'; end if;
 update public.app_settings set is_free_launch_mode=p_free where id=true;
end $$;
create or replace function public.moderate_review(p_review uuid,p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if not doorstep_private.is_admin() then raise exception 'Admin required'; end if;
 update public.reviews set is_hidden=p_hidden where id=p_review;
end $$;
-- Contact details are returned only to authenticated users with a valid entitlement.
create or replace function public.contact_for(p_profile uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare u uuid:=(select auth.uid()); allowed boolean;
begin
 if u is null then return null; end if;
 select u=p_profile or doorstep_private.is_admin()
 or coalesce((select is_free_launch_mode from public.app_settings where id=true),false)
 or exists(select 1 from public.profiles where id=u and pass_expires_at>now())
 or exists(select 1 from public.payments where user_id=u and target_profile_id=p_profile
 and purpose='contact_unlock' and status='paid' and (expires_at is null or expires_at>now()))
 into allowed;
 if allowed then return (select phone_whatsapp from public.profiles where id=p_profile); end if;
 return null;
end $$;

-- Called only by a trusted server after verifying the provider's signed webhook.
-- A repeated callback with the same reference has no additional effect.
create or replace function public.fulfill_payment(p_payment uuid,p_reference text,p_amount bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.payments%rowtype; o public.orders%rowtype; paid_total bigint;
begin
 if nullif(trim(p_reference),'') is null then raise exception 'Provider reference required'; end if;
 select * into strict p from public.payments where id=p_payment for update;
 if p_amount is null or p_amount<>p.amount_mwk or
 (p.provider_reference is not null and p.provider_reference<>p_reference) then
  raise exception 'Payment verification mismatch'; end if;
 if p.status='paid' then return; end if;
 if p.status<>'pending' then raise exception 'Payment is not pending'; end if;
 if p.purpose='order' then
  select * into strict o from public.orders where id=p.order_id for update;
  if o.buyer_id<>p.user_id then raise exception 'Payment owner mismatch'; end if;
  select coalesce(sum(amount_mwk),0) into paid_total from public.payments
   where order_id=o.id and purpose='order' and status='paid';
  if paid_total+p.amount_mwk>o.total_mwk then raise exception 'Payment exceeds order balance'; end if;
 end if;
 if p.purpose in ('pin_shop','pin_listing') and (p.expires_at is null or p.expires_at<=now()) then
  raise exception 'Pin expiry required'; end if;
 update public.payments set status='paid',provider_reference=p_reference,paid_at=now() where id=p.id;
 if p.purpose='weekly_pass' then
  update public.profiles set pass_expires_at=greatest(coalesce(pass_expires_at,now()),now())+interval '7 days'
   where id=p.user_id;
 elsif p.purpose='pin_shop' then
  update public.shops set is_pinned=true,pinned_until=greatest(coalesce(pinned_until,now()),p.expires_at)
   where id=p.shop_id and owner_id=p.user_id;
  if not found then raise exception 'Shop owner mismatch'; end if;
 elsif p.purpose='pin_listing' then
  update public.listings l set is_pinned=true,pinned_until=greatest(coalesce(l.pinned_until,now()),p.expires_at)
   from public.vehicles v where l.id=p.listing_id and v.id=l.vehicle_id and v.owner_id=p.user_id;
  if not found then raise exception 'Listing owner mismatch'; end if;
 elsif p.purpose='order' then
  update public.orders set payment_status=case when paid_total+p.amount_mwk=total_mwk
   then 'paid'::public.payment_status else 'pending'::public.payment_status end where id=p.order_id;
 end if;
 insert into public.notifications(user_id,title,body,data) values
 (p.user_id,'Payment confirmed','Your payment was confirmed.',jsonb_build_object('payment_id',p.id));
end $$;
revoke all on function public.fulfill_payment(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.fulfill_payment(uuid,text,bigint) to service_role;

-- Functions are opt-in. Anonymous callers cannot invoke privileged workflows.
revoke all on all functions in schema doorstep_private from public, anon, authenticated;
grant execute on function doorstep_private.is_admin(), doorstep_private.owns_shop(uuid),
 doorstep_private.shop_team(uuid), doorstep_private.owns_product(uuid), doorstep_private.owns_vehicle(uuid),
 doorstep_private.order_access(uuid), doorstep_private.shipment_access(uuid) to authenticated, service_role;
revoke all on function public.place_order(uuid,jsonb,public.payment_method,uuid),
 public.advance_order(uuid,public.order_stage), public.submit_shipment(uuid,text,text,text,bigint),
 public.assign_checker(uuid,uuid), public.review_shipment(uuid,boolean,bigint,text),
 public.book_listing(uuid,integer), public.accept_request(uuid,uuid), public.start_job(uuid),
 public.complete_job(uuid), public.submit_review(uuid,smallint,public.review_tag[],text),
 public.reply_review(uuid,text), public.set_profile_verified(uuid,boolean), public.set_launch_mode(boolean),
 public.moderate_review(uuid,boolean), public.contact_for(uuid) from public, anon;
revoke all on function public.submit_product_review(uuid,smallint,text),
 public.moderate_product_review(uuid,boolean) from public,anon;
grant execute on function public.submit_product_review(uuid,smallint,text),
 public.moderate_product_review(uuid,boolean) to authenticated,service_role;
grant execute on function public.place_order(uuid,jsonb,public.payment_method,uuid),
 public.advance_order(uuid,public.order_stage), public.submit_shipment(uuid,text,text,text,bigint),
 public.assign_checker(uuid,uuid), public.review_shipment(uuid,boolean,bigint,text),
 public.book_listing(uuid,integer), public.accept_request(uuid,uuid), public.start_job(uuid),
 public.complete_job(uuid), public.submit_review(uuid,smallint,public.review_tag[],text),
 public.reply_review(uuid,text), public.set_profile_verified(uuid,boolean), public.set_launch_mode(boolean),
 public.moderate_review(uuid,boolean), public.contact_for(uuid) to authenticated, service_role;
