-- BOMI AI platform governance: bound schedule catch-up after worker outages.
-- Policy: at most one due slot is queued per schedule per enqueue batch (unchanged).
-- Slots older than 7 days are collapsed to "now" so prolonged downtime does not replay
-- months of historical cadence slots (each still rechecks permissions, model and budget).

CREATE OR REPLACE FUNCTION bomi.run_ai_analysis_schedule(
  target_schedule_id uuid,
  scheduled_for timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  schedule_row record;
  model_row record;
  slot timestamptz;
  run_id uuid;
  link_id uuid;
  schedule_run_id uuid;
  next_run timestamptz;
  idempotency_key text;
  catchup_max_age constant interval := interval '7 days';
  raw_slot timestamptz;
  catchup_clamped boolean;
BEGIN
  IF bomi.current_user_account_id() IS NULL OR bomi.current_tenant_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
  THEN
    RAISE EXCEPTION 'ai schedule execution is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT schedule.* INTO schedule_row
  FROM public.ai_analysis_schedules AS schedule
  WHERE schedule.tenant_id = bomi.current_tenant_id()
    AND schedule.id = target_schedule_id
  FOR UPDATE;
  IF schedule_row.id IS NULL
     OR NOT bomi.current_actor_holds_ai_permission('ai.manage_schedules', schedule_row.scope_type, schedule_row.scope_id)
     OR NOT bomi.current_actor_holds_ai_permission('ai.run_task', schedule_row.scope_type, schedule_row.scope_id)
  THEN
    RAISE EXCEPTION 'ai schedule execution is not granted' USING ERRCODE = '42501';
  END IF;
  IF schedule_row.status <> 'active' THEN
    RAISE EXCEPTION 'schedule is paused' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.ai_task_actor_has_module_permission(schedule_row.task_key, schedule_row.scope_type, schedule_row.scope_id) THEN
    RAISE EXCEPTION 'task module permission is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT model.id, model.connection_id, model.status, model.scope_type, model.scope_id,
         connection.status AS connection_status
  INTO model_row
  FROM public.ai_executable_models AS model
  JOIN public.ai_provider_connections AS connection
    ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
  WHERE model.tenant_id = bomi.current_tenant_id()
    AND model.id = schedule_row.model_id
    AND model.scope_type = schedule_row.scope_type
    AND model.scope_id = schedule_row.scope_id;
  IF model_row.id IS NULL OR model_row.status <> 'active' OR model_row.connection_status <> 'active' THEN
    RAISE EXCEPTION 'executable model is not available at this node' USING ERRCODE = '23514';
  END IF;
  PERFORM bomi.assert_ai_usage_budget_available(schedule_row.scope_type, schedule_row.scope_id);

  raw_slot := pg_catalog.date_trunc('milliseconds', COALESCE(scheduled_for, now()));
  catchup_clamped := raw_slot < pg_catalog.now() - catchup_max_age;
  slot := raw_slot;
  IF catchup_clamped THEN
    slot := pg_catalog.date_trunc('milliseconds', pg_catalog.now());
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.ai_analysis_schedule_runs AS prior
    WHERE prior.tenant_id = bomi.current_tenant_id()
      AND prior.schedule_id = target_schedule_id
      AND prior.scheduled_for = slot
  ) THEN
    RAISE EXCEPTION 'this schedule slot was already queued' USING ERRCODE = '23505';
  END IF;
  idempotency_key := 'schedule:' || target_schedule_id::text || ':' ||
    pg_catalog.floor(pg_catalog.date_part('epoch', slot) * 1000)::bigint::text;
  run_id := pg_catalog.gen_random_uuid();
  schedule_run_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.ai_task_runs (
    id, tenant_id, task_key, task_version, model_id, connection_id, idempotency_key,
    parameters, scope_type, scope_id, requested_by_user_account_id, owner_user_account_id
  ) VALUES (
    run_id, bomi.current_tenant_id(), schedule_row.task_key, schedule_row.task_version,
    schedule_row.model_id, model_row.connection_id, idempotency_key,
    schedule_row.parameters, schedule_row.scope_type, schedule_row.scope_id,
    bomi.current_user_account_id(), bomi.current_user_account_id()
  );

  next_run := CASE schedule_row.cadence
    WHEN 'daily' THEN schedule_row.next_run_at + interval '1 day'
    WHEN 'weekly' THEN schedule_row.next_run_at + interval '7 days'
    ELSE schedule_row.next_run_at + interval '1 month'
  END;
  IF slot >= schedule_row.next_run_at THEN
    next_run := CASE schedule_row.cadence
      WHEN 'daily' THEN slot + interval '1 day'
      WHEN 'weekly' THEN slot + interval '7 days'
      ELSE slot + interval '1 month'
    END;
  END IF;

  INSERT INTO public.ai_analysis_schedule_runs (
    id, tenant_id, schedule_id, task_run_id, scheduled_for, triggered_by_user_account_id
  ) VALUES (
    schedule_run_id, bomi.current_tenant_id(), target_schedule_id, run_id, slot,
    bomi.current_user_account_id()
  );
  UPDATE public.ai_analysis_schedules AS schedule
  SET last_run_at = now(),
      last_task_run_id = run_id,
      next_run_at = next_run,
      updated_at = now()
  WHERE schedule.tenant_id = bomi.current_tenant_id() AND schedule.id = target_schedule_id;
  PERFORM bomi.append_audit_event(
    bomi.current_tenant_id(), 'ai_analysis_schedule.run_queued', 'ai_analysis_schedule',
    target_schedule_id,
    jsonb_build_object(
      'task_run_id', run_id,
      'scheduled_for', slot,
      'next_run_at', next_run,
      'catchup_clamped', catchup_clamped
    )
  );
  RETURN run_id;
END
$$;

ALTER FUNCTION bomi.run_ai_analysis_schedule(uuid, timestamptz) OWNER TO bomi_ai_task_worker_owner;
REVOKE ALL ON FUNCTION bomi.run_ai_analysis_schedule(uuid, timestamptz) FROM PUBLIC, bomi_ai_task_worker;
GRANT EXECUTE ON FUNCTION bomi.run_ai_analysis_schedule(uuid, timestamptz) TO bomi_app;