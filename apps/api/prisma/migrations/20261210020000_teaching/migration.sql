BEGIN;
CREATE TABLE profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 subjects text[] NOT NULL DEFAULT '{}', grade_levels text[] NOT NULL DEFAULT '{}', qualifications text[] NOT NULL DEFAULT '{}', gap_minutes integer NOT NULL DEFAULT 30 CHECK(gap_minutes BETWEEN 0 AND 1440), include_makeups_in_matching boolean NOT NULL DEFAULT false, timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh' CHECK(timezone='Asia/Ho_Chi_Minh'), experience_years integer NOT NULL DEFAULT 0 CHECK(experience_years BETWEEN 0 AND 80), teaching_modes text[] NOT NULL DEFAULT '{}' CHECK(teaching_modes <@ ARRAY['ONLINE','OFFLINE']::text[]), areas text[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id)
);
CREATE TABLE students (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 alias text NOT NULL CHECK(length(trim(alias)) BETWEEN 1 AND 200), guardian_alias text CHECK(length(guardian_alias)<=100), guardian_contact_ciphertext text CHECK(length(guardian_contact_ciphertext)<=2048), status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','ARCHIVED')), version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id)
);
CREATE INDEX students_workspace_id_status_id_idx ON students(workspace_id,status,id);
CREATE TABLE classes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 student_id uuid NOT NULL, name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200), start_date date NOT NULL, status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','PAUSED','ENDED')), version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id), FOREIGN KEY(workspace_id,student_id) REFERENCES students(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX classes_workspace_id_status_id_idx ON classes(workspace_id,status,id);
CREATE INDEX classes_workspace_id_student_id_idx ON classes(workspace_id,student_id);
CREATE TABLE class_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, effective_from date NOT NULL, effective_to date CHECK(effective_to>effective_from), price_vnd bigint NOT NULL CHECK(price_vnd BETWEEN 1 AND 9000000000000000), billing_policy text NOT NULL CHECK(billing_policy IN ('ADVANCE_MONTH','EARNED_SESSION')), version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id), UNIQUE(workspace_id,class_id,effective_from), FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX class_revisions_one_open ON class_revisions(workspace_id,class_id) WHERE effective_to IS NULL;
-- PostgreSQL exclusion constraint enforces non-overlap even under concurrent writers.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE class_revisions ADD CONSTRAINT class_revisions_no_overlap EXCLUDE USING gist (workspace_id WITH =, class_id WITH =, daterange(effective_from,effective_to,'[)') WITH &&);
CREATE TABLE class_status_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, status text NOT NULL CHECK(status IN ('ACTIVE','PAUSED','ENDED')), effective_date date NOT NULL, created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, class_version integer NOT NULL CHECK(class_version>0), UNIQUE(workspace_id,id), UNIQUE(workspace_id,class_id,class_version), FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Transaction variables set only by authenticated service. Require active owner and PERSONAL scope on every table.
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY profiles_personal_scope ON profiles USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=profiles.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=profiles.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE students FORCE ROW LEVEL SECURITY;
CREATE POLICY students_personal_scope ON students USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=students.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=students.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes FORCE ROW LEVEL SECURITY;
CREATE POLICY classes_personal_scope ON classes USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=classes.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=classes.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
ALTER TABLE class_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_revisions FORCE ROW LEVEL SECURITY;
CREATE POLICY class_revisions_personal_scope ON class_revisions USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=class_revisions.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=class_revisions.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
ALTER TABLE class_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_status_events FORCE ROW LEVEL SECURITY;
CREATE POLICY class_status_events_personal_scope ON class_status_events USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=class_status_events.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=class_status_events.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON profiles,students,classes,class_revisions,class_status_events TO tutor_app;
GRANT UPDATE(subjects,grade_levels,qualifications,gap_minutes,include_makeups_in_matching,timezone,experience_years,teaching_modes,areas,version) ON profiles TO tutor_app;
GRANT UPDATE(alias,guardian_alias,guardian_contact_ciphertext,status,version) ON students TO tutor_app;
GRANT UPDATE(name,status,version) ON classes TO tutor_app;
GRANT UPDATE(effective_to,version) ON class_revisions TO tutor_app;
COMMIT;
