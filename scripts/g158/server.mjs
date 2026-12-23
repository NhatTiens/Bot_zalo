import {setTimeout as sleep} from 'node:timers/promises';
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

export async function serve({s,db,actor,copies},{port,remember=false,signal,onReady}){
 const demo=s.mode==='DEMO';
 check(demo||process.platform==='win32','WINDOWS_REQUIRED');
 const config=flags(s.mode,db.runtimeUrl,derive(s,'guardian'));
 const old={...process.env};
 const bridge=createBridge({demo,remember:!demo&&remember});
 const stop=new AbortController(),abort=()=>stop.abort();
 signal?.addEventListener('abort',abort,{once:true});
 let app,web,loop,timer,started=false,requestedAt=0;
 async function automatic(){
  try{await copies.run();}catch{console.error('G15.8 AUTO_BACKUP_FAILED. Check disk space and backup size.');}
 }
 try{
  Object.assign(process.env,config);
  for(const name of ['G157_MODE','MIGRATION_DATABASE_URL','G156_BOT_TOKEN','POSTGRES_PASSWORD','TUTOR_APP_PASSWORD'])delete process.env[name];
  check(apiRequire('./dist/integration/personal.js').personalRuntime(demo),'INVALID_RUNTIME');
  const {createApp}=apiRequire('./dist/bootstrap.js'),{WorkerService}=apiRequire('./dist/worker/worker.service.js');
  app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');
  const apiPort=Number(new URL(await app.getUrl()).port);
  const ready=await fetch('http://127.0.0.1:'+apiPort+'/health/ready');
  check(ready.ok,'API_NOT_READY');await ready.arrayBuffer();
  const worker=app.get(WorkerService);
  bridge.storage=copies.status;
  bridge.backup=async()=>{
   if(Date.now()-requestedAt<15000||copies.status().running)return;
   requestedAt=Date.now();
   await copies.run(true);
  };
  await worker.tick(actor);worker.attachPersonal(actor,bridge);
  web=createWeb({apiPort});
  await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,'127.0.0.1',resolve);});
  const base='http://127.0.0.1:'+web.address().port;
  started=true;
  if(!copies.status().lastAt)await automatic();
  timer=setInterval(automatic,6*60*60*1000);
  loop=(async()=>{while(!stop.signal.aborted){
   await sleep(1500,undefined,{signal:stop.signal}).catch(()=>{});
   if(stop.signal.aborted)return;
   try{await worker.tick(actor);}catch{console.error('G15.8 WORKER_UNAVAILABLE');}
  }})();
  if(onReady){await onReady({base,actor,worker});return;}
  console.log('G15.8 '+(demo?'DEMO':'PERSONAL QR')+' READY');
  console.log('Web: '+base);console.log('Dashboard email: '+ownerEmail);
  console.log('Use your saved Dashboard password. Ctrl+C stops without deleting the database.');
  if(!signal?.aborted&&!stop.signal.aborted)await new Promise(resolve=>stop.signal.addEventListener('abort',resolve,{once:true}));
 }finally{
  clearInterval(timer);abort();signal?.removeEventListener('abort',abort);
  try{
   if(web?.listening){web.closeAllConnections();await new Promise(r=>web.close(r));}
   await Promise.allSettled([loop,bridge.close(),copies.wait()]);
   if(app)await app.close();
   if(started)await automatic();
  }finally{
   for(const key of Object.keys(config))if(!(key in old))delete process.env[key];
   Object.assign(process.env,old);
  }
 }
}
