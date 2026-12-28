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
