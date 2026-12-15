BEGIN;
ALTER TABLE class_revisions DROP CONSTRAINT class_revisions_billing_policy_check;
ALTER TABLE class_revisions ADD CONSTRAINT class_revisions_billing_policy_check CHECK(billing_policy IN ('ADVANCE_MONTH','EARNED_SESSION','EARNED_HOUR','PACKAGE'));
ALTER TABLE finance_invoices DROP CONSTRAINT finance_invoices_kind_check, DROP CONSTRAINT finance_invoices_policy_check, DROP CONSTRAINT finance_invoices_check;
ALTER TABLE finance_invoices ADD CONSTRAINT finance_invoices_kind_check CHECK(kind IN ('MONTH','LESSON','PACKAGE')), ADD CONSTRAINT finance_invoices_policy_check CHECK(policy IN ('ADVANCE_MONTH','EARNED_SESSION','EARNED_HOUR','PACKAGE')), ADD CONSTRAINT finance_invoices_shape_check CHECK((kind='MONTH' AND policy='ADVANCE_MONTH' AND original_key IS NULL AND duration_minutes IS NULL) OR (kind='LESSON' AND policy IN ('EARNED_SESSION','EARNED_HOUR') AND original_key IS NOT NULL AND duration_minutes BETWEEN 1 AND 1440 AND duration_minutes IS NOT NULL) OR (kind='PACKAGE' AND policy='PACKAGE' AND original_key IS NULL AND duration_minutes IS NULL));
ALTER TABLE finance_entries DROP CONSTRAINT finance_entries_kind_check, DROP CONSTRAINT finance_entries_check;
ALTER TABLE finance_entries ADD CONSTRAINT finance_entries_kind_check CHECK(kind IN ('RECEIPT','REFUND','DISCOUNT','EXPENSE','SURCHARGE','DISCOUNT_REVERSAL','EXPENSE_REVERSAL','SURCHARGE_REVERSAL')), ADD CONSTRAINT finance_entries_reversal_shape CHECK((kind IN ('REFUND','DISCOUNT_REVERSAL','EXPENSE_REVERSAL','SURCHARGE_REVERSAL'))=(reverses_id IS NOT NULL));
CREATE UNIQUE INDEX finance_full_reversal_once ON finance_entries(workspace_id,class_id,reverses_id) WHERE kind IN ('DISCOUNT_REVERSAL','EXPENSE_REVERSAL','SURCHARGE_REVERSAL');
ALTER TABLE finance_allocations DROP CONSTRAINT finance_allocations_kind_check;
ALTER TABLE finance_allocations ADD CONSTRAINT finance_allocations_kind_check CHECK(kind IN ('PAYMENT','REFUND','DISCOUNT','DISCOUNT_REVERSAL','SURCHARGE','SURCHARGE_REVERSAL'));
CREATE TABLE finance_closes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
 period varchar(7) NOT NULL CHECK(period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'), snapshot jsonb NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(workspace_id,period)
);
CREATE TABLE finance_packages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, invoice_id uuid NOT NULL,
 starts_on date NOT NULL, expires_on date NOT NULL CHECK(expires_on>=starts_on AND expires_on<=starts_on+366),
 sessions int NOT NULL CHECK(sessions BETWEEN 1 AND 1000), version int NOT NULL DEFAULT 1 CHECK(version>=1), cancelled boolean NOT NULL DEFAULT false,
 UNIQUE(workspace_id,class_id,id), UNIQUE(workspace_id,class_id,invoice_id),
 FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(workspace_id,class_id,invoice_id) REFERENCES finance_invoices(workspace_id,class_id,id) ON DELETE RESTRICT
);
CREATE TABLE finance_package_uses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, package_id uuid NOT NULL,
 original_key text NOT NULL CHECK(length(original_key) BETWEEN 1 AND 128), actual_date date NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(workspace_id,class_id,original_key),
 FOREIGN KEY(workspace_id,class_id,package_id) REFERENCES finance_packages(workspace_id,class_id,id) ON DELETE RESTRICT
);
CREATE INDEX finance_package_uses_workspace_id_class_id_package_id_idx ON finance_package_uses(workspace_id,class_id,package_id);
ALTER TABLE finance_closes ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_closes FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_closes_personal_scope ON finance_closes USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_closes.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_closes.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON finance_closes TO tutor_app;
ALTER TABLE finance_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_packages FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_packages_personal_scope ON finance_packages USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_packages.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_packages.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON finance_packages TO tutor_app;
ALTER TABLE finance_package_uses ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_package_uses FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_package_uses_personal_scope ON finance_package_uses USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_package_uses.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_package_uses.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON finance_package_uses TO tutor_app;
GRANT UPDATE(expires_on,version,cancelled) ON finance_packages TO tutor_app;
COMMIT;
