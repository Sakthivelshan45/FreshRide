CREATE TABLE IF NOT EXISTS public.service_pincode_lookup_limits (
  identifier_hash text NOT NULL,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  PRIMARY KEY (identifier_hash, window_started_at)
);

ALTER TABLE public.service_pincode_lookup_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.service_pincode_lookup_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_service_pincode_lookup(p_identifier text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_window_started_at timestamptz := date_trunc('minute', statement_timestamp());
  v_request_count integer;
BEGIN
  IF p_identifier IS NULL OR length(p_identifier) = 0 OR length(p_identifier) > 128 THEN
    RETURN FALSE;
  END IF;

  DELETE FROM public.service_pincode_lookup_limits
  WHERE window_started_at < v_window_started_at - interval '1 day';

  INSERT INTO public.service_pincode_lookup_limits AS lookup_limit (
    identifier_hash,
    window_started_at,
    request_count
  )
  VALUES (
    pg_catalog.md5(p_identifier),
    v_window_started_at,
    1
  )
  ON CONFLICT (identifier_hash, window_started_at)
  DO UPDATE SET request_count = lookup_limit.request_count + 1
  RETURNING request_count INTO v_request_count;

  RETURN v_request_count <= 20;
END;
$function$;

ALTER FUNCTION public.consume_service_pincode_lookup(text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.consume_service_pincode_lookup(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_service_pincode_lookup(text) TO service_role;
