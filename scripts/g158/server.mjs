import {recoveryReason} from './watchdog.mjs';
import {operations,backupSchedule} from './operations.mjs';
import {setTimeout as sleep} from 'node:timers/promises';
import {coordinator,consentFile} from './automation.mjs';
import {mobilePanel} from './panel.mjs';
import {routeManager} from './route.mjs';
import {createWeb} from '../../apps/customer-web/server.mjs';
import {createBridge} from '../../apps/zalo-personal/bridge.mjs';
import {apiRequire,ownerEmail} from './database.mjs';
import {check,derive} from './storage.mjs';

export function flags(mode,dbUrl,contactKey){
 return {APP_ENV:'development',HOST:'127.0.0.1',PORT:'3000',DATABASE_URL:dbUrl,
  GUARDIAN_CONTACT_KEY:contactKey,G158_PERSISTENT:'true',G158_MODE:mode,
  ...Object.fromEntries(['DOCS_ENABLED','EXTERNAL_ACTIONS','PUSH_ENABLED','ZALO_WEBHOOK_ENABLED',
   'G15_GMF_AUTHORIZED','G154_STAGING','G15_PILOT_DISPOSABLE','G153_DISPOSABLE','G155_LOCAL_DISPOSABLE',
   'G156_LOCAL_DISPOSABLE','G156_BOT_ENABLED','G156_BOT_AUTHORIZED','ZALO_OA_DIRECT_ENABLED',
   'G155_OA_DIRECT_AUTHORIZED','G157_LOCAL_DISPOSABLE'].map(k=>[k,'false']))};
}

