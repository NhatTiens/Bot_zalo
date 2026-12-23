// End-to-end owner-operated Windows/Linux rehearsal. Two new random Docker projects only.
// Requires Node 22, built API, Docker Compose v2, OpenSSL. Never starts against an existing database.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {freePort} from './test-g154-tls.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);
assert.ok(process.argv.length===2||process.argv.length===4,'Usage: node scripts/test-g1534.mjs [source-port target-port]');
const port=x=>{assert.match(x,/^\d{4,5}$/);const p=Number(x);assert.ok(p>=1024&&p<=65535);return p;};
const sourcePort=process.argv[2]?port(process.argv[2]):55482,targetPort=process.argv[3]?port(process.argv[3]):55483;assert.notEqual(sourcePort,targetPort);
const rand=(n=32)=>randomBytes(n).toString('hex'),suffix=rand(6),source='tutor-g15-test-'+suffix,target='tutor-g7-recovery-'+suffix;
// Remove provider/billing/admin credential settings inherited from a developer shell.
const clean=Object.fromEntries(Object.entries(process.env).filter(([k])=>!(/^(ZALO_|G15_|G151_|G153_|G154_|G155_|PUSH_|FCM_|BILLING_|G13|G14|WORKER_|INTERMEDIARY_|POSTGRES_|TUTOR_APP_|MIGRATION_DATABASE_URL$|DATABASE_URL$|BACKUP_KEY$|GUARDIAN_CONTACT_KEY$|NODE_OPTIONS$|NODE_TLS_REJECT_UNAUTHORIZED$|NODE_EXTRA_CA_CERTS$|COMPOSE_|DB_|API_PORT$|CONTAINER_INTERNAL$)/i.test(k))));
if(process.env.G154_OPENSSL)clean.G154_OPENSSL=process.env.G154_OPENSSL;
Object.assign(clean,{DB_NAME:'tutor_test',APP_ENV:'test',EXTERNAL_ACTIONS:'false',HOST:'127.0.0.1',DOCS_ENABLED:'false',PUSH_ENABLED:'false',ZALO_WEBHOOK_ENABLED:'false',G15_GMF_AUTHORIZED:'false',G153_DISPOSABLE:'true',G154_STAGING:'true',POSTGRES_PASSWORD:rand(16),TUTOR_APP_PASSWORD:rand(16),BACKUP_KEY:rand(),GUARDIAN_CONTACT_KEY:rand()});
clean.NO_PROXY='127.0.0.1,localhost';clean.no_proxy=clean.NO_PROXY;
const envFor=p=>({...clean,DB_PORT:String(p),DATABASE_URL:`postgresql://tutor_app:${clean.TUTOR_APP_PASSWORD}@127.0.0.1:${p}/tutor_test?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2`,MIGRATION_DATABASE_URL:`postgresql://tutor_migrator:${clean.POSTGRES_PASSWORD}@127.0.0.1:${p}/tutor_test`});
const srcEnv=envFor(sourcePort),dstEnv=envFor(targetPort),archiveRoot=mkdtempSync(join(tmpdir(),'zat-g153-')),archive=join(archiveRoot,'synthetic.zatbak');let sourceStarted=false,targetStarted=false,api;
let interrupted=false,cleaning=false;const onSignal=()=>{interrupted=true;};process.once('SIGINT',onSignal);process.once('SIGTERM',onSignal);
function run(cmd,args,env=srcEnv,{capture=false,input,expected=0}={}){
 if(interrupted&&!cleaning)throw Error('Rehearsal interrupted; cleaning disposable resources');
 const r=spawnSync(cmd,args,{cwd:root,env,input,windowsHide:true,stdio:[input?'pipe':'ignore',capture?'pipe':'inherit',capture?'pipe':'inherit'],encoding:'utf8',maxBuffer:8*1024*1024,timeout:240000});
 if(r.error||r.status===null||(expected==='nonzero'?r.status===0:r.status!==expected))throw Error('Rehearsal command failed: '+cmd+' '+args.slice(0,2).join(' '));
 return (r.stdout??'').trim();
}
const node=(args,env=srcEnv,options)=>run(process.execPath,args,env,options);
const compose=(project,env,args,opt)=>run('docker',['compose','-p',project,'--env-file','infrastructure/.env.example',...args],env,opt);
const sql=(c,q,env=srcEnv)=>run('docker',['exec',c,'psql','-X','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test','-Atq','-c',q],env,{capture:true});
const fixture=(c,p)=>run('docker',['exec','-i',c,'psql','-X','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d','tutor_test'],srcEnv,{input:readFileSync(p)});
async function startApi(env){const p=await freePort();api=spawn(process.execPath,['apps/api/dist/main.js'],{cwd:root,env:{...env,PORT:String(p)},stdio:'ignore',windowsHide:true});api.on('error',()=>{});return 'http://127.0.0.1:'+p;}
async function stopApi(){if(api&&api.exitCode===null&&api.signalCode===null&&api.pid){const done=once(api,'exit').catch(()=>{});api.kill();await Promise.race([done,sleep(3000)]);if(api.exitCode===null&&api.signalCode===null){api.kill('SIGKILL');await Promise.race([done,sleep(3000)]);if(api.exitCode===null&&api.signalCode===null)throw Error('Test API process did not stop');}}api=null;}
async function waitHealth(base,path,want){for(let i=0;i<25;i++){if(interrupted)throw Error('Rehearsal interrupted');try{const r=await fetch(base+'/health/'+path,{signal:AbortSignal.timeout(4000)});if(r.status===want)return;}catch{}await sleep(500);}throw Error('Health transition failed: '+path+' expected '+want);}
try{
 run('docker',['compose','version']);
 const endpoint=clean.DOCKER_HOST||run('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],srcEnv,{capture:true});
 assert.match(endpoint,/^(unix:\/\/|npipe:\/\/)/i,'Only a local Docker socket/pipe is accepted');
 run('docker',['info'],srcEnv,{capture:true});
 // Fail early if OpenSSL or API build is missing before creating containers.
 run(clean.G154_OPENSSL??'openssl',['version']);
 readFileSync('apps/api/dist/bootstrap.js');
 sourceStarted=true;compose(source,srcEnv,['up','-d','--wait','db']);node(['apps/api/scripts/migrate.cjs']);node(['apps/api/scripts/migrate.cjs']);
 const sc=compose(source,srcEnv,['ps','-q','db'],{capture:true});assert.match(sc,/^[a-f0-9]{12,64}$/);
 fixture(sc,'scripts/recovery-fixture.sql');fixture(sc,'scripts/g153-recovery-fixture.sql');
 node(['scripts/db-backup.mjs','backup',sc,archive]);node(['scripts/db-backup.mjs','verify','-',archive]);
 node(['scripts/db-backup.mjs','verify','-',archive],{...srcEnv,BACKUP_KEY:rand()},{capture:true,expected:'nonzero'});
 const tampered=join(archiveRoot,'tampered.zatbak'),bytes=readFileSync(archive);bytes[bytes.length-1]^=1;writeFileSync(tampered,bytes,{flag:'wx',mode:0o600});
 node(['scripts/db-backup.mjs','verify','-',tampered],srcEnv,{capture:true,expected:'nonzero'});
 targetStarted=true;compose(target,dstEnv,['up','-d','--wait','db']);const tc=compose(target,dstEnv,['ps','-q','db'],{capture:true});assert.match(tc,/^[a-f0-9]{12,64}$/);assert.notEqual(tc,sc);
 node(['scripts/db-backup.mjs','restore',tc,archive,'RESTORE_EMPTY_TEST'],dstEnv);
 const check="SELECT (SELECT count(*) FROM students)||'|'||(SELECT count(*) FROM classes)||'|'||(SELECT coalesce(sum(amount_vnd),0) FROM finance_entries)";
 assert.equal(sql(sc,check),'1|1|250000');assert.equal(sql(tc,check,dstEnv),'1|1|250000');
 const safe="SELECT (SELECT count(*) FROM sessions WHERE revoked_at IS NULL)||'|'||(SELECT count(*) FROM auth_challenges WHERE consumed_at IS NULL)||'|'||(SELECT count(*) FROM worker_controls WHERE enabled OR heartbeat_at IS NOT NULL OR push_device_id IS NOT NULL)||'|'||(SELECT count(*) FROM worker_jobs WHERE push_state IN ('PENDING','SENDING'))||'|'||(SELECT count(*) FROM organization_profiles WHERE reply_worker_enabled OR retention_enabled)||'|'||(SELECT paused FROM ops_worker_gate.state WHERE singleton)";
 assert.equal(sql(tc,safe,dstEnv),'0|0|0|0|0|true');assert.equal(sql(tc,"SELECT string_agg(push_state,',' ORDER BY push_state) FROM worker_jobs",dstEnv),'SKIPPED,UNKNOWN');
 assert.equal(sql(tc,'SET ROLE tutor_app; SELECT count(*) FROM students;',dstEnv),'0');
 const restoredBase=await startApi(dstEnv);await waitHealth(restoredBase,'ready',200);await stopApi();
 node(['scripts/db-backup.mjs','restore',tc,archive,'RESTORE_EMPTY_TEST'],dstEnv,{capture:true,expected:'nonzero'});
 console.log(JSON.stringify({event:'g153_encrypted_recovery_pass',wrongKeyRejected:true,tamperRejected:true,rowsAndMoneyReconciled:true,globalPaused:true,credentialsRevoked:true,pushQuarantined:true,rls:true,restoredApiReady:true,nonemptyRejected:true}));
 // Docker-level DB stop/restart, actual API stays alive and readiness follows DB availability.
 const base=await startApi(srcEnv);await waitHealth(base,'ready',200);compose(source,srcEnv,['stop','db']);await waitHealth(base,'ready',503);await waitHealth(base,'live',200);compose(source,srcEnv,['up','-d','--wait','db']);await waitHealth(base,'ready',200);await stopApi();
 console.log(JSON.stringify({event:'g153_db_outage_pass',ready:[200,503,200],liveDuringOutage:200}));
 // After backup and restore, provision admin roles on source only.
 node(['scripts/g153-reliability-db.mjs']);

}finally{
 cleaning=true;let cleanupFailed=false;try{await stopApi();}catch{cleanupFailed=true;console.error('Disposable API cleanup failed');}

 for(const [started,project,env] of [[targetStarted,target,dstEnv],[sourceStarted,source,srcEnv]])if(started){try{compose(project,env,['down','-v']);}catch{cleanupFailed=true;console.error('Cleanup failed for disposable project '+project);}}
 rmSync(archiveRoot,{recursive:true,force:true});process.removeListener('SIGINT',onSignal);process.removeListener('SIGTERM',onSignal);if(cleanupFailed||interrupted)process.exitCode=1;
}

if(!process.exitCode)console.log('G15.3/G15.4 REHEARSAL PASS (synthetic only; no live provider or production approval).');
