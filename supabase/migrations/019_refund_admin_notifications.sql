ALTER TABLE public.admin_notifications
  DROP CONSTRAINT IF EXISTS admin_notifications_kind_check;

ALTER TABLE public.admin_notifications
  ADD CONSTRAINT admin_notifications_kind_check
  CHECK (kind IN ('new_order', 'new_enquiry', 'low_stock', 'failed_payment', 'refund_request'));

CREATE OR REPLACE FUNCTION public.notify_admins_of_refund_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  order_number text;
BEGIN
  IF NEW.status <> 'requested' THEN
    RETURN NEW;
  END IF;

  SELECT o.order_number
  INTO order_number
  FROM public.orders AS o
  WHERE o.id = NEW.order_id;

  INSERT INTO public.admin_notifications (recipient_id, kind, title, message, href)
  SELECT
    p.id,
    'refund_request',
    'Refund request needs review',
    'A refund request for order ' || COALESCE(order_number, 'unknown') || ' is awaiting your decision.',
    '/admin/refunds'
  FROM public.profiles AS p
  WHERE p.is_admin IS TRUE
    AND p.is_active IS TRUE;

  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.notify_admins_of_refund_request() OWNER TO postgres;

DROP TRIGGER IF EXISTS refunds_notify_admins_of_request ON public.refunds;
CREATE TRIGGER refunds_notify_admins_of_request
AFTER INSERT ON public.refunds
FOR EACH ROW
EXECUTE FUNCTION public.notify_admins_of_refund_request();
