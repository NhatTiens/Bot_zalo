import {createRequire} from 'node:module';
import {readdirSync} from 'node:fs';
import {check,derive} from './storage.mjs';
import {command,cleanEnv} from './docker.mjs';
export const apiRequire=createRequire(new URL('../../apps/api/package.json',import.meta.url));
export const ownerEmail='owner@autotutor.local';
export async function withDb(db,fn){
 const url=new URL(db.adminUrl);
 check(url.username==='tutor_migrator'&&url.hostname==='127.0.0.1'&&url.pathname==='/tutor_dev'&&url.port&&url.password&&!url.search&&!url.hash,'UNSAFE_DATABASE');
 const {Client}=apiRequire('pg');
 const conn=new Client({connectionString:db.adminUrl,connectionTimeoutMillis:6000,statement_timeout:18000});
 await conn.connect();
 try{
  const q=await conn.query("SELECT current_database() = 'tutor_dev' AND current_user='tutor_migrator' AS ok");
  check(q.rows[0].ok,'UNEXPECTED_DATABASE');
  return await fn(conn);
 }finally{await conn.end();}
}
export async function requireEmpty(db){
 return withDb(db,async c=>{
  const r=await c.query("SELECT NOT EXISTS (SELECT FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname !~ '^pg_') AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace) AND NOT EXISTS (SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace) AND NOT EXISTS (SELECT FROM pg_type WHERE typnamespace='public'::regnamespace) AND NOT EXISTS (SELECT FROM pg_extension WHERE extname<>'plpgsql') AND NOT EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()) AS ok");
  check(r.rows[0].ok,'TARGET_NOT_EMPTY');
 });
}
const migrations=readdirSync(new URL('../../apps/api/prisma/migrations/',import.meta.url),{withFileTypes:true})
 .filter(d=>d.isDirectory()).map(d=>d.name).sort();
