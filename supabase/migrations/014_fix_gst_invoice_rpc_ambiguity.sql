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
  v_financial_year text;
  sequence_number bigint;
  line_data jsonb;
  v_invoice_id uuid;
  v_invoice_number text;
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
  INTO v_invoice_id, v_invoice_number
  FROM public.invoices AS i
  WHERE i.order_id = p_order_id;
  IF FOUND THEN
    invoice_id := v_invoice_id;
    invoice_number := v_invoice_number;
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
  v_financial_year := start_year::text || '-' || right((start_year + 1)::text, 2);

  INSERT INTO public.invoice_sequences (financial_year, document_type, last_number)
  VALUES (v_financial_year, 'invoice', 1)
  ON CONFLICT (financial_year, document_type)
  DO UPDATE SET last_number = public.invoice_sequences.last_number + 1
  RETURNING last_number INTO sequence_number;

  v_invoice_number := p_prefix || '/' || v_financial_year || '/' ||
    CASE
      WHEN length(sequence_number::text) < 4 THEN lpad(sequence_number::text, 4, '0')
      ELSE sequence_number::text
    END;
  IF length(v_invoice_number) > 16 THEN
    RAISE EXCEPTION 'Invoice number exceeds the 16-character limit';
  END IF;

  INSERT INTO public.invoices (
    order_id, invoice_number, financial_year, issued_at, place_of_supply_state_code,
    seller_snapshot, buyer_snapshot, subtotal_paise, discount_paise, shipping_paise,
    taxable_value_paise, cgst_paise, sgst_paise, igst_paise, total_tax_paise,
    total_paise, total_in_words, created_by
  )
  VALUES (
    p_order_id, v_invoice_number, v_financial_year, p_issue_date::timestamptz,
    p_data->>'place_of_supply_state_code',
    p_data->'seller_snapshot', p_data->'buyer_snapshot',
    (p_data->>'subtotal_paise')::bigint, (p_data->>'discount_paise')::bigint,
    (p_data->>'shipping_paise')::bigint, (p_data->>'taxable_value_paise')::bigint,
    (p_data->>'cgst_paise')::bigint, (p_data->>'sgst_paise')::bigint,
    (p_data->>'igst_paise')::bigint, (p_data->>'total_tax_paise')::bigint,
    (p_data->>'total_paise')::bigint, p_data->>'total_in_words', p_created_by
  )
  RETURNING id INTO v_invoice_id;

  FOR line_data IN SELECT value FROM jsonb_array_elements(p_data->'lines')
  LOOP
    INSERT INTO public.invoice_lines (
      invoice_id, line_number, line_type, description, hsn_code, quantity,
      unit_price_paise, taxable_value_paise, gst_rate_bps, cgst_paise,
      sgst_paise, igst_paise, total_paise
    )
    VALUES (
      v_invoice_id, (line_data->>'line_number')::integer, line_data->>'line_type',
      line_data->>'description', line_data->>'hsn_code', (line_data->>'quantity')::integer,
      (line_data->>'unit_price_paise')::bigint, (line_data->>'taxable_value_paise')::bigint,
      (line_data->>'gst_rate_bps')::integer, (line_data->>'cgst_paise')::bigint,
      (line_data->>'sgst_paise')::bigint, (line_data->>'igst_paise')::bigint,
      (line_data->>'total_paise')::bigint
    );
  END LOOP;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (p_created_by, 'issued', 'invoice', v_invoice_id::text, jsonb_build_object('invoice_number', v_invoice_number, 'order_id', p_order_id));

  invoice_id := v_invoice_id;
  invoice_number := v_invoice_number;
  RETURN NEXT;
END;
$function$;

ALTER FUNCTION public.issue_gst_invoice(uuid, date, text, jsonb, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.issue_gst_invoice(uuid, date, text, jsonb, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_gst_invoice(uuid, date, text, jsonb, uuid) TO service_role;
