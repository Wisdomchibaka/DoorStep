-- Transport listings and requests converge on jobs; reviews refer to completed jobs.
create table if not exists public.vehicles (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id),
 vehicle_type public.vehicle_type not null, plate text not null, photo_url text,
 capacity integer not null check(capacity > 0), capacity_note text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(id,vehicle_type), unique(owner_id,plate)
);
create table if not exists public.listings (
 id uuid primary key default gen_random_uuid(), vehicle_id uuid not null,
 vehicle_type public.vehicle_type not null, listing_mode public.listing_mode not null,
 origin_rank text not null, destination text not null, departure_at timestamptz,
 price_mwk bigint not null check(price_mwk > 0), is_negotiable boolean not null default false,
 is_pinned boolean not null default false, pinned_until timestamptz, status public.listing_status not null default 'draft',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(vehicle_id,vehicle_type) references public.vehicles(id,vehicle_type),
 check(listing_mode <> 'scheduled' or departure_at is not null)
);
create table if not exists public.requests (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
 request_type public.request_type not null, origin text not null, destination text not null,
 needed_at timestamptz not null, details text not null default '',
 offer_price_mwk bigint not null check(offer_price_mwk > 0),
 status public.request_status not null default 'open',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.jobs (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.profiles(id),
 driver_id uuid not null references public.profiles(id), vehicle_id uuid not null,
 vehicle_type public.vehicle_type not null, listing_id uuid references public.listings(id),
 request_id uuid references public.requests(id), qty integer not null default 1 check(qty > 0),
 price_mwk bigint not null check(price_mwk > 0), status public.job_status not null default 'accepted',
 completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(vehicle_id,vehicle_type) references public.vehicles(id,vehicle_type),
 check(customer_id <> driver_id), check((listing_id is null) <> (request_id is null)),
 check((status = 'completed') = (completed_at is not null))
);
create unique index if not exists jobs_one_live_request on public.jobs(request_id)
 where request_id is not null and status <> 'cancelled';
create table if not exists public.reviews (
 id uuid primary key default gen_random_uuid(), job_id uuid not null unique references public.jobs(id),
 reviewer_id uuid not null references public.profiles(id), reviewee_id uuid not null references public.profiles(id),
 rating smallint not null check(rating between 1 and 5),
 tags public.review_tag[] not null default '{}', comment text, reply text, replied_at timestamptz,
 is_hidden boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Only trusted payment webhooks may mark these records paid.
create table if not exists public.payments (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
 purpose public.payment_purpose not null, status public.payment_status not null default 'pending',
 amount_mwk bigint not null check(amount_mwk > 0), provider_reference text unique,
 target_profile_id uuid references public.profiles(id), listing_id uuid references public.listings(id),
 shop_id uuid references public.shops(id), order_id uuid references public.orders(id),
 expires_at timestamptz, paid_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(purpose <> 'contact_unlock' or target_profile_id is not null),
 check(purpose <> 'pin_shop' or shop_id is not null),
 check(purpose <> 'pin_listing' or listing_id is not null),
 check(purpose <> 'order' or order_id is not null)
);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 title text not null, body text not null, data jsonb not null default '{}', read_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.app_settings (
 id boolean primary key default true check(id), is_free_launch_mode boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.app_settings(id) values (true) on conflict do nothing;
