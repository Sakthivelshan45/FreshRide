ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.current_admin_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN profile.is_admin IS TRUE AND profile.is_active IS TRUE
      THEN COALESCE(profile.admin_role, 'owner')
    ELSE NULL
  END
  FROM public.profiles AS profile
  WHERE profile.id = (SELECT auth.uid());
$function$;

ALTER FUNCTION public.current_admin_role() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.current_admin_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_admin_role() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = (SELECT auth.uid())
      AND profile.is_admin IS TRUE
      AND profile.is_active IS TRUE
  );
$function$;

ALTER FUNCTION public.is_current_user_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_current_user_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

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
    OR NEW.is_active IS DISTINCT FROM OLD.is_active
  ) AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the trusted admin service can change administrator access';
  END IF;
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.prevent_profile_admin_role_changes() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.prevent_profile_admin_role_changes() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.change_admin_account(
  p_actor_id uuid,
  p_target_id uuid,
  p_expected_role text,
  p_expected_is_active boolean,
  p_new_role text,
  p_new_is_active boolean
)
RETURNS TABLE (
  outcome text,
  updated_admin_role text,
  updated_is_active boolean,
  previous_admin_role text,
  previous_is_active boolean,
  affected_admin_name text,
  affected_admin_email text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor record;
  v_target record;
  v_old_role text;
  v_old_is_active boolean;
  v_active_owner_count bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(719403821);

  SELECT
    profile.id,
    profile.full_name,
    COALESCE(profile.admin_role, 'owner') AS admin_role,
    profile.is_active,
    auth_user.email
  INTO v_actor
  FROM public.profiles AS profile
  LEFT JOIN auth.users AS auth_user ON auth_user.id = profile.id
  WHERE profile.id = p_actor_id
    AND profile.is_admin IS TRUE
    AND profile.is_active IS TRUE
    AND COALESCE(profile.admin_role, 'owner') = 'owner'
  FOR UPDATE OF profile;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'forbidden'::text, NULL::text, NULL::boolean, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF p_actor_id = p_target_id THEN
    RETURN QUERY SELECT 'self_change'::text, NULL::text, NULL::boolean, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF p_new_role IS NULL OR p_new_role NOT IN ('owner', 'staff') OR p_new_is_active IS NULL THEN
    RETURN QUERY SELECT 'invalid_change'::text, NULL::text, NULL::boolean, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  SELECT
    profile.id,
    profile.full_name,
    COALESCE(profile.admin_role, 'owner') AS admin_role,
    profile.is_active,
    auth_user.email
  INTO v_target
  FROM public.profiles AS profile
  LEFT JOIN auth.users AS auth_user ON auth_user.id = profile.id
  WHERE profile.id = p_target_id
    AND profile.is_admin IS TRUE
  FOR UPDATE OF profile;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::boolean, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  v_old_role := v_target.admin_role;
  v_old_is_active := v_target.is_active;

  IF v_old_role IS DISTINCT FROM p_expected_role
    OR v_old_is_active IS DISTINCT FROM p_expected_is_active THEN
    RETURN QUERY SELECT 'stale'::text, NULL::text, NULL::boolean, v_old_role, v_old_is_active, v_target.full_name, v_target.email::text;
    RETURN;
  END IF;

  IF v_old_role = p_new_role AND v_old_is_active = p_new_is_active THEN
    RETURN QUERY SELECT 'unchanged'::text, v_old_role, v_old_is_active, v_old_role, v_old_is_active, v_target.full_name, v_target.email::text;
    RETURN;
  END IF;

  IF v_old_role = 'owner'
    AND v_old_is_active IS TRUE
    AND (p_new_role <> 'owner' OR p_new_is_active IS FALSE) THEN
    SELECT count(*)
    INTO v_active_owner_count
    FROM public.profiles AS profile
    WHERE profile.is_admin IS TRUE
      AND profile.is_active IS TRUE
      AND COALESCE(profile.admin_role, 'owner') = 'owner';

    IF v_active_owner_count <= 1 THEN
      RETURN QUERY SELECT 'last_owner'::text, NULL::text, NULL::boolean, v_old_role, v_old_is_active, v_target.full_name, v_target.email::text;
      RETURN;
    END IF;
  END IF;

  UPDATE public.profiles AS profile
  SET admin_role = p_new_role,
      is_active = p_new_is_active,
      updated_at = now()
  WHERE profile.id = p_target_id;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_actor_id,
    CASE
      WHEN v_old_role IS DISTINCT FROM p_new_role THEN 'role_changed'
      WHEN p_new_is_active THEN 'admin_reactivated'
      ELSE 'admin_deactivated'
    END,
    'admin_user',
    p_target_id::text,
    jsonb_build_object(
      'actor_name', v_actor.full_name,
      'actor_email', v_actor.email,
      'affected_admin_name', v_target.full_name,
      'affected_admin_email', v_target.email,
      'old_role', v_old_role,
      'new_role', p_new_role,
      'old_is_active', v_old_is_active,
      'new_is_active', p_new_is_active,
      'old_status', CASE WHEN v_old_is_active THEN 'active' ELSE 'deactivated' END,
      'new_status', CASE WHEN p_new_is_active THEN 'active' ELSE 'deactivated' END
    )
  );

  RETURN QUERY SELECT
    'updated'::text,
    p_new_role,
    p_new_is_active,
    v_old_role,
    v_old_is_active,
    v_target.full_name,
    v_target.email::text;
END;
$function$;

ALTER FUNCTION public.change_admin_account(uuid, uuid, text, boolean, text, boolean) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.change_admin_account(uuid, uuid, text, boolean, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_admin_account(uuid, uuid, text, boolean, text, boolean) TO service_role;
