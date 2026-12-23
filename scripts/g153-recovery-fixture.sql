-- G15.3: deliberately populate risky restored state to rehearse quarantine.
BEGIN;
INSERT INTO workspaces(id,kind,owner_user_id) VALUES ('20000000-0000-0000-0000-000000000002','ORG','10000000-0000-0000-0000-000000000001');
INSERT INTO memberships(workspace_id,user_id,role) VALUES ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','OWNER');
INSERT INTO organization_profiles(workspace_id,display_name,area,description,reply_worker_enabled,retention_enabled)
 VALUES ('20000000-0000-0000-0000-000000000002','Synthetic organization','','',true,true);

INSERT INTO worker_controls(workspace_id,enabled,version,heartbeat_at,push_device_id,push_token_ciphertext,push_token_hash,push_family_id,push_platform)
 VALUES ('20000000-0000-0000-0000-000000000001',true,2,now(),'60000000-0000-0000-0000-000000000001','synthetic-not-a-real-token',repeat('b',64),'50000000-0000-0000-0000-000000000001','ANDROID');
INSERT INTO worker_jobs(workspace_id,fingerprint,digest,source_group,source_sender,status,attempts,available_at,expires_at,notification_count,push_state,push_target_id,push_at)
 VALUES
 ('20000000-0000-0000-0000-000000000001',repeat('a',64),repeat('c',64),'synthetic-g','synthetic-s','DONE',1,now(),now()+interval '1 day',1,'SENDING','60000000-0000-0000-0000-000000000001',now()),
 ('20000000-0000-0000-0000-000000000001',repeat('b',64),repeat('d',64),'synthetic-g','synthetic-s','DONE',1,now(),now()+interval '1 day',1,'PENDING','60000000-0000-0000-0000-000000000001',now());
COMMIT;
