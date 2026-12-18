-- Accounts share one identity across buying, selling and transport.
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default 'Doorstep member' check (char_length(full_name) between 1 and 120),
 phone_whatsapp text, avatar_url text, home_area text,
 is_admin boolean not null default false, is_verified boolean not null default false,
 pass_expires_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.shops (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id),
 name text not null check (char_length(name) between 1 and 120),
 slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 story text not null default '', logo_url text, cover_url text, location text not null,
 is_pinned boolean not null default false, pinned_until timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.categories (
 id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id) on delete cascade,
 name text not null, sort_order integer not null default 0 check (sort_order >= 0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(shop_id,name), unique(id,shop_id)
);
create table if not exists public.shop_staff (
 shop_id uuid not null references public.shops(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(shop_id,user_id)
);
create table if not exists public.products (
 id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id),
 category_id uuid, title text not null check (char_length(title) between 1 and 180),
 description text not null default '', price_mwk bigint not null check (price_mwk > 0),
 stock integer not null default 0 check (stock >= 0), status public.product_status not null default 'draft',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(category_id,shop_id) references public.categories(id,shop_id), unique(id,shop_id)
);
create table if not exists public.product_photos (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
 url text not null, sort_order integer not null check (sort_order between 0 and 7),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(product_id,sort_order)
);
create table if not exists public.product_variants (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
 label text not null, price_mwk bigint not null check (price_mwk > 0), stock integer not null default 0 check (stock >= 0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(product_id,label), unique(id,product_id)
);
-- Promotions use the best currently active percentage discount; discounts do not stack.
create table if not exists public.promotions (
 id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id) on delete cascade,
 product_id uuid, title text not null, discount_pct integer not null check(discount_pct between 1 and 99),
 starts_at timestamptz not null, ends_at timestamptz not null, is_active boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(product_id,shop_id) references public.products(id,shop_id) on delete cascade,
 check(ends_at>starts_at)
);
create table if not exists public.follows (
 user_id uuid not null references public.profiles(id) on delete cascade,
 shop_id uuid not null references public.shops(id) on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(user_id,shop_id)
);
create table if not exists public.saved_items (
 user_id uuid not null references public.profiles(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(user_id,product_id)
);
create table if not exists public.cart_items (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade, variant_id uuid,
 qty integer not null check(qty between 1 and 999),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(variant_id,product_id) references public.product_variants(id,product_id),
 unique nulls not distinct(user_id,product_id,variant_id)
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(), buyer_id uuid not null references public.profiles(id),
 shop_id uuid not null references public.shops(id), subtotal_mwk bigint not null check(subtotal_mwk > 0),
 delivery_fee_mwk bigint not null default 0 check(delivery_fee_mwk >= 0),
 total_mwk bigint generated always as (subtotal_mwk + delivery_fee_mwk) stored,
 status public.order_stage not null default 'ordered',
 payment_method public.payment_method not null, payment_status public.payment_status not null default 'pending',
 address jsonb not null check (jsonb_typeof(address) = 'object'),
 checkout_key uuid not null default gen_random_uuid(), unique(buyer_id,checkout_key),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null,
 variant_id uuid references public.product_variants(id) on delete set null,
 product_title text not null, variant_label text, qty integer not null check(qty > 0),
 unit_price_mwk bigint not null check(unit_price_mwk > 0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.shipments (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.orders(id),
 courier_name text not null, tracking_no text not null, receipt_path text not null,
 receipt_amount_mwk bigint not null check(receipt_amount_mwk >= 0),
 status public.shipment_status not null default 'pending',
 assigned_checker_id uuid references public.profiles(id), checked_at timestamptz, checker_notes text,
 uploaded_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.product_reviews (
 id uuid primary key default gen_random_uuid(), order_item_id uuid not null unique references public.order_items(id),
 product_id uuid not null references public.products(id), buyer_id uuid not null references public.profiles(id),
 rating smallint not null check(rating between 1 and 5), comment text, is_hidden boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.shipment_events (
 id uuid primary key default gen_random_uuid(), shipment_id uuid not null references public.shipments(id),
 actor_id uuid references public.profiles(id), action text not null, old_value jsonb, new_value jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
