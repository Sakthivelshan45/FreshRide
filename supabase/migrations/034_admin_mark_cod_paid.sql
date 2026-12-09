CREATE OR REPLACE FUNCTION public.admin_mark_cod_order_paid(
  p_order_id uuid,
  p_actor_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  order_row record;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = p_actor_id
      AND profile.is_admin IS TRUE
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Active admin access is required.'
      USING ERRCODE = '42501';
  END IF;

  SELECT
    order_record.id,
    order_record.status,
    order_record.payment_method,
    order_record.fulfillment_status,
    order_record.total
  INTO order_row
  FROM public.orders AS order_record
  WHERE order_record.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.'
      USING ERRCODE = 'P0002';
  END IF;

  IF order_row.payment_method <> 'cod'
    OR order_row.fulfillment_status IN ('cancelled', 'refunded') THEN
    RAISE EXCEPTION 'This order cannot be marked paid.'
      USING ERRCODE = 'P0001';
  END IF;

  IF order_row.status = 'paid' THEN
    RETURN 'already_paid';
  END IF;

  IF order_row.status <> 'created' THEN
    RAISE EXCEPTION 'This order cannot be marked paid.'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.orders
  SET status = 'paid',
      updated_at = pg_catalog.now()
  WHERE id = p_order_id;

  INSERT INTO public.admin_activity_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  ) VALUES (
    p_actor_id,
    'cod_payment_received',
    'order',
    p_order_id::text,
    pg_catalog.jsonb_build_object(
      'from_status', order_row.status,
      'to_status', 'paid',
      'payment_method', order_row.payment_method,
      'amount', order_row.total
    )
  );

  RETURN 'paid';
END;
$function$;

ALTER FUNCTION public.admin_mark_cod_order_paid(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.admin_mark_cod_order_paid(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_mark_cod_order_paid(uuid, uuid) TO service_role;
