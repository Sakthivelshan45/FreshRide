CREATE TABLE IF NOT EXISTS public.pincode_geo (
  pincode text PRIMARY KEY CHECK (pincode ~ '^[0-9]{6}$'),
  city text,
  district text,
  state text NOT NULL,
  lat numeric(9, 6) NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng numeric(9, 6) NOT NULL CHECK (lng BETWEEN -180 AND 180)
);

ALTER TABLE public.pincode_geo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pincode_geo FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.pincode_geo TO authenticated;
GRANT ALL ON TABLE public.pincode_geo TO service_role;

DROP POLICY IF EXISTS "Active admins can read pincode geodata" ON public.pincode_geo;
CREATE POLICY "Active admins can read pincode geodata"
  ON public.pincode_geo
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.is_admin IS TRUE
        AND profile.is_active IS TRUE
    )
  );

CREATE OR REPLACE VIEW public.admin_sales_map_orders AS
WITH state_centroids (state_key, lat, lng) AS (
  VALUES
    ('ANDAMANANDNICOBARISLANDS', 11.7401::numeric, 92.6586::numeric),
    ('ANDHRAPRADESH', 15.9129::numeric, 79.7400::numeric),
    ('ARUNACHALPRADESH', 28.2180::numeric, 94.7278::numeric),
    ('ARUNANCHALPRADESH', 28.2180::numeric, 94.7278::numeric),
    ('ASSAM', 26.2006::numeric, 92.9376::numeric),
    ('BIHAR', 25.0961::numeric, 85.3131::numeric),
    ('CHANDIGARH', 30.7333::numeric, 76.7794::numeric),
    ('CHHATTISGARH', 21.2787::numeric, 81.8661::numeric),
    ('DADRAANDNAGARHAVELIANDDAMANANDDIU', 20.1809::numeric, 73.0169::numeric),
    ('DADRAANDNAGARHAVELI', 20.1809::numeric, 73.0169::numeric),
    ('DAMANANDDIU', 20.4283::numeric, 72.8397::numeric),
    ('DELHI', 28.6139::numeric, 77.2090::numeric),
    ('NCTOFDELHI', 28.6139::numeric, 77.2090::numeric),
    ('NATIONALCAPITALTERRITORYOFDELHI', 28.6139::numeric, 77.2090::numeric),
    ('GOA', 15.2993::numeric, 74.1240::numeric),
    ('GUJARAT', 22.2587::numeric, 71.1924::numeric),
    ('HARYANA', 29.0588::numeric, 76.0856::numeric),
    ('HIMACHALPRADESH', 31.1048::numeric, 77.1734::numeric),
    ('JAMMUANDKASHMIR', 33.7782::numeric, 76.5762::numeric),
    ('JAMMUKASHMIR', 33.7782::numeric, 76.5762::numeric),
    ('JHARKHAND', 23.6102::numeric, 85.2799::numeric),
    ('KARNATAKA', 15.3173::numeric, 75.7139::numeric),
    ('KERALA', 10.8505::numeric, 76.2711::numeric),
    ('LADAKH', 34.1526::numeric, 77.5771::numeric),
    ('LAKSHADWEEP', 10.5667::numeric, 72.6417::numeric),
    ('MADHYAPRADESH', 22.9734::numeric, 78.6569::numeric),
    ('MAHARASHTRA', 19.7515::numeric, 75.7139::numeric),
    ('MANIPUR', 24.6637::numeric, 93.9063::numeric),
    ('MEGHALAYA', 25.4670::numeric, 91.3662::numeric),
    ('MIZORAM', 23.1645::numeric, 92.9376::numeric),
    ('NAGALAND', 26.1584::numeric, 94.5624::numeric),
    ('ODISHA', 20.9517::numeric, 85.0985::numeric),
    ('ORISSA', 20.9517::numeric, 85.0985::numeric),
    ('PUDUCHERRY', 11.9416::numeric, 79.8083::numeric),
    ('PONDICHERRY', 11.9416::numeric, 79.8083::numeric),
    ('PUNJAB', 31.1471::numeric, 75.3412::numeric),
    ('RAJASTHAN', 27.0238::numeric, 74.2179::numeric),
    ('SIKKIM', 27.5330::numeric, 88.5122::numeric),
    ('TAMILNADU', 11.1271::numeric, 78.6569::numeric),
    ('TELANGANA', 18.1124::numeric, 79.0193::numeric),
    ('TRIPURA', 23.9408::numeric, 91.9882::numeric),
    ('UTTARPRADESH', 26.8467::numeric, 80.9462::numeric),
    ('UTTARAKHAND', 30.0668::numeric, 79.0193::numeric),
    ('UTTARANCHAL', 30.0668::numeric, 79.0193::numeric),
    ('WESTBENGAL', 22.9868::numeric, 87.8550::numeric)
),
order_items_summary AS (
  SELECT
    item.order_id,
    SUM(item.quantity)::bigint AS units,
    STRING_AGG(
      item.quantity::text || ' ' || COALESCE(NULLIF(BTRIM(item.product_name), ''), item.variant_name),
      ', '
      ORDER BY item.quantity DESC, COALESCE(NULLIF(BTRIM(item.product_name), ''), item.variant_name)
    ) AS products
  FROM public.order_items AS item
  GROUP BY item.order_id
),
paid_orders AS (
  SELECT
    order_row.id,
    order_row.created_at,
    order_row.total AS total_amount,
    order_row.buyer_business_name,
    order_row.buyer_gstin,
    order_row.shipping_address,
    COALESCE(NULLIF(BTRIM(geo.city), ''), NULLIF(BTRIM(order_row.shipping_address ->> 'city'), '')) AS city,
    COALESCE(NULLIF(BTRIM(geo.district), ''), NULLIF(BTRIM(order_row.shipping_address ->> 'district'), '')) AS district,
    COALESCE(NULLIF(BTRIM(geo.state), ''), NULLIF(BTRIM(order_row.shipping_address ->> 'state'), '')) AS state,
    geo.lat AS pincode_lat,
    geo.lng AS pincode_lng,
    items.units,
    items.products
  FROM public.orders AS order_row
  LEFT JOIN public.pincode_geo AS geo
    ON geo.pincode = REGEXP_REPLACE(COALESCE(order_row.shipping_address ->> 'pincode', ''), '[^0-9]', '', 'g')
  LEFT JOIN order_items_summary AS items ON items.order_id = order_row.id
  WHERE order_row.status = 'paid'
    AND order_row.fulfillment_status NOT IN ('cancelled', 'refunded')
)
SELECT
  paid.id,
  paid.created_at,
  paid.city,
  paid.district,
  paid.state,
  COALESCE(paid.pincode_lat, centroid.lat) AS lat,
  COALESCE(paid.pincode_lng, centroid.lng) AS lng,
  paid.total_amount,
  COALESCE(paid.units, 0)::bigint AS units,
  CASE
    WHEN NULLIF(BTRIM(paid.buyer_business_name), '') IS NOT NULL
      OR NULLIF(BTRIM(paid.buyer_gstin), '') IS NOT NULL
    THEN 'B2B'
    ELSE 'B2C'
  END AS order_type,
  paid.products
