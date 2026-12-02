CREATE OR REPLACE FUNCTION public.grant_admin_access(
  p_actor_id uuid,
  p_target_id uuid,
  p_new_role text
)
RETURNS TABLE (
  outcome text,
  updated_admin_role text,
  updated_is_active boolean,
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
    RETURN QUERY SELECT 'forbidden'::text, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF p_new_role IS NULL OR p_new_role NOT IN ('owner', 'staff') THEN
    RETURN QUERY SELECT 'invalid_role'::text, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF p_actor_id = p_target_id THEN
    RETURN QUERY SELECT 'self_grant'::text, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  SELECT
    profile.id,
    profile.full_name,
    profile.is_admin,
    profile.is_active,
    profile.created_at,
    auth_user.email
  INTO v_target
  FROM public.profiles AS profile
  LEFT JOIN auth.users AS auth_user ON auth_user.id = profile.id
  WHERE profile.id = p_target_id
  FOR UPDATE OF profile;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::text, NULL::boolean, NULL::text, NULL::text;
    RETURN;
  END IF;

  IF v_target.is_admin IS TRUE THEN
    RETURN QUERY SELECT 'already_admin'::text, NULL::text, NULL::boolean, v_target.full_name, v_target.email::text;
    RETURN;
  END IF;

  UPDATE public.profiles AS profile
  SET is_admin = TRUE,
      admin_role = p_new_role,
      is_active = TRUE,
      updated_at = now()
  WHERE profile.id = p_target_id
    AND profile.is_admin IS NOT TRUE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'already_admin'::text, NULL::text, NULL::boolean, v_target.full_name, v_target.email::text;
    RETURN;
  END IF;

  INSERT INTO public.admin_activity_log (actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_actor_id,
    'admin_granted',
    'admin_user',
    p_target_id::text,
    jsonb_build_object(
      'actor_name', v_actor.full_name,
      'actor_email', v_actor.email,
      'affected_admin_name', v_target.full_name,
      'affected_admin_email', v_target.email,
      'new_role', p_new_role,
      'new_is_active', TRUE
    )
  );

  RETURN QUERY SELECT 'granted'::text, p_new_role, TRUE, v_target.full_name, v_target.email::text;
END;
$function$;

ALTER FUNCTION public.grant_admin_access(uuid, uuid, text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.grant_admin_access(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_admin_access(uuid, uuid, text) TO service_role;
