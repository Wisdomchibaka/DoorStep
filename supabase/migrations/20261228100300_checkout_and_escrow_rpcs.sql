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
