ALTER TABLE public.refunds
  ADD COLUMN IF NOT EXISTS refund_type text NOT NULL DEFAULT 'refund'
  CHECK (refund_type IN ('refund', 'cancellation'));

UPDATE public.refunds
SET refund_type = 'cancellation'
WHERE reason = 'Order cancelled before shipment';

DO $do$
DECLARE
  function_record record;
BEGIN
  FOR function_record IN
    SELECT p.oid
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'cancel_order_and_request_refund'
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS %s', function_record.oid::regprocedure);
  END LOOP;
END;
$do$;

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
  original_total bigint;
  reserved_total bigint;
  new_refund_id uuid;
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
    IF p_reason IS NULL OR length(btrim(p_reason)) < 2 OR length(btrim(p_reason)) > 1000 THEN
      RAISE EXCEPTION 'A cancellation reason is required';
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
    UPDATE public.orders AS o
    SET fulfillment_status = 'cancelled', updated_at = now()
    WHERE o.id = p_order_id;
    refund_id := NULL;
  END IF;

  RETURN NEXT;
END;
$function$;

ALTER FUNCTION public.cancel_order_and_request_refund(uuid, uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.cancel_order_and_request_refund(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_order_and_request_refund(uuid, uuid, text) TO service_role;
