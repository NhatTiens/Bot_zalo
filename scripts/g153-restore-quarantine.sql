-- Execute ONLY on an isolated, newly restored G15 tutor_test DB, before starting any runtime.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'tutor_test' OR current_user <> 'tutor_migrator' THEN
   RAISE EXCEPTION 'Isolated test restore required';
 END IF;
 IF (SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) <> 17 THEN
   RAISE EXCEPTION 'G15 migration baseline required';
 END IF;
 IF (SELECT count(*) FROM ops_worker_gate.state WHERE singleton) <> 1 THEN
   RAISE EXCEPTION 'Global gate missing';
 END IF;
END $$;
UPDATE ops_worker_gate.state SET paused=true, version=version+1, changed_at=clock_timestamp()
 WHERE singleton AND NOT paused;
UPDATE sessions SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP);
UPDATE auth_challenges SET consumed_at=COALESCE(consumed_at,CURRENT_TIMESTAMP);
UPDATE worker_controls SET enabled=false, version=version+1, heartbeat_at=NULL,
 push_device_id=NULL, push_token_ciphertext=NULL, push_token_hash=NULL, push_family_id=NULL, push_platform=NULL
 WHERE enabled OR heartbeat_at IS NOT NULL OR push_device_id IS NOT NULL;
UPDATE organization_profiles SET reply_worker_enabled=false, retention_enabled=false, version=version+1
 WHERE reply_worker_enabled OR retention_enabled;
-- A restored snapshot must never replay an ambiguous external delivery.
UPDATE worker_jobs SET push_state=CASE WHEN push_state='SENDING' THEN 'UNKNOWN' ELSE 'SKIPPED' END, push_at=now()
 WHERE push_state IN ('PENDING','SENDING');
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM ops_worker_gate.state WHERE singleton AND paused)
 OR EXISTS(SELECT 1 FROM sessions WHERE revoked_at IS NULL)
 OR EXISTS(SELECT 1 FROM auth_challenges WHERE consumed_at IS NULL)
 OR EXISTS(SELECT 1 FROM worker_controls WHERE enabled OR heartbeat_at IS NOT NULL OR push_device_id IS NOT NULL)
 OR EXISTS(SELECT 1 FROM organization_profiles WHERE reply_worker_enabled OR retention_enabled)
 OR EXISTS(SELECT 1 FROM worker_jobs WHERE push_state IN ('PENDING','SENDING')) THEN
  RAISE EXCEPTION 'Quarantine invariant failed';
 END IF;
END $$;
COMMIT;
