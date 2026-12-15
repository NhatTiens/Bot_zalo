BEGIN;
CREATE TABLE worker_controls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1 CHECK(version>=1), heartbeat_at timestamptz(3)
);
CREATE TABLE worker_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'), digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 source_group text NOT NULL CHECK(length(source_group) BETWEEN 1 AND 100), source_sender text NOT NULL CHECK(length(source_sender) BETWEEN 1 AND 100),
 message text CHECK(length(message) BETWEEN 1 AND 12000), status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','RUNNING','DONE','DEAD')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5), available_at timestamptz(3) NOT NULL, expires_at timestamptz(3) NOT NULL,
 lease_token uuid, lease_until timestamptz(3), reason text CHECK(reason IN ('EXPIRED','ATTEMPTS_EXHAUSTED','PROCESSING_FAILED','INVALID_INPUT','SOURCE_REVOKED')),
 result jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(result)='array'), notification_count integer NOT NULL DEFAULT 0 CHECK(notification_count BETWEEN 0 AND 200), read_at timestamptz(3),
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(workspace_id,fingerprint),
 CHECK((status='RUNNING' AND lease_token IS NOT NULL AND lease_until IS NOT NULL) OR (status<>'RUNNING' AND lease_token IS NULL AND lease_until IS NULL)),
 CHECK((status IN ('PENDING','RUNNING') AND message IS NOT NULL) OR (status IN ('DONE','DEAD') AND message IS NULL)),
 CHECK(status='DONE' OR notification_count=0), CHECK(read_at IS NULL OR notification_count>0)
);
CREATE INDEX worker_jobs_workspace_id_status_available_at_idx ON worker_jobs(workspace_id,status,available_at);
CREATE INDEX worker_jobs_workspace_id_id_idx ON worker_jobs(workspace_id,id);
ALTER TABLE worker_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_controls FORCE ROW LEVEL SECURITY;
CREATE POLICY worker_controls_personal_scope ON worker_controls USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=worker_controls.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=worker_controls.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON worker_controls TO tutor_app;
ALTER TABLE worker_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY worker_jobs_personal_scope ON worker_jobs USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=worker_jobs.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=worker_jobs.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON worker_jobs TO tutor_app;
GRANT UPDATE(enabled,version,heartbeat_at) ON worker_controls TO tutor_app;
GRANT UPDATE(message,status,attempts,available_at,lease_token,lease_until,reason,result,notification_count,read_at) ON worker_jobs TO tutor_app;
COMMIT;
