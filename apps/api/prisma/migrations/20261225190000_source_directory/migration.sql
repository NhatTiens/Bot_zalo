BEGIN;
-- An owner can change their directory without changing the historical decision.
CREATE TABLE bot_directory (
 workspace_id uuid PRIMARY KEY REFERENCES workspaces(id) ON DELETE RESTRICT,
 version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
 entries jsonb NOT NULL DEFAULT '[]'::jsonb
   CHECK (jsonb_typeof(entries)='array' AND jsonb_array_length(entries)<=100 AND octet_length(entries::text)<=256000)
);
ALTER TABLE bot_directory ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_directory FORCE ROW LEVEL SECURITY;
CREATE POLICY directory_owner ON bot_directory
 USING (
  workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid
  AND EXISTS (
   SELECT FROM workspaces w JOIN memberships m ON m.workspace_id=w.id
   WHERE w.id=bot_directory.workspace_id AND w.kind='PERSONAL' AND w.status='ACTIVE'
     AND w.owner_user_id=nullif(current_setting('app.user_id',true),'')::uuid
     AND m.user_id=w.owner_user_id AND m.role='OWNER' AND m.status='ACTIVE'
  )
 );
GRANT SELECT, INSERT, UPDATE(version,entries) ON bot_directory TO tutor_app;
COMMIT;
