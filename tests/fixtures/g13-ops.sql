-- Synthetic data only; invoked on a fresh test database after all 13 migrations.
BEGIN;
INSERT INTO users(id,email_normalized,password_hash,status,verified_at) VALUES
('b0000000-0000-4000-8000-000000000001','g13-fixture-a@example.invalid','synthetic-unusable','ACTIVE',now()),
('b0000000-0000-4000-8000-000000000002','g13-fixture-b@example.invalid','synthetic-unusable','ACTIVE',now());
INSERT INTO workspaces(id,kind,owner_user_id,name) VALUES
('b0000000-0000-4000-8000-000000000003','PERSONAL','b0000000-0000-4000-8000-000000000001','Synthetic personal'),
('b0000000-0000-4000-8000-000000000004','ORG','b0000000-0000-4000-8000-000000000002','Synthetic organization');
INSERT INTO memberships(workspace_id,user_id,role) VALUES
('b0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001','OWNER'),
('b0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000002','OWNER');
INSERT INTO worker_controls(workspace_id,enabled,heartbeat_at) VALUES('b0000000-0000-4000-8000-000000000003',true,now());
INSERT INTO worker_jobs(workspace_id,fingerprint,digest,source_group,source_sender,message,available_at,expires_at) VALUES('b0000000-0000-4000-8000-000000000003',repeat('a',64),repeat('b',64),'synthetic-group','synthetic-sender','synthetic-private-message',now(),now()+interval '1 hour');
INSERT INTO organization_profiles(workspace_id,display_name,area,description,reply_worker_enabled) VALUES('b0000000-0000-4000-8000-000000000004','Synthetic center','','',true);
INSERT INTO privacy_requests(user_id,kind,key) VALUES('b0000000-0000-4000-8000-000000000001','EXPORT','g13-fixture');
INSERT INTO identity_audit(user_id,action) VALUES('b0000000-0000-4000-8000-000000000001','SYNTHETIC');
COMMIT;
