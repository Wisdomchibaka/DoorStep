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
