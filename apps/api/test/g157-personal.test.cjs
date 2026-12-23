// Real Nest API + PostgreSQL + worker; synthetic personal bridge only. Isolated tutor_test only.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {adminClient}=require('../dist/database/prisma-client.js');
const {createApp}=require('../dist/bootstrap.js');
const {WorkerService}=require('../dist/worker/worker.service.js');
const {botDefaults}=require('../dist/bot/rules.js');
const {mint,sha}=require('../dist/auth/security.js');
test('G15.7 owner, group selection, inbox, redaction, dedup and emergency stop',async t=>{
 assert.equal(process.env.APP_ENV,'test');
 for(const [k,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){
  const u=new URL(process.env[k]);assert.equal(u.pathname,'/tutor_test');assert.equal(u.username,role);assert.equal(u.hostname,'127.0.0.1');
 }
 const admin=adminClient(process.env.MIGRATION_DATABASE_URL),users=[],workspaces=[],saved={...process.env};
 let app,bridge;
 t.after(async()=>{
  if(bridge)await bridge.close();
  for(const k of Object.keys(process.env))if(!(k in saved))delete process.env[k];
  Object.assign(process.env,saved);
  try{
   await admin.$executeRaw`UPDATE ops_worker_gate.state SET paused=false,version=version+1 WHERE singleton`;
   if(app)await app.close();
   const where={workspaceId:{in:workspaces}};
   await admin.$transaction([admin.workerJob.deleteMany({where}),admin.workerControl.deleteMany({where}),admin.botDecision.deleteMany({where}),admin.botConfig.deleteMany({where}),admin.auditLog.deleteMany({where}),admin.membership.deleteMany({where}),admin.workspace.deleteMany({where:{id:{in:workspaces}}}),admin.session.deleteMany({where:{userId:{in:users}}}),admin.user.deleteMany({where:{id:{in:users}}})]);
  }finally{await admin.$disconnect();}
 });
 async function seed(){
  const u=await admin.user.create({data:{emailNormalized:'g157-'+randomUUID()+'@example.invalid',passwordHash:'synthetic-unusable',status:'ACTIVE',verifiedAt:new Date()}});users.push(u.id);
  const w=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id}});workspaces.push(w.id);
  await admin.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});
  const token=mint('a',u.id);await admin.session.create({data:{userId:u.id,familyId:randomUUID(),refreshHash:sha(mint('r',u.id)),accessHash:sha(token),accessExpiresAt:new Date(Date.now()+900000),expiresAt:new Date(Date.now()+3600000)}});
  return {uid:u.id,wid:w.id,token};
 }

 const a=await seed(),b=await seed();
 const {createBridge}=await import('../../zalo-personal/bridge.mjs');
 bridge=createBridge({demo:true});
 Object.assign(process.env,{G157_MODE:'DEMO',G157_LOCAL_DISPOSABLE:'true',HOST:'127.0.0.1',EXTERNAL_ACTIONS:'false',PUSH_ENABLED:'false',ZALO_WEBHOOK_ENABLED:'false',G15_GMF_AUTHORIZED:'false',ZALO_OA_DIRECT_ENABLED:'false',G155_OA_DIRECT_AUTHORIZED:'false',G155_LOCAL_DISPOSABLE:'false',G156_LOCAL_DISPOSABLE:'false',G156_BOT_ENABLED:'false',G156_BOT_AUTHORIZED:'false',G154_STAGING:'false',G15_PILOT_DISPOSABLE:'false',G153_DISPOSABLE:'false'});
 app=await createApp();await app.listen(0,'127.0.0.1');const base=await app.getUrl()+'/api/v1/',worker=app.get(WorkerService);
 async function req(user,method,path,body,extra={}){
  const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+user.token,'x-workspace-id':user.wid,...(body?{'content-type':'application/json'}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,data:await r.json()};
 }
 const jobs=async()=>{const j=await req(a,'GET','tutor-worker/jobs');assert.equal(j.status,200);return j.data.items;};
 const settings=()=>({...botDefaults(),enabled:true,groups:[],senders:[],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000});
 async function config(body){const old=await req(a,'GET','tutor-bot/config');assert.equal((await req(a,'PUT','tutor-bot/config',body,{'if-match':'"'+old.data.version+'"'})).status,200);}
 async function enable(enabled){const old=await req(a,'GET','tutor-worker/control');assert.equal((await req(a,'PUT','tutor-worker/control',{enabled},{'if-match':'"'+old.data.version+'"'})).status,200);}
 const path='integrations/zalo/personal';
 const ctl=body=>req(a,'POST',path,body);
 const state=async()=>{const r=await req(a,'GET',path);assert.equal(r.status,200);return r.data;};
 async function waitFor(key,value){
  for(let i=0;i<60;i++){
   const r=await state();if(r[key]===value)return r;
   assert.equal(r.errors,0);await new Promise(r=>setTimeout(r,50));
  }
  assert.fail('Timeout waiting for '+key+'='+value);
 }
 assert.equal((await req(a,'GET',path)).status,404);
 await config(settings());await enable(true);await worker.tick(a);
 process.env.G154_STAGING='true';assert.throws(()=>worker.attachPersonal(a,bridge));process.env.G154_STAGING='false';
 worker.attachPersonal(a,bridge);
 assert.equal((await req(b,'GET',path)).status,404);
 assert.equal((await req(b,'POST',path,{action:'connect'})).status,404);
 assert.equal((await req(a,'GET','integrations/zalo/pilot')).data.personalQrSupported,true);
 for(const source of ['ZALO_PERSONAL_QR','PERSONAL_DEMO']){
  assert.equal((await req(a,'POST','tutor-worker/jobs',{source,authorized:true,eventId:'spoof',group:'fake',sender:'fake',message:'fake'})).status,400);
 }
 assert.equal((await ctl({action:'connect',cookie:'fake'})).status,400);
 assert.equal((await ctl({action:'connect'})).status,200);
 const {items,epoch}=await state(),groups=items.slice(0,2).map(i=>i.key);
 assert.equal(items.length,3);
 assert.equal((await ctl({action:'watch',groups:[],epoch})).status,400);
 assert.equal((await ctl({action:'watch',groups:['pq:'+'0'.repeat(64)],epoch})).status,409);
 assert.equal((await ctl({action:'watch',groups,epoch})).status,200);
 assert.equal((await ctl({action:'watch',groups,epoch})).status,409);
 assert.deepEqual((await state()).selected,groups);
 await ctl({action:'sample'});
 const result=await waitFor('matched',1);
 assert.equal(result.alerts[0].code,'BH157');assert.equal(result.alerts[0].pay,350000);
 assert.equal(result.alerts[0].group,groups[0]);
 await ctl({action:'sample'});await waitFor('duplicates',1);
 await ctl({action:'low'});await waitFor('received',2);
 const where={workspaceId:a.wid},all=await admin.workerJob.findMany({where});
 assert.ok(all.length>=2);
 for(const row of all){
  assert.equal(row.message,null);assert.equal(row.pushState,'NONE');assert.equal(row.status,'DONE');
  assert.equal(row.sourceKind,'PERSONAL_DEMO');assert.match(row.sourceGroup,/^pq:/);assert.match(row.sourceSender,/^pu:/);
 }
 assert.equal((await jobs()).length,all.length);
 assert.equal((await req(a,'GET','tutor-worker/inbox')).data.items.length,1);
 assert.equal((await req(a,'GET','tutor-bot/history')).data.items.length,2);
 assert.equal((await req(b,'GET','tutor-bot/history')).data.items.length,0);
 await enable(false);assert.equal((await state()).enabled,false);await ctl({action:'sample'});await waitFor('skipped',1);
 await enable(true);await worker.tick(a);
 await admin.$executeRawUnsafe('UPDATE ops_worker_gate.state SET paused=true,version=version+1 WHERE singleton');
 assert.equal((await state()).enabled,false);await ctl({action:'low'});await waitFor('skipped',2);
 assert.equal((await jobs()).length,all.length);
 await ctl({action:'pause'});assert.equal((await state()).phase,'PAUSED');
 assert.equal((await ctl({action:'sample'})).status,409);
 await ctl({action:'disconnect'});assert.equal((await state()).phase,'IDLE');
 assert.deepEqual((await state()).items,[]);
});
