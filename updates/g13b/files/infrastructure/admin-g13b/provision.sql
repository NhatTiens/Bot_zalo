-- Opt-in local pilot only; apply AFTER G13A provision as tutor_migrator.
BEGIN;
DO $$ BEGIN
 IF current_database() NOT IN ('tutor_dev','tutor_test') OR current_user <> 'tutor_migrator' THEN RAISE EXCEPTION 'isolated G13B database required'; END IF;
END $$;
CREATE ROLE tutor_control_scope NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE tutor_control_super NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE tutor_control_operator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
ALTER ROLE tutor_control_super SET statement_timeout='3s';
ALTER ROLE tutor_control_operator SET statement_timeout='3s';
ALTER ROLE tutor_control_super SET lock_timeout='2s';
ALTER ROLE tutor_control_operator SET lock_timeout='2s';
CREATE SCHEMA ops_g13b;
REVOKE ALL ON SCHEMA ops_g13b FROM PUBLIC;
GRANT USAGE,CREATE ON SCHEMA ops_g13b TO tutor_control_scope;
GRANT USAGE ON SCHEMA ops_g13b TO tutor_control_super,tutor_control_operator;
GRANT USAGE ON SCHEMA ops_g13 TO tutor_control_super,tutor_control_operator;
GRANT EXECUTE ON FUNCTION ops_g13.snapshot(),ops_g13.accounts(uuid),ops_g13.workspaces(uuid) TO tutor_control_super,tutor_control_operator;
GRANT USAGE ON SCHEMA public TO tutor_control_scope;
GRANT SELECT(id,status,verified_at),UPDATE(status) ON public.users TO tutor_control_scope;
GRANT SELECT(user_id,revoked_at),UPDATE(revoked_at) ON public.sessions TO tutor_control_scope;
-- UPDATE(version) is needed for SELECT FOR UPDATE on workspace row; function never changes it.
GRANT SELECT(id,kind,status),UPDATE(version) ON public.workspaces TO tutor_control_scope;
GRANT SELECT(workspace_id,user_id,role,status) ON public.memberships TO tutor_control_scope;
GRANT SELECT(owner_user_id) ON public.workspaces TO tutor_control_scope;
CREATE POLICY ops_g13b_select ON public.memberships FOR SELECT TO tutor_control_scope USING(true);
GRANT SELECT(workspace_id,enabled,version),UPDATE(enabled,version) ON public.worker_controls TO tutor_control_scope;
GRANT SELECT(workspace_id,reply_worker_enabled,retention_enabled,version),UPDATE(reply_worker_enabled,retention_enabled,version) ON public.organization_profiles TO tutor_control_scope;
CREATE POLICY ops_g13b_select ON public.users FOR SELECT TO tutor_control_scope USING(true);
CREATE POLICY ops_g13b_update ON public.users FOR UPDATE TO tutor_control_scope USING(true) WITH CHECK(true);
CREATE POLICY ops_g13b_select ON public.sessions FOR SELECT TO tutor_control_scope USING(true);
CREATE POLICY ops_g13b_update ON public.sessions FOR UPDATE TO tutor_control_scope USING(true) WITH CHECK(true);
CREATE POLICY ops_g13b_select ON public.workspaces FOR SELECT TO tutor_control_scope USING(true);
CREATE POLICY ops_g13b_update ON public.workspaces FOR UPDATE TO tutor_control_scope USING(true) WITH CHECK(true);
CREATE POLICY ops_g13b_select ON public.worker_controls FOR SELECT TO tutor_control_scope USING(true);
CREATE POLICY ops_g13b_update ON public.worker_controls FOR UPDATE TO tutor_control_scope USING(true) WITH CHECK(true);
CREATE POLICY ops_g13b_select ON public.organization_profiles FOR SELECT TO tutor_control_scope USING(true);
CREATE POLICY ops_g13b_update ON public.organization_profiles FOR UPDATE TO tutor_control_scope USING(true) WITH CHECK(true);
CREATE TABLE ops_g13b.events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, request_id uuid NOT NULL UNIQUE,
 actor text NOT NULL CHECK(actor ~ '^[a-z][a-z0-9_-]{2,31}$'),
 db_role text NOT NULL CHECK(db_role IN ('tutor_control_super','tutor_control_operator')),
 action text NOT NULL CHECK(action IN ('SUSPEND','UNSUSPEND','REVOKE_SESSIONS','STOP_WORKSPACE')),
 target uuid NOT NULL, reason text NOT NULL CHECK(reason IN ('SECURITY','INCIDENT','USER_REQUEST','MAINTENANCE','TEST')),
 affected integer NOT NULL CHECK(affected>=0), at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX g13b_target_events ON ops_g13b.events(target,seq DESC);
