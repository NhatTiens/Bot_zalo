BEGIN;
-- An owner can change their votes without changing the historical decision.
CREATE TABLE bot_learning (
 workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
 votes jsonb NOT NULL DEFAULT '[]'::jsonb
   CHECK (jsonb_typeof(votes)='array' AND jsonb_array_length(votes)<=200 AND octet_length(votes::text)<=20000)
);
ALTER TABLE bot_learning ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_learning FORCE ROW LEVEL SECURITY;
CREATE POLICY learning_owner ON bot_learning
 USING (
  workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid
  AND EXISTS (
   SELECT FROM workspaces w JOIN memberships m ON m.workspace_id=w.id
   WHERE w.id=bot_learning.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE'
     AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid
     AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'
  )
 );
GRANT SELECT, INSERT, UPDATE(enabled,version,votes) ON bot_learning TO tutor_app;
COMMIT;
