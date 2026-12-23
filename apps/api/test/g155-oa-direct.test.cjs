// Actual Nest API/DB/worker; provider HTTP is mocked. Fresh disposable DB only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {adminClient}=require('../dist/database/prisma-client.js');
const {createApp}=require('../dist/bootstrap.js');
const {WorkerService}=require('../dist/worker/worker.service.js');
const {botDefaults}=require('../dist/bot/rules.js');
const {mint,sha}=require('../dist/auth/security.js');
test('G15.5 actual API/DB, mocked OA direct GET, source isolation, dedup and emergency stop',async t=>{
 assert.equal(process.env.APP_ENV,'test');
 for(const [k,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){
  const u=new URL(process.env[k]);assert.equal(u.pathname,'/tutor_test');assert.equal(u.username,role);
 }
 const admin=adminClient(process.env.MIGRATION_DATABASE_URL),users=[],workspaces=[],saved={...process.env};
 let app;const actualFetch=globalThis.fetch;
 t.after(async()=>{
  globalThis.fetch=actualFetch;
  for(const k of Object.keys(process.env))if(/^ZALO_DIRECT_|^ZALO_OA_DIRECT_|^G155_OA_DIRECT_/.test(k))delete process.env[k];
  for(const [k,v] of Object.entries(saved))if(/^ZALO_DIRECT_|^ZALO_OA_DIRECT_|^G155_OA_DIRECT_/.test(k)||['PUSH_ENABLED','ZALO_WEBHOOK_ENABLED','EXTERNAL_ACTIONS','G154_STAGING','G15_PILOT_DISPOSABLE','G153_DISPOSABLE'].includes(k))process.env[k]=v;
  try{
   await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=false WHERE singleton`;
   if(app)await app.close();
   const where={workspaceId:{in:workspaces}};
   await admin.$transaction([admin.workerJob.deleteMany({where}),admin.workerControl.deleteMany({where}),admin.botDecision.deleteMany({where}),admin.botConfig.deleteMany({where}),admin.auditLog.deleteMany({where}),admin.membership.deleteMany({where}),admin.workspace.deleteMany({where:{id:{in:workspaces}}}),admin.session.deleteMany({where:{userId:{in:users}}}),admin.user.deleteMany({where:{id:{in:users}}})]);
  }finally{await admin.$disconnect();}
 });
 async function seed(){
  const u=await admin.user.create({data:{emailNormalized:'g155-'+randomUUID()+'@example.invalid',passwordHash:'synthetic-unusable',status:'ACTIVE',verifiedAt:new Date()}});users.push(u.id);
  const w=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id}});workspaces.push(w.id);
  await admin.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});
  const token=mint('a',u.id);await admin.session.create({data:{userId:u.id,familyId:randomUUID(),refreshHash:sha(mint('r',u.id)),accessHash:sha(token),accessExpiresAt:new Date(Date.now()+900000),expiresAt:new Date(Date.now()+3600000)}});
  return {uid:u.id,wid:w.id,token};
 }
 const a=await seed(),b=await seed(),oa='9123456789123456789',sender='8123456789123456789',group='oa-direct:'+oa,token='synthetic-oa-token',start=Date.now()-1000;
 Object.assign(process.env,{G154_STAGING:'false',G15_PILOT_DISPOSABLE:'false',G153_DISPOSABLE:'false',EXTERNAL_ACTIONS:'false',PUSH_ENABLED:'false',ZALO_WEBHOOK_ENABLED:'false',ZALO_OA_DIRECT_ENABLED:'true',G155_OA_DIRECT_AUTHORIZED:'true',ZALO_DIRECT_MODE:'LOCAL_POLL',ZALO_DIRECT_APP_ID:'12345',ZALO_DIRECT_OA_ID:oa,ZALO_DIRECT_ALLOWED_SENDERS:sender,ZALO_DIRECT_OWNER_ID:a.uid,ZALO_DIRECT_WORKSPACE_ID:a.wid,ZALO_DIRECT_ACCESS_TOKEN:token,ZALO_DIRECT_POLL_FROM:String(start)});
 const text='BH155. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 250k/b\nPhí: 0%';
 const msg={src:1,time:Date.now(),type:'text',message:text,message_id:'g155-1',from_id:sender,to_id:oa};
 let messages=[msg,{...msg,from_id:'unapproved',message_id:'g155-unapproved'}],calls=0;
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.origin!=='https://openapi.zalo.me')return actualFetch(url,opts);
  calls++;assert.equal(opts.method,'GET');assert.equal(opts.headers.access_token,token);
  if(u.pathname==='/v2.0/oa/getoa')return new Response(JSON.stringify({error:0,data:{oaid:oa}}));
  assert.equal(u.pathname,'/v2.0/oa/conversation');
  assert.equal(u.searchParams.get('data'),'{"user_id":'+sender+',"offset":0,"count":10}');
  return new Response(JSON.stringify({error:0,data:messages}));
 };
 app=await createApp();await app.listen(0,'127.0.0.1');const base=await app.getUrl()+'/api/v1/',worker=app.get(WorkerService);
 async function req(user,method,path,body,extra={}){
  const r=await actualFetch(base+path,{method,headers:{authorization:'Bearer '+user.token,'x-workspace-id':user.wid,...(body?{'content-type':'application/json'}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,data:await r.json()};
 }
 const poll=()=>req(a,'POST','integrations/zalo/oa/poll',{});
 const status=()=>req(a,'GET','integrations/zalo/pilot');
 assert.equal((await poll()).status,409);assert.equal(calls,0);
 const cfg={...botDefaults(),enabled:true,groups:[group],senders:[sender],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000};
 assert.equal((await req(a,'PUT','tutor-bot/config',cfg,{'if-match':'"1"'})).status,200);
 assert.equal((await req(a,'PUT','tutor-worker/control',{enabled:true},{'if-match':'"1"'})).status,200);
 await worker.tick(a);assert.equal((await status()).data.oaDirectReady,true);
 assert.equal((await req(b,'POST','integrations/zalo/oa/poll',{})).status,404);
 assert.equal((await req(a,'POST','integrations/zalo/oa/poll',{user_id:'other'})).status,400);
 assert.equal(calls,0);
 const r=await poll();assert.equal(r.status,200);assert.deepEqual(r.data,{profileVerified:true,queued:1,duplicates:0,externalActions:false});assert.equal(calls,2);
 assert.equal((await poll()).status,429);assert.equal(calls,2);
 assert.equal(await worker.tick(a),'DONE');
 const list=await req(a,'GET','tutor-worker/jobs');assert.equal(list.data.items.length,1);assert.equal(list.data.items[0].sourceKind,'ZALO_OA_DIRECT');assert.equal(list.data.items[0].pushState,'NONE');
 const dashboard=(await status()).data;assert.equal(dashboard.sources.oaDirect.count,1);assert.equal(dashboard.sources.gmf.count,0);assert.equal(dashboard.providerConnectionVerified,false);assert.ok(!JSON.stringify(dashboard).includes(sender));
 worker.oaPollNext=0;assert.equal((await poll()).data.duplicates,1);assert.equal(calls,4);
 worker.oaPollNext=0;await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=true WHERE singleton`;assert.equal((await poll()).status,409);assert.equal(calls,4);
 await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=false WHERE singleton`;
 messages=[{...msg,message_id:'g155-2',message:text.replace('BH155','BH156')}];
 assert.equal((await poll()).data.queued,1);
 process.env.ZALO_OA_DIRECT_ENABLED='false';assert.equal(await worker.tick(a),'DEAD');assert.equal((await poll()).status,404);
 // The direct signed path is distinct and closed in polling mode.
 process.env.ZALO_OA_DIRECT_ENABLED='true';const e={app_id:'12345',event_name:'user_send_text',recipient:{id:oa},sender:{id:sender},message:{msg_id:'g155-1',text},timestamp:String(Date.now())};
 const raw=JSON.stringify(e),secret='synthetic-oa-secret';
 const sig='mac='+createHash('sha256').update(e.app_id).update(raw).update(e.timestamp).update(secret).digest('hex');
 const hook=()=>actualFetch(base+'integrations/zalo/oa/webhook',{method:'POST',headers:{'content-type':'application/json','x-zevent-signature':sig},body:raw});
 assert.equal((await hook()).status,404);
 process.env.ZALO_DIRECT_MODE='WEBHOOK';process.env.ZALO_DIRECT_OA_SECRET=secret;
 const hookResult=await hook();assert.equal(hookResult.status,200);assert.equal((await hookResult.json()).duplicate,true);
 assert.equal((await status()).data.queue.total,2);
 assert.equal(calls,6);
});