GRANT SELECT,INSERT ON ops_g13b.events TO tutor_control_scope;
GRANT USAGE ON SEQUENCE ops_g13b.events_seq_seq TO tutor_control_scope;
-- Fixed action, no arbitrary SQL or free-text sensitive reasons. Row locks match existing runtime order.
CREATE FUNCTION ops_g13b.account_action(p_request uuid,p_actor text,p_action text,p_target uuid,p_reason text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_status text; v_verified timestamptz; v_count integer:=0; v_last text;
BEGIN
 IF session_user <> 'tutor_control_super' THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_target IS NULL OR p_actor IS NULL OR p_actor !~ '^[a-z][a-z0-9_-]{2,31}$' OR p_action IS NULL OR p_action NOT IN ('SUSPEND','UNSUSPEND','REVOKE_SESSIONS') OR p_reason IS NULL OR p_reason NOT IN ('SECURITY','INCIDENT','USER_REQUEST','MAINTENANCE','TEST') THEN RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 SELECT status,verified_at INTO v_status,v_verified FROM public.users WHERE id=p_target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'target unavailable' USING ERRCODE='P0002'; END IF;
 IF p_action='SUSPEND' THEN
  IF v_status<>'ACTIVE' OR v_verified IS NULL THEN RAISE EXCEPTION 'state conflict' USING ERRCODE='55000'; END IF;
  UPDATE public.users SET status='SUSPENDED' WHERE id=p_target;
 ELSIF p_action='UNSUSPEND' THEN
  SELECT action INTO v_last FROM ops_g13b.events WHERE target=p_target AND action IN ('SUSPEND','UNSUSPEND') ORDER BY seq DESC LIMIT 1;
  IF v_status<>'SUSPENDED' OR v_verified IS NULL OR v_last IS DISTINCT FROM 'SUSPEND' THEN RAISE EXCEPTION 'state conflict' USING ERRCODE='55000'; END IF;
  UPDATE public.users SET status='ACTIVE' WHERE id=p_target;
 ELSE
  IF v_status NOT IN ('ACTIVE','SUSPENDED') THEN RAISE EXCEPTION 'state conflict' USING ERRCODE='55000'; END IF;
 END IF;
 -- Unlock never restores sessions; revoke on all three paths.
 UPDATE public.sessions SET revoked_at=clock_timestamp() WHERE user_id=p_target AND revoked_at IS NULL;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 INSERT INTO ops_g13b.events(request_id,actor,db_role,action,target,reason,affected) VALUES(p_request,p_actor,session_user,p_action,p_target,p_reason,v_count);
 RETURN jsonb_build_object('action',p_action,'target',p_target,'revokedSessions',v_count);
END $$;
CREATE FUNCTION ops_g13b.stop_workspace(p_request uuid,p_actor text,p_target uuid,p_reason text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_kind text; v_count integer:=0;
BEGIN
 IF session_user NOT IN ('tutor_control_super','tutor_control_operator') THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_target IS NULL OR p_actor IS NULL OR p_actor !~ '^[a-z][a-z0-9_-]{2,31}$' OR p_reason IS NULL OR p_reason NOT IN ('SECURITY','INCIDENT','USER_REQUEST','MAINTENANCE','TEST') THEN RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 SELECT kind INTO v_kind FROM public.workspaces WHERE id=p_target AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'target unavailable' USING ERRCODE='P0002'; END IF;
 IF v_kind='PERSONAL' THEN UPDATE public.worker_controls SET enabled=false,version=version+1 WHERE workspace_id=p_target AND enabled;
 ELSIF v_kind='ORG' THEN UPDATE public.organization_profiles SET reply_worker_enabled=false,retention_enabled=false,version=version+1 WHERE workspace_id=p_target AND (reply_worker_enabled OR retention_enabled);
 ELSE RAISE EXCEPTION 'invalid workspace' USING ERRCODE='55000'; END IF;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 INSERT INTO ops_g13b.events(request_id,actor,db_role,action,target,reason,affected) VALUES(p_request,p_actor,session_user,'STOP_WORKSPACE',p_target,p_reason,v_count);
 RETURN jsonb_build_object('action','STOP_WORKSPACE','target',p_target,'changed',v_count);
END $$;
CREATE FUNCTION ops_g13b.audit_recent() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.seq DESC),'[]'::jsonb) FROM (SELECT seq,request_id,actor,db_role,action,target,reason,affected,at FROM ops_g13b.events ORDER BY seq DESC LIMIT 100) s;
$$;
ALTER FUNCTION ops_g13b.account_action(uuid,text,text,uuid,text) OWNER TO tutor_control_scope;
ALTER FUNCTION ops_g13b.stop_workspace(uuid,text,uuid,text) OWNER TO tutor_control_scope;
ALTER FUNCTION ops_g13b.audit_recent() OWNER TO tutor_control_scope;
REVOKE CREATE ON SCHEMA ops_g13b FROM tutor_control_scope;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ops_g13b FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops_g13b.account_action(uuid,text,text,uuid,text) TO tutor_control_super;
GRANT EXECUTE ON FUNCTION ops_g13b.stop_workspace(uuid,text,uuid,text),ops_g13b.audit_recent() TO tutor_control_super,tutor_control_operator;
COMMIT;
