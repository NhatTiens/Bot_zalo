-- Synthetic test data only, never execute on development/production.
DO $$ BEGIN IF current_database() <> 'tutor_test' THEN RAISE EXCEPTION 'Synthetic fixture requires tutor_test'; END IF; END $$;
BEGIN;
INSERT INTO users(id,email_normalized,password_hash,status,verified_at) VALUES ('10000000-0000-0000-0000-000000000001','g7-recovery@example.invalid','synthetic-unusable-hash','ACTIVE',now());
INSERT INTO workspaces(id,kind,owner_user_id) VALUES ('20000000-0000-0000-0000-000000000001','PERSONAL','10000000-0000-0000-0000-000000000001');
INSERT INTO memberships(workspace_id,user_id,role) VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','OWNER');
INSERT INTO students(id,workspace_id,alias) VALUES ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','Synthetic recovery student');
INSERT INTO classes(id,workspace_id,student_id,name,start_date) VALUES ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Synthetic recovery class','2026-01-01');
INSERT INTO class_revisions(workspace_id,class_id,effective_from,price_vnd,billing_policy) VALUES ('20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','2026-01-01',250000,'EARNED_SESSION');
INSERT INTO finance_entries(workspace_id,class_id,kind,amount_vnd,occurred_on) VALUES ('20000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','RECEIPT',250000,'2026-01-02');
INSERT INTO sessions(user_id,refresh_hash,expires_at,family_id) VALUES ('10000000-0000-0000-0000-000000000001','synthetic-recovery-hash',now()+interval '1 day','50000000-0000-0000-0000-000000000001');
INSERT INTO auth_challenges(user_id,kind,token_hash,expires_at) VALUES ('10000000-0000-0000-0000-000000000001','REAUTH',repeat('a',64),now()+interval '1 day');
COMMIT;
