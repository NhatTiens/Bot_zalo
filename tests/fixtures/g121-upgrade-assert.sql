DO $$ BEGIN
 IF (SELECT count(*) FROM recruitment_assignments)<>2 THEN RAISE EXCEPTION 'Legacy assignments lost'; END IF;
 IF NOT EXISTS(SELECT 1 FROM recruitment_assignments WHERE id='a0000000-0000-4000-8000-000000000007' AND net_fee_vnd=300000 AND fee_received_at='2026-12-10 10:01:00+00') THEN RAISE EXCEPTION 'Legacy paid fee changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM recruitment_assignments WHERE id='a0000000-0000-4000-8000-000000000008' AND net_fee_vnd=0 AND fee_received_at IS NULL) THEN RAISE EXCEPTION 'Unpaid fee changed'; END IF;
 IF (SELECT count(*) FROM recruitment_fee_entries)<>1 OR NOT EXISTS(SELECT 1 FROM recruitment_fee_entries WHERE assignment_id='a0000000-0000-4000-8000-000000000007' AND amount_vnd=300000 AND kind='RECEIVE' AND actor_id IS NULL AND created_at='2026-12-10 10:01:00+00') THEN RAISE EXCEPTION 'Legacy ledger backfill incorrect'; END IF;
 IF (SELECT count(*) FROM recruitment_applicants WHERE cv_summary='{}'::jsonb AND cv_consent_at IS NULL AND redacted_at IS NULL)<>2 THEN RAISE EXCEPTION 'Legacy applicant privacy default incorrect'; END IF;
END $$;
