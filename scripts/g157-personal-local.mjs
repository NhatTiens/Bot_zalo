// The local owner is created in a fresh disposable workspace.
import {createBridge} from '../apps/zalo-personal/bridge.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {setTimeout as sleep} from 'node:timers/promises';
import {createWeb} from '../apps/customer-web/server.mjs';
const req=createRequire(new URL('../apps/api/package.json',import.meta.url));
const {adminClient}=req('./dist/database/prisma-client.js'),{createApp}=req('./dist/bootstrap.js'),{hashPassword}=req('./dist/auth/security.js'),{WorkerService}=req('./dist/worker/worker.service.js'),{botDefaults}=req('./dist/bot/rules.js');
const {personalRuntime}=req('./dist/integration/personal.js');
const demo=process.env.G157_MODE==='DEMO';
const bridge=createBridge({demo,remember:!demo&&process.env.G157_REMEMBER==='true'});
const stop=new AbortController();process.once('SIGINT',()=>stop.abort());process.once('SIGTERM',()=>stop.abort());
let admin,app,web,workLoop,session;
const pause=(ms)=>sleep(ms,undefined,{signal:stop.signal}).catch(()=>{});
try{
 for(const [key,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){
  const u=new URL(process.env[key]);assert.ok(['postgresql:','postgres:'].includes(u.protocol)&&u.pathname==='/tutor_test'&&u.username===role&&u.hostname==='127.0.0.1'&&u.password&&u.port);
 }
 assert.ok(personalRuntime(demo));
 admin=adminClient(process.env.MIGRATION_DATABASE_URL);
 assert.equal(await admin.user.count(),0,'Fresh test database required');
 assert.equal(await admin.workspace.count(),0);
 const email='qr-test-'+randomUUID().slice(0,8)+'@example.invalid',password='Demo!'+randomBytes(12).toString('hex');
 const {u,w}=await admin.$transaction(async tx=>{
  const u=await tx.user.create({data:{emailNormalized:email,passwordHash:await hashPassword(password),status:'ACTIVE',verifiedAt:new Date()}});
  const w=await tx.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id,name:'G15.7 Zalo cá nhân'}});
  await tx.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});
  return {u,w};
 });
 const actor={uid:u.id,wid:w.id};
 app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');
 const port=Number(process.env.G157_WEB_PORT??3087);assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
 web=createWeb({apiPort:Number(new URL(await app.getUrl()).port)});
 await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+port;
 async function call(method,path,body,extra={}){
  const r=await fetch(base+'/api/v1/'+path,{method,headers:{...(method!=='GET'?{origin:base,'content-type':'application/json'}:{}),...(session?{authorization:'Bearer '+session.accessToken,'x-workspace-id':w.id}:{}),...extra},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});
  assert.ok(r.ok,'Bootstrap failed: '+r.status);return r.json();
 }
 session=await call('POST','auth/login',{email,password,deviceLabel:'G15.7 local'});
 await call('PUT','tutor-bot/config',{...botDefaults(),enabled:true,groups:[],senders:[],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000},{'if-match':'"1"'});
 await call('PUT','tutor-worker/control',{enabled:true},{'if-match':'"1"'});
 const worker=app.get(WorkerService);await worker.tick(actor);
 worker.attachPersonal(actor,bridge);
 assert.equal((await call('GET','integrations/zalo/pilot')).personalQrSupported,true);
 await call('POST','auth/logout',{refreshToken:session.refreshToken});session=null;
 await admin.$disconnect();admin=null;
 workLoop=(async()=>{while(!stop.signal.aborted){try{await worker.tick(actor);}catch{console.error('LOCAL_WORKER_UNAVAILABLE');}await pause(1000);}})();
 console.log('G15.7 '+(demo?'DEMO':'PERSONAL QR')+' LOCAL READY');
 console.log('Web: '+base);console.log('Temporary email: '+email);console.log('Temporary password: '+password);
 console.log('Open Ket noi nguon tin. No messages are sent. Ctrl+C removes this test database.');
 if(!stop.signal.aborted)await new Promise(r=>stop.signal.addEventListener('abort',r,{once:true}));
}catch{
 if(!stop.signal.aborted){console.error('G15.7 START BLOCKED: check mode, empty tutor_test DB, build and web port');process.exitCode=1;}
}finally{
 stop.abort();await Promise.allSettled([workLoop,bridge.close()]);
 if(web?.listening){web.closeAllConnections();await new Promise(r=>web.close(r));}
 if(app)await app.close();if(admin)await admin.$disconnect();
}
