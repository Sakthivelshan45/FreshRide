BEGIN;

DO $test$
DECLARE
  v_actor_id uuid := gen_random_uuid();
  v_target_id uuid := gen_random_uuid();
  v_staff_id uuid := gen_random_uuid();
  v_result record;
  v_log record;
  v_admin_role text;
BEGIN
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);

  INSERT INTO auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  VALUES
    (v_actor_id, 'authenticated', 'authenticated', 'admin-lifecycle-' || v_actor_id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb),
    (v_target_id, 'authenticated', 'authenticated', 'admin-lifecycle-' || v_target_id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb),
    (v_staff_id, 'authenticated', 'authenticated', 'admin-lifecycle-' || v_staff_id::text || '@example.test', '', now(), '{}'::jsonb, '{}'::jsonb);

  UPDATE public.profiles
  SET is_admin = true, admin_role = 'owner', is_active = true
  WHERE id IN (v_actor_id, v_target_id);

  UPDATE public.profiles
  SET is_admin = true, admin_role = 'staff', is_active = true
  WHERE id = v_staff_id;

  SELECT *
  INTO v_result
  FROM public.change_admin_account(v_staff_id, v_target_id, 'owner', true, 'staff', true);
  IF v_result.outcome <> 'forbidden' THEN
    RAISE EXCEPTION 'Staff change was not rejected: %', v_result.outcome;
  END IF;

  SELECT *
  INTO v_result
  FROM public.change_admin_account(v_actor_id, v_actor_id, 'owner', true, 'staff', true);
  IF v_result.outcome <> 'self_change' THEN
    RAISE EXCEPTION 'Self-change was not rejected: %', v_result.outcome;
  END IF;

  SELECT *
  INTO v_result
  FROM public.change_admin_account(v_actor_id, v_target_id, 'owner', true, 'staff', true);
  IF v_result.outcome <> 'updated' THEN
    RAISE EXCEPTION 'Owner role change failed: %', v_result.outcome;
  END IF;

  SELECT *
  INTO v_log
  FROM public.admin_activity_log
  WHERE actor_id = v_actor_id
    AND entity_type = 'admin_user'
    AND entity_id = v_target_id::text
  ORDER BY created_at DESC, id DESC
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role change audit record was not created.';
  END IF;
  IF v_log.action IS DISTINCT FROM 'role_changed'
    OR v_log.details->>'old_role' IS DISTINCT FROM 'owner'
    OR v_log.details->>'new_role' IS DISTINCT FROM 'staff'
    OR v_log.details->>'affected_admin_email' IS DISTINCT FROM ('admin-lifecycle-' || v_target_id::text || '@example.test')
    OR v_log.created_at IS NULL THEN
    RAISE EXCEPTION 'Role change audit record is missing actor, target, timestamp or old/new values.';
  END IF;

  SELECT *
  INTO v_result
  FROM public.change_admin_account(v_actor_id, v_target_id, 'staff', true, 'staff', false);
  IF v_result.outcome <> 'updated' THEN
    RAISE EXCEPTION 'Admin deactivation failed: %', v_result.outcome;
  END IF;

  SELECT *
  INTO v_log
  FROM public.admin_activity_log
  WHERE actor_id = v_actor_id
    AND entity_type = 'admin_user'
    AND entity_id = v_target_id::text
  ORDER BY created_at DESC, id DESC
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deactivation audit record was not created.';
  END IF;
  IF v_log.action IS DISTINCT FROM 'admin_deactivated'
    OR v_log.details->>'old_status' IS DISTINCT FROM 'active'
    OR v_log.details->>'new_status' IS DISTINCT FROM 'deactivated' THEN
    RAISE EXCEPTION 'Deactivation audit record is missing old/new status values.';
  END IF;

  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_target_id::text, true);
  SELECT public.current_admin_role() INTO v_admin_role;
  IF v_admin_role IS NOT NULL OR public.is_current_user_admin() IS TRUE THEN
    RAISE EXCEPTION 'A deactivated admin still passes the database admin checks.';
  END IF;
END;
$test$;

ROLLBACK;
