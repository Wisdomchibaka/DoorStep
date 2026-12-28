-- Doorstep Marketplace Foundation Schema (Clean Rebuild)
-- Covers: profiles, campuses, pickup_points, shops, categories, products, product_images,
-- stock_reservations, carts, cart_items, fee_settings, orders, order_shops, order_items,
-- payments, payouts, ledger_entries, deliveries, disputes, reviews, messages, notifications, audit_log.

-- 1. Clean reset of public schema objects
DROP VIEW IF EXISTS
  public.category_storefront,
  public.product_catalog_prices,
  public.product_options,
  public.product_rating_summary,
  public.product_reviews_public,
  public.product_storefront,
  public.shop_owner_details,
  public.shop_owner_product_management,
  public.shop_owner_variant_management,
  public.shop_review_summary,
  public.shop_reviews_public,
  public.shop_storefront,
  public.public_shops,
  public.public_products,
  public.public_categories,
  public.public_reviews
CASCADE;

DROP FUNCTION IF EXISTS
  public.delete_shop_draft_product,
  public.get_my_shop_details,
  public.place_order,
  public.publish_shop,
  public.set_shop_product_status,
  public.set_shop_product_stock,
  public.set_shop_status,
  public.update_shop_order_stage,
  public.handle_new_user,
  public.touch_updated_at,
  public.is_admin,
  public.is_approved_courier
CASCADE;

DROP TABLE IF EXISTS
  public.audit_log,
  public.notifications,
  public.messages,
  public.reviews,
  public.product_reviews,
  public.shop_reviews,
  public.disputes,
  public.deliveries,
  public.ledger_entries,
  public.payouts,
  public.payments,
  public.order_items,
  public.order_shops,
  public.orders,
  public.fee_settings,
  public.cart_items,
  public.carts,
  public.stock_reservations,
  public.product_variants,
  public.product_photos,
  public.product_images,
  public.products,
  public.categories,
  public.follows,
  public.saved_items,
  public.shops,
  public.pickup_points,
  public.campuses,
  public.profiles
CASCADE;

DROP TYPE IF EXISTS
  public.order_stage,
  public.payment_method,
  public.payment_status,
  public.product_status,
  public.courier_approval_status,
  public.shop_status,
  public.approval_status,
  public.order_status,
  public.ledger_entry_type,
  public.ledger_direction,
  public.delivery_status,
  public.dispute_status,
  public.payout_status
CASCADE;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Custom Types
CREATE TYPE public.courier_approval_status AS ENUM ('none', 'pending', 'approved', 'rejected');
CREATE TYPE public.shop_status AS ENUM ('draft', 'active', 'paused');
CREATE TYPE public.approval_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.product_status AS ENUM ('draft', 'active', 'hidden');
CREATE TYPE public.order_status AS ENUM (
  'pending_payment',
  'paid',
  'accepted',
  'ready',
  'picked_up',
  'delivered',
  'completed',
  'cancelled',
  'disputed',
  'refunded'
);
CREATE TYPE public.payment_status AS ENUM ('pending', 'paid', 'failed', 'refund_flagged', 'refunded');
CREATE TYPE public.payout_status AS ENUM ('pending', 'processing', 'paid', 'failed');
CREATE TYPE public.ledger_entry_type AS ENUM (
  'collection',
  'hold',
  'commission',
  'transaction_fee',
  'delivery_fee',
  'release',
  'refund',
  'payout'
);
CREATE TYPE public.ledger_direction AS ENUM ('credit', 'debit');
CREATE TYPE public.delivery_status AS ENUM ('assigned', 'picked_up', 'delivered');
CREATE TYPE public.dispute_status AS ENUM (
  'open',
  'resolved_release',
  'resolved_full_refund',
  'resolved_part_refund'
);

-- 3. Utility Trigger Function
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 4. Campuses & Pickup Points
CREATE TABLE public.campuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  short_name text NOT NULL,
  slug text NOT NULL UNIQUE,
  city text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pickup_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES public.campuses(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campus_id, name)
);

CREATE INDEX pickup_points_campus_idx ON public.pickup_points(campus_id) WHERE is_active = true;

-- 5. Profiles (one account can be buyer + seller + courier + admin)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT 'Doorstep Member',
  avatar_url text,
  phone text,
  default_campus_id uuid REFERENCES public.campuses(id) ON DELETE SET NULL,
  is_admin boolean NOT NULL DEFAULT false,
  courier_status public.courier_approval_status NOT NULL DEFAULT 'none',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Helper functions for RLS (read profiles safely)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND is_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_courier()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND courier_status = 'approved'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE ALL ON FUNCTION public.is_approved_courier() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_courier() TO authenticated;

-- Sync new auth users into profiles automatically
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
      split_part(COALESCE(NEW.email, ''), '@', 1),
      'Doorstep Member'
    ),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Shops (payout_number & approval_status protected; seller phone/email never public)
CREATE TABLE public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campus_id uuid REFERENCES public.campuses(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  tagline text NOT NULL DEFAULT '',
  story text NOT NULL DEFAULT '',
  logo_url text,
  cover_url text,
  payout_provider text NOT NULL DEFAULT '',
  payout_number text NOT NULL DEFAULT '',
  payout_account_name text NOT NULL DEFAULT '',
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  status public.shop_status NOT NULL DEFAULT 'draft',
  approval_status public.approval_status NOT NULL DEFAULT 'pending',
  rejection_reason text NOT NULL DEFAULT '',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX shops_owner_idx ON public.shops(owner_id);
CREATE INDEX shops_campus_active_idx ON public.shops(campus_id, created_at DESC)
  WHERE status = 'active' AND approval_status = 'approved';

CREATE TRIGGER shops_touch_updated_at
  BEFORE UPDATE ON public.shops
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 7. Categories (owned by shop; removing never deletes products)
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  slug text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX categories_shop_name_unique ON public.categories(shop_id, lower(trim(name)));
CREATE INDEX categories_shop_sort_idx ON public.categories(shop_id, sort_order, created_at);

CREATE TRIGGER categories_touch_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 8. Products & Product Images (up to 5 photos, soft delete via deleted_at)
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text NOT NULL DEFAULT '',
  price_mwk bigint NOT NULL CHECK (price_mwk >= 1),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  reserved_stock integer NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
  unit text NOT NULL DEFAULT 'item',
  status public.product_status NOT NULL DEFAULT 'active',
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reserved_stock <= stock)
);

CREATE INDEX products_shop_active_idx ON public.products(shop_id, created_at DESC)
  WHERE deleted_at IS NULL AND status = 'active';
CREATE INDEX products_category_idx ON public.products(category_id) WHERE deleted_at IS NULL;
CREATE INDEX products_active_created_idx ON public.products(created_at DESC)
  WHERE deleted_at IS NULL AND status = 'active';

CREATE TRIGGER products_touch_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 4),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX product_images_product_sort_idx ON public.product_images(product_id, sort_order);

-- 9. Carts & Cart Items
CREATE TABLE public.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER carts_touch_updated_at
  BEFORE UPDATE ON public.carts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty integer NOT NULL CHECK (qty BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, product_id)
);

CREATE INDEX cart_items_user_idx ON public.cart_items(user_id);

CREATE TRIGGER cart_items_touch_updated_at
  BEFORE UPDATE ON public.cart_items
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 10. Fee Settings (singleton, admin-only edit)
CREATE TABLE public.fee_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  transaction_fee_mwk bigint NOT NULL DEFAULT 500 CHECK (transaction_fee_mwk >= 0),
  commission_bps integer NOT NULL DEFAULT 500 CHECK (commission_bps BETWEEN 0 AND 5000),
  delivery_fee_mwk bigint NOT NULL DEFAULT 0 CHECK (delivery_fee_mwk >= 0),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Orders, Order Shops, Order Items & Stock Reservations
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  campus_id uuid NOT NULL REFERENCES public.campuses(id) ON DELETE RESTRICT,
  pickup_point_id uuid REFERENCES public.pickup_points(id) ON DELETE SET NULL,
  buyer_name text NOT NULL,
  buyer_phone text NOT NULL,
  delivery_note text NOT NULL DEFAULT '',
  items_subtotal_mwk bigint NOT NULL CHECK (items_subtotal_mwk >= 0),
  transaction_fee_mwk bigint NOT NULL CHECK (transaction_fee_mwk >= 0),
  delivery_fee_mwk bigint NOT NULL CHECK (delivery_fee_mwk >= 0),
  total_mwk bigint NOT NULL CHECK (total_mwk >= 0),
  fee_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.order_status NOT NULL DEFAULT 'pending_payment',
  checkout_key uuid NOT NULL UNIQUE,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX orders_buyer_created_idx ON public.orders(buyer_id, created_at DESC);
