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
