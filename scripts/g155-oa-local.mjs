// Isolated, disposable, owner-operated OA LOCAL_POLL test. No public listener.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {setTimeout as sleep} from 'node:timers/promises';
import {createWeb} from '../apps/customer-web/server.mjs';
const req=createRequire(new URL('../apps/api/package.json',import.meta.url));
const {adminClient}=req('./dist/database/prisma-client.js'),{createApp}=req('./dist/bootstrap.js'),{hashPassword}=req('./dist/auth/security.js'),{WorkerService}=req('./dist/worker/worker.service.js'),{botDefaults}=req('./dist/bot/rules.js');
for(const [key,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){
 const u=new URL(process.env[key]);assert.ok(['postgresql:','postgres:'].includes(u.protocol)&&u.pathname==='/tutor_test'&&u.username===role&&u.hostname==='127.0.0.1'&&u.password&&u.port);
}
for(const [k,v] of Object.entries({APP_ENV:'development',HOST:'127.0.0.1',EXTERNAL_ACTIONS:'false',ZALO_WEBHOOK_ENABLED:'false',PUSH_ENABLED:'false',G155_LOCAL_DISPOSABLE:'true',ZALO_OA_DIRECT_ENABLED:'true',G155_OA_DIRECT_AUTHORIZED:'true',ZALO_DIRECT_MODE:'LOCAL_POLL',G154_STAGING:'false'}))assert.equal(process.env[k],v);
const admin=adminClient(process.env.MIGRATION_DATABASE_URL);
let app,web,loop,session;const stop=new AbortController();
const signal=()=>stop.abort();process.once('SIGINT',signal);process.once('SIGTERM',signal);
try{
 assert.equal(await admin.user.count(),0,'Fresh test database required');
 assert.equal(await admin.workspace.count(),0);
 const email='oa-test-'+randomUUID().slice(0,8)+'@example.invalid',password='Demo!'+randomBytes(12).toString('hex');
 const {u,w}=await admin.$transaction(async tx=>{
  const u=await tx.user.create({data:{emailNormalized:email,passwordHash:await hashPassword(password),status:'ACTIVE',verifiedAt:new Date()}});
  const w=await tx.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id,name:'OA 1-1 local pilot'}});
  await tx.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});
  return {u,w};
 });
 const actor={uid:u.id,wid:w.id};
 process.env.ZALO_DIRECT_OWNER_ID=u.id;process.env.ZALO_DIRECT_WORKSPACE_ID=w.id;
 if(process.env.G155_TEST_USER_TAG){
  const {lookupTaggedTestUser}=req('./dist/integration/oa-poll.js');
  try{
   process.env.ZALO_DIRECT_ALLOWED_SENDERS=await lookupTaggedTestUser({oaId:process.env.ZALO_DIRECT_OA_ID,token:process.env.ZALO_DIRECT_ACCESS_TOKEN},process.env.G155_TEST_USER_TAG);
   console.log('OA tagged test user verified (one user only; ID hidden).');
  }catch(err){console.error('OA test user lookup blocked: '+(typeof err?.code==='string'&&/^OA_[A-Z_]+$/.test(err.code)?err.code:'UNKNOWN'));throw new Error('OA test tag lookup failed; check permission and unique tag');}
 }
 process.env.ZALO_DIRECT_POLL_FROM=String(Date.now());
 const {oaDirectConfig}=req('./dist/integration/oa-direct.js');
 const cfg=oaDirectConfig(process.env);assert.ok(cfg&&cfg.mode==='LOCAL_POLL','OA local configuration invalid');
 app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');
 const port=Number(process.env.G155_WEB_PORT??3085);assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
 web=createWeb({apiPort:Number(new URL(await app.getUrl()).port)});
 await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+port;
 async function call(method,path,body,extra={}){
  const r=await fetch(base+'/api/v1/'+path,{method,headers:{...(method!=='GET'?{origin:base,'content-type':'application/json'}:{}),...(session?{authorization:'Bearer '+session.accessToken,'x-workspace-id':w.id}:{}),...extra},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});
  assert.ok(r.ok,'Local bootstrap request failed: '+r.status);return r.json();
 }
 session=await call('POST','auth/login',{email,password,deviceLabel:'OA direct pilot'});
 await call('PUT','tutor-bot/config',{...botDefaults(),enabled:true,groups:[cfg.group],senders:[cfg.senders[0]],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000},{'if-match':'"1"'});
 await call('PUT','tutor-worker/control',{enabled:true},{'if-match':'"1"'});
 const worker=app.get(WorkerService);await worker.tick(actor);
 assert.equal((await call('GET','integrations/zalo/pilot')).oaDirectReady,true);
 await call('POST','auth/logout',{refreshToken:session.refreshToken});session=null;
 loop=(async()=>{while(!stop.signal.aborted){try{await worker.tick(actor);}catch{console.error('LOCAL_WORKER_UNAVAILABLE');}await sleep(1000,undefined,{signal:stop.signal}).catch(()=>{});}})();
 console.log('G15.5 OA DIRECT LOCAL READY (configured only; provider not yet verified)');
 console.log('Web: '+base);console.log('Temporary email: '+email);console.log('Temporary password: '+password);
 console.log('Open connection page, send a NEW synthetic class listing from the allowed test user to OA, click Nhan tin OA. Do not share login, token, or user IDs.');
 console.log('Ctrl+C stops the pilot and removes the temporary DB. No automatic outbound or webhook.');
 if(!stop.signal.aborted)await new Promise(r=>stop.signal.addEventListener('abort',r,{once:true}));
}finally{
 stop.abort();await loop;
 if(web?.listening){web.closeAllConnections();await new Promise(r=>web.close(r));}
 if(app)await app.close();await admin.$disconnect();
 delete process.env.ZALO_DIRECT_ACCESS_TOKEN;
}
