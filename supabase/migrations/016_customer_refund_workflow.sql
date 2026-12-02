ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

UPDATE public.orders
SET delivered_at = updated_at
WHERE fulfillment_status = 'delivered'
  AND delivered_at IS NULL;

CREATE OR REPLACE FUNCTION public.stamp_order_delivered_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.fulfillment_status = 'delivered' AND NEW.delivered_at IS NULL THEN
    NEW.delivered_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS orders_stamp_delivered_at ON public.orders;
CREATE TRIGGER orders_stamp_delivered_at
BEFORE INSERT OR UPDATE OF fulfillment_status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.stamp_order_delivered_at();

ALTER TABLE public.refunds
  ADD COLUMN IF NOT EXISTS payment_reference text;

ALTER TABLE public.refunds
  DROP CONSTRAINT IF EXISTS refunds_payment_reference_length_check,
  ADD CONSTRAINT refunds_payment_reference_length_check
    CHECK (payment_reference IS NULL OR length(btrim(payment_reference)) BETWEEN 1 AND 160);

CREATE OR REPLACE FUNCTION public.request_order_refund(
  p_order_id uuid,
  p_amount_paise bigint,
  p_reason text,
  p_requested_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  original_total bigint;
  reserved_total bigint;
  refund_id uuid;
BEGIN
  IF p_amount_paise <= 0 OR p_reason IS NULL OR length(btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Refund amount and reason are required';
  END IF;

  SELECT i.total_paise
  INTO original_total
  FROM public.invoices AS i
  WHERE i.order_id = p_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'An issued invoice is required before requesting a refund';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.refunds AS r
    WHERE r.order_id = p_order_id
      AND r.status IN ('requested', 'approved')
  ) THEN
    RAISE EXCEPTION 'An active refund request already exists for this order';
  END IF;

  SELECT COALESCE(SUM(r.amount_paise), 0)
  INTO reserved_total
  FROM public.refunds AS r
  WHERE r.order_id = p_order_id
    AND r.status <> 'rejected';

  IF reserved_total + p_amount_paise > original_total THEN
    RAISE EXCEPTION 'Refund amount exceeds the remaining invoice balance';
  END IF;

  INSERT INTO public.refunds (order_id, amount_paise, reason, requested_by, status)
  VALUES (p_order_id, p_amount_paise, btrim(p_reason), p_requested_by, 'requested')
  RETURNING id INTO refund_id;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (p_requested_by, 'requested', 'refund', refund_id::text, jsonb_build_object('amount_paise', p_amount_paise, 'order_id', p_order_id));

  RETURN refund_id;
END;
$function$;

ALTER FUNCTION public.request_order_refund(uuid, bigint, text, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.request_order_refund(uuid, bigint, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_order_refund(uuid, bigint, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.request_customer_order_refund(
  p_order_id uuid,
  p_customer_id uuid,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  order_row public.orders%ROWTYPE;
  original_total bigint;
  reserved_total bigint;
  refund_id uuid;
BEGIN
  IF p_customer_id IS NULL OR p_reason IS NULL OR length(btrim(p_reason)) < 2 OR length(btrim(p_reason)) > 1000 THEN
    RAISE EXCEPTION 'A valid customer and refund reason are required';
  END IF;

  SELECT o.*
  INTO order_row
  FROM public.orders AS o
  WHERE o.id = p_order_id
  FOR UPDATE;
  IF NOT FOUND OR order_row.user_id IS DISTINCT FROM p_customer_id THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF order_row.fulfillment_status <> 'delivered' THEN
    RAISE EXCEPTION 'Return requests are only available after delivery';
  END IF;
  IF order_row.delivered_at IS NULL
    OR order_row.delivered_at > now()
    OR order_row.delivered_at < now() - interval '7 days' THEN
    RAISE EXCEPTION 'The 7-day return window has expired';
  END IF;
  IF order_row.payment_method = 'razorpay'
    AND (order_row.status <> 'paid' OR order_row.razorpay_payment_id IS NULL) THEN
    RAISE EXCEPTION 'Only successfully paid online orders can be refunded';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.refunds AS r
    WHERE r.order_id = p_order_id
      AND r.status IN ('requested', 'approved')
  ) THEN
    RAISE EXCEPTION 'An active refund request already exists for this order';
  END IF;

  SELECT i.total_paise
  INTO original_total
  FROM public.invoices AS i
  WHERE i.order_id = p_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    original_total := round(order_row.amount * 100)::bigint;
  END IF;

  SELECT COALESCE(SUM(r.amount_paise), 0)
  INTO reserved_total
  FROM public.refunds AS r
  WHERE r.order_id = p_order_id
    AND r.status <> 'rejected';
  IF original_total <= reserved_total THEN
    RAISE EXCEPTION 'There is no remaining refundable balance for this order';
  END IF;

  INSERT INTO public.refunds (order_id, amount_paise, reason, requested_by, status)
  VALUES (
    p_order_id,
    original_total - reserved_total,
    btrim(p_reason),
    p_customer_id,
    'requested'
  )
  RETURNING id INTO refund_id;

  RETURN refund_id;
END;
$function$;

ALTER FUNCTION public.request_customer_order_refund(uuid, uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.request_customer_order_refund(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_customer_order_refund(uuid, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_order_and_request_refund(
  p_order_id uuid,
  p_customer_id uuid
)
RETURNS TABLE(refund_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  order_row public.orders%ROWTYPE;
  original_total bigint;
  reserved_total bigint;
BEGIN
  SELECT o.*
  INTO order_row
  FROM public.orders AS o
  WHERE o.id = p_order_id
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
    IF EXISTS (
      SELECT 1
      FROM public.refunds AS r
      WHERE r.order_id = p_order_id
        AND r.status IN ('requested', 'approved')
    ) THEN
      RAISE EXCEPTION 'An active refund request already exists for this order';
    END IF;

    SELECT i.total_paise
    INTO original_total
    FROM public.invoices AS i
    WHERE i.order_id = p_order_id
    FOR UPDATE;
    IF NOT FOUND THEN
      original_total := round(order_row.amount * 100)::bigint;
    END IF;
    SELECT COALESCE(SUM(r.amount_paise), 0)
    INTO reserved_total
    FROM public.refunds AS r
    WHERE r.order_id = p_order_id
      AND r.status <> 'rejected';
    IF original_total <= reserved_total THEN
      RAISE EXCEPTION 'There is no remaining refundable balance for this order';
    END IF;
  END IF;

  UPDATE public.orders AS o
  SET fulfillment_status = 'cancelled', updated_at = now()
  WHERE o.id = p_order_id;

  IF order_row.payment_method = 'razorpay' THEN
    INSERT INTO public.refunds (order_id, amount_paise, reason, requested_by, status)
    VALUES (
      p_order_id,
      original_total - reserved_total,
      'Order cancelled before shipment',
      p_customer_id,
      'approved'
    )
    RETURNING id INTO refund_id;
  ELSE
    refund_id := NULL;
  END IF;

  RETURN NEXT;
END;
$function$;

ALTER FUNCTION public.cancel_order_and_request_refund(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.cancel_order_and_request_refund(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_and_request_refund(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.issue_gst_credit_note_after_manual_refund(
  p_refund_id uuid,
  p_issue_date date,
  p_prefix text,
  p_data jsonb,
  p_created_by uuid,
  p_payment_reference text
)
RETURNS TABLE(issued_credit_note_id uuid, credit_note_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF p_payment_reference IS NULL OR length(btrim(p_payment_reference)) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION 'A valid payment reference is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = p_created_by
      AND p.is_admin IS TRUE
      AND p.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'An active administrator is required to complete a refund';
  END IF;

  UPDATE public.refunds AS r
  SET payment_reference = btrim(p_payment_reference)
  WHERE r.id = p_refund_id
    AND r.status = 'approved';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only approved refunds can be completed';
  END IF;

  RETURN QUERY
  SELECT c.issued_credit_note_id, c.credit_note_number
  FROM public.issue_gst_credit_note(p_refund_id, p_issue_date, p_prefix, p_data, p_created_by) AS c;
END;
$function$;

ALTER FUNCTION public.issue_gst_credit_note_after_manual_refund(uuid, date, text, jsonb, uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.issue_gst_credit_note_after_manual_refund(uuid, date, text, jsonb, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_gst_credit_note_after_manual_refund(uuid, date, text, jsonb, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.complete_refund_without_credit_note(
  p_refund_id uuid,
  p_payment_reference text,
  p_created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  refund_order_id uuid;
  refund_amount bigint;
  refund_status text;
  order_amount bigint;
  completed_total bigint;
BEGIN
  IF p_payment_reference IS NULL OR length(btrim(p_payment_reference)) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION 'A valid payment reference is required';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = p_created_by
      AND p.is_admin IS TRUE
      AND p.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'An active administrator is required to complete a refund';
  END IF;

  SELECT r.order_id, r.amount_paise, r.status
  INTO refund_order_id, refund_amount, refund_status
  FROM public.refunds AS r
  WHERE r.id = p_refund_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund request not found';
  END IF;
  IF refund_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved refunds can be completed';
  END IF;

  SELECT round(o.amount * 100)::bigint
  INTO order_amount
  FROM public.orders AS o
  WHERE o.id = refund_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund order not found';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.invoices AS i
    WHERE i.order_id = refund_order_id
  ) THEN
    RAISE EXCEPTION 'An invoice exists; complete this refund with its GST credit note';
  END IF;

  UPDATE public.refunds AS r
  SET status = 'refunded',
      payment_reference = btrim(p_payment_reference),
      processed_at = now(),
      updated_at = now()
  WHERE r.id = p_refund_id;

  SELECT COALESCE(SUM(r.amount_paise), 0)
  INTO completed_total
  FROM public.refunds AS r
  WHERE r.order_id = refund_order_id
    AND r.status = 'refunded';

  IF completed_total >= order_amount THEN
    UPDATE public.orders AS o
    SET fulfillment_status = 'refunded', updated_at = now()
    WHERE o.id = refund_order_id;
    UPDATE public.payments AS p
    SET status = 'refunded'
    WHERE p.order_id = refund_order_id
      AND p.status <> 'refunded';
    INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
    VALUES (p_created_by, 'refunded', 'order', refund_order_id::text, jsonb_build_object('amount_paise', completed_total));
  END IF;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_created_by,
    'refunded',
    'refund',
    p_refund_id::text,
    jsonb_build_object('order_id', refund_order_id, 'amount_paise', refund_amount)
  );

  RETURN p_refund_id;
END;
$function$;

ALTER FUNCTION public.complete_refund_without_credit_note(uuid, text, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.complete_refund_without_credit_note(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_refund_without_credit_note(uuid, text, uuid) TO service_role;
