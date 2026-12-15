DO $$ BEGIN
 IF (SELECT count(*) FROM recruitment_applicants WHERE closed_at IS NULL)<>2 THEN RAISE EXCEPTION 'Legacy closure date invented'; END IF;
 IF (SELECT count(*) FROM applicant_cv_texts)<>0 OR (SELECT count(*) FROM intermediary_reply_jobs)<>0 THEN RAISE EXCEPTION 'New tables must start empty'; END IF;
 IF NOT EXISTS(SELECT 1 FROM organization_profiles WHERE workspace_id='a0000000-0000-4000-8000-000000000002' AND reply_worker_enabled=false AND retention_enabled=false AND retention_last_run_at IS NULL AND display_name='Synthetic center') THEN RAISE EXCEPTION 'Legacy profile policy unsafe'; END IF;
END $$;
