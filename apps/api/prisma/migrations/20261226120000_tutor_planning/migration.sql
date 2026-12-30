BEGIN;
-- Workspace-private points, directed routes and confirmed outcomes.
CREATE TABLE bot_planner (
 workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE RESTRICT,
 version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
 state jsonb NOT NULL DEFAULT '{}'::jsonb
   CHECK (jsonb_typeof(state)='object' AND octet_length(state::text)<=256000)
);
ALTER TABLE bot_planner ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_planner FORCE ROW LEVEL SECURITY;
CREATE POLICY planner_owner ON bot_planner
 USING (
  workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid
  AND EXISTS (
   SELECT FROM workspaces w JOIN memberships m ON m.workspace_id=w.id
   WHERE w.id=bot_planner.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE'
     AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid
     AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'
  )
 );
GRANT SELECT, INSERT, UPDATE(version,state) ON bot_planner TO tutor_app;
COMMIT;
