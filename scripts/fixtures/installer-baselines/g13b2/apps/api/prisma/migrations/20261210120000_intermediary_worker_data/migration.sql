BEGIN;
ALTER TABLE organization_profiles ADD COLUMN reply_worker_enabled boolean NOT NULL DEFAULT false, ADD COLUMN retention_enabled boolean NOT NULL DEFAULT false, ADD COLUMN retention_last_run_at timestamptz(3);
GRANT UPDATE(reply_worker_enabled,retention_enabled,retention_last_run_at) ON organization_profiles TO tutor_app;
ALTER TABLE recruitment_applicants ADD COLUMN closed_at timestamptz(3);
ALTER TABLE recruitment_applicants ADD CONSTRAINT recruitment_closed_shape CHECK(closed_at IS NULL OR status IN ('REJECTED','WITHDRAWN','DECLINED'));
GRANT UPDATE(closed_at) ON recruitment_applicants TO tutor_app;
CREATE TABLE intermediary_reply_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, recruitment_id uuid NOT NULL, event_id uuid NOT NULL,
 recruitment_version int NOT NULL CHECK(recruitment_version>0), status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','READY','SKIPPED','EXPIRED','CANCELLED')),
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at timestamptz(3) NOT NULL,
 CHECK(expires_at>created_at), UNIQUE(workspace_id,event_id),
 FOREIGN KEY(workspace_id,recruitment_id) REFERENCES recruitments(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX intermediary_reply_jobs_queue_idx ON intermediary_reply_jobs(workspace_id,status,created_at);
CREATE TABLE applicant_cv_texts (
 applicant_id uuid PRIMARY KEY, workspace_id uuid NOT NULL, recruitment_id uuid NOT NULL,
 ciphertext text NOT NULL CHECK(length(ciphertext) BETWEEN 63 AND 16500), byte_length int NOT NULL CHECK(byte_length BETWEEN 1 AND 8192), consent_at timestamptz(3) NOT NULL,
 UNIQUE(workspace_id,recruitment_id,applicant_id),
 FOREIGN KEY(workspace_id,recruitment_id,applicant_id) REFERENCES recruitment_applicants(workspace_id,recruitment_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
ALTER TABLE intermediary_reply_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE intermediary_reply_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY intermediary_reply_jobs_read ON intermediary_reply_jobs FOR SELECT USING (intermediary_reply_jobs.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=intermediary_reply_jobs.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER','RECRUITER')));
CREATE POLICY intermediary_reply_jobs_insert ON intermediary_reply_jobs FOR INSERT WITH CHECK (intermediary_reply_jobs.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=intermediary_reply_jobs.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER','RECRUITER')));
CREATE POLICY intermediary_reply_jobs_update ON intermediary_reply_jobs FOR UPDATE USING (intermediary_reply_jobs.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=intermediary_reply_jobs.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER'))) WITH CHECK (intermediary_reply_jobs.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=intermediary_reply_jobs.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
GRANT SELECT,INSERT ON intermediary_reply_jobs TO tutor_app;
GRANT UPDATE(status) ON intermediary_reply_jobs TO tutor_app;
ALTER TABLE applicant_cv_texts ENABLE ROW LEVEL SECURITY;
ALTER TABLE applicant_cv_texts FORCE ROW LEVEL SECURITY;
CREATE POLICY applicant_cv_texts_read ON applicant_cv_texts FOR SELECT USING (applicant_cv_texts.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=applicant_cv_texts.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
CREATE POLICY applicant_cv_texts_insert ON applicant_cv_texts FOR INSERT WITH CHECK (applicant_cv_texts.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=applicant_cv_texts.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
CREATE POLICY applicant_cv_texts_update ON applicant_cv_texts FOR UPDATE USING (applicant_cv_texts.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=applicant_cv_texts.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER'))) WITH CHECK (applicant_cv_texts.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=applicant_cv_texts.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
CREATE POLICY applicant_cv_texts_delete ON applicant_cv_texts FOR DELETE USING (applicant_cv_texts.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=applicant_cv_texts.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
GRANT SELECT,INSERT,DELETE ON applicant_cv_texts TO tutor_app;
GRANT UPDATE(ciphertext,byte_length,consent_at) ON applicant_cv_texts TO tutor_app;
COMMIT;