FROM paid_orders AS paid
LEFT JOIN state_centroids AS centroid
  ON centroid.state_key = UPPER(REGEXP_REPLACE(COALESCE(paid.state, ''), '[^A-Z]', '', 'g'));

REVOKE ALL ON TABLE public.admin_sales_map_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_sales_map_orders TO service_role;

DROP POLICY IF EXISTS "Active admins can receive sales map events" ON realtime.messages;
CREATE POLICY "Active admins can receive sales map events"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    extension = 'broadcast'
    AND (SELECT realtime.topic()) = 'admin:sales-map'
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = (SELECT auth.uid())
        AND profile.is_admin IS TRUE
        AND profile.is_active IS TRUE
    )
  );

CREATE OR REPLACE FUNCTION public.broadcast_admin_paid_order()
RETURNS trigger
SECURITY DEFINER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.status = 'paid'
    AND NEW.fulfillment_status NOT IN ('cancelled', 'refunded')
    AND (
      TG_OP = 'INSERT'
      OR OLD.status IS DISTINCT FROM 'paid'
      OR OLD.fulfillment_status IN ('cancelled', 'refunded')
    ) THEN
    PERFORM realtime.send(
      pg_catalog.jsonb_build_object('id', NEW.id),
      'paid_order',
      'admin:sales-map',
      true
    );
  ELSIF TG_OP = 'UPDATE'
    AND OLD.status = 'paid'
    AND (
      NEW.status <> 'paid'
      OR NEW.fulfillment_status IN ('cancelled', 'refunded')
    ) THEN
    PERFORM realtime.send(
      pg_catalog.jsonb_build_object('id', NEW.id),
      'order_removed',
      'admin:sales-map',
      true
    );
  END IF;

  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.broadcast_admin_paid_order() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.broadcast_admin_paid_order() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS broadcast_admin_paid_order ON public.orders;
CREATE TRIGGER broadcast_admin_paid_order
  AFTER INSERT OR UPDATE OF status, fulfillment_status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_admin_paid_order();
