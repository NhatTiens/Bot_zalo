BEGIN;
ALTER TABLE recruitment_applicants ADD COLUMN redacted_at timestamptz(3), ADD COLUMN cv_summary jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN cv_consent_at timestamptz(3);
ALTER TABLE recruitment_applicants ADD CONSTRAINT recruitment_cv_shape CHECK(jsonb_typeof(cv_summary)='object' AND ((cv_consent_at IS NULL) = (cv_summary='{}'::jsonb)));
ALTER TABLE recruitment_applicants ADD CONSTRAINT recruitment_redaction_shape CHECK(redacted_at IS NULL OR (alias='Đã ẩn danh' AND source_ref='ERASED-'||upper(id::text) AND details='{}'::jsonb AND cv_summary='{}'::jsonb AND cv_consent_at IS NULL AND status IN ('REJECTED','WITHDRAWN','DECLINED')));
ALTER TABLE recruitment_assignments ADD COLUMN net_fee_vnd int NOT NULL DEFAULT 0;
ALTER TABLE recruitment_assignments ADD UNIQUE(workspace_id,id);
UPDATE recruitment_assignments SET net_fee_vnd=fee_vnd WHERE fee_received_at IS NOT NULL;
ALTER TABLE recruitment_assignments ADD CONSTRAINT recruitment_fee_balance CHECK(net_fee_vnd BETWEEN 0 AND fee_vnd AND ((fee_received_at IS NOT NULL) = (fee_vnd>0 AND net_fee_vnd=fee_vnd)) AND (revoked_at IS NULL OR net_fee_vnd=0));
CREATE TABLE recruitment_fee_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, assignment_id uuid NOT NULL, actor_id uuid,
 kind text NOT NULL CHECK(kind IN ('RECEIVE','REFUND')), amount_vnd int NOT NULL CHECK(amount_vnd BETWEEN 1 AND 100000000), created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(workspace_id,assignment_id) REFERENCES recruitment_assignments(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY(workspace_id,actor_id) REFERENCES memberships(workspace_id,user_id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX recruitment_fee_entries_assignment_idx ON recruitment_fee_entries(workspace_id,assignment_id,created_at);
INSERT INTO recruitment_fee_entries(workspace_id,assignment_id,kind,amount_vnd,created_at) SELECT workspace_id,id,'RECEIVE',fee_vnd,fee_received_at FROM recruitment_assignments WHERE fee_received_at IS NOT NULL;
CREATE TABLE organization_profiles (
 workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 120), area text NOT NULL CHECK(length(area)<=120), description text NOT NULL CHECK(length(description)<=500), version int NOT NULL DEFAULT 1 CHECK(version>0)
);
GRANT UPDATE(net_fee_vnd) ON recruitment_assignments TO tutor_app;
GRANT UPDATE(redacted_at,alias,source_ref,details,cv_summary,cv_consent_at) ON recruitment_applicants TO tutor_app;
DROP POLICY recruitment_applicants_read ON recruitment_applicants;
CREATE POLICY recruitment_applicants_read ON recruitment_applicants FOR SELECT USING (recruitment_applicants.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=recruitment_applicants.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER','RECRUITER')));
ALTER TABLE recruitment_fee_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruitment_fee_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY recruitment_fee_entries_read ON recruitment_fee_entries FOR SELECT USING (recruitment_fee_entries.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=recruitment_fee_entries.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
CREATE POLICY recruitment_fee_entries_insert ON recruitment_fee_entries FOR INSERT WITH CHECK (recruitment_fee_entries.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=recruitment_fee_entries.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')) AND actor_id=nullif(current_setting('app.user_id',true),'')::uuid);
GRANT SELECT,INSERT ON recruitment_fee_entries TO tutor_app;
ALTER TABLE organization_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY organization_profiles_read ON organization_profiles FOR SELECT USING (organization_profiles.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=organization_profiles.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE'));
CREATE POLICY organization_profiles_insert ON organization_profiles FOR INSERT WITH CHECK (organization_profiles.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=organization_profiles.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
GRANT SELECT,INSERT ON organization_profiles TO tutor_app;
CREATE POLICY organization_profiles_update ON organization_profiles FOR UPDATE USING (organization_profiles.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=organization_profiles.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER'))) WITH CHECK (organization_profiles.workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=organization_profiles.workspace_id AND w.kind='ORG' AND w.status='ACTIVE' AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='ACTIVE' AND m.role IN ('OWNER','MANAGER')));
GRANT UPDATE(display_name,area,description,version) ON organization_profiles TO tutor_app;
COMMIT;
