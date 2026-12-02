ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_role text
    CHECK (admin_role IN ('owner', 'staff')),
  ADD COLUMN IF NOT EXISTS gstin text
    CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  ADD COLUMN IF NOT EXISTS customer_tags text[]
    CHECK (
      customer_tags IS NULL
      OR customer_tags <@ ARRAY['B2B', 'B2C', 'repeat']::text[]
    );

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS hsn_code text,
  ADD COLUMN IF NOT EXISTS gst_rate_bps integer
    CHECK (gst_rate_bps IS NULL OR gst_rate_bps BETWEEN 0 AND 10000);

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS low_stock_threshold integer
    CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS buyer_gstin text
    CHECK (buyer_gstin IS NULL OR buyer_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  ADD COLUMN IF NOT EXISTS buyer_business_name text,
  ADD COLUMN IF NOT EXISTS courier_name text,
  ADD COLUMN IF NOT EXISTS tracking_url text,
  ADD COLUMN IF NOT EXISTS shipped_at timestamptz,
  ADD COLUMN IF NOT EXISTS estimated_delivery_at date;

ALTER TABLE public.business_enquiries
  ADD COLUMN IF NOT EXISTS buyer_gstin text
    CHECK (buyer_gstin IS NULL OR buyer_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  ADD COLUMN IF NOT EXISTS follow_up_at date,
  ADD COLUMN IF NOT EXISTS admin_notes text,
  ADD COLUMN IF NOT EXISTS quote_number text;

ALTER TABLE public.business_enquiries
  DROP CONSTRAINT IF EXISTS business_enquiries_status_check;
ALTER TABLE public.business_enquiries
  ADD CONSTRAINT business_enquiries_status_check
  CHECK (status IN ('new', 'contacted', 'quoted', 'won', 'lost', 'converted', 'closed'));

CREATE OR REPLACE FUNCTION public.current_admin_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN profile.is_admin IS TRUE THEN COALESCE(profile.admin_role, 'owner')
    ELSE NULL
  END
  FROM public.profiles AS profile
  WHERE profile.id = (SELECT auth.uid());
$function$;

ALTER FUNCTION public.current_admin_role() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.current_admin_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_admin_role() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.prevent_profile_admin_role_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF (
    NEW.is_admin IS DISTINCT FROM OLD.is_admin
    OR NEW.admin_role IS DISTINCT FROM OLD.admin_role
  ) AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the trusted admin service can change administrator access';
  END IF;
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.prevent_profile_admin_role_changes() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.prevent_profile_admin_role_changes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prevent_profile_admin_role_changes ON public.profiles;
CREATE TRIGGER prevent_profile_admin_role_changes
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_admin_role_changes();

CREATE TABLE IF NOT EXISTS public.gst_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id IS TRUE),
  legal_business_name text,
  trade_name text,
  gstin text CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  pan text CHECK (pan IS NULL OR pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  registered_address text,
  state_code text CHECK (state_code IS NULL OR state_code ~ '^[0-9]{2}$'),
  state_name text,
  phone text,
  email text,
  logo_path text,
  bank_details jsonb,
  invoice_prefix text NOT NULL DEFAULT 'FR' CHECK (length(invoice_prefix) BETWEEN 1 AND 3),
  credit_note_prefix text NOT NULL DEFAULT 'CN' CHECK (length(credit_note_prefix) BETWEEN 1 AND 3),
  terms text,
  notes text,
  authorised_signatory_name text,
  product_prices_include_gst boolean NOT NULL DEFAULT false,
  shipping_gst_rate_bps integer CHECK (shipping_gst_rate_bps IS NULL OR shipping_gst_rate_bps BETWEEN 0 AND 10000),
  shipping_prices_include_gst boolean NOT NULL DEFAULT false,
  shipping_hsn_code text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.business_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id IS TRUE),
  store_name text,
  shipping_rates jsonb,
  notification_email text,
  whatsapp_number text,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_sequences (
  financial_year text NOT NULL,
  document_type text NOT NULL CHECK (document_type IN ('invoice', 'credit_note')),
  last_number bigint NOT NULL CHECK (last_number > 0),
  PRIMARY KEY (financial_year, document_type)
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL UNIQUE CHECK (length(invoice_number) <= 16),
  financial_year text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  place_of_supply_state_code text NOT NULL CHECK (place_of_supply_state_code ~ '^[0-9]{2}$'),
  seller_snapshot jsonb NOT NULL,
  buyer_snapshot jsonb NOT NULL,
  subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise bigint NOT NULL CHECK (discount_paise >= 0),
  shipping_paise bigint NOT NULL CHECK (shipping_paise >= 0),
  taxable_value_paise bigint NOT NULL CHECK (taxable_value_paise >= 0),
  cgst_paise bigint NOT NULL CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL CHECK (igst_paise >= 0),
  total_tax_paise bigint NOT NULL CHECK (total_tax_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  total_in_words text NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  line_number integer NOT NULL CHECK (line_number > 0),
  line_type text NOT NULL CHECK (line_type IN ('product', 'shipping')),
  description text NOT NULL,
  hsn_code text,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  taxable_value_paise bigint NOT NULL CHECK (taxable_value_paise >= 0),
  gst_rate_bps integer NOT NULL CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  cgst_paise bigint NOT NULL CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL CHECK (igst_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  UNIQUE (invoice_id, line_number)
);

CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'refunded', 'rejected')),
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  processed_at timestamptz,
  credit_note_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  refund_id uuid NOT NULL UNIQUE REFERENCES public.refunds(id) ON DELETE RESTRICT,
  credit_note_number text NOT NULL UNIQUE CHECK (length(credit_note_number) <= 16),
  financial_year text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL,
  seller_snapshot jsonb NOT NULL,
  buyer_snapshot jsonb NOT NULL,
  taxable_value_paise bigint NOT NULL CHECK (taxable_value_paise >= 0),
  cgst_paise bigint NOT NULL CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL CHECK (igst_paise >= 0),
  total_tax_paise bigint NOT NULL CHECK (total_tax_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  total_in_words text NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.refunds
  ADD CONSTRAINT refunds_credit_note_id_fkey
  FOREIGN KEY (credit_note_id) REFERENCES public.credit_notes(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS public.credit_note_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credit_note_id uuid NOT NULL REFERENCES public.credit_notes(id) ON DELETE RESTRICT,
  line_number integer NOT NULL CHECK (line_number > 0),
  description text NOT NULL,
  hsn_code text,
  quantity integer NOT NULL CHECK (quantity > 0),
  taxable_value_paise bigint NOT NULL CHECK (taxable_value_paise >= 0),
  gst_rate_bps integer NOT NULL CHECK (gst_rate_bps BETWEEN 0 AND 10000),
  cgst_paise bigint NOT NULL CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL CHECK (igst_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  UNIQUE (credit_note_id, line_number)
);

CREATE TABLE IF NOT EXISTS public.quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES public.business_enquiries(id) ON DELETE RESTRICT,
  quote_number text NOT NULL UNIQUE,
  quote_data jsonb NOT NULL,
  subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
  total_tax_paise bigint NOT NULL CHECK (total_tax_paise >= 0),
  total_paise bigint NOT NULL CHECK (total_paise >= 0),
  valid_until date,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('new_order', 'new_enquiry', 'low_stock', 'failed_payment')),
  title text NOT NULL,
  message text NOT NULL,
  href text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invoices_issued_at_idx ON public.invoices (issued_at DESC);
CREATE INDEX IF NOT EXISTS credit_notes_issued_at_idx ON public.credit_notes (issued_at DESC);
CREATE INDEX IF NOT EXISTS refunds_order_id_created_at_idx ON public.refunds (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS business_enquiries_follow_up_at_idx ON public.business_enquiries (follow_up_at);
CREATE INDEX IF NOT EXISTS admin_activity_log_created_at_idx ON public.admin_activity_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_notifications_recipient_unread_idx
  ON public.admin_notifications (recipient_id, created_at DESC) WHERE is_read IS FALSE;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'gst_settings',
    'business_settings',
    'invoice_sequences',
    'invoices',
    'invoice_lines',
    'refunds',
    'credit_notes',
    'credit_note_lines',
    'quotes',
    'admin_activity_log',
    'admin_notifications'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
  END LOOP;
END;
$$;

CREATE POLICY gst_settings_owner_access ON public.gst_settings
  FOR ALL TO authenticated
  USING ((SELECT public.current_admin_role()) = 'owner')
  WITH CHECK ((SELECT public.current_admin_role()) = 'owner');

CREATE POLICY business_settings_owner_access ON public.business_settings
  FOR ALL TO authenticated
  USING ((SELECT public.current_admin_role()) = 'owner')
  WITH CHECK ((SELECT public.current_admin_role()) = 'owner');

CREATE POLICY invoice_sequences_owner_read ON public.invoice_sequences
  FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_role()) = 'owner');

CREATE POLICY invoices_owner_read ON public.invoices
  FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_role()) = 'owner');

