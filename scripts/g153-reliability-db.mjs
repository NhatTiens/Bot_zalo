// Real runtime/DB integration, for disposable tutor_test only. Never touches a live service.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {performance} from 'node:perf_hooks';
import {config,digest,createControlStore,createControl,verifyRole,verifyGateRole} from '../apps/admin-control/server.mjs';
import {exerciseTls,close} from './test-g154-tls.mjs';
const req=createRequire(new URL('../apps/api/package.json',import.meta.url));
const {Pool}=req('pg'),{adminClient}=req('./dist/database/prisma-client.js'),{createApp}=req('./dist/bootstrap.js'),{WorkerService}=req('./dist/worker/worker.service.js'),{mint,sha,hashPassword}=req('./dist/auth/security.js'),{botDefaults}=req('./dist/bot/rules.js');
const flags={G153_DISPOSABLE:'true',G154_STAGING:'true',APP_ENV:'test',EXTERNAL_ACTIONS:'false',ZALO_WEBHOOK_ENABLED:'false',G15_GMF_AUTHORIZED:'false',PUSH_ENABLED:'false',DOCS_ENABLED:'false'};
for(const [k,v] of Object.entries(flags))assert.equal(process.env[k],v,'Unsafe test environment');
const checked=(key,role)=>{const u=new URL(process.env[key]);assert.ok(['postgres:','postgresql:'].includes(u.protocol)&&u.username===role&&u.password&&u.hostname==='127.0.0.1'&&u.port&&u.pathname==='/tutor_test'&&!u.hash,'Isolated synthetic DB required');return u;};
const mig=checked('MIGRATION_DATABASE_URL','tutor_migrator'),appUrl=checked('DATABASE_URL','tutor_app');assert.equal(mig.port,appUrl.port);assert.equal(mig.search,'');
const admin=adminClient(mig.href),db=new Pool({connectionString:mig.href,max:1});let app,control;const pools={};const stores={};
const random=()=>randomBytes(32).toString('hex'),sql=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
let base,worker,apiPort;
async function start(){app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');base=await app.getUrl()+'/api/v1/';apiPort=Number(new URL(await app.getUrl()).port);worker=app.get(WorkerService);}
async function restart(){await app.close();app=null;await start();}
async function seed(label){const email='g153-'+label+'-'+randomUUID()+'@example.invalid',password='Synthetic!'+random();const u=await admin.user.create({data:{emailNormalized:email,passwordHash:await hashPassword(password),status:'ACTIVE',verifiedAt:new Date()}});const w=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id}});await admin.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});const token=mint('a',u.id);await admin.session.create({data:{userId:u.id,familyId:randomUUID(),refreshHash:sha(mint('r',u.id)),accessHash:sha(token),accessExpiresAt:new Date(Date.now()+900000),expiresAt:new Date(Date.now()+3600000)}});return {uid:u.id,wid:w.id,token,email,password};}
async function call(actor,method,path,body,headers={},wid=actor.wid){const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+actor.token,'x-workspace-id':wid,...(body!==undefined?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json()};}
const event=(n)=>({source:'MANUAL_IMPORT',eventId:'g153-'+n,group:'synthetic-g',sender:'synthetic-s',authorized:true,message:'BH'+(2000+n)+'. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 250k/b\nPhí: 0%'});
const queue=(a,n)=>call(a,'POST','tutor-worker/jobs',event(n)),status=a=>call(a,'GET','integrations/zalo/pilot');
try{
 const {rows:[check]}=await db.query("SELECT current_database() db,current_user role,(SELECT count(*)::int FROM users) users,(SELECT count(*)::int FROM workspaces) workspaces,(SELECT count(*)::int FROM users WHERE email_normalized='g7-recovery@example.invalid' AND id='10000000-0000-0000-0000-000000000001') fixture,(SELECT count(*)::int FROM workspaces WHERE id IN ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002')) fixture_workspaces,to_regnamespace('ops_g13') ops,(SELECT count(*)::int FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) migrations");
 assert.equal(check.db,'tutor_test');assert.equal(check.role,'tutor_migrator');assert.equal(check.ops,null);assert.equal(check.migrations,17);assert.ok(check.workspaces===check.fixture*2&&check.workspaces===check.fixture_workspaces&&check.users===check.fixture&&check.users<=1,'Fresh database or exact synthetic recovery fixture required');
 // Install existing audited operations functions; no new migration or direct gate write.
 for(const p of ['infrastructure/admin-g13/provision.sql','infrastructure/admin-g13b/provision.sql','infrastructure/admin-g13b2/provision.sql'])await db.query(sql(p));
 const tokens=Object.fromEntries(['SUPER','OPERATOR','SUPPORT'].map(r=>[r,random()])),env={G13B_ACCOUNTS_JSON:JSON.stringify(Object.entries(tokens).map(([r,t])=>({id:r.toLowerCase(),role:r,hash:digest(t)})))};
 for(const [r,role] of Object.entries({SUPER:'tutor_control_super',OPERATOR:'tutor_control_operator',SUPPORT:'tutor_ops_reader'})){
  const pw=random();await db.query(`ALTER ROLE ${role} LOGIN PASSWORD '${pw}'`);const url=new URL(mig);url.username=role;url.password=pw;env['G13B_'+r+'_DB_URL']=url.href;
 }
 const cfg=config(env);for(const r of Object.keys(cfg.db)){const p=new Pool({connectionString:cfg.db[r],max:1,statement_timeout:3000});pools[r]=p;await verifyRole(p,r);await verifyGateRole(p,r);stores[r]=createControlStore(p);}
 control=createControl({cfg,stores});control.listen(0,'127.0.0.1');await once(control,'listening');const controlOrigin='http://127.0.0.1:'+control.address().port;
 async function adminPost(path,body,cookie){const r=await fetch(controlOrigin+'/api/'+path,{method:'POST',headers:{origin:controlOrigin,'content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const sc=await adminPost('login',{id:'super',token:tokens.SUPER}),oc=await adminPost('login',{id:'operator',token:tokens.OPERATOR});assert.equal(sc.status,200);assert.equal(oc.status,200);
 const gate=(paused,version,role='SUPER')=>adminPost('global-gate',{paused,version,requestId:randomUUID(),reason:'TEST',token:tokens[role],confirm:true},role==='SUPER'?sc.cookie:oc.cookie);
 await start();const a=await seed('a'),b=await seed('b');const settings={...botDefaults(),enabled:true,groups:['synthetic-g'],senders:['synthetic-s'],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000};
 for(const actor of [a,b]){assert.equal((await call(actor,'PUT','tutor-bot/config',settings,{'if-match':'"1"'})).status,200);assert.equal((await call(actor,'PUT','tutor-worker/control',{enabled:true},{'if-match':'"1"'})).status,200);assert.equal(await worker.tick(actor),'IDLE');assert.equal((await status(actor)).data.manualReady,true);}
 assert.equal((await queue(a,1)).status,201);assert.equal((await queue(b,1)).status,201);const claimed=await worker.claim(a);assert.ok(claimed);
 assert.equal((await gate(true,1,'OPERATOR')).status,403);
 // A conflicting transaction already using the shared gate must drain before pause is committed.
 const appRole=new URL(appUrl);appRole.search='';const held=new Pool({connectionString:appRole.href,max:1});const heldConn=await held.connect();
 try{await heldConn.query('BEGIN');assert.equal((await heldConn.query('SELECT ops_worker_gate.allowed() AS allowed')).rows[0].allowed,true);assert.equal((await gate(true,1)).status,409);}finally{await heldConn.query('ROLLBACK');heldConn.release();await held.end();}
 const paused=await gate(true,1);assert.equal(paused.status,200);assert.equal(paused.data.paused,true);
 for(const actor of [a,b]){const s=await status(actor);assert.equal(s.data.globalPaused,true);assert.ok(s.data.blockers.includes('GLOBAL_STOP'));assert.equal((await queue(actor,2)).status,409);assert.equal((await queue(actor,1)).data.duplicate,true);}
 assert.equal(await worker.process(a,claimed),'PAUSED');assert.equal(await worker.claim(b),null);await restart();
 assert.equal((await status(a)).data.globalPaused,true);assert.equal(await worker.tick(a),'IDLE');assert.equal((await status(b)).data.queue.pending,1);
 assert.equal((await gate(false,1)).status,409);const resumed=await gate(false,2);assert.equal(resumed.status,200);assert.equal(resumed.data.paused,false);
 for(const actor of [a,b]){assert.equal(await worker.tick(actor),'DONE');assert.equal(await worker.tick(actor),'IDLE');assert.equal((await status(actor)).data.queue.done,1);}
 assert.equal((await call(b,'GET','tutor-worker/jobs',undefined,{},a.wid)).status,404);assert.equal((await stores.SUPER.gateHistory()).length,2);
 console.log(JSON.stringify({event:'g153_global_stop_pass',workspaces:2,operatorDenied:true,activeTransactionConflict:true,pauseAfterClaim:true,pausePersistsAcrossApiRestart:true,oldVersionDenied:true,auditEvents:2}));
 // Inject a lease-expiry condition to model a process dying after claim, then recreate API/worker.
 const second=await queue(a,2);assert.equal(second.status,201);const abandoned=await worker.claim(a);assert.equal(abandoned.id,second.data.id);
 await admin.workerJob.update({where:{id:abandoned.id},data:{leaseUntil:new Date(Date.now()-1000)}});
 await restart();assert.equal(await worker.process(a,abandoned),'STALE');assert.equal(await worker.tick(a),'DONE');const finished=await admin.workerJob.findUnique({where:{id:abandoned.id}});assert.equal(finished.attempts,2);assert.equal(finished.notificationCount,1);assert.equal(finished.leaseToken,null);
 // Bounded smoke; distinct classes, same-event retry, cross-tenant isolation.
 const latency=[],begin=performance.now();
 for(let batch=0;batch<8;batch++){const result=await Promise.all(Array.from({length:6},async(_,i)=>{const t=performance.now(),r=await queue(a,100+batch*6+i);latency.push(performance.now()-t);return r;}));assert.ok(result.every(r=>r.status===201&&r.data.duplicate===false),'All 48 synthetic events accepted');}
 const retries=await Promise.all(Array.from({length:6},()=>queue(a,100)));assert.ok(retries.every(r=>r.status===201&&r.data.duplicate===true));const drain=performance.now();for(let i=0;i<48;i++)assert.equal(await worker.tick(a),'DONE');assert.equal(await worker.tick(a),'IDLE');
 const s=(await status(a)).data;assert.equal(s.queue.done,50);assert.equal(s.queue.pending,0);assert.equal(s.queue.dead,0);assert.equal(s.queue.running,0);assert.equal((await status(b)).data.queue.done,1);
 const data=await admin.workerJob.aggregate({where:{workspaceId:a.wid},_sum:{notificationCount:true},_count:true});assert.equal(data._count,50);assert.equal(data._sum.notificationCount,50);latency.sort((x,y)=>x-y);
 console.log(JSON.stringify({event:'g153_restart_load_pass',distinctEvents:48,retries:6,concurrency:6,enqueueP95Ms:Math.round(latency[Math.ceil(latency.length*.95)-1]),drainMs:Math.round(performance.now()-drain),totalMs:Math.round(performance.now()-begin),leaseRecovery:true,totalDone:50}));
 // Test TLS against the actual API with a real synthetic login and workspace authorization.
 const secure=await exerciseTls(apiPort,async request=>{
  const missing=await request('/api/v1/users/me');assert.equal(missing.status,401);
  const login=await request('/api/v1/auth/login','POST',{email:a.email,password:a.password,deviceLabel:'G154 TLS rehearsal'});assert.ok([200,201].includes(login.status));const session=JSON.parse(login.body);assert.ok(session.accessToken);
  const h={authorization:'Bearer '+session.accessToken,'x-workspace-id':a.wid};const own=await request('/api/v1/integrations/zalo/pilot','GET',undefined,h);assert.equal(own.status,200);const report=JSON.parse(own.body);assert.equal(report.queue.done,50);assert.equal(report.gmfReady,false);assert.equal(report.externalZaloSend,false);
  assert.equal((await request('/api/v1/integrations/zalo/pilot','GET',undefined,{...h,'x-workspace-id':b.wid})).status,404);
  const logout=await request('/api/v1/auth/logout','POST',{refreshToken:session.refreshToken},h);assert.ok([200,201].includes(logout.status));assert.equal((await request('/api/v1/users/me','GET',undefined,h)).status,401);
 });
 console.log(JSON.stringify({event:'g154_actual_api_pass',...secure,realApiLogin:true,sessionRevocation:true,tenantIsolation:true}));
}finally{await close(control);if(app)await app.close();for(const p of Object.values(pools))await p.end();await db.end();await admin.$disconnect();}
