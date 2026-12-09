CREATE TABLE IF NOT EXISTS public.product_variant_costs (
  variant_id UUID PRIMARY KEY REFERENCES public.product_variants(id) ON DELETE CASCADE,
  cost_price NUMERIC(10, 2) NOT NULL CHECK (cost_price >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.product_variant_costs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners can manage product variant costs" ON public.product_variant_costs;
CREATE POLICY "Owners can manage product variant costs"
  ON public.product_variant_costs
  FOR ALL
  TO authenticated
  USING ((SELECT public.current_admin_role()) = 'owner')
  WITH CHECK ((SELECT public.current_admin_role()) = 'owner');

REVOKE ALL ON TABLE public.product_variant_costs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_variant_costs TO authenticated;
GRANT ALL ON TABLE public.product_variant_costs TO service_role;