async function applied(c){
 const result=await c.query('SELECT migration_name,finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name');
 check(result.rows.every((r,i)=>r.migration_name===migrations[i]&&r.finished_at),'UNKNOWN_OR_INCOMPLETE_MIGRATION');
 return result.rowCount;
}
export async function migrate(db){
 await command(process.execPath,['apps/api/scripts/migrate.cjs'],{...cleanEnv(),CHECKPOINT_DISABLE:"1",PRISMA_HIDE_UPDATE_MESSAGE:"1",MIGRATION_DATABASE_URL:db.adminUrl},'MIGRATION_FAILED');
 check(await withDb(db,applied)===migrations.length,'MIGRATION_INCOMPLETE');
}
export async function initialize(db,s,password){
 const {hashPassword}=apiRequire('./dist/auth/security.js');
 const {botDefaults}=apiRequire('./dist/bot/rules.js');
 const hash=await hashPassword(password);
 const cfg={...botDefaults(),enabled:true,roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000};
 await withDb(db,async c=>{
  await c.query('BEGIN');
  const empty=await c.query('SELECT NOT EXISTS(SELECT FROM users) AND NOT EXISTS(SELECT FROM workspaces) AS ok');
  check(empty.rows[0].ok,'OWNER_ALREADY_EXISTS');
  const uid=(await c.query("INSERT INTO users(email_normalized,password_hash,status,verified_at) VALUES($1,$2,'ACTIVE',now()) RETURNING id",[ownerEmail,hash])).rows[0].id;
  const wid=(await c.query("INSERT INTO workspaces(kind,owner_user_id,name) VALUES('PERSONAL',$1,$2) RETURNING id",[uid,s.mode==='DEMO'?'G15.8 • Mô phỏng':'G15.8 • Gia sư'])).rows[0].id;
  await c.query("INSERT INTO memberships(workspace_id,user_id,role) VALUES($1,$2,'OWNER')",[wid,uid]);
  await c.query("INSERT INTO bot_configs(workspace_id,settings,updated_at) VALUES($1,$2,now())",[wid,cfg]);
  await c.query("INSERT INTO worker_controls(workspace_id,enabled) VALUES($1,true)",[wid]);
  await c.query("CREATE SCHEMA ops_g158; REVOKE ALL ON SCHEMA ops_g158 FROM PUBLIC; CREATE TABLE ops_g158.owner(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),binding text NOT NULL,uid uuid NOT NULL REFERENCES users(id),wid uuid NOT NULL REFERENCES workspaces(id))");
  await c.query('INSERT INTO ops_g158.owner(binding,uid,wid) VALUES($1,$2,$3)',[derive(s,'owner'),uid,wid]);
  await c.query('COMMIT');
 });
}
// Reject a profile mismatch before touching existing data, even before applying migrations.
export async function identity(db,s){
 return withDb(db,async c=>{
  const r=await c.query("SELECT o.uid,o.wid FROM ops_g158.owner o JOIN users u ON u.id=o.uid JOIN workspaces w ON w.id=o.wid AND w.owner_user_id=o.uid JOIN memberships m ON m.user_id=o.uid AND m.workspace_id=o.wid JOIN bot_configs b ON b.workspace_id=o.wid JOIN worker_controls k ON k.workspace_id=o.wid WHERE o.binding=$1 AND u.email_normalized=$2 AND u.status='ACTIVE' AND u.verified_at IS NOT NULL AND w.kind='PERSONAL' AND w.status='ACTIVE' AND m.role='OWNER' AND m.status='ACTIVE'",[derive(s,'owner'),ownerEmail]);
  check(r.rowCount===1,'INVALID_OWNER_BINDING');
  return {actor:r.rows[0],pending:await applied(c)!==migrations.length};
 });
}
export async function checkRuntime(db){
 const {Client}=apiRequire('pg');
 const raw=new URL(db.runtimeUrl);raw.search='';
 const c=new Client({connectionString:raw.toString(),connectionTimeoutMillis:5000});
 await c.connect();
 try{
  const r=await c.query("SELECT NOT rolsuper AND NOT rolbypassrls AND current_user='tutor_app' AND NOT has_schema_privilege('ops_g158','USAGE') AND ops_worker_gate.allowed() IS NOT NULL AND (SELECT relforcerowsecurity AND relrowsecurity FROM pg_class WHERE oid='public.bot_configs'::regclass) AND has_table_privilege('public.bot_configs','SELECT') AS ok FROM pg_roles WHERE rolname=current_user");
  check(r.rows[0]?.ok,'DB_ROLE_CHECK_FAILED');
 }finally{await c.end();}
}
export async function quarantine(db,{resetPassword}={}){
 const hash=resetPassword?await apiRequire('./dist/auth/security.js').hashPassword(resetPassword):null;
 await withDb(db,async c=>{
  await c.query('BEGIN');
  await c.query("UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL; UPDATE auth_challenges SET consumed_at=now() WHERE consumed_at IS NULL");
  if(hash)await c.query('UPDATE users SET password_hash=$1 WHERE id=(SELECT uid FROM ops_g158.owner)',[hash]);
  await c.query("UPDATE worker_controls SET enabled=false,version=version+1,heartbeat_at=NULL,push_device_id=NULL,push_token_ciphertext=NULL,push_token_hash=NULL,push_family_id=NULL,push_platform=NULL");
  await c.query("UPDATE organization_profiles SET reply_worker_enabled=false,retention_enabled=false,version=version+1 WHERE reply_worker_enabled OR retention_enabled");
  await c.query("UPDATE worker_jobs SET push_state=CASE WHEN push_state='SENDING' THEN 'UNKNOWN' ELSE 'SKIPPED' END,push_at=now() WHERE push_state IN ('PENDING','SENDING')");
  await c.query("UPDATE worker_jobs SET status='DEAD',reason='SOURCE_REVOKED',message=NULL,lease_token=NULL,lease_until=NULL WHERE status IN ('RUNNING','PENDING')");
  await c.query("INSERT INTO audit_logs(workspace_id,actor_id,action,resource_type,resource_id,result) SELECT wid,uid,$1,'WORKER',wid::text,'OK' FROM ops_g158.owner",[hash?'LOCAL_PASSWORD_RESET':'LOCAL_RESTORE']);
  const safe=await c.query("SELECT NOT EXISTS(SELECT FROM sessions WHERE revoked_at IS NULL) AND NOT EXISTS(SELECT FROM worker_controls WHERE enabled OR push_device_id IS NOT NULL) AND NOT EXISTS(SELECT FROM worker_jobs WHERE status IN ('RUNNING','PENDING') OR push_state IN ('PENDING','SENDING')) AS ok");
  check(safe.rows[0].ok,'RESTORE_QUARANTINE_FAILED');
  await c.query('COMMIT');
 });
}
