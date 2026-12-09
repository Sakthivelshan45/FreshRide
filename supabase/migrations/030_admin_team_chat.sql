CREATE OR REPLACE FUNCTION public.is_team_member(p_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = p_uid
      AND profile.is_admin IS TRUE
      AND profile.is_active IS TRUE
      AND COALESCE(profile.admin_role, 'owner') IN ('owner', 'staff')
  );
$function$;

ALTER FUNCTION public.is_team_member(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_team_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_team_member(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Team members can list team profiles" ON public.profiles;
CREATE POLICY "Team members can list team profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (SELECT public.is_team_member((SELECT auth.uid())))
    AND public.is_team_member(id)
  );

CREATE TABLE public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL DEFAULT auth.uid()
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL
    REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_name text NOT NULL,
  body text NOT NULL
    CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT direct_messages_sender_recipient_differ CHECK (sender_id <> recipient_id)
);

CREATE INDEX direct_messages_sender_recipient_created_idx
  ON public.direct_messages (sender_id, recipient_id, created_at);
CREATE INDEX direct_messages_unread_recipient_idx
  ON public.direct_messages (recipient_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION public.set_direct_message_sender()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'A signed-in team member is required to send a message';
  END IF;

  NEW.sender_id := auth.uid();
  SELECT COALESCE(NULLIF(BTRIM(profile.full_name), ''), 'Admin')
    INTO NEW.sender_name
  FROM public.profiles AS profile
  WHERE profile.id = auth.uid();

  IF NEW.sender_name IS NULL THEN
    RAISE EXCEPTION 'Sender profile could not be found';
  END IF;

  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.set_direct_message_sender() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.set_direct_message_sender() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER set_direct_message_sender
  BEFORE INSERT ON public.direct_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_direct_message_sender();

ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members can read their direct messages"
  ON public.direct_messages
  FOR SELECT
  TO authenticated
  USING (
    (sender_id = (SELECT auth.uid()) OR recipient_id = (SELECT auth.uid()))
    AND (SELECT public.is_team_member((SELECT auth.uid())))
  );

CREATE POLICY "Team members can send direct messages"
  ON public.direct_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND (SELECT public.is_team_member(sender_id))
    AND (SELECT public.is_team_member(recipient_id))
  );

CREATE POLICY "Recipients can mark direct messages as read"
  ON public.direct_messages
  FOR UPDATE
  TO authenticated
  USING (
    recipient_id = (SELECT auth.uid())
    AND (SELECT public.is_team_member((SELECT auth.uid())))
  )
  WITH CHECK (
    recipient_id = (SELECT auth.uid())
    AND (SELECT public.is_team_member((SELECT auth.uid())))
  );

REVOKE ALL ON TABLE public.direct_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.direct_messages TO authenticated;
GRANT INSERT (recipient_id, body) ON TABLE public.direct_messages TO authenticated;
GRANT UPDATE (read_at) ON TABLE public.direct_messages TO authenticated;
GRANT ALL ON TABLE public.direct_messages TO service_role;

DO $publication$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'direct_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;
  END IF;
END;
$publication$;
