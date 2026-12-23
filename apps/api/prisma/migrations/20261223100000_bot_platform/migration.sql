BEGIN;
ALTER TABLE worker_jobs DROP CONSTRAINT worker_jobs_source_kind_check;
ALTER TABLE worker_jobs ADD CONSTRAINT worker_jobs_source_kind_check
 CHECK (source_kind IN ('MANUAL_IMPORT','ZALO_GMF','ZALO_OA_DIRECT','ZALO_BOT_PLATFORM'));
COMMIT;
