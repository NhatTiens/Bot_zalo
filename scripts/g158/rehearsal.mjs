// Disposable Demo-only test. Never bind a user's live profile or request a QR.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {apiRequire,ownerEmail,withDb} from './database.mjs';
import {serve} from './server.mjs';
import {check} from './storage.mjs';
export async function rehearsal(make,root){
 const password=randomBytes(22).toString('hex'),path='integrations/zalo/personal';
 const busyDate=n=>new Date(Date.now()+7*3600000+n*86400000).toISOString().slice(0,10);
 const from=busyDate(3);
 let group,oldToken,backup,first,owner;
 const main=make();
 await main.setup(password);
 check(main.current().mode==='DEMO','TEST_REQUIRES_DEMO');
 first=main.current().active;
 const version=v=>({'if-match':'"'+v+'"'});
 async function session(run,task,pass=password){
  await run.use(async context=>{
   await serve(context,{port:0,onReady:async({base,actor})=>{
    if(owner)assert.equal(owner,actor.wid);else owner=actor.wid;
    let token;
    async function request(method,route,body,headers={},expected){
     const r=await fetch(base+'/api/v1/'+route,{method,headers:{origin:base,...(body?{'content-type':'application/json'}:{}),
      ...(token?{authorization:'Bearer '+token,'x-workspace-id':actor.wid}:{}),...headers},body:body?JSON.stringify(body):undefined});
     if(expected){assert.equal(r.status,expected,method+' '+route);await r.arrayBuffer();return;}
     assert.ok(r.ok,method+' '+route+' '+r.status);return r.json();
    }
    const get=r=>request('GET',r),act=(action,data={})=>request('POST',path,{action,...data});
    await request('GET',path,undefined,{'x-workspace-id':actor.wid},401);
    token=(await request('POST','auth/login',{email:ownerEmail,password:pass,deviceLabel:'G15.8 test'})).accessToken;
    const state=await get(path);
    assert.ok(state.demo&&state.storage);assert.equal(state.phase,'IDLE');
    await task({get,request,act,token,state,db:context.db});
   }});
  });
 }
 await session(main,async({get,request,act,token})=>{
  oldToken=token;
  const cfg=await get('tutor-bot/config');
  await request('PUT','tutor-bot/config',{...cfg.settings,minSession:270000},version(cfg.version));
  await request('POST','students',{alias:'G158 student',guardianAlias:'G158 guardian',guardianContact:'synthetic contact'},{'idempotency-key':randomUUID()});
  await request('POST','calendar/busy',{from,until:busyDate(5),weekdays:[new Date(from+'T00:00:00Z').getUTCDay()||7],start:800,end:890,label:'G158 busy'},{'idempotency-key':randomUUID()});
  await act('connect');const g=await get(path);group=g.items[1].key;
  await act('watch',{groups:[group],epoch:g.epoch});await act('sample');
  for(let i=0;i<50&&(await get(path)).matched!==1;i++)await sleep(100);
  assert.equal((await get(path)).matched,1);
  await act('backup');
  const b=(await get(path)).storage;
  assert.ok(b.lastName.startsWith('manual-')&&!b.failed);
  backup=join(root,'backups',b.lastName);
  const ctl=await get('tutor-worker/control');
  await request('PUT','tutor-worker/control',{enabled:false},version(ctl.version));
 });
 console.log('G15.8 1/4 Created user, schedule, groups, filter, inbox and encrypted snapshot');
 async function verify({get,state,db,act}){
  const cfg=await get('tutor-bot/config');
  assert.equal(cfg.settings.minSession,270000);assert.deepEqual(cfg.settings.groups,[group]);
  assert.equal(state.storage.worker,false);
  assert.equal((await get('students')).items[0].alias,'G158 student');
  assert.equal((await get('tutor-bot/history')).items[0].details.code,'BH157');
  assert.equal((await get('tutor-worker/inbox')).items.length,1);
  await withDb(db,async c=>{
   assert.equal((await c.query('SELECT count(*)::int n FROM calendar_busy')).rows[0].n,1);
   const record=(await c.query('SELECT id,workspace_id,guardian_contact_ciphertext FROM students')).rows[0];
   const {decryptContact}=apiRequire('./dist/tutor/rules.js');
   assert.equal(decryptContact(record.guardian_contact_ciphertext,record.workspace_id+':'+record.id),'synthetic contact');
  });
  await act('connect');assert.deepEqual((await get(path)).selected,[group]);
  assert.equal((await get(path)).phase,'READY');
 }
 await session(make(),async q=>{
  await verify(q);
  const cfg=await q.get('tutor-bot/config');
  await q.request('PUT','tutor-bot/config',{...cfg.settings,minSession:333000},version(cfg.version));
 });
 console.log('G15.8 2/4 Restart kept credentials, calendar, selections, filter, history and stop state');
 const bytes=readFileSync(backup);bytes[bytes.length-1]^=1;
 const bad=join(root,'corrupt.zatbak');writeFileSync(bad,bytes,{flag:'wx'});
 await assert.rejects(main.restore(bad),/BACKUP_DAMAGED/);assert.equal(main.current().active,first);
 assert.equal(main.verify(backup).source,'tutor_dev');
 await main.restore(backup);assert.notEqual(main.current().active,first);
 await session(make(),async q=>{
  await verify(q);
  await q.request('GET',path,undefined,{authorization:'Bearer '+oldToken},401);
 });
 console.log('G15.8 3/4 Rejected damaged backup, restored into new volume, revoked old login');
 await main.rollback();assert.equal(main.current().active,first);
 const replacement=randomBytes(20).toString('hex');
 await main.reset(replacement);
 await session(make(),async q=>{
  assert.equal((await q.get('tutor-bot/config')).settings.minSession,333000);
  await q.request('POST','auth/login',{email:ownerEmail,password,deviceLabel:'old'}, {},401);
  // These are synthetic terminal rows, isolated in the test volume.
  await withDb(q.db,async c=>{
   await c.query("INSERT INTO bot_decisions(workspace_id,fingerprint,status,details) SELECT wid,lpad(to_hex(i),64,'0'),'REJECTED','{}'::jsonb FROM ops_g158.owner,generate_series(1,1000) i");
   await c.query("INSERT INTO worker_jobs(workspace_id,fingerprint,digest,source_kind,source_group,source_sender,status,available_at,expires_at) SELECT wid,lpad(to_hex(i),64,'0'),repeat('1',64),'PERSONAL_DEMO','sample','sample','DONE',now(),now()+interval '1 day' FROM ops_g158.owner,generate_series(1,1000) i");
  });
  const ctl=await q.get('tutor-worker/control');
  await q.request('PUT','tutor-worker/control',{enabled:true},version(ctl.version));
  await q.act('connect');const selected=await q.get(path);
  await q.act('watch',{groups:selected.selected,epoch:selected.epoch});await q.act('low');
  for(let i=0;i<50&&(await q.get(path)).received!==1;i++)await sleep(100);
  assert.equal((await q.get(path)).storage.decisions,1002);
  assert.equal((await q.get('integrations/zalo/pilot')).personalJobCount,1002);
  const h=await q.get('tutor-bot/history?limit=2');assert.equal(h.items[0].details.code,'BH158');
  const next=await q.get('tutor-bot/history?limit=2&cursor='+h.nextCursor);
  assert.ok(next.items.length===2&&!next.items.some(x=>h.items.some(y=>y.id===x.id)));
 },replacement);
 console.log('G15.8 4/4 Rollback and local password reset preserved newer data');
}
