DO $$
DECLARE
  publication_covers_all_tables boolean;
BEGIN
  SELECT puballtables
  INTO publication_covers_all_tables
  FROM pg_publication
  WHERE pubname = 'supabase_realtime';

  IF publication_covers_all_tables IS DISTINCT FROM TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'admin_notifications'
    )
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
  END IF;
END;
$$;
