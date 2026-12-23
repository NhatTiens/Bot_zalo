BEGIN;
ALTER TABLE worker_jobs DROP CONSTRAINT worker_jobs_source_kind_check;
ALTER TABLE worker_jobs ADD CONSTRAINT worker_jobs_source_kind_check
 CHECK (source_kind IN ('MANUAL_IMPORT','ZALO_GMF','ZALO_OA_DIRECT','ZALO_BOT_PLATFORM','ZALO_PERSONAL_QR','PERSONAL_DEMO'));
ALTER TABLE worker_jobs ADD CONSTRAINT personal_job_terminal_only
 CHECK (source_kind NOT IN ('ZALO_PERSONAL_QR','PERSONAL_DEMO') OR
  (status='DONE' AND message IS NULL AND push_state='NONE'));
COMMIT;
