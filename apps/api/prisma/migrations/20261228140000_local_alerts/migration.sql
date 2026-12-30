BEGIN;
-- Original decisions are immutable. A repost may add a warning, never replace a decision.
CREATE UNIQUE INDEX bot_decision_workspace_pair ON bot_decisions(workspace_id,id);
DROP INDEX IF EXISTS bot_decisions_workspace_id_id_idx;
CREATE INDEX bot_decision_recent ON bot_decisions(workspace_id,created_at DESC,id DESC);
CREATE INDEX worker_jobs_dashboard ON worker_jobs(workspace_id,created_at);
CREATE TABLE bot_risk_notes (
 workspace_id uuid NOT NULL,
 decision_id uuid NOT NULL,
 signal text NOT NULL CHECK(signal IN ('ADVANCE','SECRET','INSTALL','PRESSURE','PROMISE','SHORT_LINK','CHANGED','DEPOSIT')),
 PRIMARY KEY(workspace_id,decision_id,signal),
 FOREIGN KEY(workspace_id,decision_id) REFERENCES bot_decisions(workspace_id,id) ON DELETE CASCADE
);
ALTER TABLE bot_risk_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_risk_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY alerts_owner ON bot_risk_notes USING (
 workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid AND
 EXISTS (SELECT FROM workspaces w JOIN memberships m ON m.workspace_id=w.id
 WHERE w.id=bot_risk_notes.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE'
 AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid
 AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE')
);
GRANT INSERT, SELECT ON bot_risk_notes TO tutor_app;
COMMIT;
