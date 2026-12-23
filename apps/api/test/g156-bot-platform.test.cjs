// Real Nest API + PostgreSQL + worker; official provider calls are mocked. Isolated tutor_test only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {adminClient}=require('../dist/database/prisma-client.js');
const {createApp}=require('../dist/bootstrap.js');
const {WorkerService}=require('../dist/worker/worker.service.js');
const {botDefaults}=require('../dist/bot/rules.js');
const {botPlatformConfig}=require('../dist/integration/bot-platform.js');
const {mint,sha}=require('../dist/auth/security.js');
test('G15.6 DB/API/polling: exact source, dedup, failure recovery, emergency stop, group Beta',async t=>{
 assert.equal(process.env.APP_ENV,'test');
 for(const [k,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){
  const u=new URL(process.env[k]);assert.equal(u.pathname,'/tutor_test');assert.equal(u.username,role);assert.equal(u.hostname,'127.0.0.1');
 }
 const admin=adminClient(process.env.MIGRATION_DATABASE_URL),users=[],workspaces=[],saved={...process.env};
 let app;
 t.after(async()=>{
  for(const k of Object.keys(process.env))if(k.startsWith('G156_'))delete process.env[k];
  for(const [k,v] of Object.entries(saved))if(k.startsWith('G156_')||['HOST','EXTERNAL_ACTIONS','PUSH_ENABLED','ZALO_WEBHOOK_ENABLED','G15_GMF_AUTHORIZED','ZALO_OA_DIRECT_ENABLED','G155_OA_DIRECT_AUTHORIZED','G155_LOCAL_DISPOSABLE','G154_STAGING','G15_PILOT_DISPOSABLE','G153_DISPOSABLE'].includes(k))process.env[k]=v;
  try{
   await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=false,version=version+1 WHERE singleton`;
   if(app)await app.close();
   const where={workspaceId:{in:workspaces}};
   await admin.$transaction([admin.workerJob.deleteMany({where}),admin.workerControl.deleteMany({where}),admin.botDecision.deleteMany({where}),admin.botConfig.deleteMany({where}),admin.auditLog.deleteMany({where}),admin.membership.deleteMany({where}),admin.workspace.deleteMany({where:{id:{in:workspaces}}}),admin.session.deleteMany({where:{userId:{in:users}}}),admin.user.deleteMany({where:{id:{in:users}}})]);
  }finally{await admin.$disconnect();}
 });
 async function seed(){
  const u=await admin.user.create({data:{emailNormalized:'g156-'+randomUUID()+'@example.invalid',passwordHash:'synthetic-unusable',status:'ACTIVE',verifiedAt:new Date()}});users.push(u.id);
  const w=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id}});workspaces.push(w.id);
  await admin.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});
  const token=mint('a',u.id);await admin.session.create({data:{userId:u.id,familyId:randomUUID(),refreshHash:sha(mint('r',u.id)),accessHash:sha(token),accessExpiresAt:new Date(Date.now()+900000),expiresAt:new Date(Date.now()+3600000)}});
  return {uid:u.id,wid:w.id,token};
 }
 const a=await seed(),b=await seed(),botId='987654321012345678',sender='consented-user',token='fake:synthetic_bot_token';
 Object.assign(process.env,{HOST:'127.0.0.1',EXTERNAL_ACTIONS:'false',PUSH_ENABLED:'false',ZALO_WEBHOOK_ENABLED:'false',G15_GMF_AUTHORIZED:'false',ZALO_OA_DIRECT_ENABLED:'false',G155_OA_DIRECT_AUTHORIZED:'false',G155_LOCAL_DISPOSABLE:'false',G154_STAGING:'false',G15_PILOT_DISPOSABLE:'false',G153_DISPOSABLE:'false',G156_LOCAL_DISPOSABLE:'true',G156_BOT_ENABLED:'true',G156_BOT_AUTHORIZED:'true',G156_BOT_TOKEN:token,G156_BOT_ID:botId,G156_CHAT_ID:sender,G156_SENDER_ID:sender,G156_CHAT_TYPE:'PRIVATE',G156_OWNER_ID:a.uid,G156_WORKSPACE_ID:a.wid,G156_POLL_FROM:String(Date.now()-1000)});
 const listing='BH156. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 250k/b\nPhí: 0%';
 const make=(mid,over={})=>({event_name:'message.text.received',message:{message_id:mid,date:Date.now(),message_type:'CHAT_TEXT',from:{id:sender,is_bot:false},chat:{id:sender,chat_type:'PRIVATE'},text:listing,...over}});
 let next=()=>make('1'),calls=0,pollCalls=0,canJoinGroups=true,profileId=botId,onPoll=null;
 const http=async(url,opts)=>{
  assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.ok(url.startsWith('https://bot-api.zaloplatforms.com/bot'+token+'/'));calls++;
  if(url.endsWith('/getMe'))return new Response(JSON.stringify({ok:true,result:{id:profileId,can_join_groups:canJoinGroups}}));
  assert.ok(url.endsWith('/getUpdates'));pollCalls++;
  if(onPoll)await onPoll();
  const value=next();if(value instanceof Response)return value;
  return new Response(JSON.stringify({ok:true,result:value}));
 };
 app=await createApp();await app.listen(0,'127.0.0.1');const base=await app.getUrl()+'/api/v1/',worker=app.get(WorkerService);
 async function req(user,method,path,body,extra={}){
  const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+user.token,'x-workspace-id':user.wid,...(body?{'content-type':'application/json'}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,data:await r.json()};
 }
 const poll=()=>worker.pollBotPlatform(a,undefined,http);
 const status=()=>req(a,'GET','integrations/zalo/pilot');
 const jobs=async()=>{const j=await req(a,'GET','tutor-worker/jobs');assert.equal(j.status,200);return j.data.items;};
 const settings=()=>({...botDefaults(),enabled:true,groups:[botPlatformConfig(process.env).group],senders:[botPlatformConfig(process.env).sender],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000});
 async function config(body){const old=await req(a,'GET','tutor-bot/config');assert.equal((await req(a,'PUT','tutor-bot/config',body,{'if-match':'"'+old.data.version+'"'})).status,200);}
 async function enable(enabled){const old=await req(a,'GET','tutor-worker/control');assert.equal((await req(a,'PUT','tutor-worker/control',{enabled},{'if-match':'"'+old.data.version+'"'})).status,200);}
 assert.equal(await poll(),'PAUSED');assert.equal(calls,0);
 await config(settings());await enable(true);await worker.tick(a);
 assert.equal((await status()).data.botPlatformReady,true);
 assert.equal((await req(b,'GET','integrations/zalo/pilot')).data.botPlatformConfigured,false);
 assert.equal(await worker.pollBotPlatform(b,undefined,http),'PAUSED');assert.equal(calls,0);
 // User input cannot pretend to be provider ingress.
 assert.equal((await req(a,'POST','tutor-worker/jobs',{source:'ZALO_BOT_PLATFORM',authorized:true,eventId:'spoof',group:settings().groups[0],sender:settings().senders[0],message:listing})).status,400);
 assert.equal(await poll(),'QUEUED');assert.equal(await worker.tick(a),'DONE');
 let rows=await jobs();assert.equal(rows.length,1);assert.equal(rows[0].sourceKind,'ZALO_BOT_PLATFORM');assert.equal(rows[0].pushState,'NONE');assert.equal(rows[0].status,'DONE');assert.equal(rows[0].result.length,1);
 assert.equal(await poll(),'DUPLICATE');assert.equal((await status()).data.botPlatformDuplicates,1);assert.equal((await jobs()).length,1);
 const dash=(await status()).data;assert.equal(dash.sources.botPlatform.count,1);assert.equal(dash.botPlatformVerified,true);assert.equal(dash.providerConnectionVerified,false);assert.equal(dash.externalZaloSend,false);assert.ok(!JSON.stringify(dash).includes(token));assert.ok(!JSON.stringify(dash).includes(sender));
 next=()=>make('other',{from:{id:'other',is_bot:false},chat:{id:'other',chat_type:'PRIVATE'}});assert.equal(await poll(),'IGNORED');assert.equal((await jobs()).length,1);
 next=()=>new Response(null,{status:408});assert.equal(await poll(),'IDLE');
 next=()=>new Response(null,{status:429});assert.equal(await poll(),'RETRY');assert.equal((await status()).data.botPlatformState,'RATE_LIMITED');
 next=()=>make('2',{text:listing.replace('BH156','BH157')});
 // Simulate one transient DB insert failure, and ensure the same in-memory pending event is retried (no second fetch).
 const original=worker.enqueueInScope;let fail=true;
 worker.enqueueInScope=async function(...args){if(fail){fail=false;throw Error('synthetic DB outage');}return original.apply(this,args);};
 assert.equal(await poll(),'RETRY');const beforeRetry=pollCalls;
 assert.equal(await poll(),'QUEUED');assert.equal(pollCalls,beforeRetry);
 worker.enqueueInScope=original;assert.equal(await worker.tick(a),'DONE');
 // Stop before poll -> no provider calls. Stop while poll is in flight -> discard.
 await enable(false);let before=calls;assert.equal(await poll(),'PAUSED');assert.equal(calls,before);
 await enable(true);await worker.tick(a);
 next=()=>make('3',{text:listing.replace('BH156','BH158')});onPoll=()=>enable(false);
 assert.equal(await poll(),'PAUSED');onPoll=null;assert.equal((await jobs()).length,2);
 await enable(true);await worker.tick(a);
 await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=true,version=version+1 WHERE singleton`;
 before=calls;assert.equal(await poll(),'PAUSED');assert.equal(calls,before);
 await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=false,version=version+1 WHERE singleton`;
 await worker.tick(a);
 onPoll=async()=>{await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=true,version=version+1 WHERE singleton`;await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=false,version=version+1 WHERE singleton`;};
 assert.equal(await poll(),'PAUSED');onPoll=null;assert.equal((await jobs()).length,2);
 // Revoking consent after queueing prevents processing.
 next=()=>make('4',{text:listing.replace('BH156','BH159')});assert.equal(await poll(),'QUEUED');
 process.env.G156_BOT_AUTHORIZED='false';assert.equal(await worker.tick(a),'DEAD');assert.equal((await jobs()).filter(x=>x.status==='DEAD').length,1);process.env.G156_BOT_AUTHORIZED='true';
 // Beta group mode: distinct approved group, same consented sender, and explicit mention line.
 Object.assign(process.env,{G156_CHAT_TYPE:'GROUP',G156_CHAT_ID:'approved-group',G156_GROUP_CONSENT:'true'});
 await config(settings());await worker.tick(a);
 next=()=>make('group1',{chat:{id:'approved-group',chat_type:'GROUP'},text:'@Bot Tutor\n'+listing.replace('BH156','BH160')});
 assert.equal(await poll(),'QUEUED');assert.equal(await worker.tick(a),'DONE');
 next=()=>make('group2',{chat:{id:'different-group',chat_type:'GROUP'}});assert.equal(await poll(),'IGNORED');
 next=()=>make('group3',{chat:{id:'approved-group',chat_type:'GROUP'},from:{id:'other',is_bot:false}});assert.equal(await poll(),'IGNORED');
 assert.equal((await jobs()).length,4);assert.equal((await status()).data.sources.botPlatform.count,4);
 // A second provider event ID with identical listing content is a separate queue record,
 // but the existing matching engine suppresses another notification/decision.
 next=()=>make('group4',{chat:{id:'approved-group',chat_type:'GROUP'},text:'@Bot Tutor\n'+listing.replace('BH156','BH160')});
 assert.equal(await poll(),'QUEUED');assert.equal(await worker.tick(a),'DONE');
 const repeat=(await jobs()).find(x=>x.result?.some(y=>y.duplicate));
 assert.ok(repeat);assert.equal(repeat.notificationCount,0);assert.equal((await jobs()).length,5);
 // Provider capability and identity are validated again on periodic verification.
 worker.botVerifiedAt=0;canJoinGroups=false;before=pollCalls;assert.equal(await poll(),'RETRY');assert.equal(pollCalls,before);assert.equal((await status()).data.botPlatformState,'GROUP_UNAVAILABLE');
 canJoinGroups=true;profileId='different-bot';assert.equal(await poll(),'RETRY');assert.equal(pollCalls,before);assert.equal((await status()).data.botPlatformState,'BOT_ID_MISMATCH');
 profileId=botId;next=()=>new Response(null,{status:408});assert.equal(await poll(),'IDLE');
 assert.equal((await jobs()).filter(x=>x.pushState!=='NONE').length,0);
});
