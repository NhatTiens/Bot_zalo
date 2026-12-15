// Operator-only local Docker tool. Never writes plaintext dump to disk; never restores production.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {seal,unseal,maxDumpBytes,digest} from './backup-crypto.mjs';
const [action,container,file,confirm]=process.argv.slice(2),key=process.env.BACKUP_KEY;
function fail(s){throw Error(s);}
function run(args,input){const r=spawnSync('docker',args,{input,maxBuffer:maxDumpBytes+4096,windowsHide:true,timeout:120000});if(r.error||r.status!==0)fail('Docker/PostgreSQL command failed; check container state and permissions (output withheld)');return r.stdout;}
function sql(q){return run(['exec',container,'psql','-X','-v','ON_ERROR_STOP=1','-U','tutor_migrator','-d',db,'-Atc',q]).toString().trim();}
function read(){if(!file||statSync(file).size>maxDumpBytes+4096)fail('Invalid file size');return unseal(readFileSync(file),key);}
let db;
try{
 if(!/^[0-9a-f]{64}$/i.test(key??''))fail('Set BACKUP_KEY (32-byte hex) in local environment');
 if(action==='verify'){if(container!=='-'||!file||confirm)fail('Usage: verify - backup.zatbak');const {manifest}=read();console.log(JSON.stringify({authenticated:true,...manifest}));}
 else {
 if(!['backup','restore'].includes(action)||!file||!container||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(container))fail('Usage: backup|restore container backup.zatbak [RESTORE_EMPTY_TEST]');
 const info=JSON.parse(run(['inspect','--type','container',container]).toString())[0];const labels=info?.Config?.Labels??{};const env=info?.Config?.Env??[];db=env.find(x=>x.startsWith('POSTGRES_DB='))?.slice(12);const project=labels['com.docker.compose.project'];if(!info?.State?.Running||labels['com.docker.compose.service']!=='db'||!project||!(/^(?:zalo-auto-tutor(?:-g\d+)?|tutor-g\d+-test-[a-z0-9]+|tutor-g7-recovery-[a-z0-9]+)$/).test(project)||!['tutor_dev','tutor_test'].includes(db)||!env.includes('POSTGRES_USER=tutor_migrator'))fail('Not a recognized local development/test PostgreSQL container');
 if(action==='backup'){if(confirm)fail('Unexpected argument');const dump=run(['exec',container,'pg_dump','-U','tutor_migrator','-d',db,'-Fc']);const data=seal(dump,db,key);writeFileSync(file,data,{flag:'wx',mode:0o600});console.log(JSON.stringify({backupCreated:true,encryptedBytes:data.length,encryptedSha256:digest(data),source:db}));}
 else {if(db!=='tutor_test'||!project.startsWith('tutor-g7-recovery-')||confirm!=='RESTORE_EMPTY_TEST')fail('Restore only into a dedicated fresh tutor-g7-recovery-* project with explicit confirmation');const {dump,manifest}=read();if(manifest.source!=='tutor_test')fail('RC permits synthetic test backup restore only');if(sql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')")!=='0')fail('Restore target is not empty');if(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()")!=='0')fail('Restore target has other connections');run(['exec','-i',container,'pg_restore','-U','tutor_migrator','-d',db,'--exit-on-error','--single-transaction'],dump);sql('UPDATE sessions SET revoked_at=COALESCE(revoked_at,CURRENT_TIMESTAMP); UPDATE auth_challenges SET consumed_at=COALESCE(consumed_at,CURRENT_TIMESTAMP);');console.log(JSON.stringify({restored:true,source:manifest.source,target:db,restoredSessionsRevoked:true,productionReady:false}));}
 }
}catch(e){console.error(e instanceof Error?e.message:'Backup operation failed');process.exitCode=1;}
