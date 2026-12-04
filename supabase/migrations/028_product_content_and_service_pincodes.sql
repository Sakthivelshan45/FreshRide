ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS product_content jsonb
  CHECK (product_content IS NULL OR jsonb_typeof(product_content) = 'object');

CREATE TABLE IF NOT EXISTS public.service_pincodes (
  pincode character(6) PRIMARY KEY
    CHECK (pincode ~ '^[0-9]{6}$'),
  min_days integer NOT NULL CHECK (min_days BETWEEN 1 AND 60),
  max_days integer NOT NULL CHECK (max_days BETWEEN min_days AND 60),
  active boolean NOT NULL DEFAULT true
);

ALTER TABLE public.service_pincodes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.service_pincodes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.service_pincodes TO authenticated, service_role;

DROP POLICY IF EXISTS "Admins can manage serviceable pincodes" ON public.service_pincodes;
CREATE POLICY "Admins can manage serviceable pincodes"
  ON public.service_pincodes
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));
