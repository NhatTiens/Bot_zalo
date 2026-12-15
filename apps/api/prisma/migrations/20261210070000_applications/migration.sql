BEGIN;
CREATE TABLE tutor_applications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'), source jsonb NOT NULL CHECK(jsonb_typeof(source)='object'), terms jsonb NOT NULL CHECK(jsonb_typeof(terms)='object'),
 reservation_id uuid NOT NULL, status text NOT NULL DEFAULT 'WAITING' CHECK(status IN ('WAITING','ASSIGNED','CANCELLED')), version integer NOT NULL DEFAULT 1 CHECK(version>=1),
 class_id uuid, fee_entry_id uuid, estimate jsonb, created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,fingerprint), UNIQUE(workspace_id,reservation_id),
 FOREIGN KEY(workspace_id,reservation_id) REFERENCES calendar_reservations(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,class_id,fee_entry_id) REFERENCES finance_entries(workspace_id,class_id,id) ON DELETE RESTRICT,
 CHECK((status='ASSIGNED' AND class_id IS NOT NULL AND estimate IS NOT NULL) OR (status<>'ASSIGNED' AND class_id IS NULL AND estimate IS NULL AND fee_entry_id IS NULL)),
 CHECK(estimate IS NULL OR jsonb_typeof(estimate)='object')
);
CREATE UNIQUE INDEX tutor_applications_class_once ON tutor_applications(workspace_id,class_id) WHERE class_id IS NOT NULL;
CREATE UNIQUE INDEX tutor_applications_fee_once ON tutor_applications(workspace_id,class_id,fee_entry_id) WHERE fee_entry_id IS NOT NULL;
CREATE INDEX tutor_applications_workspace_id_class_id_idx ON tutor_applications(workspace_id,class_id);
ALTER TABLE tutor_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutor_applications FORCE ROW LEVEL SECURITY;
CREATE POLICY tutor_applications_personal_scope ON tutor_applications USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=tutor_applications.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=tutor_applications.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON tutor_applications TO tutor_app;
GRANT UPDATE(status,version,class_id,estimate,fee_entry_id,reservation_id) ON tutor_applications TO tutor_app;
COMMIT;
