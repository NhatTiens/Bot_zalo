import {join,isAbsolute} from 'node:path';
import {readFileSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {profile,check,LocalError} from './storage.mjs';
import {dockerDriver,localDocker} from './docker.mjs';
import {lifecycle} from './lifecycle.mjs';
import {serve} from './server.mjs';
import {rehearsal} from './rehearsal.mjs';

const [mode,action,dbPort,webPort,remember,file]=process.argv.slice(2);
const secret=()=>Buffer.from(readFileSync(0,'utf8').trim(),'base64').toString('utf8');
const port=n=>Number.isInteger(n)&&n>=1024&&n<=65535;
const stop=new AbortController();
process.on('SIGINT',()=>stop.abort());process.on('SIGTERM',()=>stop.abort());

async function main(){
 check(process.platform==='win32'&&isAbsolute(process.env.LOCALAPPDATA||''),'WINDOWS_REQUIRED');
 check(['DEMO','PERSONAL'].includes(mode)&&['start','test','backup','verify','restore','rollback','status','key','reset'].includes(action),'INVALID_MODE');
 check(port(+webPort)&&port(+dbPort)&&+webPort!==+dbPort,'INVALID_PORT');
 const test=action==='test';
 const driver=dockerDriver(+dbPort,{temporary:test});
 if(test){
  check(mode==='DEMO','DEMO_ONLY');
  await localDocker();
  const temp=mkdtempSync(join(tmpdir(),'AutoTutor-G158-test-'));
  try{
   const make=()=>lifecycle({driver,mode,root:temp,store:profile(temp,mode)});
   await rehearsal(make,temp);
  }finally{
   await driver.cleanTests();
   rmSync(temp,{recursive:true,force:true});
  }
  console.log('G15.8 PERSISTENCE TEST PASS (isolated, no Zalo login)');return;
 }
 const root=join(process.env.LOCALAPPDATA,'AutoTutor','G158',mode);
 const store=profile(root,mode),s=store.load();
 const run=lifecycle({root,mode,store,driver});
 if(action==='status'){
  const folder=join(root,'backups');
  console.log('Mode: '+mode+' | Initialized: '+!!s+' | Previous volume: '+!!s?.previous);
  if(s){console.log('Current volume: tutor-g158-'+s.active+'-data');console.log('Backups: '+folder);
   try{for(const name of readdirSync(folder).filter(n=>n.endsWith('.zatbak')).sort())console.log(name);}catch(e){if(e.code!=='ENOENT')throw e;}}
  return;
 }
 if(action==='key'){
  console.log('PRIVATE RECOVERY KEY. Keep offline and separate from the backup. Do not share.');
  console.log(run.current().seed);return;
 }
 if(action==='verify'){
  const manifest=run.verify(file);
  console.log('G15.8 BACKUP AUTHENTICATED '+manifest.createdAt+' ('+manifest.size+' bytes). Use TestOnly to rehearse restore.');return;
 }
 if(!s&&!['restore','start'].includes(action))throw new LocalError('NO_SAVED_PROFILE');
 await localDocker();
 if(action==='restore'){
  await run.restore(file,s?undefined:secret().trim().toLowerCase());
  console.log('G15.8 RESTORE PASS. Old logins revoked. Worker is OFF. Review data before enabling.');return;
 }
 if(action==='rollback'){
  await run.rollback();console.log('G15.8 ROLLBACK PASS. Worker is OFF.');return;
 }
 if(action==='reset'){
  await run.reset(secret());console.log('G15.8 PASSWORD RESET PASS. Sessions revoked. Worker is OFF.');return;
 }
 if(action==='backup'){
  const path=await run.use(({copies})=>copies.run(true));
  console.log('G15.8 BACKUP VERIFIED: '+path);return;
 }
 if(!s){
  await run.setup(secret());console.log('G15.8 PROFILE CREATED. Store the recovery key offline using -ShowRecoveryKey.');
 }
 if(stop.signal.aborted)return;
 console.log('Backups: '+join(root,'backups'));
 await run.use(ctx=>serve(ctx,{port:+webPort,remember:remember==='yes',signal:stop.signal}));
}
main().catch(error=>{
 const code=error instanceof LocalError?error.message:error?.code==='EADDRINUSE'?'PORT_IN_USE':'CHECK_PROFILE_DATABASE_BUILD_AND_DISK';
 console.error('G15.8 BLOCKED: '+code);
 process.exitCode=1;
});