CREATE INDEX orders_status_idx ON public.orders(status, created_at DESC);

CREATE TRIGGER orders_touch_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount_mwk bigint NOT NULL CHECK (amount_mwk > 0),
  idempotency_key uuid NOT NULL UNIQUE,
  payout_provider_snapshot text NOT NULL,
  payout_number_snapshot text NOT NULL,
  status public.payout_status NOT NULL DEFAULT 'pending',
  provider_ref text,
  raw_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payouts_shop_created_idx ON public.payouts(shop_id, created_at DESC);

CREATE TRIGGER payouts_touch_updated_at
  BEFORE UPDATE ON public.payouts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.order_shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  status public.order_status NOT NULL DEFAULT 'pending_payment',
  items_subtotal_mwk bigint NOT NULL CHECK (items_subtotal_mwk >= 0),
  commission_mwk bigint NOT NULL CHECK (commission_mwk >= 0),
  shop_net_mwk bigint NOT NULL CHECK (shop_net_mwk >= 0),
  accepted_at timestamptz,
  accept_deadline_at timestamptz,
  ready_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  auto_release_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  payout_id uuid REFERENCES public.payouts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, shop_id)
);

CREATE INDEX order_shops_shop_status_idx ON public.order_shops(shop_id, status, created_at DESC);
CREATE INDEX order_shops_order_idx ON public.order_shops(order_id);

CREATE TRIGGER order_shops_touch_updated_at
  BEFORE UPDATE ON public.order_shops
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_shop_id uuid NOT NULL REFERENCES public.order_shops(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_title_snapshot text NOT NULL,
  product_image_snapshot text,
  qty integer NOT NULL CHECK (qty >= 1),
  unit_price_mwk bigint NOT NULL CHECK (unit_price_mwk >= 1),
  line_total_mwk bigint NOT NULL CHECK (line_total_mwk >= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX order_items_order_shop_idx ON public.order_items(order_shop_id);
CREATE INDEX order_items_order_idx ON public.order_items(order_id);

CREATE TABLE public.stock_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  qty integer NOT NULL CHECK (qty >= 1),
  expires_at timestamptz NOT NULL,
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id)
);

CREATE INDEX stock_reservations_active_idx ON public.stock_reservations(expires_at)
  WHERE released_at IS NULL;

-- 12. Payments & Append-Only Escrow Ledger
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  tx_ref text NOT NULL UNIQUE,
  provider text NOT NULL DEFAULT 'paychangu',
  amount_mwk bigint NOT NULL CHECK (amount_mwk > 0),
  currency text NOT NULL DEFAULT 'MWK',
  status public.payment_status NOT NULL DEFAULT 'pending',
  provider_ref text,
  webhook_verified boolean NOT NULL DEFAULT false,
  raw_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payments_order_idx ON public.payments(order_id);

CREATE TRIGGER payments_touch_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id) ON DELETE RESTRICT,
  order_shop_id uuid REFERENCES public.order_shops(id) ON DELETE RESTRICT,
  payment_id uuid REFERENCES public.payments(id) ON DELETE RESTRICT,
  payout_id uuid REFERENCES public.payouts(id) ON DELETE RESTRICT,
  entry_type public.ledger_entry_type NOT NULL,
  direction public.ledger_direction NOT NULL,
  amount_mwk bigint NOT NULL CHECK (amount_mwk >= 0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ledger_entries_order_shop_idx ON public.ledger_entries(order_shop_id, created_at);
CREATE INDEX ledger_entries_order_idx ON public.ledger_entries(order_id, created_at);

-- 13. Deliveries, Disputes, Reviews, Messages, Notifications, Audit Log
CREATE TABLE public.deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_shop_id uuid NOT NULL UNIQUE REFERENCES public.order_shops(id) ON DELETE CASCADE,
  courier_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  pickup_point_id uuid REFERENCES public.pickup_points(id) ON DELETE SET NULL,
  dropoff_note text NOT NULL DEFAULT '',
  delivery_code text NOT NULL CHECK (delivery_code ~ '^\d{6}$'),
  status public.delivery_status NOT NULL DEFAULT 'assigned',
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX deliveries_courier_idx ON public.deliveries(courier_id, status);

CREATE TRIGGER deliveries_touch_updated_at
  BEFORE UPDATE ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_shop_id uuid NOT NULL UNIQUE REFERENCES public.order_shops(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status public.dispute_status NOT NULL DEFAULT 'open',
  refund_amount_mwk bigint NOT NULL DEFAULT 0 CHECK (refund_amount_mwk >= 0),
  resolution_note text NOT NULL DEFAULT '',
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER disputes_touch_updated_at
  BEFORE UPDATE ON public.disputes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_shop_id uuid NOT NULL REFERENCES public.order_shops(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_shop_id, product_id, buyer_id)
);

CREATE INDEX reviews_product_idx ON public.reviews(product_id, created_at DESC) WHERE is_hidden = false;
CREATE INDEX reviews_shop_idx ON public.reviews(shop_id, created_at DESC) WHERE is_hidden = false;

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_shop_id uuid NOT NULL REFERENCES public.order_shops(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX messages_order_shop_created_idx ON public.messages(order_shop_id, created_at);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_unread_idx ON public.notifications(user_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_created_idx ON public.audit_log(created_at DESC);

-- 14. Seed singleton fee_settings, initial campuses & pickup points, and backfill existing auth users
INSERT INTO public.fee_settings (id, transaction_fee_mwk, commission_bps, delivery_fee_mwk)
VALUES (1, 500, 500, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.campuses (name, short_name, slug, city, sort_order) VALUES
  ('University of Malawi (UNIMA)', 'UNIMA', 'unima', 'Zomba', 1),
  ('Malawi University of Business and Applied Sciences (MUBAS)', 'MUBAS', 'mubas', 'Blantyre', 2),
  ('Lilongwe University of Agriculture and Natural Resources (LUANAR)', 'LUANAR', 'luanar', 'Lilongwe', 3),
  ('Malawi University of Science and Technology (MUST)', 'MUST', 'must', 'Thyolo', 4),
  ('Mzuzu University (MZUNI)', 'MZUNI', 'mzuni', 'Mzuzu', 5),
  ('Kamuzu University of Health Sciences (KUHeS)', 'KUHeS', 'kuhes', 'Blantyre', 6)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.pickup_points (campus_id, name, description, sort_order)
SELECT c.id, p.name, p.description, p.sort_order
FROM public.campuses c
JOIN (VALUES
  ('unima', 'Main Gate / Chirunga', 'Near the main campus entrance', 1),
  ('unima', 'Chikanda Hostels', 'Chikanda student hostel drop-off', 2),
  ('mubas', 'Main Gate (Chichiri)', 'MUBAS Chichiri main gate', 1),
  ('mubas', 'Poly Hostels', 'Hostel quad entrance', 2),
  ('luanar', 'Bunda Main Gate', 'Bunda campus main gate', 1),
  ('luanar', 'Bunda Hostels', 'Student hostel area', 2),
  ('must', 'Main Gate (Ndata)', 'MUST Ndata main gate', 1),
  ('mzuni', 'Main Gate (Luwinga)', 'MZUNI Luwinga main gate', 1),
  ('kuhes', 'Mahatma Gandhi Gate', 'Blantyre campus gate', 1)
) AS p(slug, name, description, sort_order) ON c.slug = p.slug
ON CONFLICT (campus_id, name) DO NOTHING;

INSERT INTO public.profiles (id, full_name, avatar_url)
SELECT
  u.id,
  COALESCE(
    NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(trim(u.raw_user_meta_data->>'name'), ''),
    split_part(COALESCE(u.email, ''), '@', 1),
    'Doorstep Member'
  ),
  NULLIF(trim(COALESCE(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture', '')), '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- Promote the founder account if present
UPDATE public.profiles p
SET is_admin = true
FROM auth.users u
WHERE p.id = u.id AND lower(u.email) = 'wisdomchibaka6@gmail.com';
-- Doorstep RLS Policies, Column Grants, Public Views, and Storage Policies

-- 1. Enable RLS on every public table
ALTER TABLE public.campuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- 2. Campuses & Pickup Points (public read active, admin full manage)
CREATE POLICY campuses_public_read ON public.campuses
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_admin());

CREATE POLICY campuses_admin_all ON public.campuses
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY pickup_points_public_read ON public.pickup_points
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_admin());

CREATE POLICY pickup_points_admin_all ON public.pickup_points
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. Profiles (own read/update; admin read/update; prevent self-promotion via column grants)
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url, phone, default_campus_id) ON public.profiles TO authenticated;

CREATE POLICY profiles_read_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY profiles_admin_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. Shops (public read active+approved via view or filtered select; payout_number/account_name never public)
REVOKE INSERT, UPDATE ON public.shops FROM authenticated;
GRANT INSERT (owner_id, campus_id, name, slug, tagline, story, logo_url, cover_url, payout_provider, payout_number, payout_account_name, low_stock_threshold, status) ON public.shops TO authenticated;
GRANT UPDATE (campus_id, name, slug, tagline, story, logo_url, cover_url, payout_provider, payout_number, payout_account_name, low_stock_threshold, status) ON public.shops TO authenticated;

-- Note: payout_number and payout_account_name are restricted by column grant on SELECT:
REVOKE SELECT ON public.shops FROM anon, authenticated;
GRANT SELECT (id, owner_id, campus_id, name, slug, tagline, story, logo_url, cover_url, low_stock_threshold, status, approval_status, rejection_reason, published_at, created_at, updated_at) ON public.shops TO anon, authenticated;

CREATE POLICY shops_read_public_owner_admin ON public.shops
  FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND approval_status = 'approved')
    OR owner_id = (SELECT auth.uid())
    OR public.is_admin()
  );

CREATE POLICY shops_insert_own ON public.shops
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY shops_update_own ON public.shops
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY shops_admin_all ON public.shops
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Owner/admin private shop payout details RPC (never exposed to buyers)
CREATE OR REPLACE FUNCTION public.get_my_shop_payout_details(p_shop_id uuid)
RETURNS TABLE (
  shop_id uuid,
  payout_provider text,
  payout_number text,
  payout_account_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.id, s.payout_provider, s.payout_number, s.payout_account_name
  FROM public.shops s
  WHERE s.id = p_shop_id
    AND (
      s.owner_id = (SELECT auth.uid())
      OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_admin = true)
    );
$$;

REVOKE ALL ON FUNCTION public.get_my_shop_payout_details(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_shop_payout_details(uuid) TO authenticated;

-- 5. Categories
CREATE POLICY categories_read_public_or_owner ON public.categories
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = categories.shop_id
        AND ((s.status = 'active' AND s.approval_status = 'approved') OR s.owner_id = (SELECT auth.uid()) OR public.is_admin())
    )
  );

CREATE POLICY categories_manage_owner ON public.categories
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.owner_id = (SELECT auth.uid()))
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.owner_id = (SELECT auth.uid()))
    OR public.is_admin()
  );

