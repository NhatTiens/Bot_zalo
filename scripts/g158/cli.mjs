import {join,isAbsolute} from 'node:path';
import {existsSync,writeFileSync,readFileSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {profile,check,LocalError} from './storage.mjs';
import {dockerDriver,localDocker} from './docker.mjs';
import {lifecycle} from './lifecycle.mjs';
import {serve} from './server.mjs';
import {rehearsal} from './rehearsal.mjs';

const [mode,action,dbPort,webPort,remember,file,runId,tailExe,restartAttempt]=process.argv.slice(2);
const secret=()=>Buffer.from(readFileSync(0,'utf8').trim(),'base64').toString('utf8');
const port=n=>Number.isInteger(n)&&n>=1024&&n<=65535;
const stop=new AbortController();
const supervised=!!runId&&!!process.send;
const notify=m=>{if(supervised&&process.connected)try{process.send(m,()=>{})}catch{}};
if(supervised){
 process.on('disconnect',()=>stop.abort());
 process.on('message',m=>{if(['stop','restart'].includes(m?.command))stop.abort()});
}
process.on('SIGINT',()=>stop.abort());process.on('SIGTERM',()=>stop.abort());

async function main(){
 check(process.platform==='win32'&&isAbsolute(process.env.LOCALAPPDATA||''),'WINDOWS_REQUIRED');
 check(['DEMO','PERSONAL'].includes(mode)&&['start','test','backup','verify','restore','rollback','status','key','reset','forgetphone'].includes(action),'INVALID_MODE');
 const auto=dbPort==='auto';
 check(port(+webPort)&&(auto||(port(+dbPort)&&+webPort!==+dbPort)),'INVALID_PORT');
 const test=action==='test';
 const driver=dockerDriver(auto?55482:+dbPort,{temporary:test,auto,webPort:+webPort});
 if(test){
  check(mode==='DEMO','DEMO_ONLY');
  await localDocker();
  let result;
  const temp=mkdtempSync(join(tmpdir(),'AutoTutor-G158-test-'));
  try{
   const make=()=>lifecycle({driver,mode,root:temp,store:profile(temp,mode)});
   if(!file){
    await rehearsal(make,temp);
    const {drill}=await import('../g1525/recovery.mjs');
    const demo=mkdtempSync(join(temp,'recovery-'));
    await drill(lifecycle({driver,mode,root:demo,store:profile(demo,mode)}),demo);
   }else{
    const {soak}=await import('./soak.mjs');
    const lab=mkdtempSync(join(temp,'soak-'));
    result=await soak(lifecycle({driver,mode,root:lab,store:profile(lab,mode)}),lab,+file,stop.signal);
   }
  }finally{
   await driver.cleanTests();
   rmSync(temp,{recursive:true,force:true});
  }
  check(!stop.signal.aborted,'TEST_STOPPED');
  if(result){
   console.log('G15.25 SOAK PASS '+JSON.stringify(result));
   return;
  }
  console.log('G15.25 DATABASE, RESTORE, PRIVACY AND RECOVERY PASS');
  console.log('G15.8 PERSISTENCE TEST PASS (isolated, no Zalo login)');
  console.log('G15.9 ANALYSIS TEST PASS (isolated, no Zalo login)');
  console.log('G15.10 ADVANCED TEST PASS (isolated, no Zalo login)');
  console.log('G15.11 PHONE TEST PASS (simulated delivery, no live push)');
  console.log('G15.12 + G15.13 TEST PASS (isolated Demo)');
  console.log('G15.14 LOCAL AI TEST PASS (isolated Demo)');
  console.log('G15.18 + G15.19 + G15.20 TEST PASS (isolated Demo)');
  console.log('G15.21 + G15.22 TEST PASS (isolated Demo)');
  console.log('G15.23 + G15.24 TEST PASS (isolated Demo)');
  console.log('G15.25 TEST PASS (isolated Demo)');return;
 }
 const root=join(process.env.LOCALAPPDATA,'AutoTutor','G158',mode);
 const store=profile(root,mode),s=store.load();
 const run=lifecycle({root,mode,store,driver});
 if(action==='forgetphone'){
  const {forgetPhone}=await import('../../apps/phone-pwa/store.mjs');
  forgetPhone(root);console.log('G15.11 ALL PHONE ACCESS REMOVED. Pair devices again.');return;
 }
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
 let phoneOptions;
 if(action==='start'&&file){
  const {phoneConfig}=await import('../../apps/phone-pwa/rules.mjs');
  try{phoneOptions={root,...phoneConfig(mode,file)}}catch{throw new LocalError('INVALID_PHONE_ORIGIN')}
  check(+webPort!==phoneOptions.port&&+dbPort!==phoneOptions.port,'PHONE_PORT_CONFLICT');
 }
 const managed=!!runId;
 if(restartAttempt!==undefined)check(supervised&&/^\d{1,6}$/.test(restartAttempt),'INVALID_SUPERVISOR');
 if(managed){
  check(s&&/^[a-f0-9]{32}$/.test(runId)&&phoneOptions&&mode==='PERSONAL'&&remember==='yes'&&tailExe&&isAbsolute(tailExe)&&/\\tailscale\.exe$/i.test(tailExe),'MANAGED_PROFILE_REQUIRED');
  const checkStop=()=>{if(existsSync(join(root,'stop-'+runId)))stop.abort()};
  setInterval(checkStop,500).unref();checkStop();
 }
 if(['reset','restore','rollback'].includes(action)||(action==='start'&&!phoneOptions)){
  const {consentFile}=await import('./automation.mjs');consentFile(root).write(null);
 }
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
 const {currentRelease}=await import('../g1525/store.mjs');
 const release=currentRelease();
 await run.use(ctx=>serve(ctx,{release,port:+webPort,remember:remember==='yes',signal:stop.signal,phoneOptions,managed,tailExe,
  opsRoot:root,attempt:Number(restartAttempt||0),
  recover:reason=>{notify({kind:'recover',reason});stop.abort()},
  progress:()=>notify({kind:'pulse'}),
  onClosed:()=>notify({kind:'closing'}),
  onListening:()=>{
   if(supervised)notify({kind:'ready'});
   else if(managed)writeFileSync(join(root,"launcher.state"),new Date().toISOString()+" DASHBOARD_READY_3088")
  }}));
}
main().catch(error=>{
 const code=error instanceof LocalError?error.message:error?.code==='EADDRINUSE'?'PORT_IN_USE':'CHECK_PROFILE_DATABASE_BUILD_AND_DISK';
 notify({kind:'failed',code});
 console.error('G15.25 BLOCKED: '+code);
 process.exitCode=1;
}).finally(()=>{if(supervised&&process.connected)process.disconnect()});
