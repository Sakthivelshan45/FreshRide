ALTER TABLE public.quotes
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.quotes
  DROP CONSTRAINT IF EXISTS quotes_status_check;
ALTER TABLE public.quotes
  ADD CONSTRAINT quotes_status_check
  CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'expired'));

CREATE INDEX IF NOT EXISTS quotes_status_valid_until_idx
  ON public.quotes (status, valid_until);

CREATE TABLE IF NOT EXISTS public.quote_number_sequences (
  quote_year integer PRIMARY KEY CHECK (quote_year BETWEEN 2000 AND 9999),
  last_number bigint NOT NULL CHECK (last_number >= 0)
);

ALTER TABLE public.quote_number_sequences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quote_number_sequences FROM PUBLIC, anon, authenticated;

INSERT INTO public.quote_number_sequences AS sequence (quote_year, last_number)
SELECT
  substring(quote_number FROM '^QT-([0-9]{4})-[0-9]+$')::integer,
  max(substring(quote_number FROM '^QT-[0-9]{4}-([0-9]+)$')::bigint)
FROM public.quotes
WHERE quote_number ~ '^QT-[0-9]{4}-[0-9]+$'
GROUP BY 1
ON CONFLICT (quote_year) DO UPDATE
SET last_number = GREATEST(sequence.last_number, EXCLUDED.last_number);

DROP POLICY IF EXISTS quotes_admin_insert ON public.quotes;
CREATE POLICY quotes_admin_insert ON public.quotes
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_admin_role()) IN ('owner', 'staff'));

DROP POLICY IF EXISTS quotes_admin_update ON public.quotes;
CREATE POLICY quotes_admin_update ON public.quotes
  FOR UPDATE TO authenticated
  USING ((SELECT public.current_admin_role()) IN ('owner', 'staff'))
  WITH CHECK ((SELECT public.current_admin_role()) IN ('owner', 'staff'));

CREATE OR REPLACE FUNCTION public.create_b2b_quote(
  p_enquiry_id uuid,
  p_created_by uuid,
  p_quote_data jsonb,
  p_subtotal_paise bigint,
  p_total_tax_paise bigint,
  p_total_paise bigint,
  p_valid_until date
)
RETURNS TABLE (quote_id uuid, quote_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quote_year integer;
  v_next_number bigint;
  v_quote_number text;
  v_quote_id uuid;
BEGIN
  IF p_quote_data IS NULL OR jsonb_typeof(p_quote_data) <> 'object'
    OR p_subtotal_paise IS NULL OR p_subtotal_paise < 0
    OR p_total_tax_paise IS NULL OR p_total_tax_paise < 0
    OR p_total_paise IS NULL OR p_total_paise < 0
    OR p_valid_until IS NULL THEN
    RAISE EXCEPTION 'Invalid quote details';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = p_created_by
      AND profile.is_admin IS TRUE
      AND profile.is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'An active administrator is required to create a quote';
  END IF;

  PERFORM 1
  FROM public.business_enquiries AS enquiry
  WHERE enquiry.id = p_enquiry_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business enquiry not found';
  END IF;

  v_quote_year := EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Kolkata'))::integer;

  INSERT INTO public.quote_number_sequences AS sequence (quote_year, last_number)
  VALUES (v_quote_year, 1)
  ON CONFLICT (quote_year) DO UPDATE
    SET last_number = sequence.last_number + 1
  RETURNING last_number INTO v_next_number;

  v_quote_number := format('QT-%s-%s', v_quote_year, lpad(v_next_number::text, 4, '0'));

  INSERT INTO public.quotes (
    enquiry_id,
    quote_number,
    quote_data,
    subtotal_paise,
    total_tax_paise,
    total_paise,
    valid_until,
    created_by,
    status,
    updated_at
  )
  VALUES (
    p_enquiry_id,
    v_quote_number,
    p_quote_data,
    p_subtotal_paise,
    p_total_tax_paise,
    p_total_paise,
    p_valid_until,
    p_created_by,
    'draft',
    now()
  )
  RETURNING id INTO v_quote_id;

  UPDATE public.business_enquiries
  SET status = 'quoted',
      quote_number = v_quote_number
  WHERE id = p_enquiry_id;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_created_by,
    'created',
    'quote',
    v_quote_id::text,
    jsonb_build_object('quote_number', v_quote_number, 'enquiry_id', p_enquiry_id)
  );

  RETURN QUERY SELECT v_quote_id, v_quote_number;
END;
$function$;

ALTER FUNCTION public.create_b2b_quote(uuid, uuid, jsonb, bigint, bigint, bigint, date) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_b2b_quote(uuid, uuid, jsonb, bigint, bigint, bigint, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_b2b_quote(uuid, uuid, jsonb, bigint, bigint, bigint, date) TO service_role;
