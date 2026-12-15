BEGIN;
-- Operational entitlement ledger, not a payment ledger or Prisma tenant model.
CREATE SCHEMA ops_subscription;
REVOKE ALL ON SCHEMA ops_subscription FROM PUBLIC;
CREATE TABLE ops_subscription.events (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
 version integer NOT NULL CHECK(version>0),
 request_id uuid NOT NULL UNIQUE,
 plan text NOT NULL CHECK(plan IN ('FREE','TUTOR_PRO','INTERMEDIARY','CENTER')),
 enforce boolean NOT NULL,
 changed_at timestamptz NOT NULL,
 expires_at timestamptz,
 reason text NOT NULL CHECK(reason IN ('TRIAL','MANUAL_GRANT','REVOKE','PILOT')),
 PRIMARY KEY(workspace_id,version),
 CHECK((plan='FREE' AND expires_at IS NULL) OR (plan<>'FREE' AND expires_at IS NOT NULL AND expires_at>changed_at AND expires_at<=changed_at+interval '8784 hours'))
);
ALTER TABLE ops_subscription.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops_subscription.events FORCE ROW LEVEL SECURITY;
CREATE POLICY subscription_read_scope ON ops_subscription.events FOR SELECT TO tutor_app USING(workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid);
REVOKE ALL ON ops_subscription.events FROM PUBLIC;
GRANT USAGE ON SCHEMA ops_subscription TO tutor_app;
GRANT SELECT(workspace_id,version,plan,enforce,expires_at) ON ops_subscription.events TO tutor_app;
-- Offline DBA only, no HTTP endpoint, no access granted to customer or Admin Web roles.
-- Existing workspace row lock serializes grants with worker authorization.
CREATE FUNCTION ops_subscription.set_plan(p_workspace uuid,p_request uuid,p_version integer,p_plan text,p_days integer,p_enforce boolean,p_reason text) RETURNS integer
 LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE k text; v integer; stamp timestamptz;
BEGIN
 IF session_user<>'tutor_migrator' THEN RAISE EXCEPTION 'Offline migrator required' USING ERRCODE='42501'; END IF;
 IF p_workspace IS NULL OR p_request IS NULL OR p_version IS NULL OR p_version<0 OR p_version>=2147483647 OR p_enforce IS NULL OR p_plan IS NULL OR p_plan NOT IN ('FREE','TUTOR_PRO','INTERMEDIARY','CENTER') OR p_reason IS NULL OR p_reason NOT IN ('TRIAL','MANUAL_GRANT','REVOKE','PILOT') OR p_days IS NULL OR (p_plan='FREE' AND p_days<>0) OR (p_plan<>'FREE' AND p_days NOT BETWEEN 1 AND 366) THEN RAISE EXCEPTION 'Invalid grant' USING ERRCODE='22023'; END IF;
 SELECT kind INTO k FROM public.workspaces WHERE id=p_workspace AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Workspace not active' USING ERRCODE='55000'; END IF;
 IF (k='PERSONAL' AND p_plan NOT IN ('FREE','TUTOR_PRO')) OR (k='ORG' AND p_plan NOT IN ('FREE','INTERMEDIARY','CENTER')) THEN RAISE EXCEPTION 'Incompatible plan' USING ERRCODE='22023'; END IF;
 SELECT coalesce(max(version),0) INTO v FROM ops_subscription.events WHERE workspace_id=p_workspace;
 IF v<>p_version THEN RAISE EXCEPTION 'Version changed' USING ERRCODE='55000'; END IF;
 stamp:=clock_timestamp();
 INSERT INTO ops_subscription.events(workspace_id,version,request_id,plan,enforce,changed_at,expires_at,reason)
 VALUES(p_workspace,v+1,p_request,p_plan,p_enforce,stamp,CASE WHEN p_plan='FREE' THEN NULL ELSE stamp+p_days*interval '24 hours' END,p_reason);
 RETURN v+1;
END $$;
REVOKE ALL ON FUNCTION ops_subscription.set_plan(uuid,uuid,integer,text,integer,boolean,text) FROM PUBLIC;
COMMIT;
