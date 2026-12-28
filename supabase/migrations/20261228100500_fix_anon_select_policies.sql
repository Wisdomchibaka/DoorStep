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
