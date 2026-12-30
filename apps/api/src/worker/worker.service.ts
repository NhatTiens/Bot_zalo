import {indexDirectory,combined,type Origin} from '../bot/directory';
import {compareOffers,offerRank} from '../bot/matching';
import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {randomUUID,createHash} from 'node:crypto';
import {requireSubscription,subscriptionAllowed} from '../subscription/access';
import {IdentityService} from '../auth/identity.service';
import {PrismaService} from '../database/prisma.service';
import {globalWorkerAllowed,requireGlobalWorker} from '../database/worker-gate';
import {personalRuntime,personalCommand,inspectPersonal,type Input as PersonalInput,type PersonalBridge} from '../integration/personal';
import {BotService} from '../bot/bot.service';
import {page,uuid,IdentityError} from '../auth/security';
import {assertVersion,ContractError} from '../foundation/contracts';
import {deviceInput,pushEnabled,pushKey,zaloConfig} from '../integration/rules';
import type {PushResult} from '../integration/rules';
import {pollConversation} from '../integration/oa-poll';
import {oaDirectConfig,oaDirectSourceAllowed} from '../integration/oa-direct';
import {botPlatformConfig,botPlatformSourceAllowed,mapBotUpdate,nextBotUpdate,verifyBot,BotProviderError} from '../integration/bot-platform';
import type {BotPlatformConfig} from '../integration/bot-platform';
import {pilotReport,pilotJobSelect} from '../integration/pilot';
import {encryptContact,decryptContact} from '../tutor/rules';
import {ingress,controlInput,checkDuplicate,MAX_JOBS,MAX_ATTEMPTS,LEASE_MS,JOB_TTL_MS,ownsLease,failedAttempt,notificationCount,capabilities} from './rules';
type Tx=Prisma.TransactionClient;
type Actor={uid:string;wid:string};
const select={id:true,status:true,sourceKind:true,sourceGroup:true,sourceSender:true,attempts:true,availableAt:true,expiresAt:true,reason:true,result:true,notificationCount:true,pushState:true,readAt:true,createdAt:true} as const;
const missing=()=>new ContractError(404,'NOT_FOUND','Resource not found');
const stopped=()=>new ContractError(409,'WORKER_STOPPED','Enable worker and tutor bot first');
const terminal={message:null,leaseToken:null,leaseUntil:null};
@Injectable()
export class WorkerService {
 constructor(private readonly identity:IdentityService,private readonly db:PrismaService,private readonly bot:BotService){}
 private async audit(tx:Tx,a:Actor,action:string,id:string){await tx.auditLog.create({data:{workspaceId:a.wid,actorId:a.uid,action,resourceType:'WORKER',resourceId:id,result:'OK'}});}
 // Trusted process only, never a route. Owner/workspace are deployment allowlist entries.
 private scope<T>(actor:Actor,fn:(tx:Tx,a:Actor)=>Promise<T>){const a={uid:uuid(actor.uid),wid:uuid(actor.wid)};return this.db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT set_config('app.user_id', ${a.uid}, true)`;
  await tx.$queryRaw`SELECT id FROM users WHERE id=${a.uid}::uuid FOR UPDATE`;
  const u=await tx.user.findUnique({where:{id:a.uid},select:{status:true,verifiedAt:true}});if(u?.status!=='ACTIVE'||!u.verifiedAt)throw missing();
  await tx.$queryRaw`SELECT set_config('app.workspace_id', ${a.wid}, true)`;
  await tx.$queryRaw`SELECT id FROM workspaces WHERE id=${a.wid}::uuid FOR UPDATE`;
  const w=await tx.workspace.findUnique({where:{id:a.wid}}),m=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:a.wid,userId:a.uid}}});
  if(w?.kind!=='PERSONAL'||w.status!=='ACTIVE'||w.ownerUserId!==a.uid||m?.status!=='ACTIVE'||m.role!=='OWNER')throw missing();return fn(tx,a);
 },{maxWait:2000,timeout:5000});}
 private async ctl(tx:Tx,wid:string){return tx.workerControl.findUnique({where:{workspaceId:wid}});}
 private async gate(tx:Tx,wid:string){const control=await this.ctl(tx,wid),{settings,version}=await this.bot.config(tx,wid);return {control,version,enabled:!!control?.enabled&&settings.enabled&&await globalWorkerAllowed(tx)&&await subscriptionAllowed(tx,wid,'TUTOR_WORKER'),settings};}
 get(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const r=await this.ctl(tx,a.wid),{settings}=await this.bot.config(tx,a.wid);return {enabled:r?.enabled??false,version:r?.version??1,heartbeatAt:r?.heartbeatAt??null,botEnabled:settings.enabled,globalPaused:!await globalWorkerAllowed(tx),capabilities};});}
 set(h:unknown,w:unknown,raw:unknown,v:string|undefined){const enabled=controlInput(raw);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.ctl(tx,a.wid);assertVersion(v,old?.version??1);if(enabled)await requireGlobalWorker(tx);if(enabled)await requireSubscription(tx,a.wid,'TUTOR_WORKER');const row=await tx.workerControl.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,enabled,version:2},update:{enabled,version:{increment:1}}});await this.audit(tx,a,enabled?'WORKER_ENABLED':'WORKER_STOPPED',row.id);
 if(!enabled){const link=this.personalFor(a);if(link?.storage)link.disconnect()}
 return {enabled:row.enabled,version:row.version,capabilities};});}
 private async enqueueInScope(tx:Tx,a:Actor,b:ReturnType<typeof ingress>){const old=await tx.workerJob.findUnique({where:{workspaceId_fingerprint:{workspaceId:a.wid,fingerprint:b.fingerprint}}});if(old){checkDuplicate(old.digest,b.digest);return {id:old.id,status:old.status,duplicate:true,externalActions:false};}await requireSubscription(tx,a.wid,'TUTOR_WORKER');const gate=await this.gate(tx,a.wid);if(!gate.enabled)throw stopped();if(!gate.settings.groups.includes(b.group)||(gate.settings.senders.length&&!gate.settings.senders.includes(b.sender)))throw new ContractError(403,'SOURCE_NOT_ALLOWED','Source is not allowed');if(await tx.workerJob.count({where:{workspaceId:a.wid}})>=MAX_JOBS)throw new ContractError(422,'QUEUE_LIMIT','Queue history limit reached');const now=new Date(),row=await tx.workerJob.create({data:{workspaceId:a.wid,fingerprint:b.fingerprint,digest:b.digest,sourceKind:b.source,sourceGroup:b.group,sourceSender:b.sender,message:b.message,availableAt:now,expiresAt:new Date(now.getTime()+JOB_TTL_MS)}});await this.audit(tx,a,b.source==='ZALO_GMF'?'ZALO_EVENT_QUEUED':b.source==='ZALO_OA_DIRECT'?'ZALO_OA_DIRECT_QUEUED':b.source==='ZALO_BOT_PLATFORM'?'ZALO_BOT_PLATFORM_QUEUED':'MANUAL_EVENT_QUEUED',row.id);return {id:row.id,status:row.status,duplicate:false,externalActions:false};}
 enqueue(h:unknown,w:unknown,raw:unknown){const b=ingress(raw);return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.enqueueInScope(tx,a,b));}
 enqueueZalo(a:Actor,raw:unknown){const b=ingress(raw,'ZALO_GMF');return this.scope(a,(tx,a)=>this.enqueueInScope(tx,a,b));}
 // Only registered by the local launcher. There is no HTTP endpoint for injecting events.
 private personal?:{owner:Actor;bridge:PersonalBridge;demo:boolean};
 private personalFor(a:Actor){
  const binding=this.personal;
  return binding&&binding.owner.uid===a.uid&&binding.owner.wid===a.wid&&personalRuntime(binding.demo)?binding.bridge:null;
 }
 attachPersonal(owner:Actor,bridge:PersonalBridge){
  const demo=bridge.snapshot().demo;
  if(this.personal||!personalRuntime(demo))throw missing();
  const a={uid:uuid(owner.uid),wid:uuid(owner.wid)};
  this.personal={owner:a,bridge,demo};
  bridge.bind((input,active)=>this.personalEvent(a,input,active,demo));
 }
 // Internal only. Recheck the same owner, source and listener epoch at each dispatch.
 // Internal calls only. No HTTP route, personal credential or bearer crosses this boundary.
 mobileTask<T>(actor:Actor,guard:()=>void,task:(tx:Tx,a:Actor,bot:BotService)=>Promise<T>){
  if(!this.personalFor(actor)?.storage)throw missing();
  return this.scope(actor,async(tx,a)=>{
   guard();
   const result=await task(tx,a,this.bot);
   guard();
   return result;
  });
 }
 phoneState(actor:Actor){
  return this.mobileTask(actor,()=>{},async(tx,a)=>{
   const gate=await this.gate(tx,a.wid),ctl=gate.control;
   return {enabled:gate.enabled,bot:gate.settings.enabled,worker:!!ctl?.enabled,hb:ctl?.heartbeatAt?.getTime()??0,
    configVersion:gate.version,controlVersion:ctl?.version??0,groups:gate.settings.groups};
  });
 }
 async phoneAllowed(a:Actor,source:{epoch:number;group:string;sender:string;configVersion:number;controlVersion:number;bookVersion?:number}|null){
  const current=()=>{
   const bridge=this.personalFor(a);
   if(!bridge?.storage)return false;
   const snap=bridge.snapshot();
   return !source||(snap.phase==='WATCHING'&&source.epoch===snap.epoch&&snap.selected.includes(source.group));
  };
  if(!current())return false;
  const ok=await this.scope(a,async(tx,a)=>{
   const gate=await this.gate(tx,a.wid),ctl=gate.control;
   if(source?.bookVersion!==undefined&&source.bookVersion!==(await this.bot.directory(tx,a.wid)).version)return false;
   const age=Date.now()-(ctl?.heartbeatAt?.getTime()??0);
   return gate.enabled&&age>=-5000&&age<60000&&(!source||(gate.version===source.configVersion&&ctl?.version===source.controlVersion&&gate.settings.groups.includes(source.group)&&
    (!gate.settings.senders.length||gate.settings.senders.includes(source.sender))));
  });
  return ok&&current();
 }
 operations(h:unknown,w:unknown){
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   const link=this.personalFor(a);
   if(!link?.storage||!link.operations)throw missing();
   const g=await this.gate(tx,a.wid);
   return {enabled:g.enabled,worker:!!g.control?.enabled,bot:g.settings.enabled,
    heartbeat:g.control?.heartbeatAt??null,metrics:link.operations()};
  });
 }
 personalView(h:unknown,w:unknown){
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   const bridge=this.personalFor(a);if(!bridge)throw missing();
   const gate=await this.gate(tx,a.wid),state=bridge.snapshot(),ctl=gate.control;
   const heartbeat=ctl?.heartbeatAt?.getTime()??0;
   const enabled=gate.enabled&&Date.now()-heartbeat<60000&&state.selected.every(k=>gate.settings.groups.includes(k));
   if(!bridge.storage)return {...state,enabled};
   const where={workspaceId:a.wid};
   const pref=gate.settings.advanced;
   const ranked=pref?.enabled&&state.alerts?{alerts:[...state.alerts].sort((a,b)=>
    a.rank&&b.rank?compareOffers(a.rank,b.rank,pref.ranking):Number(!!b.rank)-Number(!!a.rank)),ranking:pref.ranking}:{};
   return {...state,...ranked,enabled,storage:{...bridge.storage(),groups:gate.settings.groups.length,
    worker:!!ctl?.enabled,bot:gate.settings.enabled,globalPaused:!await globalWorkerAllowed(tx),
    decisions:await tx.botDecision.count({where}),jobs:await tx.workerJob.count({where})}};
  });
 }
 async personalControl(h:unknown,w:unknown,raw:unknown){
  const {action,groups,epoch}=personalCommand(raw);
  const {bridge,preferred}=await this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   const link=this.personalFor(a);if(!link)throw missing();
   if(action==='watch'){
    if(!link.accepts(groups,epoch))throw stopped();
    const {settings,version}=await this.bot.config(tx,a.wid);
    if(!(await this.gate(tx,a.wid)).enabled)throw stopped();
    const changed=await tx.botConfig.updateMany({where:{workspaceId:a.wid,version},data:{settings:{...settings,groups},version:{increment:1}}});
    if(changed.count!==1)throw stopped();
    await this.audit(tx,a,'PERSONAL_GROUPS_SELECTED',a.wid);
   }
   // The database is authoritative after the first selection, including after a restore.
   let preferred:string[]|undefined;
   if(link.storage&&(action==='connect'||action==='resume')){
    const cfg=await this.bot.config(tx,a.wid);
    if(cfg.version>1||cfg.settings.groups.length)preferred=cfg.settings.groups;
   }
   return {bridge:link,preferred};
  });
  const state=bridge.snapshot();
  switch(action){
   case 'connect': if(state.ready)throw stopped();bridge.connect(false,preferred);break;
   case 'resume': if(state.ready||!state.remember||!state.hasSaved||state.demo)throw stopped();bridge.connect(true,preferred);break;
   case 'watch': if(!bridge.watch(groups,epoch))throw stopped();break;
   case 'backup': if(!bridge.backup)throw missing();await bridge.backup();break;
   case 'pause': bridge.pause();break;
   case 'disconnect': bridge.disconnect();break;
   case 'forget': bridge.forget();break;
   case 'sample':case 'low':case 'batch159':case 'batch1510':case 'batch1514':case 'fresh1511':case 'repeat1511':if(!state.demo||!bridge.simulate(action))throw stopped();break;
  }
  return {accepted:true};
 }
 private async personalEvent(a:Actor,input:PersonalInput,active:()=>boolean,demo:boolean){
  const skip={state:'SKIPPED' as const,matches:[]};
  if(!active()||!this.personalFor(a))return skip;
  const durable=!!this.personalFor(a)?.storage;
  const parseStart=performance.now();
  const prepared=inspectPersonal(input,demo,durable);
  this.personalFor(a)?.parsed?.(performance.now()-parseStart);
  if(!prepared)return skip;
  const {event:b,parsed}=prepared;
  return this.scope(a,async(tx,a)=>{
   const gate=await this.gate(tx,a.wid),ctl=gate.control;
   if(!active()||!gate.enabled||!gate.settings.groups.includes(b.group)||
    (gate.settings.senders.length&&!gate.settings.senders.includes(b.sender))||
    !ctl?.heartbeatAt||Date.now()-ctl.heartbeatAt.getTime()>60000)return skip;
   const existing=await tx.workerJob.findUnique({where:{workspaceId_fingerprint:{workspaceId:a.wid,fingerprint:b.fingerprint}},select:{digest:true}});
   if(existing){checkDuplicate(existing.digest,b.digest);return {state:'DUPLICATE' as const,matches:[]};}
   // G15.8 personal events are committed terminal-only. They do not occupy queue capacity.
   if(!durable&&await tx.workerJob.count({where:{workspaceId:a.wid}})>=MAX_JOBS)throw stopped();
   const book=await this.bot.directory(tx,a.wid);
   const rows:{id:string;details:Prisma.JsonValue}[]=[];
   const result=await this.bot.recordInScope(tx,a,{message:b.message,group:b.group,sender:b.sender},durable,
    input.ocr?'OCR_GROUP':undefined,{settings:gate.settings,version:gate.version,parsed,book,onMatch:(id,details)=>rows.push({id,details})});
   const now=new Date();
   const job=await tx.workerJob.create({select:{id:true},data:{workspaceId:a.wid,fingerprint:b.fingerprint,digest:b.digest,
    sourceKind:b.source,sourceGroup:b.group,sourceSender:b.sender,message:null,attempts:1,status:'DONE',
    availableAt:now,expiresAt:new Date(now.getTime()+JOB_TTL_MS),result:result.items,
    notificationCount:notificationCount(result.items),pushState:'NONE'}});
   await this.audit(tx,a,'PERSONAL_LISTING_CHECKED',job.id);
   // Reuse the inserted rows in decision order. They are consumed only after the transaction commits.
   const lookup=indexDirectory(book);
   const matches=rows.map(row=>{
    const d=row.details as {code:string|null;subject:string|null;analysis?:{score:number;grade:number|null;fee?:number|null;mode?:string};decision:{perSession?:number;schedule?:unknown};advanced?:Parameters<typeof offerRank>[0]};
    const preferred=combined(lookup(d as Origin))==='PREFER';
    return {schedule:d.decision.schedule,mode:d.analysis?.mode,fee:d.analysis?.fee,id:row.id,code:d.code,subject:d.subject,pay:d.decision.perSession??null,score:d.analysis?.score??null,grade:d.analysis?.grade??null,...(d.advanced?{net:d.advanced.income.net,rank:{...offerRank(d.advanced,d.analysis?.fee??null),...(preferred?{preferred:true}:{})}}:preferred?{rank:{preferred:true,net:null,netHourly:null,km:null,monthly:null,fee:d.analysis?.fee??null}}:{})};
   });
   if(!active()||!this.personalFor(a)||!await globalWorkerAllowed(tx))throw stopped();
   return {state:result.items.every(x=>x.duplicate)?'DUPLICATE' as const:'DONE' as const,matches,bookVersion:result.bookVersion,configVersion:gate.version,controlVersion:ctl.version};
  });
 }
 private oaPollBusy=false;
 private oaPollNext=0;
 async pollOaDirect(h:unknown,w:unknown){
  const cfg=oaDirectConfig(process.env);
  if(!cfg||cfg.mode!=='LOCAL_POLL')throw missing();
  const actor=await this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   if(!oaDirectSourceAllowed(cfg,a,cfg.group,cfg.senders[0]!))throw missing();
   await requireSubscription(tx,a.wid,'TUTOR_WORKER');
   const gate=await this.gate(tx,a.wid);if(!gate.enabled)throw stopped();
   const ctl=await this.ctl(tx,a.wid),hb=ctl?.heartbeatAt?.getTime();
   if(hb===undefined||hb>Date.now()+5000||Date.now()-hb>60000)throw stopped();
   if(!gate.settings.groups.includes(cfg.group)||(gate.settings.senders.length&&!gate.settings.senders.includes(cfg.senders[0]!)))throw new ContractError(403,'SOURCE_NOT_ALLOWED','Source is not allowed');
   return {uid:a.uid,wid:a.wid};
  });
  if(this.oaPollBusy||Date.now()<this.oaPollNext)throw new ContractError(429,'RATE_LIMITED','Try again later');
  this.oaPollBusy=true;this.oaPollNext=Date.now()+10000;
  try{
   const inputs=await pollConversation(cfg);
   let queued=0,duplicates=0;
   for(const input of inputs){
    const active=oaDirectConfig(process.env);
    if(!active||active.mode!=='LOCAL_POLL'||active.oaId!==cfg.oaId||active.token!==cfg.token||active.from!==cfg.from||!oaDirectSourceAllowed(active,actor,input.group,input.sender))throw stopped();
    const result=await this.enqueueOaDirect(actor,input);if(result.duplicate)duplicates++;else queued++;
   }
   return {profileVerified:true,queued,duplicates,externalActions:false};
  }finally{this.oaPollBusy=false;}
 }
 enqueueOaDirect(a:Actor,raw:unknown){const b=ingress(raw,'ZALO_OA_DIRECT');if(!oaDirectSourceAllowed(oaDirectConfig(process.env),a,b.group,b.sender))throw missing();return this.scope(a,(tx,a)=>this.enqueueInScope(tx,a,b));}
 private botPollBusy=false;
 private botVerifiedKey='';
 private botVerifiedAt=0;
 private botPollState='DISABLED';
 private botPollLastAt:string|null=null;
 private botPollDuplicates=0;
 private botPollIgnored=0;
 private botWasPaused=false;
 private botLastGate='';
 private botMinimumDate=0;
 private botPending:{input:NonNullable<ReturnType<typeof mapBotUpdate>>;key:string;gate:string;received:number}|null=null;
 private botKey(cfg:BotPlatformConfig){return createHash('sha256').update(JSON.stringify([cfg.token,cfg.botId,cfg.chatType,cfg.chatId,cfg.senderId,cfg.actor,cfg.from])).digest('hex');}
 private async botGate(tx:Tx,a:Actor,cfg:BotPlatformConfig){
  if(!botPlatformSourceAllowed(cfg,a,cfg.group,cfg.sender))return null;
  const control=await this.ctl(tx,a.wid),{settings,version}=await this.bot.config(tx,a.wid);
  if(!control?.enabled||!settings.enabled||!settings.groups.includes(cfg.group)||!settings.senders.includes(cfg.sender)||!await globalWorkerAllowed(tx)||!await subscriptionAllowed(tx,a.wid,'TUTOR_WORKER'))return null;
  const hb=control.heartbeatAt?.getTime();if(hb===undefined||hb>Date.now()+5000||Date.now()-hb>60000)return null;
  const global=await tx.$queryRaw<Array<{version:number}>>`SELECT version FROM ops_worker_gate.state WHERE singleton`;
  if(global.length!==1||await tx.workerJob.count({where:{workspaceId:a.wid}})>=MAX_JOBS)return null;
  return JSON.stringify([control.version,version,global[0]!.version]);
 }
 // Trusted local orchestrator only; no route accepts arbitrary platform data.
 // No DB transaction is held across a provider request. Recheck all gates before enqueue.
 async pollBotPlatform(a:Actor,signal?:AbortSignal,http:typeof fetch=fetch):Promise<'PAUSED'|'IDLE'|'QUEUED'|'DUPLICATE'|'IGNORED'|'RETRY'|'BUSY'>{
  if(this.botPollBusy)return 'BUSY';
  this.botPollBusy=true;
  try{
   const cfg=botPlatformConfig(process.env);
   if(!cfg||signal?.aborted||!botPlatformSourceAllowed(cfg,a,cfg.group,cfg.sender)){this.botPending=null;this.botWasPaused=true;this.botPollState='PAUSED';return 'PAUSED';}
   const key=this.botKey(cfg);
   const gate=await this.scope(a,(tx,actor)=>this.botGate(tx,actor,cfg));
   if(!gate){this.botPending=null;this.botWasPaused=true;this.botPollState='PAUSED';return 'PAUSED';}
   if(this.botWasPaused||(this.botLastGate&&this.botLastGate!==gate))this.botMinimumDate=Date.now();
   this.botWasPaused=false;this.botLastGate=gate;
   if(this.botPending&&(this.botPending.key!==key||this.botPending.gate!==gate||Date.now()-this.botPending.received>300000))this.botPending=null;
   if(this.botVerifiedKey!==key||Date.now()-this.botVerifiedAt>300000){
    const info=await verifyBot(cfg.token,signal,http);
    if(info.botId!==cfg.botId)throw new BotProviderError('BOT_ID_MISMATCH');
    if(cfg.chatType==='GROUP'&&!info.canJoinGroups)throw new BotProviderError('GROUP_UNAVAILABLE');
    this.botVerifiedKey=key;this.botVerifiedAt=Date.now();
   }
   if(signal?.aborted){this.botPending=null;this.botWasPaused=true;this.botPollState='PAUSED';return 'PAUSED';}
   if(!this.botPending){
    if(await this.scope(a,(tx,actor)=>this.botGate(tx,actor,cfg))!==gate){this.botWasPaused=true;this.botPollState='PAUSED';return 'PAUSED';}
    this.botPollState='POLLING';
    const raw=await nextBotUpdate(cfg.token,signal,http);this.botPollLastAt=new Date().toISOString();
    if(!raw){this.botPollState='CONNECTED';return 'IDLE';}
    const input=mapBotUpdate(raw,{...cfg,from:Math.max(cfg.from,this.botMinimumDate)});
    if(!input){this.botPollIgnored++;this.botPollState='CONNECTED';return 'IGNORED';}
    this.botPending={input,key,gate,received:Date.now()};
   }
   if(signal?.aborted){this.botPending=null;this.botWasPaused=true;this.botPollState='PAUSED';return 'PAUSED';}
   const pending=this.botPending!;
   const result=await this.scope(a,async(tx,actor)=>{
    const active=botPlatformConfig(process.env);
    if(signal?.aborted||!active||this.botKey(active)!==pending.key||await this.botGate(tx,actor,active)!==pending.gate)return null;
    return this.enqueueInScope(tx,actor,ingress(pending.input,'ZALO_BOT_PLATFORM'));
   });
   this.botPending=null;
   if(!result){this.botWasPaused=true;this.botPollState='PAUSED';return 'PAUSED';}
   this.botPollState='CONNECTED';
   if(result.duplicate){this.botPollDuplicates++;return 'DUPLICATE';}
   return 'QUEUED';
  }catch(e){
   // Provider errors are enumerated and sanitized; never expose URLs or raw payloads.
   if(e instanceof BotProviderError){this.botVerifiedKey='';this.botPollState=e.code;}
   else if(e instanceof ContractError&&['EVENT_CHANGED','INVALID_INPUT','SOURCE_NOT_ALLOWED','WORKER_STOPPED','QUEUE_LIMIT'].includes(e.code)){this.botPending=null;this.botPollState=e.code;}
   else this.botPollState='RETRY';
   return 'RETRY';
  }finally{this.botPollBusy=false;}
 }
 integrationStatus(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const ctl=await this.ctl(tx,a.wid),cfg=zaloConfig(process.env),direct=oaDirectConfig(process.env),platform=botPlatformConfig(process.env);return {botPlatformConfigured:!!platform&&platform.actor.wid===a.wid&&platform.actor.uid===a.uid,oaDirectConfigured:!!direct&&direct.actor.wid===a.wid&&direct.actor.uid===a.uid,zaloReceiveConfigured:!!cfg&&cfg.actor.wid===a.wid&&cfg.actor.uid===a.uid,zaloSend:false,pushConfigured:pushEnabled(process.env),deviceRegistered:!!ctl?.pushDeviceId&&ctl.pushFamilyId===a.familyId,platform:ctl?.pushPlatform??null};});}
 pilotStatus(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
  const ctl=await this.ctl(tx,a.wid),{settings}=await this.bot.config(tx,a.wid),cfg=zaloConfig(process.env);
  const configured=!!cfg&&cfg.actor.wid===a.wid&&cfg.actor.uid===a.uid;
  const direct=oaDirectConfig(process.env),directConfigured=!!direct&&direct.actor.wid===a.wid&&direct.actor.uid===a.uid;
  const platform=botPlatformConfig(process.env),platformConfigured=!!platform&&platform.actor.wid===a.wid&&platform.actor.uid===a.uid;
  const bridge=this.personalFor(a),personalKinds=['ZALO_PERSONAL_QR','PERSONAL_DEMO'];
  // Aggregate archived decisions without pulling the full history into the pilot response.
  const jobs=await tx.workerJob.findMany({where:{workspaceId:a.wid,...(bridge?.storage?{sourceKind:{notIn:personalKinds}}:{})},select:pilotJobSelect,take:MAX_JOBS});
  const report=pilotReport({botEnabled:settings.enabled,workerEnabled:!!ctl?.enabled,globalPaused:!await globalWorkerAllowed(tx),subscriptionAllowsWorker:await subscriptionAllowed(tx,a.wid,'TUTOR_WORKER'),heartbeatAt:ctl?.heartbeatAt??null,configuredGroups:settings.groups,configuredGmfGroups:configured?cfg!.groups:[],gmfConfigured:configured,oaDirectConfigured:directConfigured,oaDirectMode:directConfigured?direct!.mode:undefined,oaDirectGroup:directConfigured?direct!.group:undefined,oaDirectAllowedSenders:directConfigured?direct!.senders:[],configuredSenders:settings.senders,botPlatformConfigured:platformConfigured,botPlatformGroup:platformConfigured?platform!.group:undefined,botPlatformSender:platformConfigured?platform!.sender:undefined,botPlatformState:platformConfigured?this.botPollState:undefined,botPlatformVerified:platformConfigured&&this.botVerifiedKey===this.botKey(platform!)&&Date.now()-this.botVerifiedAt<=300000,botPlatformDuplicates:platformConfigured?this.botPollDuplicates:0,botPlatformIgnored:platformConfigured?this.botPollIgnored:0,botPlatformLastPollAt:platformConfigured?this.botPollLastAt:null,jobs,maxJobs:MAX_JOBS});
  if(!bridge)return report;
  const personalJobCount=bridge.storage?await tx.workerJob.count({where:{workspaceId:a.wid,sourceKind:{in:personalKinds}}}):jobs.filter(j=>personalKinds.includes(j.sourceKind)).length;
  if(bridge.storage){report.queue.done+=personalJobCount;report.queue.total+=personalJobCount;}
  return {...report,personalQrSupported:true,personalDemo:bridge.snapshot().demo,personalJobCount};
 });}
 registerPush(h:unknown,w:unknown,raw:unknown){const b=deviceInput(raw),key=pushKey(process.env);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.ctl(tx,a.wid);if(old?.pushTokenHash===b.hash&&old.pushFamilyId===a.familyId&&old.pushPlatform===b.platform&&old.pushDeviceId){return {registered:true,platform:b.platform};}const deviceId=randomUUID(),data={pushDeviceId:deviceId,pushTokenCiphertext:encryptContact(b.token,`push:${a.wid}:${deviceId}`,key),pushTokenHash:b.hash,pushFamilyId:a.familyId,pushPlatform:b.platform};try{await tx.workerControl.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,...data},update:data});}catch(err){if((err as {code?:string}).code==='P2002')throw new ContractError(409,'DEVICE_CONFLICT','Device already registered');throw err;}await this.audit(tx,a,'PUSH_REGISTERED',deviceId);return {registered:true,platform:b.platform};});}
 revokePush(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const row=await this.ctl(tx,a.wid);if(row?.pushDeviceId){await tx.workerControl.update({where:{id:row.id},data:{pushDeviceId:null,pushTokenCiphertext:null,pushTokenHash:null,pushFamilyId:null,pushPlatform:null}});await this.audit(tx,a,'PUSH_REVOKED',row.pushDeviceId);}return {registered:false};});}
 private async activePushFamily(tx:Tx,a:Actor,familyId:string){return (await tx.session.count({where:{userId:a.uid,familyId,revokedAt:null,expiresAt:{gt:new Date()}}}))>0;}
 // At most one provider send attempt per job. Never repeat an ambiguous timeout/crash.
 async claimPush(a:Actor){return this.scope(a,async(tx,a)=>{const now=new Date();await tx.workerJob.updateMany({where:{workspaceId:a.wid,pushState:'SENDING',pushAt:{lte:new Date(+now-60_000)}},data:{pushState:'UNKNOWN'}});await tx.workerJob.updateMany({where:{workspaceId:a.wid,pushState:'PENDING',OR:[{pushAt:{lte:new Date(+now-300_000)}},{readAt:{not:null}}]},data:{pushState:'SKIPPED'}});if(!pushEnabled(process.env)||!(await this.gate(tx,a.wid)).enabled)return null;const ctl=await this.ctl(tx,a.wid);if(!ctl?.pushDeviceId||!ctl.pushTokenCiphertext||!ctl.pushFamilyId)return null;if(!await this.activePushFamily(tx,a,ctl.pushFamilyId)){await tx.workerControl.update({where:{id:ctl.id},data:{pushDeviceId:null,pushTokenCiphertext:null,pushTokenHash:null,pushFamilyId:null,pushPlatform:null}});return null;}await tx.workerJob.updateMany({where:{workspaceId:a.wid,pushState:'PENDING',pushTargetId:{not:ctl.pushDeviceId}},data:{pushState:'SKIPPED'}});const row=await tx.workerJob.findFirst({where:{workspaceId:a.wid,pushState:'PENDING',pushTargetId:ctl.pushDeviceId},orderBy:{pushAt:'asc'}});if(!row)return null;const token=decryptContact(ctl.pushTokenCiphertext,`push:${a.wid}:${ctl.pushDeviceId}`,pushKey(process.env));await tx.workerJob.update({where:{id:row.id},data:{pushState:'SENDING',pushAt:now}});return {id:row.id,target:ctl.pushDeviceId,token};});}
 async maySendPush(a:Actor){return this.scope(a,async(tx,a)=>(await this.gate(tx,a.wid)).enabled);}
 async finishPush(a:Actor,claim:{id:string;target:string},result:PushResult|'SKIPPED'){return this.scope(a,async(tx,a)=>{await tx.workerJob.updateMany({where:{workspaceId:a.wid,id:claim.id,pushTargetId:claim.target,pushState:'SENDING'},data:{pushState:result,pushAt:new Date()}});});}

 list(h:unknown,w:unknown,l:unknown,c:unknown,inbox=false){const p=page(l,c);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const rows=this.personalFor(a)?.storage?
  await tx.workerJob.findMany({where:{workspaceId:a.wid,...(inbox?{notificationCount:{gt:0}}:{})},select,orderBy:[{createdAt:'desc'},{id:'desc'}],...(p.cursor?{cursor:{id:p.cursor},skip:1}:{}),take:p.limit+1}):
  await tx.workerJob.findMany({where:{workspaceId:a.wid,...(inbox?{notificationCount:{gt:0}}:{}),...(p.cursor?{id:{gt:p.cursor}}:{})},select,orderBy:{id:'asc'},take:p.limit+1});
  const items=rows.slice(0,p.limit);
  const nextCursor=rows.length>p.limit?items.at(-1)!.id:null;
  if(!inbox||!this.personalFor(a)?.storage)return {items,nextCursor,externalActions:false};
  // Join one page in the current RLS scope. No raw text and no N+1 queries.
  const ids=items.map(job=>Array.isArray(job.result)?job.result.flatMap(value=>{
   if(!value||typeof value!=='object'||Array.isArray(value)||value.duplicate!==false||
    (value.status!=='MATCHED'&&value.status!=='REVIEW')||typeof value.id!=='string')return [];
   return [value.id];
  }):[]);
  const decisions=await tx.botDecision.findMany({where:{workspaceId:a.wid,id:{in:ids.flat()}},select:{id:true,details:true}});
  const safety=process.env.G158_PERSISTENT==='true'&&decisions.length?await this.bot.screenInScope(tx,a.wid,decisions.map(x=>x.id)):null;
  const byId=new Map(decisions.map(row=>[row.id,process.env.G158_PERSISTENT==='true'&&row.details&&typeof row.details==='object'&&!Array.isArray(row.details)?{...row.details,quickId:row.id,...(safety?{risk:safety(row.details,row.id)}:{})}:row.details]));
  return {items:items.map((item,i)=>({...item,summaries:ids[i]!.map(id=>byId.get(id)).filter(Boolean)})),nextCursor,externalActions:false};
 });}
 read(h:unknown,w:unknown,raw:unknown){const id=uuid(raw);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const row=await tx.workerJob.findFirst({where:{id,workspaceId:a.wid,notificationCount:{gt:0}}});if(!row)throw missing();if(!row.readAt)await tx.workerJob.update({where:{id},data:{readAt:new Date()}});return {accepted:true};});}
 async claim(a:Actor){return this.scope(a,async(tx,a)=>{const now=new Date(),ctl=await this.ctl(tx,a.wid);if(!ctl)return null;
  await tx.workerControl.update({where:{id:ctl.id},data:{heartbeatAt:now}});
  await tx.workerJob.updateMany({where:{workspaceId:a.wid,status:{in:['PENDING','RUNNING']},expiresAt:{lte:now}},data:{...terminal,status:'DEAD',reason:'EXPIRED'}});
  await tx.workerJob.updateMany({where:{workspaceId:a.wid,status:'RUNNING',attempts:{gte:MAX_ATTEMPTS},leaseUntil:{lte:now}},data:{...terminal,status:'DEAD',reason:'ATTEMPTS_EXHAUSTED'}});
  if(!(await this.gate(tx,a.wid)).enabled)return null;
  const row=await tx.workerJob.findFirst({where:{workspaceId:a.wid,expiresAt:{gt:now},attempts:{lt:MAX_ATTEMPTS},OR:[{status:'PENDING',availableAt:{lte:now}},{status:'RUNNING',leaseUntil:{lte:now}}]},orderBy:[{availableAt:'asc'},{id:'asc'}]});if(!row)return null;
  const leaseToken=randomUUID();await tx.workerJob.update({where:{id:row.id},data:{status:'RUNNING',attempts:{increment:1},leaseToken,leaseUntil:new Date(now.getTime()+LEASE_MS),reason:null}});return {id:row.id,leaseToken};
 });}
 async process(a:Actor,claim:{id:string;leaseToken:string}){return this.scope(a,async(tx,a)=>{const now=new Date(),row=await tx.workerJob.findFirst({where:{id:claim.id,workspaceId:a.wid}});if(!row||!ownsLease(row,claim.leaseToken,now))return 'STALE';const gate=await this.gate(tx,a.wid);if(!gate.enabled){await tx.workerJob.update({where:{id:row.id},data:{status:'PENDING',attempts:{decrement:1},leaseToken:null,leaseUntil:null,availableAt:now}});return 'PAUSED';}
  const z=row.sourceKind==='ZALO_GMF'?zaloConfig(process.env):null;
  if((row.sourceKind==='ZALO_GMF'&&(!z||z.actor.uid!==a.uid||z.actor.wid!==a.wid||!z.groups.includes(row.sourceGroup)))||(row.sourceKind==='ZALO_OA_DIRECT'&&!oaDirectSourceAllowed(oaDirectConfig(process.env),a,row.sourceGroup,row.sourceSender))||(row.sourceKind==='ZALO_BOT_PLATFORM'&&(!botPlatformSourceAllowed(botPlatformConfig(process.env),a,row.sourceGroup,row.sourceSender)||!gate.settings.senders.includes(row.sourceSender)))||!gate.settings.groups.includes(row.sourceGroup)||(gate.settings.senders.length&&!gate.settings.senders.includes(row.sourceSender))){await tx.workerJob.update({where:{id:row.id},data:{...terminal,status:'DEAD',reason:'SOURCE_REVOKED'}});return 'DEAD';}
  const result=await this.bot.recordInScope(tx,a,{message:row.message!,group:row.sourceGroup,sender:row.sourceSender});const count=notificationCount(result.items),ctl=await this.ctl(tx,a.wid);const push=row.sourceKind!=='ZALO_OA_DIRECT'&&row.sourceKind!=='ZALO_BOT_PLATFORM'&&count>0&&pushEnabled(process.env)&&ctl?.pushDeviceId&&ctl.pushFamilyId&&await this.activePushFamily(tx,a,ctl.pushFamilyId)?{pushState:'PENDING',pushTargetId:ctl.pushDeviceId,pushAt:now}:{};await tx.workerJob.update({where:{id:row.id},data:{...terminal,status:'DONE',reason:null,result:result.items,notificationCount:notificationCount(result.items),...push}});return 'DONE';
 });}
 async failure(a:Actor,claim:{id:string;leaseToken:string},permanent=false){return this.scope(a,async(tx,a)=>{const now=new Date(),row=await tx.workerJob.findFirst({where:{id:claim.id,workspaceId:a.wid}});if(!row||!ownsLease(row,claim.leaseToken,now))return 'STALE';const f=failedAttempt(row.attempts,now,row.expiresAt,permanent);await tx.workerJob.update({where:{id:row.id},data:{status:f.status,availableAt:f.availableAt,reason:f.reason,leaseToken:null,leaseUntil:null,...(f.status==='DEAD'?{message:null}:{})}});return f.status;});}
 async tick(a:Actor){const claim=await this.claim(a);if(!claim)return 'IDLE';try{return await this.process(a,claim);}catch(err){const permanent=(err instanceof ContractError||err instanceof IdentityError)&&[400,413,422].includes(err.status);return this.failure(a,claim,permanent);}}
}