export async function serve({s,db,actor,copies},{port,remember=false,signal,onReady,phoneOptions,managed=false,tailExe,onListening,onClosed,opsRoot,attempt=0,progress=()=>{},recover,onTiming,release}){
 const demo=s.mode==='DEMO';
 check(demo||process.platform==='win32','WINDOWS_REQUIRED');
 const config=flags(s.mode,db.runtimeUrl,derive(s,'guardian'));
 const old={...process.env};
 let phone,control,route;
 const ops=operations({root:opsRoot,managed,attempt,onTiming,alert:kind=>phone?.hub.alert(kind)});
 const schedule=backupSchedule(copies,ops);
 const bridge=createBridge({demo,observe:ops.observe,onManual:()=>{try{control?.clear()}catch{console.error('G15.12 CHECK_LOCAL_STORAGE')}},remember:!demo&&remember,onMatches:(items,source)=>phone?.enqueue(items,source)});
 const stop=new AbortController(),abort=()=>{stop.abort();control?.close()};
 signal?.addEventListener('abort',abort,{once:true});
 let app,web,loop,timer,started=false,requestedAt=0,lastPhase=null;
 bridge.parsed=ms=>ops.observe('parse',ms);
 bridge.operations=()=>{
  const {phase,selected,received,matched,duplicates,skipped}=bridge.snapshot();
  return {...ops.snapshot(),release:release?.()??null,phase,groups:selected.length,received,matched,duplicates,skipped,
    load:bridge.load(),backup:schedule.status(),phone:phone?.hub.counters()??null,monitor:control?.inspect()??null};
 };
 async function health(){
  try{
   const res=await fetch('http://127.0.0.1:'+apiPort+'/health/ready',{signal:AbortSignal.timeout(4000),redirect:'error'});
   await res.arrayBuffer();return res.ok;
  }catch{return false}
 }
 let apiPort;
 try{
  Object.assign(process.env,config);
  for(const name of ['G157_MODE','MIGRATION_DATABASE_URL','G156_BOT_TOKEN','POSTGRES_PASSWORD','TUTOR_APP_PASSWORD'])delete process.env[name];
  check(apiRequire('./dist/integration/personal.js').personalRuntime(demo),'INVALID_RUNTIME');
  const {createApp}=apiRequire('./dist/bootstrap.js'),{WorkerService}=apiRequire('./dist/worker/worker.service.js');
  app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');
  apiPort=Number(new URL(await app.getUrl()).port);
  check(await health(),'API_NOT_READY');
  const worker=app.get(WorkerService);
  bridge.storage=copies.status;
  bridge.backup=async()=>{
   if(Date.now()-requestedAt<15000||copies.status().running)return;
   requestedAt=Date.now();
   await copies.run(true);
  };
  await worker.tick(actor);ops.health("WORKER",true);worker.attachPersonal(actor,bridge);
  bridge.checkOcr(async input=>{
   const st=await worker.phoneState(actor);
   return worker.phoneAllowed(actor,{epoch:bridge.snapshot().epoch,group:input.group,sender:input.sender,controlVersion:st.controlVersion,configVersion:st.configVersion});
  });
  if(phoneOptions){
   const {startPhone}=await import('../../apps/phone-pwa/server.mjs');
   const finance=app.get(apiRequire('./dist/finance/finance.service.js').FinanceService);
   const features=mobilePanel({worker,actor,finance,control:()=>control});
   phone=await startPhone({...phoneOptions,s,actor,worker,features,observe:ops.observe});
   if(managed&&!demo){
    route=routeManager(phoneOptions.origin,tailExe);
    await route.open();
   }
   control=coordinator({bridge,hub:phone.hub,state:()=>worker.phoneState(actor),managed,
    onNotice:k=>ops.log.add(k==='WORKER'?'WORKER_DOWN':k,60000),route:()=>route?.ready()??null,consent:consentFile(phoneOptions.root)});
  }
  web=createWeb({apiPort,phoneAdmin:control?.admin,ocr:bridge.ocr});
  await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,'127.0.0.1',resolve);});
  const base='http://127.0.0.1:'+web.address().port;
  started=true;
  if(signal?.aborted||stop.signal.aborted)return;
  if(managed)await control.step();
  if(stop.signal.aborted)return;
  ops.log.add('START');
  await schedule.run();
  if(stop.signal.aborted)return;
  if(attempt)ops.note('RECOVERED');
  let delay=1500,nextProbe=0,stallSince=null;
  timer=setInterval(()=>{ops.sample();void schedule.run()},5000);
  loop=(async()=>{while(!stop.signal.aborted){
   await sleep(delay,undefined,{signal:stop.signal}).catch(()=>{});
   if(stop.signal.aborted)return;
   const at=performance.now();
   try{delay=ops.idle(await worker.tick(actor));ops.health('WORKER',true)}
   catch{ops.health('WORKER',false);delay=ops.idle('ERROR')}
   ops.observe('tick',performance.now()-at);
   if(stop.signal.aborted)return;
   if(performance.now()>=nextProbe){
    ops.health('API',await health());nextProbe=performance.now()+15000;
   }
   if(bridge.ocrEnabled()){
    try{
     const current=await worker.phoneState(actor);
     if(!current.enabled||!bridge.snapshot().selected.every(k=>current.groups.includes(k)))await bridge.ocr({action:'off'},false);
    }catch{await bridge.ocr({action:'off'},false)}
   }
   try{await control?.step()}catch{console.error('G15.12 MONITOR_UNAVAILABLE');}
   if(stop.signal.aborted)return;
   const state=bridge.snapshot(),load=bridge.load();
   if(lastPhase!==state.phase){
    lastPhase=state.phase;
    if(state.phase==='WATCHING')ops.log.add('WATCHING');
    if(state.phase==='SESSION_EXPIRED')ops.log.add('SESSION',60000);
    if(['DISCONNECTED','PROVIDER_ERROR','LISTENER_FAILED'].includes(state.phase))ops.log.add('CONNECTION',60000);
   }
   const completed=load.admitted-load.pending;
   if(!load.pending||completed!==stallSince?.completed)stallSince=load.pending?{at:performance.now(),completed}:null;
   const stalled=stallSince&&performance.now()-stallSince.at>90000;
   const failures=ops.failures();
   progress();
   if(managed&&recover){
    // Consent/worker state is rechecked by the coordinator after every relaunch.
    const reason=recoveryReason({failures,stalled,pressure:ops.pressured(),backup:copies.status().running,load,phone:phone?.hub.counters()});
    if(reason){recover(reason);return}
   }
  }})();
  onListening?.();
  if(onReady){await onReady({base,actor,worker,phone});return;}
  if(phone)console.log('Phone PWA (private HTTPS): '+phoneOptions.origin);
  console.log('G15.25 '+(demo?'DEMO':'PERSONAL QR')+' READY');
  console.log('Web: '+base);console.log('Dashboard email: '+ownerEmail);
  console.log('Use your saved Dashboard password. Ctrl+C stops without deleting the database.');
  if(!signal?.aborted&&!stop.signal.aborted)await new Promise(resolve=>stop.signal.addEventListener('abort',resolve,{once:true}));
 }finally{
  clearInterval(timer);abort();signal?.removeEventListener('abort',abort);
  try{
   control?.close();await route?.close();
   if(web?.listening){web.closeAllConnections();await new Promise(r=>web.close(r));}
   await Promise.allSettled([loop,bridge.close(),copies.wait(),phone?.close()]);
   if(app)await app.close();
   if(started){await schedule.run(true);ops.log.add('STOP');onClosed?.()}
  }finally{
   for(const key of Object.keys(config))if(!(key in old))delete process.env[key];
   Object.assign(process.env,old);
  }
 }
}