-- 6. Products & Product Images
CREATE POLICY products_read_public_or_owner ON public.products
  FOR SELECT TO anon, authenticated
  USING (
    (
      deleted_at IS NULL
      AND status = 'active'
      AND EXISTS (
        SELECT 1 FROM public.shops s
        WHERE s.id = products.shop_id AND s.status = 'active' AND s.approval_status = 'approved'
      )
    )
    OR EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid()))
    OR public.is_admin()
  );

CREATE POLICY products_manage_owner ON public.products
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid()))
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid()))
    OR public.is_admin()
  );

CREATE POLICY product_images_read_public_or_owner ON public.product_images
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products pr
      JOIN public.shops s ON s.id = pr.shop_id
      WHERE pr.id = product_images.product_id
        AND (
          (pr.deleted_at IS NULL AND pr.status = 'active' AND s.status = 'active' AND s.approval_status = 'approved')
          OR s.owner_id = (SELECT auth.uid())
          OR public.is_admin()
        )
    )
  );

CREATE POLICY product_images_manage_owner ON public.product_images
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id
      WHERE pr.id = product_images.product_id AND (s.owner_id = (SELECT auth.uid()) OR public.is_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id
      WHERE pr.id = product_images.product_id AND (s.owner_id = (SELECT auth.uid()) OR public.is_admin())
    )
  );

-- 7. Carts & Cart Items
CREATE POLICY carts_own ON public.carts
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY cart_items_own ON public.cart_items
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- 8. Fee Settings (public read for transparent checkout calculation, admin-only write)
CREATE POLICY fee_settings_public_read ON public.fee_settings
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY fee_settings_admin_write ON public.fee_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9. Orders, Order Shops, Order Items, Stock Reservations
-- Buyers read own orders; shop owners read orders containing their shop; couriers read assigned deliveries' orders; admin reads all.
-- Mutations happen via trusted server routes / RPCs (service_role), never direct client inserts/updates on orders/payments/ledger.
CREATE POLICY orders_read_parties ON public.orders
  FOR SELECT TO authenticated
  USING (
    buyer_id = (SELECT auth.uid())
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.order_shops os
      JOIN public.shops s ON s.id = os.shop_id
      WHERE os.order_id = orders.id AND s.owner_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.order_shops os
      JOIN public.deliveries d ON d.order_shop_id = os.id
      WHERE os.order_id = orders.id AND d.courier_id = (SELECT auth.uid()) AND public.is_approved_courier()
    )
  );

CREATE POLICY order_shops_read_parties ON public.order_shops
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_shops.order_id AND o.buyer_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.shops s WHERE s.id = order_shops.shop_id AND s.owner_id = (SELECT auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_shop_id = order_shops.id AND d.courier_id = (SELECT auth.uid()) AND public.is_approved_courier()
    )
  );

CREATE POLICY order_items_read_parties ON public.order_items
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.buyer_id = (SELECT auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.order_shops os JOIN public.shops s ON s.id = os.shop_id
      WHERE os.id = order_items.order_shop_id AND s.owner_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_shop_id = order_items.order_shop_id AND d.courier_id = (SELECT auth.uid()) AND public.is_approved_courier()
    )
  );

CREATE POLICY stock_reservations_admin_only ON public.stock_reservations
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 10. Payments, Payouts, Ledger Entries (read-only for authorized parties; writes server-only)
CREATE POLICY payments_read_buyer_or_admin ON public.payments
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = payments.order_id AND o.buyer_id = (SELECT auth.uid()))
  );

CREATE POLICY payouts_read_owner_or_admin ON public.payouts
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.shops s WHERE s.id = payouts.shop_id AND s.owner_id = (SELECT auth.uid()))
  );

CREATE POLICY ledger_entries_read_owner_or_admin ON public.ledger_entries
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.order_shops os JOIN public.shops s ON s.id = os.shop_id
      WHERE os.id = ledger_entries.order_shop_id AND s.owner_id = (SELECT auth.uid())
    )
  );

-- 11. Deliveries (delivery_code hidden from SELECT; only buyer can fetch via RPC)
REVOKE SELECT ON public.deliveries FROM anon, authenticated;
GRANT SELECT (id, order_shop_id, courier_id, pickup_point_id, dropoff_note, status, picked_up_at, delivered_at, created_at, updated_at) ON public.deliveries TO authenticated;

