// Run only against a freshly migrated, disposable synthetic database. No customer data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const {Client}=createRequire(new URL('../apps/api/package.json',import.meta.url))('pg');
const root=fileURLToPath(new URL('../',import.meta.url));
const env=process.env;
function guarded(raw,role){const u=new URL(raw);assert.ok(['postgres:','postgresql:'].includes(u.protocol)&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/tutor_test'&&u.username===role&&u.password&&!u.hash);return u;}
assert.equal(env.APP_ENV,'test');assert.equal(env.G15_ADMIN_DISPOSABLE,'true');assert.equal(env.EXTERNAL_ACTIONS,'false');
const adminUrl=guarded(env.MIGRATION_DATABASE_URL,'tutor_migrator'),appUrl=guarded(env.DATABASE_URL,'tutor_app');assert.equal(adminUrl.port,appUrl.port);assert.equal(adminUrl.search,'');
const client=new Client({connectionString:adminUrl.href});
const random=()=>randomBytes(32).toString('hex');const hash=x=>createHash('sha256').update(x).digest('hex');
const roleUrl=(role,pw)=>{const u=new URL(adminUrl);u.username=role;u.password=pw;return u.href;};
const tokens=Object.fromEntries(['super','operator','support'].map(id=>[id,random()]));
const credentials=Object.fromEntries(['tutor_ops_reader','tutor_control_super','tutor_control_operator','tutor_billing_admin'].map(role=>[role,random()]));
const billingToken=random();
const childEnv={...env,G13_ADMIN_TOKEN:random(),G13_DB_URL:roleUrl('tutor_ops_reader',credentials.tutor_ops_reader),G13_TEST_APP_URL:roleUrl('tutor_app',appUrl.password),G13B_SUPER_DB_URL:roleUrl('tutor_control_super',credentials.tutor_control_super),G13B_OPERATOR_DB_URL:roleUrl('tutor_control_operator',credentials.tutor_control_operator),G13B_SUPPORT_DB_URL:roleUrl('tutor_ops_reader',credentials.tutor_ops_reader),G13B_TEST_TOKENS:JSON.stringify(tokens),G13B_ACCOUNTS_JSON:JSON.stringify(Object.entries(tokens).map(([id,token])=>({id,role:id.toUpperCase(),hash:hash(token)}))),G14B2_DB_URL:roleUrl('tutor_billing_admin',credentials.tutor_billing_admin),G14B2_ADMIN_HASH:hash(billingToken),G14B2_TEST_TOKEN:billingToken};
const sql=async path=>client.query(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const activate=async role=>{assert.ok(Object.hasOwn(credentials,role));await client.query(`ALTER ROLE ${role} LOGIN PASSWORD '${credentials[role]}'`);};
const run=path=>{const r=spawnSync(process.execPath,['--test',path],{cwd:root,env:childEnv,stdio:'inherit'});if(r.status!==0)throw Error('Admin integration test failed: '+path);};
try{
 await client.connect();const {rows:[check]}=await client.query("SELECT current_database() db, current_user role, (SELECT count(*)::int FROM users) users, (SELECT count(*)::int FROM workspaces) workspaces, to_regnamespace('ops_g13') ops, (SELECT count(*)::int FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) migrations");assert.deepEqual(check,{db:'tutor_test',role:'tutor_migrator',users:0,workspaces:0,ops:null,migrations:17},'Expected pristine 17-migration synthetic database');
 await sql('tests/fixtures/g13-ops.sql');await sql('infrastructure/admin-g13/provision.sql');await activate('tutor_ops_reader');run('tests/g13-db.test.mjs');
 await sql('tests/fixtures/g13b-control.sql');await sql('infrastructure/admin-g13b/provision.sql');await sql('infrastructure/admin-g13b2/provision.sql');await activate('tutor_control_super');await activate('tutor_control_operator');run('tests/g13b-db.test.mjs');run('tests/g13b2-db.test.mjs');
 await sql('infrastructure/admin-g14b2/provision.sql');await activate('tutor_billing_admin');run('tests/g14b2-db.test.mjs');
 console.log('G15 admin integration: 4 suites PASS. Synthetic data and simulated billing only.');
}finally{await client.end();}
