CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  delta integer NOT NULL,
  qty_before integer NOT NULL CHECK (qty_before >= 0),
  qty_after integer NOT NULL CHECK (qty_after >= 0),
  reason text NOT NULL CHECK (
    reason IN (
      'opening_balance',
      'restock',
      'damaged',
      'returned',
      'correction',
      'sample',
      'order_confirmed',
      'order_cancelled',
      'return_restocked'
    )
  ),
  note text,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_movements_delta_matches_quantities
    CHECK (qty_after = qty_before + delta),
  CONSTRAINT stock_movements_nonzero_delta_except_opening
    CHECK (delta <> 0 OR reason = 'opening_balance')
);

CREATE INDEX IF NOT EXISTS stock_movements_variant_id_idx
  ON public.stock_movements (variant_id);
CREATE INDEX IF NOT EXISTS stock_movements_created_at_idx
  ON public.stock_movements (created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_order_id_idx
  ON public.stock_movements (order_id)
  WHERE order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_order_cancelled_once_idx
  ON public.stock_movements (order_id, variant_id)
  WHERE reason = 'order_cancelled' AND order_id IS NOT NULL;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stock_movements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.stock_movements TO authenticated, service_role;
DROP POLICY IF EXISTS "Admins can read stock movements" ON public.stock_movements;
CREATE POLICY "Admins can read stock movements"
  ON public.stock_movements
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_current_user_admin()));

INSERT INTO public.stock_movements (
  variant_id,
  delta,
  qty_before,
  qty_after,
  reason,
  note
)
SELECT
  variant.id,
  variant.stock,
  0,
  variant.stock,
  'opening_balance',
  'Opening balance at inventory migration'
FROM public.product_variants AS variant
WHERE NOT EXISTS (
  SELECT 1
  FROM public.stock_movements AS movement
  WHERE movement.variant_id = variant.id
    AND movement.reason = 'opening_balance'
);