CREATE POLICY invoice_lines_owner_read ON public.invoice_lines
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_admin_role()) = 'owner'
    AND EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_id)
  );

CREATE POLICY refunds_admin_access ON public.refunds
  FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_role()) IN ('owner', 'staff'));

CREATE POLICY credit_notes_owner_read ON public.credit_notes
  FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_role()) = 'owner');

CREATE POLICY credit_note_lines_owner_read ON public.credit_note_lines
  FOR SELECT TO authenticated
  USING (
    (SELECT public.current_admin_role()) = 'owner'
    AND EXISTS (SELECT 1 FROM public.credit_notes c WHERE c.id = credit_note_id)
  );

CREATE POLICY quotes_admin_read ON public.quotes
  FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_role()) IN ('owner', 'staff'));

CREATE POLICY admin_activity_log_admin_read ON public.admin_activity_log
  FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_role()) IN ('owner', 'staff'));

CREATE POLICY admin_notifications_recipient_access ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (
    recipient_id = (SELECT auth.uid())
    AND (SELECT public.current_admin_role()) IN ('owner', 'staff')
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('business-logos', 'business-logos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY business_logos_owner_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'business-logos' AND (SELECT public.current_admin_role()) = 'owner');

CREATE POLICY business_logos_owner_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'business-logos' AND (SELECT public.current_admin_role()) = 'owner');

CREATE POLICY business_logos_owner_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'business-logos' AND (SELECT public.current_admin_role()) = 'owner')
  WITH CHECK (bucket_id = 'business-logos' AND (SELECT public.current_admin_role()) = 'owner');

