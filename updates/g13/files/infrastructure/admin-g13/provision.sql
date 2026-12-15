-- Opt-in, isolated development/test database ONLY. Run as tutor_migrator.
-- A second run deliberately fails rather than changing an existing role.
BEGIN;
DO $$ BEGIN
 IF current_database() NOT IN ('tutor_dev','tutor_test') OR current_user <> 'tutor_migrator' THEN RAISE EXCEPTION 'isolated G13 database required'; END IF;
END $$;
CREATE ROLE tutor_ops_scope NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
CREATE ROLE tutor_ops_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
ALTER ROLE tutor_ops_reader SET statement_timeout='3s';
ALTER ROLE tutor_ops_reader SET default_transaction_read_only=on;
ALTER ROLE tutor_ops_reader SET idle_in_transaction_session_timeout='5s';
CREATE SCHEMA ops_g13;
REVOKE ALL ON SCHEMA ops_g13 FROM PUBLIC;
GRANT USAGE,CREATE ON SCHEMA ops_g13 TO tutor_ops_scope;
GRANT USAGE ON SCHEMA ops_g13 TO tutor_ops_reader;
GRANT USAGE ON SCHEMA public TO tutor_ops_scope;
-- Some original RLS policies reference memberships and workspaces. Scope role has
-- only the metadata columns required by these policies and the fixed functions.
GRANT SELECT(id,status,created_at) ON public.users TO tutor_ops_scope;
GRANT SELECT(id,kind,status,owner_user_id) ON public.workspaces TO tutor_ops_scope;
GRANT SELECT(workspace_id,user_id,role,status) ON public.memberships TO tutor_ops_scope;
GRANT SELECT(workspace_id,enabled,heartbeat_at) ON public.worker_controls TO tutor_ops_scope;
GRANT SELECT(workspace_id,status,expires_at,push_state) ON public.worker_jobs TO tutor_ops_scope;
GRANT SELECT(workspace_id,reply_worker_enabled,retention_enabled,retention_last_run_at) ON public.organization_profiles TO tutor_ops_scope;
GRANT SELECT(workspace_id,status,expires_at) ON public.intermediary_reply_jobs TO tutor_ops_scope;
GRANT SELECT(state,kind) ON public.privacy_requests TO tutor_ops_scope;
GRANT SELECT(created_at) ON public.audit_logs,public.identity_audit TO tutor_ops_scope;
CREATE POLICY ops_g13_read ON public.users FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.workspaces FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.memberships FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.worker_controls FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.worker_jobs FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.organization_profiles FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.intermediary_reply_jobs FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.privacy_requests FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.audit_logs FOR SELECT TO tutor_ops_scope USING(true);
CREATE POLICY ops_g13_read ON public.identity_audit FOR SELECT TO tutor_ops_scope USING(true);
CREATE FUNCTION ops_g13.snapshot() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object(
 'users',(SELECT coalesce(jsonb_object_agg(status,n),'{}'::jsonb) FROM (SELECT status,count(*) n FROM public.users GROUP BY status) s),
 'workspaces',(SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) FROM (SELECT kind,status,count(*) n FROM public.workspaces GROUP BY kind,status ORDER BY kind,status) s),
 'tutor',jsonb_build_object('enabled',(SELECT count(*) FROM public.worker_controls WHERE enabled), 'recentHeartbeat',(SELECT count(*) FROM public.worker_controls WHERE enabled AND heartbeat_at > now()-interval '60 seconds' AND heartbeat_at <= now()),'jobs',(SELECT coalesce(jsonb_object_agg(status,n),'{}'::jsonb) FROM (SELECT status,count(*) n FROM public.worker_jobs GROUP BY status) s),'expiredPending',(SELECT count(*) FROM public.worker_jobs WHERE status='PENDING' AND expires_at<=now()),'push',(SELECT coalesce(jsonb_object_agg(push_state,n),'{}'::jsonb) FROM (SELECT push_state,count(*) n FROM public.worker_jobs GROUP BY push_state) s)),
 'intermediary',jsonb_build_object('enabled',(SELECT count(*) FROM public.organization_profiles WHERE reply_worker_enabled),'retentionEnabled',(SELECT count(*) FROM public.organization_profiles WHERE retention_enabled),'jobs',(SELECT coalesce(jsonb_object_agg(status,n),'{}'::jsonb) FROM (SELECT status,count(*) n FROM public.intermediary_reply_jobs GROUP BY status) s),'expiredPending',(SELECT count(*) FROM public.intermediary_reply_jobs WHERE status='PENDING' AND expires_at<=now())),
 'privacy',(SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) FROM (SELECT kind,state,count(*) n FROM public.privacy_requests GROUP BY kind,state ORDER BY kind,state) s),
 'audit24h',jsonb_build_object('workspace',(SELECT count(*) FROM public.audit_logs WHERE created_at>=now()-interval '24 hours'),'identity',(SELECT count(*) FROM public.identity_audit WHERE created_at>=now()-interval '24 hours')),
 'at',now());
$$;
CREATE FUNCTION ops_g13.accounts(p_after uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.id),'[]'::jsonb) FROM (SELECT id,status,created_at FROM public.users WHERE p_after IS NULL OR id>p_after ORDER BY id LIMIT 51) s;
$$;
CREATE FUNCTION ops_g13.workspaces(p_after uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.id),'[]'::jsonb) FROM (SELECT id,kind,status FROM public.workspaces WHERE p_after IS NULL OR id>p_after ORDER BY id LIMIT 51) s;
$$;
ALTER FUNCTION ops_g13.snapshot() OWNER TO tutor_ops_scope;
ALTER FUNCTION ops_g13.accounts(uuid) OWNER TO tutor_ops_scope;
ALTER FUNCTION ops_g13.workspaces(uuid) OWNER TO tutor_ops_scope;
REVOKE CREATE ON SCHEMA ops_g13 FROM tutor_ops_scope;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ops_g13 FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops_g13.snapshot(),ops_g13.accounts(uuid),ops_g13.workspaces(uuid) TO tutor_ops_reader;
COMMIT;
-- Set a strong password with psql \password tutor_ops_reader, then ALTER ROLE ... LOGIN.