CREATE POLICY deliveries_read_parties ON public.deliveries
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (courier_id = (SELECT auth.uid()) AND public.is_approved_courier())
    OR EXISTS (
      SELECT 1 FROM public.order_shops os
      JOIN public.orders o ON o.id = os.order_id
      WHERE os.id = deliveries.order_shop_id AND o.buyer_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.order_shops os
      JOIN public.shops s ON s.id = os.shop_id
      WHERE os.id = deliveries.order_shop_id AND s.owner_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.get_my_delivery_code(p_order_shop_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT d.delivery_code
  FROM public.deliveries d
  JOIN public.order_shops os ON os.id = d.order_shop_id
  JOIN public.orders o ON o.id = os.order_id
  WHERE d.order_shop_id = p_order_shop_id
    AND o.buyer_id = (SELECT auth.uid());
$$;

REVOKE ALL ON FUNCTION public.get_my_delivery_code(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_delivery_code(uuid) TO authenticated;

-- 12. Disputes
CREATE POLICY disputes_read_parties ON public.disputes
  FOR SELECT TO authenticated
  USING (
    buyer_id = (SELECT auth.uid())
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.order_shops os JOIN public.shops s ON s.id = os.shop_id
      WHERE os.id = disputes.order_shop_id AND s.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY disputes_insert_buyer ON public.disputes
  FOR INSERT TO authenticated
  WITH CHECK (
    buyer_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.order_shops os JOIN public.orders o ON o.id = os.order_id
      WHERE os.id = disputes.order_shop_id AND o.buyer_id = (SELECT auth.uid()) AND os.status = 'delivered'
    )
  );

CREATE POLICY disputes_admin_update ON public.disputes
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 13. Reviews (public read non-hidden; ONLY buyers with completed order_shops can insert)
CREATE POLICY reviews_public_read ON public.reviews
  FOR SELECT TO anon, authenticated
  USING (is_hidden = false OR buyer_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY reviews_insert_completed_buyer ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    buyer_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.order_shops os
      JOIN public.orders o ON o.id = os.order_id
      JOIN public.order_items oi ON oi.order_shop_id = os.id
      WHERE os.id = reviews.order_shop_id
        AND o.buyer_id = (SELECT auth.uid())
        AND os.status = 'completed'
        AND os.shop_id = reviews.shop_id
        AND oi.product_id = reviews.product_id
    )
  );

CREATE POLICY reviews_admin_update ON public.reviews
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 14. Messages (in-app chat between buyer, shop owner, assigned courier, admin)
CREATE POLICY messages_read_parties ON public.messages
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.order_shops os JOIN public.orders o ON o.id = os.order_id
      WHERE os.id = messages.order_shop_id AND o.buyer_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.order_shops os JOIN public.shops s ON s.id = os.shop_id
      WHERE os.id = messages.order_shop_id AND s.owner_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_shop_id = messages.order_shop_id AND d.courier_id = (SELECT auth.uid()) AND public.is_approved_courier()
    )
  );

CREATE POLICY messages_insert_parties ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.order_shops os JOIN public.orders o ON o.id = os.order_id
        WHERE os.id = messages.order_shop_id AND o.buyer_id = (SELECT auth.uid())
      )
      OR EXISTS (
        SELECT 1 FROM public.order_shops os JOIN public.shops s ON s.id = os.shop_id
        WHERE os.id = messages.order_shop_id AND s.owner_id = (SELECT auth.uid())
      )
      OR EXISTS (
        SELECT 1 FROM public.deliveries d
        WHERE d.order_shop_id = messages.order_shop_id AND d.courier_id = (SELECT auth.uid()) AND public.is_approved_courier()
      )
    )
  );

-- 15. Notifications (own read/mark-read)
CREATE POLICY notifications_read_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- 16. Audit Log (admin read only; writes server-only)
CREATE POLICY audit_log_admin_read ON public.audit_log
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- 17. Public Security-Invoker Views (never expose seller contact or payout details)
CREATE OR REPLACE VIEW public.public_shops
WITH (security_invoker = true) AS
SELECT
  s.id,
  s.campus_id,
  s.name,
  s.slug,
  s.tagline,
  s.story,
  s.logo_url,
  s.cover_url,
  s.published_at,
  s.created_at
FROM public.shops s
WHERE s.status = 'active' AND s.approval_status = 'approved';

CREATE OR REPLACE VIEW public.public_categories
WITH (security_invoker = true) AS
SELECT
  c.id,
  c.shop_id,
  c.name,
  c.slug,
  c.sort_order
FROM public.categories c;

CREATE OR REPLACE VIEW public.public_products
WITH (security_invoker = true) AS
SELECT
  p.id,
  p.shop_id,
  p.category_id,
  p.title,
  p.slug,
  p.description,
  p.price_mwk,
  GREATEST(0, p.stock - p.reserved_stock) AS available_stock,
  p.unit,
  p.created_at,
  p.updated_at
FROM public.products p
WHERE p.deleted_at IS NULL AND p.status = 'active';

CREATE OR REPLACE VIEW public.public_reviews
WITH (security_invoker = true) AS
SELECT
  r.id,
  r.product_id,
  r.shop_id,
  r.rating,
  r.comment,
  r.created_at
FROM public.reviews r
WHERE r.is_hidden = false;

GRANT SELECT ON public.public_shops, public.public_categories, public.public_products, public.public_reviews TO anon, authenticated;

-- 18. Storage Buckets & Policies
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('product-photos', 'product-photos', true),
  ('shop-media', 'shop-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "public_media_read" ON storage.objects;
DROP POLICY IF EXISTS "user_media_insert" ON storage.objects;
DROP POLICY IF EXISTS "user_media_update" ON storage.objects;
DROP POLICY IF EXISTS "user_media_delete" ON storage.objects;

CREATE POLICY "public_media_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('product-photos', 'shop-media'));

CREATE POLICY "user_media_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('product-photos', 'shop-media')
    AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "user_media_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('product-photos', 'shop-media')
    AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id IN ('product-photos', 'shop-media')
    AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "user_media_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('product-photos', 'shop-media')
    AND (SELECT auth.uid())::text = (storage.foldername(name))[1]
  );
-- Harden function execution grants, consolidate permissive RLS policies, and add missing FK indexes

-- 1. Revoke unnecessary function execute grants from anon/PUBLIC
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_approved_courier() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_delivery_code(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_shop_payout_details(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved_courier() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_delivery_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_shop_payout_details(uuid) TO authenticated;

-- 2. Consolidate multiple permissive policies
DROP POLICY IF EXISTS campuses_admin_all ON public.campuses;
CREATE POLICY campuses_admin_insert ON public.campuses FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY campuses_admin_update ON public.campuses FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY campuses_admin_delete ON public.campuses FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS pickup_points_admin_all ON public.pickup_points;
CREATE POLICY pickup_points_admin_insert ON public.pickup_points FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY pickup_points_admin_update ON public.pickup_points FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY pickup_points_admin_delete ON public.pickup_points FOR DELETE TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
DROP POLICY IF EXISTS profiles_admin_update ON public.profiles;
CREATE POLICY profiles_update_own_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS shops_insert_own ON public.shops;
DROP POLICY IF EXISTS shops_update_own ON public.shops;
DROP POLICY IF EXISTS shops_admin_all ON public.shops;
CREATE POLICY shops_insert_own_or_admin ON public.shops
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) OR public.is_admin());
CREATE POLICY shops_update_own_or_admin ON public.shops
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (owner_id = (SELECT auth.uid()) OR public.is_admin());
CREATE POLICY shops_delete_admin ON public.shops
  FOR DELETE TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS categories_manage_owner ON public.categories;
CREATE POLICY categories_insert_owner ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());
CREATE POLICY categories_update_owner ON public.categories
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin())
  WITH CHECK (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());
CREATE POLICY categories_delete_owner ON public.categories
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());

DROP POLICY IF EXISTS products_manage_owner ON public.products;
CREATE POLICY products_insert_owner ON public.products
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());
CREATE POLICY products_update_owner ON public.products
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin())
  WITH CHECK (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());
CREATE POLICY products_delete_owner ON public.products
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());

