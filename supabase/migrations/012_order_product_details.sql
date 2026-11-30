ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS product_name TEXT;

UPDATE public.order_items AS item
SET product_name = product.name
FROM public.product_variants AS variant
JOIN public.products AS product ON product.id = variant.product_id
WHERE item.variant_id = variant.id
  AND (item.product_name IS NULL OR item.product_name = '');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'order_items'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.order_items;
  END IF;
END;
$$;
