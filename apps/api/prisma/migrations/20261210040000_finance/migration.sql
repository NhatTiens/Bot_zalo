BEGIN;
-- Preserve prior migrations; expand only the existing billing policy constraint.
ALTER TABLE class_revisions DROP CONSTRAINT class_revisions_billing_policy_check;
ALTER TABLE class_revisions ADD CONSTRAINT class_revisions_billing_policy_check CHECK(billing_policy IN ('ADVANCE_MONTH','EARNED_SESSION','EARNED_HOUR'));
ALTER TABLE class_revisions ADD CONSTRAINT class_revisions_workspace_id_class_id_id_key UNIQUE(workspace_id,class_id,id);
CREATE TABLE finance_invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, revision_id uuid NOT NULL,
 period varchar(7) NOT NULL CHECK(period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'), obligation_key text NOT NULL CHECK(length(obligation_key) BETWEEN 1 AND 128),
 kind text NOT NULL CHECK(kind IN ('MONTH','LESSON')), original_key text, amount_vnd bigint NOT NULL CHECK(amount_vnd BETWEEN 1 AND 9000000000000000), price_vnd bigint NOT NULL CHECK(price_vnd BETWEEN 1 AND 9000000000000000),
 policy text NOT NULL CHECK(policy IN ('ADVANCE_MONTH','EARNED_SESSION','EARNED_HOUR')), duration_minutes int, due_date date NOT NULL, created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((kind='MONTH' AND policy='ADVANCE_MONTH' AND original_key IS NULL AND duration_minutes IS NULL) OR (kind='LESSON' AND policy IN ('EARNED_SESSION','EARNED_HOUR') AND original_key IS NOT NULL AND duration_minutes IS NOT NULL AND duration_minutes BETWEEN 1 AND 1440)),
 UNIQUE(workspace_id,class_id,id), UNIQUE(workspace_id,class_id,obligation_key), FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY(workspace_id,class_id,revision_id) REFERENCES class_revisions(workspace_id,class_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX finance_invoices_workspace_id_period_idx ON finance_invoices(workspace_id,period);
CREATE TABLE finance_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('RECEIPT','REFUND','DISCOUNT','EXPENSE')),
 amount_vnd bigint NOT NULL CHECK(amount_vnd BETWEEN 1 AND 9000000000000000), occurred_on date NOT NULL, reverses_id uuid, reason text CHECK(length(reason)<=200), created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((kind='REFUND')=(reverses_id IS NOT NULL)), CHECK(reverses_id IS DISTINCT FROM id), UNIQUE(workspace_id,class_id,id),
 FOREIGN KEY(workspace_id,class_id) REFERENCES classes(workspace_id,id) ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY(workspace_id,class_id,reverses_id) REFERENCES finance_entries(workspace_id,class_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX finance_entries_workspace_id_occurred_on_idx ON finance_entries(workspace_id,occurred_on);
CREATE INDEX finance_entries_workspace_id_class_id_reverses_id_idx ON finance_entries(workspace_id,class_id,reverses_id);
CREATE TABLE finance_allocations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL, class_id uuid NOT NULL, entry_id uuid NOT NULL, invoice_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('PAYMENT','REFUND','DISCOUNT')), amount_vnd bigint NOT NULL CHECK(amount_vnd BETWEEN 1 AND 9000000000000000), created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(workspace_id,class_id,entry_id) REFERENCES finance_entries(workspace_id,class_id,id) ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY(workspace_id,class_id,invoice_id) REFERENCES finance_invoices(workspace_id,class_id,id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX finance_allocations_workspace_id_class_id_entry_id_idx ON finance_allocations(workspace_id,class_id,entry_id);
CREATE INDEX finance_allocations_workspace_id_class_id_invoice_id_idx ON finance_allocations(workspace_id,class_id,invoice_id);

-- Runtime ledger is append-only. All writes use authenticated workspace transaction.
ALTER TABLE finance_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_invoices FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_invoices_personal_scope ON finance_invoices USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_invoices.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_invoices.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON finance_invoices TO tutor_app;
ALTER TABLE finance_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_entries FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_entries_personal_scope ON finance_entries USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_entries.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_entries.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON finance_entries TO tutor_app;
ALTER TABLE finance_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_allocations FORCE ROW LEVEL SECURITY;
CREATE POLICY finance_allocations_personal_scope ON finance_allocations USING (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_allocations.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')) WITH CHECK (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND EXISTS(SELECT 1 FROM workspaces w JOIN memberships m ON m.workspace_id=w.id WHERE w.id=finance_allocations.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE' AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'));
GRANT SELECT,INSERT ON finance_allocations TO tutor_app;
COMMIT;
