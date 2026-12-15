-- G2 physical slice, G1 logical design remains authoritative. Migration owner is NOT runtime role.
BEGIN;
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email_normalized text NOT NULL UNIQUE,
 password_hash text NOT NULL, status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACTIVE','SUSPENDED','DELETED')),
 verified_at timestamptz(3), created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(email_normalized=lower(btrim(email_normalized)) AND length(email_normalized) BETWEEN 3 AND 254)
);
CREATE TABLE sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 refresh_hash text NOT NULL UNIQUE, expires_at timestamptz(3) NOT NULL, revoked_at timestamptz(3), family_id uuid NOT NULL
);
CREATE INDEX sessions_user_id_family_id_idx ON sessions(user_id,family_id);
CREATE TABLE workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('PERSONAL','ORG')),
 owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED','ARCHIVED')), version integer NOT NULL DEFAULT 1 CHECK(version>0)
);
CREATE UNIQUE INDEX workspaces_one_personal_owner ON workspaces(owner_user_id) WHERE kind='PERSONAL';
CREATE INDEX workspaces_owner_user_id_idx ON workspaces(owner_user_id);
CREATE TABLE memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 role text NOT NULL CHECK(role IN ('OWNER','MANAGER','RECRUITER','SUPPORT','VIEWER')),
 status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('INVITED','ACTIVE','REVOKED')), version integer NOT NULL DEFAULT 1 CHECK(version>0),
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,user_id)
);
CREATE INDEX memberships_user_id_idx ON memberships(user_id);
CREATE TABLE idempotency_keys (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 actor_id uuid NOT NULL, route text NOT NULL, key text NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 result_ref text, expires_at timestamptz(3) NOT NULL, UNIQUE(workspace_id,id), UNIQUE(workspace_id,actor_id,route,key),
 FOREIGN KEY(workspace_id,actor_id) REFERENCES memberships(workspace_id,user_id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX idempotency_keys_expires_at_idx ON idempotency_keys(expires_at);
CREATE TABLE audit_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 actor_id uuid NOT NULL, action text NOT NULL, resource_type text NOT NULL, resource_id text, result text NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,actor_id) REFERENCES memberships(workspace_id,user_id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX audit_logs_workspace_id_created_at_idx ON audit_logs(workspace_id,created_at);
-- Scoped transaction variable is set by trusted backend after auth (G3). No variable = no rows.
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace_scope ON workspaces USING (id = nullif(current_setting('app.workspace_id',true),'')::uuid) WITH CHECK (id = nullif(current_setting('app.workspace_id',true),'')::uuid);
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_scope ON memberships USING (workspace_id = nullif(current_setting('app.workspace_id',true),'')::uuid) WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id',true),'')::uuid);
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY key_scope ON idempotency_keys USING (workspace_id = nullif(current_setting('app.workspace_id',true),'')::uuid) WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id',true),'')::uuid);
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_scope ON audit_logs USING (workspace_id = nullif(current_setting('app.workspace_id',true),'')::uuid) WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id',true),'')::uuid);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO tutor_app;
GRANT SELECT ON memberships,workspaces TO tutor_app;
GRANT SELECT,INSERT,UPDATE ON idempotency_keys TO tutor_app;
GRANT SELECT,INSERT ON audit_logs TO tutor_app;
-- No runtime access to users/sessions until G3 auth design.
COMMIT;