CREATE OR REPLACE FUNCTION public.apply_stock_change(
  p_variant_id uuid,
  p_delta integer,
  p_reason text,
  p_note text,
  p_order_id uuid,
  p_actor_id uuid
)
RETURNS TABLE(qty_before integer, qty_after integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  current_stock integer;
  resulting_stock integer;
BEGIN
  IF p_delta = 0 AND p_reason <> 'opening_balance' THEN
    RAISE EXCEPTION 'Stock change must be a non-zero integer';
  END IF;
  IF p_reason IS NULL OR p_reason NOT IN (
    'opening_balance',
    'restock',
    'damaged',
    'returned',
    'correction',
    'sample',
    'order_confirmed',
    'order_cancelled',
    'return_restocked'
  ) THEN
    RAISE EXCEPTION 'Invalid stock movement reason';
  END IF;
  IF (p_reason = 'order_confirmed' AND p_delta >= 0)
    OR (p_reason IN ('order_cancelled', 'return_restocked') AND p_delta <= 0)
    OR (p_reason = 'opening_balance' AND p_delta < 0) THEN
    RAISE EXCEPTION 'Invalid stock movement direction';
  END IF;
  IF p_reason <> 'opening_balance' AND p_actor_id IS NULL THEN
    RAISE EXCEPTION 'A stock movement actor is required';
  END IF;

  SELECT variant.stock
  INTO current_stock
  FROM public.product_variants AS variant
  WHERE variant.id = p_variant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    IF p_reason = 'order_confirmed' THEN
      RAISE EXCEPTION 'Missing variant for order item';
    END IF;
    RAISE EXCEPTION 'Missing variant for stock change';
  END IF;

  IF p_delta > 2147483647 - current_stock THEN
    RAISE EXCEPTION 'Stock quantity exceeds the supported limit';
  END IF;
  resulting_stock := current_stock + p_delta;
  IF resulting_stock < 0 THEN
    IF p_reason = 'order_confirmed' THEN
      RAISE EXCEPTION 'Insufficient stock or missing variant for order item';
    END IF;
    RAISE EXCEPTION 'Only % in stock, can''t remove %', current_stock, abs(p_delta::bigint);
  END IF;

  UPDATE public.product_variants AS variant
  SET stock = resulting_stock,
      updated_at = now()
  WHERE variant.id = p_variant_id;

  INSERT INTO public.stock_movements (
    variant_id,
    delta,
    qty_before,
    qty_after,
    reason,
    note,
    order_id,
    created_by
  )
  VALUES (
    p_variant_id,
    p_delta,
    current_stock,
    resulting_stock,
    p_reason,
    p_note,
    p_order_id,
    p_actor_id
  );

  PERFORM realtime.send(
    payload => jsonb_build_object('variant_id', p_variant_id, 'quantity', resulting_stock),
    event => 'stock_updated',
    topic => 'admin:product-stock',
    private => true
  );

  RETURN QUERY SELECT current_stock, resulting_stock;
END;
$function$;

ALTER FUNCTION public.apply_stock_change(uuid, integer, text, text, uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.apply_stock_change(uuid, integer, text, text, uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_variant_id uuid,
  p_delta integer,
  p_reason text,
  p_note text DEFAULT NULL,
  p_order_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  actor_id uuid := auth.uid();
  resulting_stock integer;
BEGIN
  IF actor_id IS NULL OR NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Only active admins can adjust stock';
  END IF;
  IF p_reason NOT IN ('restock', 'damaged', 'returned', 'correction', 'sample') THEN
    RAISE EXCEPTION 'Invalid manual stock adjustment reason';
  END IF;
  IF p_delta = 0 THEN
    RAISE EXCEPTION 'Stock change must be a non-zero integer';
  END IF;

  SELECT change.qty_after
  INTO resulting_stock
  FROM public.apply_stock_change(
    p_variant_id,
    p_delta,
    p_reason,
    p_note,
    p_order_id,
    actor_id
  ) AS change;

  RETURN resulting_stock;
END;
$function$;

ALTER FUNCTION public.adjust_stock(uuid, integer, text, text, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.adjust_stock(uuid, integer, text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, integer, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.confirm_order_and_decrement_stock(
  p_order_id uuid,
  p_actor_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  current_status text;
  order_line record;
  previous_stock integer;
  stock_threshold integer;
  updated_stock integer;
  updated_product_id uuid;
  product_title text;
BEGIN
  SELECT order_row.fulfillment_status
  INTO current_status
  FROM public.orders AS order_row
  WHERE order_row.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF current_status <> 'pending' THEN
    RAISE EXCEPTION 'Order is no longer pending';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.order_items AS item WHERE item.order_id = p_order_id) THEN
    RAISE EXCEPTION 'Order has no items to confirm';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.order_items AS item
    WHERE item.order_id = p_order_id
      AND item.variant_id IS NULL
  ) THEN
    RAISE EXCEPTION 'An order item has no linked variant; correct it before confirming';
  END IF;

  FOR order_line IN
    SELECT item.variant_id, SUM(item.quantity)::integer AS quantity
    FROM public.order_items AS item
    WHERE item.order_id = p_order_id
    GROUP BY item.variant_id
    ORDER BY item.variant_id
  LOOP
    SELECT
      change.qty_before,
      change.qty_after,
      variant.product_id,
      COALESCE(variant.low_stock_threshold, 10)
    INTO previous_stock, updated_stock, updated_product_id, stock_threshold
    FROM public.apply_stock_change(
      order_line.variant_id,
      -order_line.quantity,
      'order_confirmed',
      NULL,
      p_order_id,
      p_actor_id
    ) AS change
    JOIN public.product_variants AS variant
      ON variant.id = order_line.variant_id;

    SELECT product.name
    INTO product_title
    FROM public.products AS product
    WHERE product.id = updated_product_id;

    IF previous_stock > stock_threshold AND updated_stock <= stock_threshold THEN
      INSERT INTO public.admin_notifications (recipient_id, kind, title, message, href)
      SELECT profile.id, 'low_stock', 'Low stock',
        COALESCE(product_title, 'A product') || ' is low on stock (' || updated_stock::text || ' left).',
        '/admin/products'
      FROM public.profiles AS profile
      WHERE profile.is_admin IS TRUE;
    END IF;
  END LOOP;

  UPDATE public.orders
  SET fulfillment_status = 'confirmed', updated_at = now()
  WHERE id = p_order_id;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (p_actor_id, 'confirmed', 'order', p_order_id::text, '{}'::jsonb);

  RETURN 'confirmed';
END;
$function$;

ALTER FUNCTION public.confirm_order_and_decrement_stock(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.confirm_order_and_decrement_stock(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_and_decrement_stock(uuid, uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_order_and_request_refund(
  p_order_id uuid,
  p_customer_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS TABLE(refund_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  order_row public.orders%ROWTYPE;
  order_line record;
  original_total bigint;
  reserved_total bigint;
  new_refund_id uuid;
BEGIN
  SELECT order_record.*
  INTO order_row
  FROM public.orders AS order_record
  WHERE order_record.id = p_order_id
  FOR UPDATE;
  IF NOT FOUND OR order_row.user_id IS DISTINCT FROM p_customer_id THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF order_row.fulfillment_status NOT IN ('pending', 'confirmed', 'processing') THEN
    RAISE EXCEPTION 'This order can no longer be cancelled';
  END IF;
  IF order_row.payment_method = 'razorpay'
    AND (order_row.status <> 'paid' OR order_row.razorpay_payment_id IS NULL) THEN
    RAISE EXCEPTION 'Only paid online orders can be cancelled here';
  END IF;

  IF order_row.payment_method = 'razorpay' THEN
    IF p_reason IS NULL OR length(btrim(p_reason)) < 2 OR length(btrim(p_reason)) > 1000 THEN
      RAISE EXCEPTION 'A cancellation reason is required';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.refunds AS refund
      WHERE refund.order_id = p_order_id
        AND refund.status IN ('requested', 'approved')
    ) THEN
      RAISE EXCEPTION 'An active refund request already exists for this order';
    END IF;

    SELECT invoice.total_paise
    INTO original_total
    FROM public.invoices AS invoice
    WHERE invoice.order_id = p_order_id
    FOR UPDATE;
    IF NOT FOUND THEN
      original_total := round(order_row.amount * 100)::bigint;
    END IF;

    SELECT COALESCE(SUM(refund.amount_paise), 0)
    INTO reserved_total
    FROM public.refunds AS refund
    WHERE refund.order_id = p_order_id
      AND refund.status <> 'rejected';
    IF original_total <= reserved_total THEN
      RAISE EXCEPTION 'There is no remaining refundable balance for this order';
    END IF;

    INSERT INTO public.refunds (
      order_id,
      amount_paise,
      reason,
      requested_by,
      status,
      refund_type
    )
    VALUES (
      p_order_id,
      original_total - reserved_total,
      btrim(p_reason),
      p_customer_id,
      'requested',
      'cancellation'
    )
    RETURNING id INTO new_refund_id;

    refund_id := new_refund_id;
  ELSE
    IF order_row.fulfillment_status IN ('confirmed', 'processing') THEN
      IF NOT EXISTS (
        SELECT 1
        FROM public.order_items AS item
        WHERE item.order_id = p_order_id
      ) THEN
        RAISE EXCEPTION 'Order has no items to restore stock';
      END IF;
      IF EXISTS (
        SELECT 1
        FROM public.order_items AS item
        WHERE item.order_id = p_order_id
          AND item.variant_id IS NULL
      ) THEN
        RAISE EXCEPTION 'An order item has no linked variant; cannot restore stock';
      END IF;

      FOR order_line IN
        SELECT item.variant_id, SUM(item.quantity)::integer AS quantity
        FROM public.order_items AS item
        WHERE item.order_id = p_order_id
        GROUP BY item.variant_id
        ORDER BY item.variant_id
      LOOP
        PERFORM 1
        FROM public.apply_stock_change(
          order_line.variant_id,
          order_line.quantity,
          'order_cancelled',
          'Restocked after cancellation before shipment',
          p_order_id,
          p_customer_id
        );
      END LOOP;
    END IF;

    UPDATE public.orders AS order_record
    SET fulfillment_status = 'cancelled', updated_at = now()
    WHERE order_record.id = p_order_id;
    refund_id := NULL;
  END IF;

  RETURN NEXT;
END;
$function$;

ALTER FUNCTION public.cancel_order_and_request_refund(uuid, uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.cancel_order_and_request_refund(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_and_request_refund(uuid, uuid, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.approve_cancellation_and_restore_stock(
  p_refund_id uuid,
  p_admin_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  refund_row public.refunds%ROWTYPE;
  order_row public.orders%ROWTYPE;
  order_line record;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = p_admin_id
      AND profile.is_admin IS TRUE
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Only active admins can approve cancellation requests';
  END IF;

  SELECT refund.*
  INTO refund_row
  FROM public.refunds AS refund
  WHERE refund.id = p_refund_id
  FOR UPDATE;
  IF NOT FOUND OR refund_row.status <> 'requested' THEN
    RAISE EXCEPTION 'This refund request can no longer be changed';
  END IF;
  IF refund_row.refund_type <> 'cancellation' THEN
    RAISE EXCEPTION 'This refund request is not a cancellation';
  END IF;

  SELECT order_record.*
  INTO order_row
  FROM public.orders AS order_record
  WHERE order_record.id = refund_row.order_id
  FOR UPDATE;
  IF NOT FOUND
    OR order_row.payment_method <> 'razorpay'
    OR order_row.status <> 'paid'
    OR order_row.razorpay_payment_id IS NULL
    OR order_row.fulfillment_status IN ('shipped', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'This order can no longer be cancelled';
  END IF;

  IF order_row.fulfillment_status IN ('confirmed', 'processing') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.order_items AS item
      WHERE item.order_id = order_row.id
    ) THEN
      RAISE EXCEPTION 'Order has no items to restore stock';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.order_items AS item
      WHERE item.order_id = order_row.id
        AND item.variant_id IS NULL
    ) THEN
      RAISE EXCEPTION 'An order item has no linked variant; cannot restore stock';
    END IF;

    FOR order_line IN
      SELECT item.variant_id, SUM(item.quantity)::integer AS quantity
      FROM public.order_items AS item
      WHERE item.order_id = order_row.id
      GROUP BY item.variant_id
      ORDER BY item.variant_id
    LOOP
      PERFORM 1
      FROM public.apply_stock_change(
        order_line.variant_id,
        order_line.quantity,
        'order_cancelled',
        'Restocked after cancellation approval before shipment',
        order_row.id,
        p_admin_id
      );
    END LOOP;
  END IF;

  UPDATE public.refunds AS refund
  SET status = 'approved',
      approved_by = p_admin_id,
      updated_at = now()
  WHERE refund.id = refund_row.id
    AND refund.status = 'requested';

  UPDATE public.orders AS order_record
  SET fulfillment_status = 'cancelled',
      updated_at = now()
  WHERE order_record.id = order_row.id
    AND order_record.fulfillment_status IN ('pending', 'confirmed', 'processing');

  RETURN 'approved';
END;
$function$;

ALTER FUNCTION public.approve_cancellation_and_restore_stock(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.approve_cancellation_and_restore_stock(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_cancellation_and_restore_stock(uuid, uuid)
  TO service_role;
