-- Fresh synthetic DB after G13 fixture. Never run on customer records.
BEGIN;
INSERT INTO sessions(id,user_id,refresh_hash,expires_at,family_id) VALUES
('b0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000001',repeat('a',64),now()+interval '1 hour','b0000000-0000-4000-8000-000000000006');
INSERT INTO users(id,email_normalized,password_hash,status,verified_at) VALUES
('b0000000-0000-4000-8000-000000000007','g13b-pending@example.invalid','synthetic-unusable','PENDING',NULL),
('b0000000-0000-4000-8000-000000000008','g13b-suspended@example.invalid','synthetic-unusable','SUSPENDED',now());
UPDATE organization_profiles SET retention_enabled=true WHERE workspace_id='b0000000-0000-4000-8000-000000000004';
COMMIT;
