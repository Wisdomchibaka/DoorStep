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