DROP POLICY IF EXISTS product_images_manage_owner ON public.product_images;
CREATE POLICY product_images_insert_owner ON public.product_images
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id WHERE pr.id = product_images.product_id AND (s.owner_id = (SELECT auth.uid()) OR public.is_admin())));
CREATE POLICY product_images_update_owner ON public.product_images
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id WHERE pr.id = product_images.product_id AND (s.owner_id = (SELECT auth.uid()) OR public.is_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id WHERE pr.id = product_images.product_id AND (s.owner_id = (SELECT auth.uid()) OR public.is_admin())));
CREATE POLICY product_images_delete_owner ON public.product_images
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id WHERE pr.id = product_images.product_id AND (s.owner_id = (SELECT auth.uid()) OR public.is_admin())));

DROP POLICY IF EXISTS fee_settings_admin_write ON public.fee_settings;
CREATE POLICY fee_settings_admin_insert ON public.fee_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY fee_settings_admin_update ON public.fee_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY fee_settings_admin_delete ON public.fee_settings FOR DELETE TO authenticated USING (public.is_admin());

-- 3. Add covering indexes for foreign keys
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON public.audit_log(actor_id);
CREATE INDEX IF NOT EXISTS cart_items_product_idx ON public.cart_items(product_id);
CREATE INDEX IF NOT EXISTS deliveries_pickup_point_idx ON public.deliveries(pickup_point_id);
CREATE INDEX IF NOT EXISTS disputes_buyer_idx ON public.disputes(buyer_id);
CREATE INDEX IF NOT EXISTS disputes_resolved_by_idx ON public.disputes(resolved_by);
CREATE INDEX IF NOT EXISTS fee_settings_updated_by_idx ON public.fee_settings(updated_by);
CREATE INDEX IF NOT EXISTS ledger_entries_payment_idx ON public.ledger_entries(payment_id);
CREATE INDEX IF NOT EXISTS ledger_entries_payout_idx ON public.ledger_entries(payout_id);
CREATE INDEX IF NOT EXISTS messages_sender_idx ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items(product_id);
CREATE INDEX IF NOT EXISTS order_shops_payout_idx ON public.order_shops(payout_id);
CREATE INDEX IF NOT EXISTS orders_campus_idx ON public.orders(campus_id);
CREATE INDEX IF NOT EXISTS orders_pickup_point_idx ON public.orders(pickup_point_id);
CREATE INDEX IF NOT EXISTS payouts_admin_idx ON public.payouts(admin_id);
CREATE INDEX IF NOT EXISTS profiles_default_campus_idx ON public.profiles(default_campus_id);
CREATE INDEX IF NOT EXISTS reviews_buyer_idx ON public.reviews(buyer_id);
CREATE INDEX IF NOT EXISTS stock_reservations_product_idx ON public.stock_reservations(product_id);
-- Phase 4: Atomic 15-minute stock reservation & idempotent PayChangu payment fulfillment RPCs

CREATE OR REPLACE FUNCTION public.release_expired_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
  v_rec record;
