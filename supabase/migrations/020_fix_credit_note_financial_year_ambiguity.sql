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
