BEGIN;
-- Operational schema, intentionally outside the Prisma tenant models.
CREATE SCHEMA ops_worker_gate;
REVOKE ALL ON SCHEMA ops_worker_gate FROM PUBLIC;
CREATE TABLE ops_worker_gate.state (
 singleton boolean PRIMARY KEY CHECK(singleton), paused boolean NOT NULL,
 version integer NOT NULL CHECK(version>0), changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO ops_worker_gate.state(singleton,paused,version) VALUES(true,false,1);
REVOKE ALL ON ops_worker_gate.state FROM PUBLIC;
GRANT USAGE ON SCHEMA ops_worker_gate TO tutor_app;
GRANT SELECT ON ops_worker_gate.state TO tutor_app;
-- Shared transaction lock drains local work before the administrator commits a pause.
-- The fixed advisory lock namespace is reserved for this global gate.
CREATE FUNCTION ops_worker_gate.allowed() RETURNS boolean
 LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v boolean;
BEGIN
 PERFORM pg_advisory_xact_lock_shared(1302026,1);
 SELECT NOT paused INTO STRICT v FROM ops_worker_gate.state WHERE singleton;
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION ops_worker_gate.allowed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ops_worker_gate.allowed() TO tutor_app;
COMMIT;