BEGIN
  FOR v_rec IN
    SELECT sr.id, sr.order_id, sr.product_id, sr.qty
    FROM public.stock_reservations sr
    WHERE sr.released_at IS NULL AND sr.expires_at < now()
    FOR UPDATE
  LOOP
    UPDATE public.products
    SET reserved_stock = GREATEST(0, reserved_stock - v_rec.qty)
    WHERE id = v_rec.product_id;

    UPDATE public.stock_reservations
    SET released_at = now()
    WHERE id = v_rec.id;

    UPDATE public.orders
    SET status = 'cancelled'
    WHERE id = v_rec.order_id AND status = 'pending_payment';

    UPDATE public.order_shops
    SET status = 'cancelled', cancelled_at = now()
    WHERE order_id = v_rec.order_id AND status = 'pending_payment';

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.reserve_checkout_order(
  p_buyer_id uuid,
  p_campus_id uuid,
  p_pickup_point_id uuid,
  p_buyer_name text,
  p_buyer_phone text,
  p_delivery_note text,
  p_checkout_key uuid
)
RETURNS TABLE (
  order_id uuid,
  total_mwk bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_order record;
  v_fee record;
  v_items_subtotal bigint := 0;
  v_total bigint := 0;
  v_order_id uuid;
  v_shop_rec record;
  v_order_shop_id uuid;
  v_item record;
  v_commission bigint;
  v_shop_net bigint;
  v_item_count integer := 0;
  v_prod record;
  v_img_url text;
BEGIN
  -- 1. Idempotency check
  SELECT o.id, o.total_mwk INTO v_existing_order
  FROM public.orders o
  WHERE o.checkout_key = p_checkout_key AND o.buyer_id = p_buyer_id;

  IF FOUND THEN
    RETURN QUERY SELECT v_existing_order.id, v_existing_order.total_mwk;
    RETURN;
  END IF;

  -- 2. Release expired reservations before checking stock
  PERFORM public.release_expired_reservations();

  -- 3. Load fee settings
  SELECT transaction_fee_mwk, commission_bps, delivery_fee_mwk
  INTO v_fee
  FROM public.fee_settings
  WHERE id = 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fee settings not configured';
  END IF;

  -- 4. Lock cart items and products in deterministic order
  FOR v_item IN
    SELECT ci.product_id, ci.qty, p.shop_id, p.title, p.price_mwk, p.stock, p.reserved_stock, p.status, p.deleted_at,
           s.status AS shop_status, s.approval_status AS shop_approval
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    JOIN public.shops s ON s.id = p.shop_id
    WHERE ci.user_id = p_buyer_id
    ORDER BY p.id
    FOR UPDATE OF p
  LOOP
    v_item_count := v_item_count + 1;
    IF v_item.deleted_at IS NOT NULL OR v_item.status <> 'active' OR v_item.shop_status <> 'active' OR v_item.shop_approval <> 'approved' THEN
      RAISE EXCEPTION 'Product "%" is no longer available', v_item.title;
    END IF;
    IF (v_item.stock - v_item.reserved_stock) < v_item.qty THEN
      RAISE EXCEPTION 'Only % left for "%"', GREATEST(0, v_item.stock - v_item.reserved_stock), v_item.title;
    END IF;
    v_items_subtotal := v_items_subtotal + (v_item.price_mwk * v_item.qty);
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'Your cart is empty';
  END IF;

  v_total := v_items_subtotal + v_fee.transaction_fee_mwk + v_fee.delivery_fee_mwk;

  -- 5. Create order
  INSERT INTO public.orders (
    buyer_id,
    campus_id,
    pickup_point_id,
    buyer_name,
    buyer_phone,
    delivery_note,
    items_subtotal_mwk,
    transaction_fee_mwk,
    delivery_fee_mwk,
    total_mwk,
    fee_snapshot,
    status,
    checkout_key,
    expires_at
  ) VALUES (
    p_buyer_id,
    p_campus_id,
    p_pickup_point_id,
    trim(p_buyer_name),
    trim(p_buyer_phone),
    COALESCE(trim(p_delivery_note), ''),
    v_items_subtotal,
    v_fee.transaction_fee_mwk,
    v_fee.delivery_fee_mwk,
    v_total,
    jsonb_build_object(
      'transaction_fee_mwk', v_fee.transaction_fee_mwk,
      'commission_bps', v_fee.commission_bps,
      'delivery_fee_mwk', v_fee.delivery_fee_mwk
    ),
    'pending_payment',
    p_checkout_key,
    now() + interval '15 minutes'
  ) RETURNING id INTO v_order_id;

  -- 6. Group items by shop into order_shops & order_items, and reserve stock
  FOR v_shop_rec IN
    SELECT p.shop_id, SUM(p.price_mwk * ci.qty)::bigint AS shop_subtotal
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    WHERE ci.user_id = p_buyer_id
    GROUP BY p.shop_id
  LOOP
    v_commission := ROUND((v_shop_rec.shop_subtotal * v_fee.commission_bps)::numeric / 10000.0)::bigint;
    v_shop_net := v_shop_rec.shop_subtotal - v_commission;

    INSERT INTO public.order_shops (
      order_id, shop_id, status, items_subtotal_mwk, commission_mwk, shop_net_mwk
    ) VALUES (
      v_order_id, v_shop_rec.shop_id, 'pending_payment', v_shop_rec.shop_subtotal, v_commission, v_shop_net
    ) RETURNING id INTO v_order_shop_id;

    FOR v_item IN
      SELECT ci.product_id, ci.qty, p.title, p.price_mwk
      FROM public.cart_items ci
      JOIN public.products p ON p.id = ci.product_id
      WHERE ci.user_id = p_buyer_id AND p.shop_id = v_shop_rec.shop_id
    LOOP
      SELECT pi.url INTO v_img_url
      FROM public.product_images pi
      WHERE pi.product_id = v_item.product_id
      ORDER BY pi.sort_order ASC
      LIMIT 1;

      INSERT INTO public.order_items (
        order_id, order_shop_id, product_id, product_title_snapshot, product_image_snapshot,
        qty, unit_price_mwk, line_total_mwk
      ) VALUES (
        v_order_id, v_order_shop_id, v_item.product_id, v_item.title, v_img_url,
        v_item.qty, v_item.price_mwk, v_item.price_mwk * v_item.qty
      );

      UPDATE public.products
      SET reserved_stock = reserved_stock + v_item.qty
      WHERE id = v_item.product_id;

      INSERT INTO public.stock_reservations (order_id, product_id, qty, expires_at)
      VALUES (v_order_id, v_item.product_id, v_item.qty, now() + interval '15 minutes');
    END LOOP;
  END LOOP;

  -- 7. Clear buyer cart
  DELETE FROM public.cart_items WHERE user_id = p_buyer_id;

  RETURN QUERY SELECT v_order_id, v_total;
END;
$$;

CREATE OR REPLACE FUNCTION public.fulfill_paychangu_payment(
  p_tx_ref text,
  p_provider_ref text,
  p_amount_mwk bigint,
  p_currency text,
  p_raw_response jsonb,
  p_webhook_verified boolean DEFAULT false
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment record;
  v_order record;
  v_res record;
  v_os record;
  v_owner_id uuid;
  v_stock_short boolean := false;
BEGIN
  SELECT * INTO v_payment
  FROM public.payments
  WHERE tx_ref = p_tx_ref
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  -- Idempotent: already paid or refund_flagged
  IF v_payment.status IN ('paid', 'refund_flagged', 'refunded') THEN
    RETURN v_payment.status::text;
  END IF;

  IF upper(COALESCE(p_currency, '')) <> 'MWK' OR p_amount_mwk < v_payment.amount_mwk THEN
    UPDATE public.payments
    SET status = 'failed', provider_ref = p_provider_ref, raw_response = p_raw_response
    WHERE id = v_payment.id;
    RETURN 'amount_or_currency_mismatch';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_payment.order_id
  FOR UPDATE;

  -- Check if reservation expired and stock is no longer available
  IF v_order.status = 'cancelled' THEN
    FOR v_res IN
      SELECT oi.product_id, oi.qty, p.stock, p.reserved_stock
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = v_order.id
      FOR UPDATE OF p
    LOOP
      IF (v_res.stock - v_res.reserved_stock) < v_res.qty THEN
        v_stock_short := true;
      END IF;
    END LOOP;

    IF v_stock_short THEN
      UPDATE public.payments
      SET status = 'refund_flagged',
          provider_ref = p_provider_ref,
          webhook_verified = webhook_verified OR p_webhook_verified,
          raw_response = p_raw_response,
          verified_at = now()
      WHERE id = v_payment.id;

      INSERT INTO public.audit_log (action, entity_type, entity_id, metadata)
      VALUES ('payment_refund_flagged', 'payment', v_payment.id, jsonb_build_object('order_id', v_order.id, 'tx_ref', p_tx_ref));

      INSERT INTO public.notifications (user_id, title, body, link)
      VALUES (
        v_order.buyer_id,
        'Payment flagged for refund',
        'Your payment arrived after the 15-minute hold expired and stock ran out. Admin will refund you.',
        '/orders/' || v_order.id
      );

      RETURN 'refund_flagged';
    END IF;
  END IF;

  -- Deduct stock & release reservations
  FOR v_res IN
    SELECT oi.product_id, oi.qty, sr.id AS res_id, sr.released_at
    FROM public.order_items oi
    LEFT JOIN public.stock_reservations sr ON sr.order_id = oi.order_id AND sr.product_id = oi.product_id
    WHERE oi.order_id = v_order.id
  LOOP
    IF v_res.res_id IS NOT NULL AND v_res.released_at IS NULL THEN
      UPDATE public.products
      SET stock = GREATEST(0, stock - v_res.qty),
          reserved_stock = GREATEST(0, reserved_stock - v_res.qty)
      WHERE id = v_res.product_id;

      UPDATE public.stock_reservations
      SET released_at = now()
      WHERE id = v_res.res_id;
    ELSE
      UPDATE public.products
      SET stock = GREATEST(0, stock - v_res.qty)
      WHERE id = v_res.product_id;
    END IF;
  END LOOP;

  -- Mark payment & order paid
  UPDATE public.payments
  SET status = 'paid',
      provider_ref = p_provider_ref,
      webhook_verified = webhook_verified OR p_webhook_verified,
      raw_response = p_raw_response,
      verified_at = now()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET status = 'paid'
  WHERE id = v_order.id;

  UPDATE public.order_shops
  SET status = 'paid',
      accept_deadline_at = now() + interval '24 hours'
  WHERE order_id = v_order.id;

  -- Append-only ledger entries
  INSERT INTO public.ledger_entries (order_id, payment_id, entry_type, direction, amount_mwk, note)
  VALUES (v_order.id, v_payment.id, 'collection', 'credit', v_payment.amount_mwk, 'PayChangu collection ' || p_tx_ref);

  IF v_order.transaction_fee_mwk > 0 THEN
    INSERT INTO public.ledger_entries (order_id, payment_id, entry_type, direction, amount_mwk, note)
    VALUES (v_order.id, v_payment.id, 'transaction_fee', 'credit', v_order.transaction_fee_mwk, 'Platform transaction fee');
  END IF;

  IF v_order.delivery_fee_mwk > 0 THEN
    INSERT INTO public.ledger_entries (order_id, payment_id, entry_type, direction, amount_mwk, note)
    VALUES (v_order.id, v_payment.id, 'delivery_fee', 'credit', v_order.delivery_fee_mwk, 'Delivery fee');
  END IF;

  FOR v_os IN
    SELECT os.id, os.shop_id, os.items_subtotal_mwk, os.commission_mwk, s.owner_id
    FROM public.order_shops os
    JOIN public.shops s ON s.id = os.shop_id
    WHERE os.order_id = v_order.id
  LOOP
    INSERT INTO public.ledger_entries (order_id, order_shop_id, payment_id, entry_type, direction, amount_mwk, note)
    VALUES
      (v_order.id, v_os.id, v_payment.id, 'hold', 'credit', v_os.items_subtotal_mwk, 'Held in escrow'),
      (v_order.id, v_os.id, v_payment.id, 'commission', 'debit', v_os.commission_mwk, 'Platform commission');

    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (
      v_os.owner_id,
      'New paid order',
      'Accept this order within 24 hours and prepare it for pickup.',
      '/sell/orders'
    );
  END LOOP;

  INSERT INTO public.notifications (user_id, title, body, link)
  VALUES (
    v_order.buyer_id,
    'Payment confirmed',
    'Your payment is safely held in DoorStep escrow.',
    '/orders/' || v_order.id
  );

  RETURN 'paid';
END;
$$;

REVOKE ALL ON FUNCTION public.release_expired_reservations() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reserve_checkout_order(uuid, uuid, uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fulfill_paychangu_payment(text, text, bigint, text, jsonb, boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.release_expired_reservations() TO service_role;
GRANT EXECUTE ON FUNCTION public.reserve_checkout_order(uuid, uuid, uuid, text, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.fulfill_paychangu_payment(text, text, bigint, text, jsonb, boolean) TO service_role;
-- Phase 5: Order lifecycle, 6-digit delivery code, auto-release/cancel, and dispute resolution RPCs

CREATE OR REPLACE FUNCTION public.shop_advance_order_shop(
  p_order_shop_id uuid,
  p_owner_id uuid,
  p_next_status text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_os record;
  v_order record;
  v_code text;
BEGIN
  SELECT os.*, s.owner_id INTO v_os
  FROM public.order_shops os
  JOIN public.shops s ON s.id = os.shop_id
  WHERE os.id = p_order_shop_id
  FOR UPDATE OF os;

  IF NOT FOUND OR v_os.owner_id <> p_owner_id THEN
    RAISE EXCEPTION 'Order not found or unauthorized';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_os.order_id;

  IF p_next_status = 'accepted' AND v_os.status = 'paid' THEN
    UPDATE public.order_shops
    SET status = 'accepted', accepted_at = now()
    WHERE id = p_order_shop_id;

    UPDATE public.orders SET status = 'accepted' WHERE id = v_order.id AND status = 'paid';

    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (v_order.buyer_id, 'Order accepted', 'The shop accepted your order and is preparing it.', '/orders/' || v_order.id);

    RETURN 'accepted';
  ELSIF p_next_status = 'ready' AND v_os.status = 'accepted' THEN
    v_code := lpad(floor(random() * 1000000)::int::text, 6, '0');

    UPDATE public.order_shops
    SET status = 'ready', ready_at = now()
    WHERE id = p_order_shop_id;

    UPDATE public.orders SET status = 'ready' WHERE id = v_order.id AND status IN ('paid', 'accepted');

    INSERT INTO public.deliveries (order_shop_id, pickup_point_id, dropoff_note, delivery_code, status)
    VALUES (p_order_shop_id, v_order.pickup_point_id, v_order.delivery_note, v_code, 'assigned')
    ON CONFLICT (order_shop_id) DO NOTHING;

    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (v_order.buyer_id, 'Order ready for pickup', 'Your order is ready. Keep your 6-digit delivery code ready for handover.', '/orders/' || v_order.id);

    RETURN 'ready';
  ELSIF p_next_status = 'cancelled' AND v_os.status = 'paid' THEN
    UPDATE public.order_shops
    SET status = 'cancelled', cancelled_at = now()
    WHERE id = p_order_shop_id;

    INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
    VALUES (v_order.id, p_order_shop_id, 'refund', 'debit', v_os.items_subtotal_mwk, 'Shop cancelled paid order');

    INSERT INTO public.notifications (user_id, title, body, link)
    VALUES (v_order.buyer_id, 'Order cancelled by shop', 'Your payment for this shop will be refunded.', '/orders/' || v_order.id);

    RETURN 'cancelled';
  ELSE
    RAISE EXCEPTION 'Invalid order transition from % to %', v_os.status, p_next_status;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.courier_pickup_delivery(
  p_delivery_id uuid,
  p_courier_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_del record;
  v_order_id uuid;
  v_buyer_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_courier_id AND courier_status = 'approved') THEN
    RAISE EXCEPTION 'Only approved couriers can pick up deliveries';
  END IF;

  SELECT * INTO v_del FROM public.deliveries WHERE id = p_delivery_id FOR UPDATE;
  IF NOT FOUND OR v_del.status <> 'assigned' THEN
    RAISE EXCEPTION 'Delivery is not available for pickup';
  END IF;

  IF v_del.courier_id IS NOT NULL AND v_del.courier_id <> p_courier_id THEN
    RAISE EXCEPTION 'Delivery is assigned to another courier';
  END IF;

  UPDATE public.deliveries
  SET courier_id = p_courier_id, status = 'picked_up', picked_up_at = now()
  WHERE id = p_delivery_id;

  UPDATE public.order_shops
  SET status = 'picked_up', picked_up_at = now()
  WHERE id = v_del.order_shop_id
  RETURNING order_id INTO v_order_id;

  UPDATE public.orders SET status = 'picked_up' WHERE id = v_order_id AND status IN ('accepted', 'ready');

  SELECT buyer_id INTO v_buyer_id FROM public.orders WHERE id = v_order_id;
  INSERT INTO public.notifications (user_id, title, body, link)
  VALUES (v_buyer_id, 'Order picked up by courier', 'Your order is on the way! Have your 6-digit delivery code ready.', '/orders/' || v_order_id);

  RETURN 'picked_up';
END;
$$;

CREATE OR REPLACE FUNCTION public.courier_complete_delivery(
  p_delivery_id uuid,
  p_courier_id uuid,
  p_code text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_del record;
  v_order_id uuid;
  v_buyer_id uuid;
BEGIN
  SELECT * INTO v_del FROM public.deliveries WHERE id = p_delivery_id FOR UPDATE;
  IF NOT FOUND OR v_del.courier_id <> p_courier_id OR v_del.status <> 'picked_up' THEN
    RAISE EXCEPTION 'Delivery cannot be completed';
  END IF;

  IF trim(COALESCE(p_code, '')) <> v_del.delivery_code THEN
    RAISE EXCEPTION 'Incorrect 6-digit delivery code';
  END IF;

  UPDATE public.deliveries
  SET status = 'delivered', delivered_at = now()
  WHERE id = p_delivery_id;

  UPDATE public.order_shops
  SET status = 'delivered',
      delivered_at = now(),
      auto_release_at = now() + interval '24 hours'
  WHERE id = v_del.order_shop_id
  RETURNING order_id INTO v_order_id;

  UPDATE public.orders SET status = 'delivered' WHERE id = v_order_id AND status = 'picked_up';

  SELECT buyer_id INTO v_buyer_id FROM public.orders WHERE id = v_order_id;
  INSERT INTO public.notifications (user_id, title, body, link)
  VALUES (v_buyer_id, 'Order delivered', 'Confirm received to release payment, or report a problem within 24 hours.', '/orders/' || v_order_id);

  RETURN 'delivered';
END;
$$;

CREATE OR REPLACE FUNCTION public.buyer_confirm_received(
  p_order_shop_id uuid,
  p_buyer_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_os record;
  v_order record;
  v_shop_owner uuid;
BEGIN
  SELECT os.*, o.buyer_id INTO v_os
  FROM public.order_shops os
  JOIN public.orders o ON o.id = os.order_id
  WHERE os.id = p_order_shop_id
  FOR UPDATE OF os;

  IF NOT FOUND OR v_os.buyer_id <> p_buyer_id THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_os.status <> 'delivered' THEN
    RAISE EXCEPTION 'Order must be delivered before confirming receipt';
  END IF;

  UPDATE public.order_shops
  SET status = 'completed', completed_at = now()
  WHERE id = p_order_shop_id;

  INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
  VALUES (v_os.order_id, p_order_shop_id, 'release', 'credit', v_os.shop_net_mwk, 'Buyer confirmed delivery');

  IF NOT EXISTS (
    SELECT 1 FROM public.order_shops WHERE order_id = v_os.order_id AND status <> 'completed'
  ) THEN
    UPDATE public.orders SET status = 'completed' WHERE id = v_os.order_id;
  END IF;

  SELECT owner_id INTO v_shop_owner FROM public.shops WHERE id = v_os.shop_id;
  INSERT INTO public.notifications (user_id, title, body, link)
  VALUES (v_shop_owner, 'Payment released', 'Buyer confirmed delivery. Funds are ready for admin payout.', '/sell');

  RETURN 'completed';
END;
$$;

CREATE OR REPLACE FUNCTION public.process_escrow_deadlines()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_os record;
  v_released int := 0;
  v_cancelled int := 0;
BEGIN
  -- 1. Auto-release delivered orders after 24h with no open dispute
  FOR v_os IN
    SELECT os.id, os.order_id, os.shop_id, os.shop_net_mwk
    FROM public.order_shops os
    WHERE os.status = 'delivered'
      AND os.auto_release_at < now()
      AND NOT EXISTS (SELECT 1 FROM public.disputes d WHERE d.order_shop_id = os.id AND d.status = 'open')
    FOR UPDATE OF os
  LOOP
    UPDATE public.order_shops SET status = 'completed', completed_at = now() WHERE id = v_os.id;
    INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
    VALUES (v_os.order_id, v_os.id, 'release', 'credit', v_os.shop_net_mwk, 'Auto-released after 24 hours');
    v_released := v_released + 1;
  END LOOP;

  -- 2. Auto-cancel paid orders not accepted within 24h
  FOR v_os IN
    SELECT os.id, os.order_id, os.items_subtotal_mwk
    FROM public.order_shops os
    WHERE os.status = 'paid' AND os.accept_deadline_at < now()
    FOR UPDATE OF os
  LOOP
    UPDATE public.order_shops SET status = 'cancelled', cancelled_at = now() WHERE id = v_os.id;
    INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
    VALUES (v_os.order_id, v_os.id, 'refund', 'debit', v_os.items_subtotal_mwk, 'Auto-cancelled: shop did not accept within 24h');
    v_cancelled := v_cancelled + 1;
  END LOOP;

  RETURN jsonb_build_object('released', v_released, 'cancelled', v_cancelled);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_resolve_dispute(
  p_dispute_id uuid,
  p_admin_id uuid,
  p_resolution text,
  p_refund_amount_mwk bigint,
  p_note text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_disp record;
  v_os record;
  v_release_amt bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_admin_id AND is_admin = true) THEN
    RAISE EXCEPTION 'Admin only';
  END IF;

  SELECT * INTO v_disp FROM public.disputes WHERE id = p_dispute_id FOR UPDATE;
  IF NOT FOUND OR v_disp.status <> 'open' THEN
    RAISE EXCEPTION 'Dispute not open';
  END IF;

  SELECT * INTO v_os FROM public.order_shops WHERE id = v_disp.order_shop_id FOR UPDATE;

  IF p_resolution = 'resolved_release' THEN
    UPDATE public.disputes
    SET status = 'resolved_release', refund_amount_mwk = 0, resolution_note = COALESCE(p_note, ''), resolved_by = p_admin_id, resolved_at = now()
    WHERE id = p_dispute_id;

    UPDATE public.order_shops SET status = 'completed', completed_at = now() WHERE id = v_os.id;

    INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
    VALUES (v_os.order_id, v_os.id, 'release', 'credit', v_os.shop_net_mwk, 'Dispute resolved: release to shop');
  ELSIF p_resolution = 'resolved_full_refund' THEN
    UPDATE public.disputes
    SET status = 'resolved_full_refund', refund_amount_mwk = v_os.items_subtotal_mwk, resolution_note = COALESCE(p_note, ''), resolved_by = p_admin_id, resolved_at = now()
    WHERE id = p_dispute_id;

    UPDATE public.order_shops SET status = 'refunded' WHERE id = v_os.id;

    INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
    VALUES (v_os.order_id, v_os.id, 'refund', 'debit', v_os.items_subtotal_mwk, 'Dispute resolved: full refund');
  ELSIF p_resolution = 'resolved_part_refund' THEN
    v_release_amt := GREATEST(0, v_os.shop_net_mwk - LEAST(v_os.shop_net_mwk, GREATEST(0, p_refund_amount_mwk)));
    UPDATE public.disputes
    SET status = 'resolved_part_refund', refund_amount_mwk = GREATEST(0, p_refund_amount_mwk), resolution_note = COALESCE(p_note, ''), resolved_by = p_admin_id, resolved_at = now()
    WHERE id = p_dispute_id;

    UPDATE public.order_shops SET status = 'completed', completed_at = now() WHERE id = v_os.id;

    INSERT INTO public.ledger_entries (order_id, order_shop_id, entry_type, direction, amount_mwk, note)
    VALUES
      (v_os.order_id, v_os.id, 'refund', 'debit', GREATEST(0, p_refund_amount_mwk), 'Dispute resolved: partial refund'),
      (v_os.order_id, v_os.id, 'release', 'credit', v_release_amt, 'Dispute resolved: partial release');
  ELSE
    RAISE EXCEPTION 'Invalid resolution';
  END IF;

  INSERT INTO public.audit_log (actor_id, action, entity_type, entity_id, metadata)
  VALUES (p_admin_id, 'dispute_resolved', 'dispute', p_dispute_id, jsonb_build_object('resolution', p_resolution, 'refund_mwk', p_refund_amount_mwk));

  RETURN p_resolution;
END;
$$;

REVOKE ALL ON FUNCTION public.shop_advance_order_shop(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.courier_pickup_delivery(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.courier_complete_delivery(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.buyer_confirm_received(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_escrow_deadlines() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_resolve_dispute(uuid, uuid, text, bigint, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.shop_advance_order_shop(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.courier_pickup_delivery(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.courier_complete_delivery(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.buyer_confirm_received(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.process_escrow_deadlines() TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_resolve_dispute(uuid, uuid, text, bigint, text) TO service_role;
-- Separate anon SELECT policies so anonymous visitors never evaluate is_admin()

DROP POLICY IF EXISTS campuses_public_read ON public.campuses;
CREATE POLICY campuses_anon_read ON public.campuses FOR SELECT TO anon USING (is_active = true);
CREATE POLICY campuses_auth_read ON public.campuses FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS pickup_points_public_read ON public.pickup_points;
CREATE POLICY pickup_points_anon_read ON public.pickup_points FOR SELECT TO anon USING (is_active = true);
CREATE POLICY pickup_points_auth_read ON public.pickup_points FOR SELECT TO authenticated USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS shops_read_public_owner_admin ON public.shops;
CREATE POLICY shops_anon_read ON public.shops FOR SELECT TO anon USING (status = 'active' AND approval_status = 'approved');
CREATE POLICY shops_auth_read ON public.shops FOR SELECT TO authenticated
  USING ((status = 'active' AND approval_status = 'approved') OR owner_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS categories_read_public_or_owner ON public.categories;
CREATE POLICY categories_anon_read ON public.categories FOR SELECT TO anon
  USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND s.status = 'active' AND s.approval_status = 'approved'));
CREATE POLICY categories_auth_read ON public.categories FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = categories.shop_id AND ((s.status = 'active' AND s.approval_status = 'approved') OR s.owner_id = (SELECT auth.uid()) OR public.is_admin())));

DROP POLICY IF EXISTS products_read_public_or_owner ON public.products;
CREATE POLICY products_anon_read ON public.products FOR SELECT TO anon
  USING (deleted_at IS NULL AND status = 'active' AND EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.status = 'active' AND s.approval_status = 'approved'));
CREATE POLICY products_auth_read ON public.products FOR SELECT TO authenticated
  USING ((deleted_at IS NULL AND status = 'active' AND EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.status = 'active' AND s.approval_status = 'approved')) OR EXISTS (SELECT 1 FROM public.shops s WHERE s.id = products.shop_id AND s.owner_id = (SELECT auth.uid())) OR public.is_admin());

DROP POLICY IF EXISTS product_images_read_public_or_owner ON public.product_images;
CREATE POLICY product_images_anon_read ON public.product_images FOR SELECT TO anon
  USING (EXISTS (SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id WHERE pr.id = product_images.product_id AND pr.deleted_at IS NULL AND pr.status = 'active' AND s.status = 'active' AND s.approval_status = 'approved'));
CREATE POLICY product_images_auth_read ON public.product_images FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.products pr JOIN public.shops s ON s.id = pr.shop_id WHERE pr.id = product_images.product_id AND ((pr.deleted_at IS NULL AND pr.status = 'active' AND s.status = 'active' AND s.approval_status = 'approved') OR s.owner_id = (SELECT auth.uid()) OR public.is_admin())));

DROP POLICY IF EXISTS reviews_public_read ON public.reviews;
CREATE POLICY reviews_anon_read ON public.reviews FOR SELECT TO anon USING (is_hidden = false);
CREATE POLICY reviews_auth_read ON public.reviews FOR SELECT TO authenticated USING (is_hidden = false OR buyer_id = (SELECT auth.uid()) OR public.is_admin());