CREATE POLICY business_logos_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'business-logos' AND (SELECT public.current_admin_role()) = 'owner');

CREATE OR REPLACE FUNCTION public.issue_gst_invoice(
  p_order_id uuid,
  p_issue_date date,
  p_prefix text,
  p_data jsonb,
  p_created_by uuid
)
RETURNS TABLE(invoice_id uuid, invoice_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  current_status text;
  start_year integer;
  financial_year text;
  sequence_number bigint;
  line_data jsonb;
BEGIN
  SELECT o.fulfillment_status
  INTO current_status
  FROM public.orders AS o
  WHERE o.id = p_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  SELECT i.id, i.invoice_number
  INTO invoice_id, invoice_number
  FROM public.invoices AS i
  WHERE i.order_id = p_order_id;
  IF FOUND THEN
    RETURN NEXT;
    RETURN;
  END IF;
  IF current_status NOT IN ('confirmed', 'processing', 'shipped', 'delivered') THEN
    RAISE EXCEPTION 'Order is not eligible for invoicing';
  END IF;
  IF p_issue_date IS NULL OR p_prefix !~ '^[A-Za-z0-9]{1,3}$' THEN
    RAISE EXCEPTION 'Invoice date or prefix is invalid';
  END IF;

  start_year := EXTRACT(YEAR FROM p_issue_date)::integer;
  IF EXTRACT(MONTH FROM p_issue_date) < 4 THEN
    start_year := start_year - 1;
  END IF;
  financial_year := start_year::text || '-' || right((start_year + 1)::text, 2);

  INSERT INTO public.invoice_sequences (financial_year, document_type, last_number)
  VALUES (financial_year, 'invoice', 1)
  ON CONFLICT (financial_year, document_type)
  DO UPDATE SET last_number = public.invoice_sequences.last_number + 1
  RETURNING last_number INTO sequence_number;

  invoice_number := p_prefix || '/' || financial_year || '/' ||
    CASE
      WHEN length(sequence_number::text) < 4 THEN lpad(sequence_number::text, 4, '0')
      ELSE sequence_number::text
    END;
  IF length(invoice_number) > 16 THEN
    RAISE EXCEPTION 'Invoice number exceeds the 16-character limit';
  END IF;

  INSERT INTO public.invoices (
    order_id, invoice_number, financial_year, issued_at, place_of_supply_state_code,
    seller_snapshot, buyer_snapshot, subtotal_paise, discount_paise, shipping_paise,
    taxable_value_paise, cgst_paise, sgst_paise, igst_paise, total_tax_paise,
    total_paise, total_in_words, created_by
  )
  VALUES (
    p_order_id, invoice_number, financial_year, p_issue_date::timestamptz,
    p_data->>'place_of_supply_state_code',
    p_data->'seller_snapshot', p_data->'buyer_snapshot',
    (p_data->>'subtotal_paise')::bigint, (p_data->>'discount_paise')::bigint,
    (p_data->>'shipping_paise')::bigint, (p_data->>'taxable_value_paise')::bigint,
    (p_data->>'cgst_paise')::bigint, (p_data->>'sgst_paise')::bigint,
    (p_data->>'igst_paise')::bigint, (p_data->>'total_tax_paise')::bigint,
    (p_data->>'total_paise')::bigint, p_data->>'total_in_words', p_created_by
  )
  RETURNING id INTO invoice_id;

  FOR line_data IN SELECT value FROM jsonb_array_elements(p_data->'lines')
  LOOP
    INSERT INTO public.invoice_lines (
      invoice_id, line_number, line_type, description, hsn_code, quantity,
      unit_price_paise, taxable_value_paise, gst_rate_bps, cgst_paise,
      sgst_paise, igst_paise, total_paise
    )
    VALUES (
      invoice_id, (line_data->>'line_number')::integer, line_data->>'line_type',
      line_data->>'description', line_data->>'hsn_code', (line_data->>'quantity')::integer,
      (line_data->>'unit_price_paise')::bigint, (line_data->>'taxable_value_paise')::bigint,
      (line_data->>'gst_rate_bps')::integer, (line_data->>'cgst_paise')::bigint,
      (line_data->>'sgst_paise')::bigint, (line_data->>'igst_paise')::bigint,
      (line_data->>'total_paise')::bigint
    );
  END LOOP;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (p_created_by, 'issued', 'invoice', invoice_id::text, jsonb_build_object('invoice_number', invoice_number, 'order_id', p_order_id));

  RETURN NEXT;
END;
$function$;

ALTER FUNCTION public.issue_gst_invoice(uuid, date, text, jsonb, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.issue_gst_invoice(uuid, date, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_gst_invoice(uuid, date, text, jsonb, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.issue_gst_credit_note(
  p_refund_id uuid,
  p_issue_date date,
  p_prefix text,
  p_data jsonb,
  p_created_by uuid
)
RETURNS TABLE(issued_credit_note_id uuid, credit_note_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  refund_order_id uuid;
  refund_amount bigint;
  refund_status text;
  original_invoice_id uuid;
  original_total bigint;
  prior_credit_total bigint;
  start_year integer;
  financial_year text;
  sequence_number bigint;
  line_data jsonb;
BEGIN
  SELECT r.order_id, r.amount_paise, r.status
  INTO refund_order_id, refund_amount, refund_status
  FROM public.refunds AS r
  WHERE r.id = p_refund_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refund request not found';
  END IF;
  SELECT c.id, c.credit_note_number
  INTO issued_credit_note_id, credit_note_number
  FROM public.credit_notes AS c
  WHERE c.refund_id = p_refund_id;
  IF FOUND THEN
    RETURN NEXT;
    RETURN;
  END IF;
  SELECT i.id, i.total_paise
  INTO original_invoice_id, original_total
  FROM public.invoices AS i
  WHERE i.order_id = refund_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'An issued invoice is required before completing a refund';
  END IF;
  SELECT COALESCE(SUM(c.total_paise), 0)
  INTO prior_credit_total
  FROM public.credit_notes AS c
  WHERE c.invoice_id = original_invoice_id;
  IF refund_amount <> (p_data->>'total_paise')::bigint THEN
    RAISE EXCEPTION 'Credit note amount does not match the refund amount';
  END IF;
  IF prior_credit_total + refund_amount > original_total THEN
    RAISE EXCEPTION 'Refunds exceed the original invoice total';
  END IF;
  IF refund_status <> 'approved' THEN
    RAISE EXCEPTION 'Only approved refunds can be completed';
  END IF;
  IF p_issue_date IS NULL OR p_prefix IS NULL OR p_prefix !~ '^[A-Za-z0-9]{1,3}$' THEN
    RAISE EXCEPTION 'Credit note date or prefix is invalid';
  END IF;

  start_year := EXTRACT(YEAR FROM p_issue_date)::integer;
  IF EXTRACT(MONTH FROM p_issue_date) < 4 THEN
    start_year := start_year - 1;
  END IF;
  financial_year := start_year::text || '-' || right((start_year + 1)::text, 2);

  INSERT INTO public.invoice_sequences (financial_year, document_type, last_number)
  VALUES (financial_year, 'credit_note', 1)
  ON CONFLICT ON CONSTRAINT invoice_sequences_pkey
  DO UPDATE SET last_number = public.invoice_sequences.last_number + 1
  RETURNING last_number INTO sequence_number;

  credit_note_number := p_prefix || '/' || financial_year || '/' ||
    CASE
      WHEN length(sequence_number::text) < 4 THEN lpad(sequence_number::text, 4, '0')
      ELSE sequence_number::text
    END;
  IF length(credit_note_number) > 16 THEN
    RAISE EXCEPTION 'Credit note number exceeds the 16-character limit';
  END IF;

  INSERT INTO public.credit_notes (
    invoice_id, refund_id, credit_note_number, financial_year, issued_at, reason,
    seller_snapshot, buyer_snapshot, taxable_value_paise, cgst_paise, sgst_paise,
    igst_paise, total_tax_paise, total_paise, total_in_words, created_by
  )
  VALUES (
    original_invoice_id, p_refund_id, credit_note_number, financial_year,
    p_issue_date::timestamptz, (SELECT r.reason FROM public.refunds AS r WHERE r.id = p_refund_id),
    p_data->'seller_snapshot', p_data->'buyer_snapshot',
    (p_data->>'taxable_value_paise')::bigint, (p_data->>'cgst_paise')::bigint,
    (p_data->>'sgst_paise')::bigint, (p_data->>'igst_paise')::bigint,
    (p_data->>'total_tax_paise')::bigint, (p_data->>'total_paise')::bigint,
    p_data->>'total_in_words', p_created_by
  )
  RETURNING id INTO issued_credit_note_id;

  FOR line_data IN SELECT value FROM jsonb_array_elements(p_data->'lines')
  LOOP
    INSERT INTO public.credit_note_lines (
      credit_note_id, line_number, description, hsn_code, quantity, taxable_value_paise,
      gst_rate_bps, cgst_paise, sgst_paise, igst_paise, total_paise
    )
    VALUES (
      issued_credit_note_id, (line_data->>'line_number')::integer, line_data->>'description',
      line_data->>'hsn_code', (line_data->>'quantity')::integer,
      (line_data->>'taxable_value_paise')::bigint, (line_data->>'gst_rate_bps')::integer,
      (line_data->>'cgst_paise')::bigint, (line_data->>'sgst_paise')::bigint,
      (line_data->>'igst_paise')::bigint, (line_data->>'total_paise')::bigint
    );
  END LOOP;

  UPDATE public.refunds
  SET status = 'refunded', processed_at = now(), credit_note_id = issued_credit_note_id, updated_at = now()
  WHERE id = p_refund_id;

  IF prior_credit_total + refund_amount = original_total THEN
    UPDATE public.orders
    SET fulfillment_status = 'refunded', updated_at = now()
    WHERE id = refund_order_id;
    UPDATE public.payments
    SET status = 'refunded'
    WHERE order_id = refund_order_id AND status <> 'refunded';
    INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
    VALUES (p_created_by, 'refunded', 'order', refund_order_id::text, jsonb_build_object('credit_note_id', issued_credit_note_id));
  END IF;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (p_created_by, 'issued', 'credit_note', issued_credit_note_id::text, jsonb_build_object('credit_note_number', credit_note_number, 'refund_id', p_refund_id));

  RETURN NEXT;
END;
$function$;

ALTER FUNCTION public.issue_gst_credit_note(uuid, date, text, jsonb, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.issue_gst_credit_note(uuid, date, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_gst_credit_note(uuid, date, text, jsonb, uuid) TO service_role;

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
  original_invoice_id uuid;
  original_total bigint;
  reserved_total bigint;
  refund_id uuid;
BEGIN
  IF p_amount_paise <= 0 OR p_reason IS NULL OR length(btrim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Refund amount and reason are required';
  END IF;

  SELECT i.id, i.total_paise
  INTO original_invoice_id, original_total
  FROM public.invoices AS i
  WHERE i.order_id = p_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'An issued invoice is required before requesting a refund';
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
  SELECT o.fulfillment_status INTO current_status
  FROM public.orders AS o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF current_status <> 'pending' THEN
    RAISE EXCEPTION 'Order is no longer pending';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.order_items AS oi WHERE oi.order_id = p_order_id) THEN
    RAISE EXCEPTION 'Order has no items to confirm';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.order_items AS oi
    WHERE oi.order_id = p_order_id AND oi.variant_id IS NULL
  ) THEN
    RAISE EXCEPTION 'An order item has no linked variant; correct it before confirming';
  END IF;

  FOR order_line IN
    SELECT oi.variant_id, SUM(oi.quantity)::integer AS quantity
    FROM public.order_items AS oi
    WHERE oi.order_id = p_order_id
    GROUP BY oi.variant_id
  LOOP
    SELECT pv.stock, COALESCE(pv.low_stock_threshold, 10)
    INTO previous_stock, stock_threshold
    FROM public.product_variants AS pv
    WHERE pv.id = order_line.variant_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Missing variant for order item';
    END IF;

    UPDATE public.product_variants AS pv
    SET stock = pv.stock - order_line.quantity,
        updated_at = now()
    WHERE pv.id = order_line.variant_id
      AND pv.stock >= order_line.quantity
    RETURNING pv.stock, pv.product_id INTO updated_stock, updated_product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Insufficient stock or missing variant for order item';
    END IF;

    SELECT p.name INTO product_title FROM public.products AS p WHERE p.id = updated_product_id;

    IF previous_stock > stock_threshold AND updated_stock <= stock_threshold THEN
      INSERT INTO public.admin_notifications (recipient_id, kind, title, message, href)
      SELECT p.id, 'low_stock', 'Low stock',
        COALESCE(product_title, 'A product') || ' is low on stock (' || updated_stock::text || ' left).',
        '/admin/products'
      FROM public.profiles AS p
      WHERE p.is_admin IS TRUE;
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
REVOKE ALL ON FUNCTION public.confirm_order_and_decrement_stock(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_and_decrement_stock(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_admins_of_store_events()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  event_kind text;
  event_title text;
  event_message text;
  event_href text;
BEGIN
  IF TG_TABLE_NAME = 'orders' THEN
    event_kind := 'new_order';
    event_title := 'New order';
    event_message := 'Order ' || NEW.order_number || ' was placed.';
    event_href := '/admin/orders';
  ELSIF TG_TABLE_NAME = 'business_enquiries' THEN
    event_kind := 'new_enquiry';
    event_title := 'New B2B enquiry';
    event_message := NEW.company_name || ' submitted an enquiry.';
    event_href := '/admin/enquiries';
  ELSIF TG_TABLE_NAME = 'payments' AND NEW.status = 'failed' THEN
    IF TG_OP = 'UPDATE' AND OLD.status = 'failed' THEN
      RETURN NEW;
    END IF;
    event_kind := 'failed_payment';
    event_title := 'Failed payment';
    event_message := 'A payment attempt failed for an order.';
    event_href := '/admin/payments';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.admin_notifications (recipient_id, kind, title, message, href)
  SELECT p.id, event_kind, event_title, event_message, event_href
  FROM public.profiles AS p
  WHERE p.is_admin IS TRUE;
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.notify_admins_of_store_events() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.notify_admins_of_store_events() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_admins_new_orders ON public.orders;
CREATE TRIGGER notify_admins_new_orders
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_of_store_events();

DROP TRIGGER IF EXISTS notify_admins_new_enquiries ON public.business_enquiries;
CREATE TRIGGER notify_admins_new_enquiries
  AFTER INSERT ON public.business_enquiries
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_of_store_events();

DROP TRIGGER IF EXISTS notify_admins_failed_payments ON public.payments;
CREATE TRIGGER notify_admins_failed_payments
  AFTER INSERT OR UPDATE OF status ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_of_store_events();
