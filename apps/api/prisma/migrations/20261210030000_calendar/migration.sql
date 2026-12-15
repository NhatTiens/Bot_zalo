BEGIN;
CREATE TABLE calendar_rules (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL,
 effective_from date NOT NULL, slots jsonb NOT NULL CHECK(jsonb_typeof(slots)='array' AND jsonb_array_length(slots)<=28),
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,class_id,effective_from), FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE calendar_busy (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 from_date date NOT NULL, until_date date NOT NULL CHECK(until_date>from_date), weekdays integer[] NOT NULL CHECK(cardinality(weekdays) BETWEEN 1 AND 7 AND weekdays <@ ARRAY[1,2,3,4,5,6,7]),
 start_minute integer NOT NULL CHECK(start_minute BETWEEN 0 AND 1439), end_minute integer NOT NULL CHECK(end_minute BETWEEN 1 AND 1440 AND end_minute>start_minute), label text NOT NULL CHECK(length(label) BETWEEN 1 AND 100), cancelled boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id)
);
CREATE INDEX calendar_busy_workspace_id_from_date_until_date_idx ON calendar_busy(workspace_id,from_date,until_date);
CREATE TABLE calendar_exceptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL,
 original_date date NOT NULL, original_start integer NOT NULL CHECK(original_start BETWEEN 0 AND 1439), status text NOT NULL CHECK(status IN ('PLANNED','ATTENDED','ABSENT_FREE','ABSENT_CHARGED')),
 makeup_date date, makeup_start integer, makeup_end integer, makeup_status text, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 CHECK((makeup_date IS NULL AND makeup_start IS NULL AND makeup_end IS NULL AND makeup_status IS NULL) OR (status='ABSENT_FREE' AND makeup_date IS NOT NULL AND makeup_date>=original_date AND makeup_start IS NOT NULL AND makeup_end IS NOT NULL AND makeup_start BETWEEN 0 AND 1439 AND makeup_end BETWEEN 1 AND 1440 AND makeup_end>makeup_start AND makeup_status IS NOT NULL AND makeup_status IN ('PLANNED','ATTENDED','ABSENT_FREE','ABSENT_CHARGED'))),
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,class_id,original_date,original_start), FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE calendar_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 slots jsonb NOT NULL CHECK(jsonb_typeof(slots)='array' AND jsonb_array_length(slots) BETWEEN 1 AND 90), expires_at timestamptz(3) NOT NULL,
 status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','RELEASED')), version integer NOT NULL DEFAULT 1 CHECK(version>0), UNIQUE(workspace_id,id)
);
CREATE INDEX calendar_reservations_workspace_id_status_expires_at_idx ON calendar_reservations(workspace_id,status,expires_at);
ALTER TABLE calendar_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_rules FORCE ROW LEVEL SECURITY;
CREATE POLICY calendar_rules_personal_scope ON calendar_rules USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_rules.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_rules.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON calendar_rules TO tutor_app;
ALTER TABLE calendar_busy ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_busy FORCE ROW LEVEL SECURITY;
CREATE POLICY calendar_busy_personal_scope ON calendar_busy USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_busy.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_busy.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON calendar_busy TO tutor_app;
ALTER TABLE calendar_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_exceptions FORCE ROW LEVEL SECURITY;
CREATE POLICY calendar_exceptions_personal_scope ON calendar_exceptions USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_exceptions.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_exceptions.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON calendar_exceptions TO tutor_app;
ALTER TABLE calendar_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_reservations FORCE ROW LEVEL SECURITY;
CREATE POLICY calendar_reservations_personal_scope ON calendar_reservations USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_reservations.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=calendar_reservations.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON calendar_reservations TO tutor_app;
GRANT UPDATE(from_date,until_date,weekdays,start_minute,end_minute,label,cancelled,version) ON calendar_busy TO tutor_app;
GRANT UPDATE(status,makeup_date,makeup_start,makeup_end,makeup_status,version) ON calendar_exceptions TO tutor_app;
GRANT UPDATE(status,version) ON calendar_reservations TO tutor_app;
COMMIT;
