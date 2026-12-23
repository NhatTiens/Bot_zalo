// Actual local API + real WorkerService loop + Web. Fresh synthetic DB, no real providers.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {setTimeout as sleep} from 'node:timers/promises';
import {createWeb} from '../apps/customer-web/server.mjs';
import {readStagingConfig} from '../apps/customer-web/staging-policy.mjs';
import {createStagingWeb} from '../apps/customer-web/staging.mjs';
const req=createRequire(new URL('../apps/api/package.json',import.meta.url));
const {adminClient}=req('./dist/database/prisma-client.js'),{createApp}=req('./dist/bootstrap.js'),{hashPassword}=req('./dist/auth/security.js'),{WorkerService}=req('./dist/worker/worker.service.js'),{botDefaults}=req('./dist/bot/rules.js');
for(const [key,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){const u=new URL(process.env[key]);assert.ok(['postgres:','postgresql:'].includes(u.protocol)&&u.pathname==='/tutor_test'&&u.username===role&&u.hostname==='127.0.0.1'&&u.password);}
for(const [key,value] of Object.entries({APP_ENV:'test',EXTERNAL_ACTIONS:'false',ZALO_WEBHOOK_ENABLED:'false',PUSH_ENABLED:'false',G15_PILOT_DISPOSABLE:'true'}))assert.equal(process.env[key],value,`${key} must identify an isolated synthetic pilot`);
assert.ok(process.argv.length===3&&['--smoke','--demo','--staging'].includes(process.argv[2]));const smoke=process.argv[2]==='--smoke',staging=process.argv[2]==='--staging';
if(staging)assert.equal(process.env.G154_STAGING,'true');
const admin=adminClient(process.env.MIGRATION_DATABASE_URL);let app,web,actor,session,loop;const stop=new AbortController();
const signal=()=>stop.abort();process.once('SIGINT',signal);process.once('SIGTERM',signal);
async function close(){stop.abort();await loop;if(web?.listening){web.closeAllConnections();await new Promise(r=>web.close(r));}if(app)await app.close();if(smoke&&actor){const where={workspaceId:actor.wid};await admin.$transaction([admin.workerJob.deleteMany({where}),admin.workerControl.deleteMany({where}),admin.botDecision.deleteMany({where}),admin.botConfig.deleteMany({where}),admin.auditLog.deleteMany({where}),admin.membership.deleteMany({where}),admin.workspace.deleteMany({where:{id:actor.wid}}),admin.session.deleteMany({where:{userId:actor.uid}}),admin.identityAudit.deleteMany({where:{userId:actor.uid}}),admin.user.deleteMany({where:{id:actor.uid}})]);}await admin.$disconnect();}
const message='BH123. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 250k/b\nPhí: 0%';
try{
 assert.equal(await admin.user.count(),0,'A fresh empty tutor_test database is required');assert.equal(await admin.workspace.count(),0);
 const email=`pilot-${randomUUID().slice(0,8)}@example.invalid`,password='Demo!'+randomBytes(12).toString('hex');
 const {u,w}=await admin.$transaction(async tx=>{const u=await tx.user.create({data:{emailNormalized:email,passwordHash:await hashPassword(password),status:'ACTIVE',verifiedAt:new Date()}});const w=await tx.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id,name:'Gia sư G15 thử nghiệm'}});await tx.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});return {u,w};});actor={uid:u.id,wid:w.id};
 app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');const apiPort=Number(new URL(await app.getUrl()).port);const secure=staging?readStagingConfig({...process.env,G154_API_PORT:String(apiPort)}):null;
 web=secure?createStagingWeb(secure):createWeb({apiPort});const port=secure?secure.port:smoke?0:Number(process.env.G15_WEB_PORT??3083);assert.ok(Number.isInteger(port)&&port>=0&&port<=65535);await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,'127.0.0.1',resolve);});const base=secure?secure.origin:`http://127.0.0.1:${web.address().port}`;
 // In staging, only internal bootstrap calls use plain loopback API. Customer access requires mTLS.
 const bootstrapBase=staging?await app.getUrl():base;
 async function call(method,path,body,extra={}){const r=await fetch(bootstrapBase+'/api/v1/'+path,{method,headers:{...(method!=='GET'?{origin:base,'content-type':'application/json'}:{}),...(session?{authorization:'Bearer '+session.accessToken,'x-workspace-id':w.id}:{}),...extra},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});assert.ok(r.ok,`${path}: HTTP ${r.status}`);return r.json();}
 const login=async()=>session=await call('POST','auth/login',{email,password,deviceLabel:'G15 pilot' });await login();
 await call('PUT','tutor-bot/config',{...botDefaults(),enabled:true,groups:['synthetic-g'],senders:['synthetic-s'],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000},{'if-match':'"1"'});
 await call('PUT','tutor-worker/control',{enabled:true},{'if-match':'"1"'});
 const worker=app.get(WorkerService);await worker.tick(actor);assert.equal((await call('GET','integrations/zalo/pilot')).manualReady,true);await call('POST','auth/logout',{refreshToken:session.refreshToken});session=null;
 loop=(async()=>{while(!stop.signal.aborted){try{await worker.tick(actor);}catch{console.error(JSON.stringify({event:'g15_demo_worker_unavailable'}));}await sleep(smoke?150:1000,undefined,{signal:stop.signal}).catch(()=>{});}})();
 if(smoke){await login();const input={source:'MANUAL_IMPORT',authorized:true,eventId:'g15-demo-001',group:'synthetic-g',sender:'synthetic-s',message};const one=await call('POST','tutor-worker/jobs',input);assert.equal(one.duplicate,false);assert.equal((await call('POST','tutor-worker/jobs',input)).duplicate,true);let ready;for(let i=0;i<40;i++){ready=await call('GET','integrations/zalo/pilot');if(ready.queue.done===1)break;await sleep(150);}assert.equal(ready.queue.done,1);assert.equal(ready.gmfReady,false);assert.equal(ready.providerConnectionVerified,false);assert.equal((await call('GET','tutor-worker/inbox')).items.length,1);await call('POST','auth/logout',{refreshToken:session.refreshToken});session=null;console.log('G15 actual Web proxy / API / automatic worker / PostgreSQL internal demo smoke PASS.');}
 else {console.log(staging?'G15.4 PRIVATE HTTPS STAGING (synthetic, mTLS required)':'G15 INTERNAL PILOT (synthetic, local only)');console.log('Web: '+base);console.log('Disposable email: '+email);console.log('Disposable password: '+password);console.log('Nhap tin: group synthetic-g, sender synthetic-s, eventId g15-demo-001. Sample: docs/G15/manual-demo.json');console.log('Ctrl+C to stop. No provider calls or outbound messages.');if(!stop.signal.aborted)await new Promise(r=>stop.signal.addEventListener('abort',r,{once:true}));}
}finally{process.removeListener('SIGINT',signal);process.removeListener('SIGTERM',signal);await close();}
