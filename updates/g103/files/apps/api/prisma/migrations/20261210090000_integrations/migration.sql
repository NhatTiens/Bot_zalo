BEGIN;
ALTER TABLE worker_controls ADD COLUMN push_device_id uuid, ADD COLUMN push_token_ciphertext text, ADD COLUMN push_token_hash text UNIQUE, ADD COLUMN push_family_id uuid, ADD COLUMN push_platform text;
ALTER TABLE worker_controls ADD CONSTRAINT worker_controls_push_complete CHECK ((push_device_id IS NULL AND push_token_ciphertext IS NULL AND push_token_hash IS NULL AND push_family_id IS NULL AND push_platform IS NULL) OR (push_device_id IS NOT NULL AND push_token_ciphertext IS NOT NULL AND push_token_hash IS NOT NULL AND push_token_hash ~ '^[a-f0-9]{64}$' AND push_family_id IS NOT NULL AND push_platform IS NOT NULL AND push_platform IN ('ANDROID','IOS')));
ALTER TABLE worker_jobs ADD COLUMN source_kind text NOT NULL DEFAULT 'MANUAL_IMPORT' CHECK(source_kind IN ('MANUAL_IMPORT','ZALO_GMF')), ADD COLUMN push_state text NOT NULL DEFAULT 'NONE' CHECK(push_state IN ('NONE','PENDING','SENDING','ACCEPTED','REJECTED','UNKNOWN','SKIPPED')), ADD COLUMN push_target_id uuid, ADD COLUMN push_at timestamptz(3);
ALTER TABLE worker_jobs ADD CONSTRAINT worker_jobs_push_complete CHECK ((push_state='NONE' AND push_target_id IS NULL AND push_at IS NULL) OR (push_state<>'NONE' AND push_target_id IS NOT NULL AND push_at IS NOT NULL AND status='DONE' AND notification_count>0));
CREATE INDEX worker_jobs_push_idx ON worker_jobs(workspace_id,push_state,push_at);
GRANT UPDATE(push_device_id,push_token_ciphertext,push_token_hash,push_family_id,push_platform) ON worker_controls TO tutor_app;
GRANT UPDATE(push_state,push_target_id,push_at) ON worker_jobs TO tutor_app;
COMMIT;
