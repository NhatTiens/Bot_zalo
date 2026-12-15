BEGIN;
-- Apply after the gate migration and the G13A/G13B.1 provisioning scripts.
CREATE SCHEMA ops_g13b2;
REVOKE ALL ON SCHEMA ops_g13b2 FROM PUBLIC;
GRANT USAGE ON SCHEMA ops_g13b2 TO tutor_control_scope,tutor_control_super,tutor_control_operator,tutor_ops_reader;
GRANT CREATE ON SCHEMA ops_g13b2 TO tutor_control_scope;
GRANT USAGE ON SCHEMA ops_worker_gate TO tutor_control_scope;
GRANT SELECT,UPDATE(paused,version,changed_at) ON ops_worker_gate.state TO tutor_control_scope;
CREATE TABLE ops_g13b2.gate_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 request_id uuid NOT NULL UNIQUE, actor text NOT NULL CHECK(actor ~ '^[a-z][a-z0-9_-]{2,31}$'),
 paused boolean NOT NULL, version integer NOT NULL CHECK(version>1),
 reason text NOT NULL CHECK(reason IN ('SECURITY','INCIDENT','USER_REQUEST','MAINTENANCE','TEST')),
 at timestamptz NOT NULL DEFAULT clock_timestamp());
GRANT SELECT,INSERT ON ops_g13b2.gate_events TO tutor_control_scope;
GRANT USAGE ON SEQUENCE ops_g13b2.gate_events_seq_seq TO tutor_control_scope;
CREATE FUNCTION ops_g13b2.gate_status() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('paused',paused,'version',version,'changedAt',changed_at) FROM ops_worker_gate.state WHERE singleton;
$$;
CREATE FUNCTION ops_g13b2.gate_history() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.seq DESC),'[]'::jsonb) FROM (SELECT seq,request_id,actor,paused,version,reason,at FROM ops_g13b2.gate_events ORDER BY seq DESC LIMIT 100) s;
$$;
CREATE FUNCTION ops_g13b2.change_gate(p_request uuid,p_actor text,p_paused boolean,p_version integer,p_reason text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_old boolean; v_version integer; v_at timestamptz;
BEGIN
 IF session_user <> 'tutor_control_super' THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_actor IS NULL OR p_actor !~ '^[a-z][a-z0-9_-]{2,31}$' OR p_paused IS NULL OR p_version IS NULL OR p_version<1 OR p_reason IS NULL OR p_reason NOT IN ('SECURITY','INCIDENT','USER_REQUEST','MAINTENANCE','TEST') THEN RAISE EXCEPTION 'invalid' USING ERRCODE='22023'; END IF;
 -- No workspace locks here. Fail with conflict if current work has not drained.
 IF NOT pg_try_advisory_xact_lock(1302026,1) THEN RAISE EXCEPTION 'work in progress' USING ERRCODE='55000'; END IF;
 SELECT paused,version INTO STRICT v_old,v_version FROM ops_worker_gate.state WHERE singleton;
 IF v_version<>p_version OR v_old=p_paused THEN RAISE EXCEPTION 'state conflict' USING ERRCODE='55000'; END IF;
 UPDATE ops_worker_gate.state SET paused=p_paused,version=version+1,changed_at=clock_timestamp() WHERE singleton RETURNING changed_at INTO v_at;
 INSERT INTO ops_g13b2.gate_events(request_id,actor,paused,version,reason) VALUES(p_request,p_actor,p_paused,v_version+1,p_reason);
 RETURN jsonb_build_object('paused',p_paused,'version',v_version+1,'changedAt',v_at);
END $$;
ALTER FUNCTION ops_g13b2.gate_status() OWNER TO tutor_control_scope;
ALTER FUNCTION ops_g13b2.gate_history() OWNER TO tutor_control_scope;
ALTER FUNCTION ops_g13b2.change_gate(uuid,text,boolean,integer,text) OWNER TO tutor_control_scope;
REVOKE CREATE ON SCHEMA ops_g13b2 FROM tutor_control_scope;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ops_g13b2 FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops_g13b2.gate_status() TO tutor_control_super,tutor_control_operator,tutor_ops_reader;
GRANT EXECUTE ON FUNCTION ops_g13b2.gate_history() TO tutor_control_super,tutor_control_operator;
GRANT EXECUTE ON FUNCTION ops_g13b2.change_gate(uuid,text,boolean,integer,text) TO tutor_control_super;
COMMIT;
