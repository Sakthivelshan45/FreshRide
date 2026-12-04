CREATE OR REPLACE VIEW public.admin_inventory_variant_stock AS
SELECT
  variant.id AS variant_id,
  variant.product_id,
  product.name AS product_name,
  variant.name AS variant_name,
  variant.sku,
  COALESCE(variant.image_url, product_image.url) AS image_url,
  variant.price,
  variant.updated_at AS stock_updated_at,
  variant.stock::bigint AS available,
  COALESCE(demand.committed, 0)::bigint AS committed,
  variant.stock::bigint + COALESCE(demand.committed, 0)::bigint AS on_hand,
  COALESCE(demand.pending_demand, 0)::bigint AS pending_demand,
  COALESCE(variant.low_stock_threshold, 10) AS reorder_at,
  CASE
    WHEN variant.stock <= 0 THEN 'out'
    WHEN variant.stock <= COALESCE(variant.low_stock_threshold, 10) THEN 'low'
    ELSE 'in_stock'
  END AS status,
  COALESCE(demand.pending_demand, 0) > variant.stock AS pending_demand_warning
FROM public.product_variants AS variant
JOIN public.products AS product
  ON product.id = variant.product_id
LEFT JOIN LATERAL (
  SELECT
    SUM(item.quantity) FILTER (
      WHERE order_record.fulfillment_status IN ('confirmed', 'processing')
    ) AS committed,
    SUM(item.quantity) FILTER (
      WHERE order_record.fulfillment_status = 'pending'
    ) AS pending_demand
  FROM public.order_items AS item
  JOIN public.orders AS order_record
    ON order_record.id = item.order_id
  WHERE item.variant_id = variant.id
) AS demand ON true
LEFT JOIN LATERAL (
  SELECT image.url
  FROM public.product_images AS image
  WHERE image.product_id = product.id
  ORDER BY image.is_primary DESC, image.sort_order, image.created_at
  LIMIT 1
) AS product_image ON true;

CREATE OR REPLACE VIEW public.admin_inventory_daily_movements AS
SELECT
  movement.created_at::date AS movement_date,
  COUNT(*)::bigint AS movement_count,
  SUM(ABS(movement.delta::bigint)) AS units_moved,
  SUM(movement.delta::bigint) AS net_change
FROM public.stock_movements AS movement
WHERE movement.reason <> 'opening_balance'
GROUP BY movement.created_at::date;

CREATE OR REPLACE VIEW public.admin_inventory_top_movers_30d AS
SELECT
  variant.id AS variant_id,
  variant.product_id,
  product.name AS product_name,
  variant.name AS variant_name,
  variant.sku,
  SUM(ABS(movement.delta::bigint)) AS units_moved
FROM public.stock_movements AS movement
JOIN public.product_variants AS variant
  ON variant.id = movement.variant_id
JOIN public.products AS product
  ON product.id = variant.product_id
WHERE movement.reason <> 'opening_balance'
  AND movement.created_at >= now() - interval '30 days'
GROUP BY variant.id, variant.product_id, product.name, variant.name, variant.sku
ORDER BY units_moved DESC, product.name, variant.name;

CREATE OR REPLACE VIEW public.admin_inventory_unrestored_cancellations AS
SELECT
  order_record.id AS order_id,
  order_record.order_number,
  order_record.customer_name,
  order_record.updated_at AS cancelled_at,
  item.variant_id,
  COALESCE(product.name, item.product_name) AS product_name,
  COALESCE(variant.name, item.variant_name) AS variant_name,
  variant.sku,
  SUM(item.quantity)::bigint AS quantity
FROM public.orders AS order_record
JOIN public.admin_activity_log AS confirmation
  ON confirmation.entity_type = 'order'
  AND confirmation.entity_id = order_record.id::text
  AND confirmation.action = 'confirmed'
JOIN public.order_items AS item
  ON item.order_id = order_record.id
LEFT JOIN public.product_variants AS variant
  ON variant.id = item.variant_id
LEFT JOIN public.products AS product
  ON product.id = variant.product_id
WHERE order_record.fulfillment_status = 'cancelled'
  AND NOT EXISTS (
    SELECT 1
    FROM public.stock_movements AS movement
    WHERE movement.order_id = order_record.id
      AND movement.variant_id = item.variant_id
      AND movement.reason = 'order_cancelled'
  )
GROUP BY
  order_record.id,
  order_record.order_number,
  order_record.customer_name,
  order_record.updated_at,
  item.variant_id,
  COALESCE(product.name, item.product_name),
  COALESCE(variant.name, item.variant_name),
  variant.sku;

REVOKE ALL ON public.admin_inventory_variant_stock FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_inventory_daily_movements FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_inventory_top_movers_30d FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_inventory_unrestored_cancellations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_inventory_variant_stock TO service_role;
GRANT SELECT ON public.admin_inventory_daily_movements TO service_role;
GRANT SELECT ON public.admin_inventory_top_movers_30d TO service_role;
GRANT SELECT ON public.admin_inventory_unrestored_cancellations TO service_role;
