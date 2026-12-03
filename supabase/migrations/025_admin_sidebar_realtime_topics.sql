DO $$
DECLARE
  publication_covers_all_tables boolean;
BEGIN
  SELECT puballtables
  INTO publication_covers_all_tables
  FROM pg_publication
  WHERE pubname = 'supabase_realtime';

  IF publication_covers_all_tables IS DISTINCT FROM TRUE THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'refunds'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.refunds;
    END IF;
  END IF;
END;
$$;

DROP POLICY IF EXISTS "Admins can receive admin Realtime broadcasts" ON realtime.messages;
CREATE POLICY "Admins can receive admin Realtime broadcasts"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    (SELECT realtime.topic()) IN (
      'admin:orders',
      'admin:enquiries',
      'admin:customers',
      'admin:dashboard',
      'admin:sidebar-counts',
      'admin:product-stock'
    )
    AND (SELECT public.is_current_user_admin())
  );
