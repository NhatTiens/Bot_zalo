// Dedicated owner-operated official Bot API pilot. Never print credentials, IDs or provider payloads.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {setTimeout as sleep} from 'node:timers/promises';
import {createWeb} from '../apps/customer-web/server.mjs';
const req=createRequire(new URL('../apps/api/package.json',import.meta.url));
const {adminClient}=req('./dist/database/prisma-client.js'),{createApp}=req('./dist/bootstrap.js'),{hashPassword}=req('./dist/auth/security.js'),{WorkerService}=req('./dist/worker/worker.service.js'),{botDefaults}=req('./dist/bot/rules.js');
const {verifyBot,preflightBotPolling,botErrorLabel,nextBotUpdate,readBotText,isPairingMessage,botPlatformConfig,BotProviderError}=req('./dist/integration/bot-platform.js');
const stop=new AbortController();process.once('SIGINT',()=>stop.abort());process.once('SIGTERM',()=>stop.abort());
let admin,app,web,workLoop,pollLoop,session;
const pause=(ms)=>sleep(ms,undefined,{signal:stop.signal}).catch(()=>{});
const configuration={APP_ENV:'development',HOST:'127.0.0.1',EXTERNAL_ACTIONS:'false',ZALO_WEBHOOK_ENABLED:'false',G15_GMF_AUTHORIZED:'false',PUSH_ENABLED:'false',G154_STAGING:'false',G15_PILOT_DISPOSABLE:'false',G153_DISPOSABLE:'false',G155_LOCAL_DISPOSABLE:'false',G156_LOCAL_DISPOSABLE:'true',ZALO_OA_DIRECT_ENABLED:'false',G155_OA_DIRECT_AUTHORIZED:'false',G156_BOT_ENABLED:'true',G156_BOT_AUTHORIZED:'true'};
try{
 for(const [key,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){
  const u=new URL(process.env[key]);assert.ok(['postgresql:','postgres:'].includes(u.protocol)&&u.pathname==='/tutor_test'&&u.username===role&&u.hostname==='127.0.0.1'&&u.password&&u.port);
 }
 for(const [k,v] of Object.entries(configuration))assert.equal(process.env[k],v);
 const token=process.env.G156_BOT_TOKEN,mode=process.env.G156_CHAT_TYPE;
 assert.ok(mode==='PRIVATE'||(mode==='GROUP'&&process.env.G156_GROUP_CONSENT==='true'));
 // This consumes only the dedicated bot's update stream; do not reuse a live bot.
 const info=await verifyBot(token,stop.signal);
 console.log('G15.6 BOT PROFILE VERIFIED (getMe OK)');
 console.log('Group capability: '+(info.canJoinGroups?'AVAILABLE (Beta; group owner approval required)':'NOT AVAILABLE'));
 if(mode==='GROUP'&&!info.canJoinGroups)throw new BotProviderError('GROUP_UNAVAILABLE');
 const preflight=await preflightBotPolling(token,process.env.G156_ALLOW_UNVERIFIED_WEBHOOK==='true',stop.signal);
 if(preflight.state==='UNCONFIRMED')console.log('G15.6 WEBHOOK PREFLIGHT UNCONFIRMED ('+preflight.diagnostic+'); dedicated test polling only; no webhook settings changed.');
 else console.log('G15.6 WEBHOOK PREFLIGHT OK');
 console.log('G15.6 WAITING FOR PAIRING (getUpdates)');
 const start=Date.now(),deadline=start+180000,code='G156-PAIR-'+randomBytes(12).toString('hex');
 console.log('Send this exact one-time pairing code to the dedicated Bot from your consenting test account:');
 console.log(code);
 if(mode==='GROUP')console.log('In your approved dedicated test group, mention the Bot then a space and the pairing code.');
 console.log('Pairing expires after 3 minutes. Other events are discarded without logging.');
 let paired;
 while(!stop.signal.aborted&&Date.now()<deadline){
  let v;try{v=await nextBotUpdate(token,AbortSignal.any([stop.signal,AbortSignal.timeout(Math.max(1,deadline-Date.now()))]));}catch(e){if(stop.signal.aborted||Date.now()>=deadline)break;throw e;}
  const m=readBotText(v,Date.now(),start);
  if(m&&isPairingMessage(m,code,mode)&&Date.now()<deadline){paired=m;break;}
  await pause(300);
 }
 if(!paired)throw new Error('PAIRING_EXPIRED');
 console.log('G15.6 PAIRING OK (one chat and one sender, identifiers hidden)');
 admin=adminClient(process.env.MIGRATION_DATABASE_URL);
 assert.equal(await admin.user.count(),0,'Fresh test database required');
 assert.equal(await admin.workspace.count(),0);
 const email='bot-test-'+randomUUID().slice(0,8)+'@example.invalid',password='Demo!'+randomBytes(12).toString('hex');
 const {u,w}=await admin.$transaction(async tx=>{
  const u=await tx.user.create({data:{emailNormalized:email,passwordHash:await hashPassword(password),status:'ACTIVE',verifiedAt:new Date()}});
  const w=await tx.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id,name:'Zalo Bot local pilot'}});
  await tx.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});
  return {u,w};
 });
 const actor={uid:u.id,wid:w.id};
 Object.assign(process.env,{G156_BOT_ID:info.botId,G156_CHAT_ID:paired.chatId,G156_SENDER_ID:paired.senderId,G156_OWNER_ID:u.id,G156_WORKSPACE_ID:w.id,G156_POLL_FROM:String(Date.now())});
 const cfg=botPlatformConfig(process.env);assert.ok(cfg);
 app=await createApp({shutdownHooks:false});await app.listen(0,'127.0.0.1');
 const port=Number(process.env.G156_WEB_PORT??3086);assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
 web=createWeb({apiPort:Number(new URL(await app.getUrl()).port)});
 await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+port;
 async function call(method,path,body,extra={}){
  const r=await fetch(base+'/api/v1/'+path,{method,headers:{...(method!=='GET'?{origin:base,'content-type':'application/json'}:{}),...(session?{authorization:'Bearer '+session.accessToken,'x-workspace-id':w.id}:{}),...extra},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});
  assert.ok(r.ok,'Bootstrap failed: '+r.status);return r.json();
 }
 session=await call('POST','auth/login',{email,password,deviceLabel:'G15.6 Bot pilot'});
 await call('PUT','tutor-bot/config',{...botDefaults(),enabled:true,groups:[cfg.group],senders:[cfg.sender],roles:['SV'],subjects:['Toan'],gender:'NAM',grades:[11],experienceYears:2,minSession:200000},{'if-match':'"1"'});
 await call('PUT','tutor-worker/control',{enabled:true},{'if-match':'"1"'});
 const worker=app.get(WorkerService);await worker.tick(actor);
 assert.equal((await call('GET','integrations/zalo/pilot')).botPlatformReady,true);
 await call('POST','auth/logout',{refreshToken:session.refreshToken});session=null;
 // Independent worker heartbeat: long polling cannot delay matching or heartbeat.
 workLoop=(async()=>{while(!stop.signal.aborted){try{await worker.tick(actor);}catch{console.error('LOCAL_WORKER_UNAVAILABLE');}await pause(1000);}})();
 pollLoop=(async()=>{let failures=0;while(!stop.signal.aborted){
  const state=await worker.pollBotPlatform(actor,stop.signal);
  failures=state==='RETRY'?Math.min(6,failures+1):0;
  if(['QUEUED','DUPLICATE','RETRY'].includes(state))console.log(JSON.stringify({event:'g156_bot_poll',state}));
  await pause(failures?Math.min(60000,2000*2**failures):state==='PAUSED'?2000:500);
 }})();
 console.log('G15.6 BOT PLATFORM LOCAL READY (profile verified; actual listing delivery pending)');
 console.log('Web: '+base);console.log('Temporary email: '+email);console.log('Temporary password: '+password);
 console.log('Send NEW synthetic listing now. PRIVATE: direct to Bot. GROUP: mention Bot on first line, listing on next line.');
 console.log('Polling is automatic. Refresh connection page. No reply, no push, no public webhook.');
 console.log('Ctrl+C ends pilot; temporary DB is removed. Do not share token, login, or pairing code.');
 if(!stop.signal.aborted)await new Promise(r=>stop.signal.addEventListener('abort',r,{once:true}));
}catch(e){
 if(!stop.signal.aborted){console.error('G15.6 START BLOCKED: '+(e instanceof BotProviderError?botErrorLabel(e):e?.message==='PAIRING_EXPIRED'?'PAIRING_EXPIRED':'LOCAL_SETUP_FAILED'));process.exitCode=1;}
}finally{
 stop.abort();await Promise.allSettled([workLoop,pollLoop]);
 if(web?.listening){web.closeAllConnections();await new Promise(r=>web.close(r));}
 if(app)await app.close();if(admin)await admin.$disconnect();delete process.env.G156_BOT_TOKEN;
}
