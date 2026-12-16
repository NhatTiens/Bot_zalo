import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {randomUUID} from 'node:crypto';
import {requireSubscription,subscriptionAllowed} from '../subscription/access';
import {IdentityService} from '../auth/identity.service';
import {PrismaService} from '../database/prisma.service';
import {globalWorkerAllowed,requireGlobalWorker} from '../database/worker-gate';
import {BotService} from '../bot/bot.service';
import {page,uuid,IdentityError} from '../auth/security';
import {assertVersion,ContractError} from '../foundation/contracts';
import {deviceInput,pushEnabled,pushKey,zaloConfig} from '../integration/rules';
import type {PushResult} from '../integration/rules';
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
 private async gate(tx:Tx,wid:string){const control=await this.ctl(tx,wid),{settings}=await this.bot.config(tx,wid);return {enabled:!!control?.enabled&&settings.enabled&&await globalWorkerAllowed(tx)&&await subscriptionAllowed(tx,wid,'TUTOR_WORKER'),settings};}
 get(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const r=await this.ctl(tx,a.wid),{settings}=await this.bot.config(tx,a.wid);return {enabled:r?.enabled??false,version:r?.version??1,heartbeatAt:r?.heartbeatAt??null,botEnabled:settings.enabled,globalPaused:!await globalWorkerAllowed(tx),capabilities};});}
 set(h:unknown,w:unknown,raw:unknown,v:string|undefined){const enabled=controlInput(raw);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.ctl(tx,a.wid);assertVersion(v,old?.version??1);if(enabled)await requireGlobalWorker(tx);if(enabled)await requireSubscription(tx,a.wid,'TUTOR_WORKER');const row=await tx.workerControl.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,enabled,version:2},update:{enabled,version:{increment:1}}});await this.audit(tx,a,enabled?'WORKER_ENABLED':'WORKER_STOPPED',row.id);return {enabled:row.enabled,version:row.version,capabilities};});}
 private async enqueueInScope(tx:Tx,a:Actor,b:ReturnType<typeof ingress>){const old=await tx.workerJob.findUnique({where:{workspaceId_fingerprint:{workspaceId:a.wid,fingerprint:b.fingerprint}}});if(old){checkDuplicate(old.digest,b.digest);return {id:old.id,status:old.status,duplicate:true,externalActions:false};}await requireSubscription(tx,a.wid,'TUTOR_WORKER');const gate=await this.gate(tx,a.wid);if(!gate.enabled)throw stopped();if(!gate.settings.groups.includes(b.group)||(gate.settings.senders.length&&!gate.settings.senders.includes(b.sender)))throw new ContractError(403,'SOURCE_NOT_ALLOWED','Source is not allowed');if(await tx.workerJob.count({where:{workspaceId:a.wid}})>=MAX_JOBS)throw new ContractError(422,'QUEUE_LIMIT','Queue history limit reached');const now=new Date(),row=await tx.workerJob.create({data:{workspaceId:a.wid,fingerprint:b.fingerprint,digest:b.digest,sourceKind:b.source,sourceGroup:b.group,sourceSender:b.sender,message:b.message,availableAt:now,expiresAt:new Date(now.getTime()+JOB_TTL_MS)}});await this.audit(tx,a,b.source==='ZALO_GMF'?'ZALO_EVENT_QUEUED':'MANUAL_EVENT_QUEUED',row.id);return {id:row.id,status:row.status,duplicate:false,externalActions:false};}
 enqueue(h:unknown,w:unknown,raw:unknown){const b=ingress(raw);return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.enqueueInScope(tx,a,b));}
 enqueueZalo(a:Actor,raw:unknown){const b=ingress(raw,'ZALO_GMF');return this.scope(a,(tx,a)=>this.enqueueInScope(tx,a,b));}
 integrationStatus(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const ctl=await this.ctl(tx,a.wid),cfg=zaloConfig(process.env);return {zaloReceiveConfigured:!!cfg&&cfg.actor.wid===a.wid&&cfg.actor.uid===a.uid,zaloSend:false,pushConfigured:pushEnabled(process.env),deviceRegistered:!!ctl?.pushDeviceId&&ctl.pushFamilyId===a.familyId,platform:ctl?.pushPlatform??null};});}
 pilotStatus(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
  const ctl=await this.ctl(tx,a.wid),{settings}=await this.bot.config(tx,a.wid),cfg=zaloConfig(process.env);
  const configured=!!cfg&&cfg.actor.wid===a.wid&&cfg.actor.uid===a.uid;
  // Job history is capped at MAX_JOBS by enqueue; never load raw messages, IDs or credentials.
  const jobs=await tx.workerJob.findMany({where:{workspaceId:a.wid},select:pilotJobSelect,take:MAX_JOBS});
  return pilotReport({botEnabled:settings.enabled,workerEnabled:!!ctl?.enabled,globalPaused:!await globalWorkerAllowed(tx),subscriptionAllowsWorker:await subscriptionAllowed(tx,a.wid,'TUTOR_WORKER'),heartbeatAt:ctl?.heartbeatAt??null,configuredGroups:settings.groups,configuredGmfGroups:configured?cfg!.groups:[],gmfConfigured:configured,jobs,maxJobs:MAX_JOBS});
 });}
 registerPush(h:unknown,w:unknown,raw:unknown){const b=deviceInput(raw),key=pushKey(process.env);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.ctl(tx,a.wid);if(old?.pushTokenHash===b.hash&&old.pushFamilyId===a.familyId&&old.pushPlatform===b.platform&&old.pushDeviceId){return {registered:true,platform:b.platform};}const deviceId=randomUUID(),data={pushDeviceId:deviceId,pushTokenCiphertext:encryptContact(b.token,`push:${a.wid}:${deviceId}`,key),pushTokenHash:b.hash,pushFamilyId:a.familyId,pushPlatform:b.platform};try{await tx.workerControl.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,...data},update:data});}catch(err){if((err as {code?:string}).code==='P2002')throw new ContractError(409,'DEVICE_CONFLICT','Device already registered');throw err;}await this.audit(tx,a,'PUSH_REGISTERED',deviceId);return {registered:true,platform:b.platform};});}
 revokePush(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const row=await this.ctl(tx,a.wid);if(row?.pushDeviceId){await tx.workerControl.update({where:{id:row.id},data:{pushDeviceId:null,pushTokenCiphertext:null,pushTokenHash:null,pushFamilyId:null,pushPlatform:null}});await this.audit(tx,a,'PUSH_REVOKED',row.pushDeviceId);}return {registered:false};});}
 private async activePushFamily(tx:Tx,a:Actor,familyId:string){return (await tx.session.count({where:{userId:a.uid,familyId,revokedAt:null,expiresAt:{gt:new Date()}}}))>0;}
 // At most one provider send attempt per job. Never repeat an ambiguous timeout/crash.
 async claimPush(a:Actor){return this.scope(a,async(tx,a)=>{const now=new Date();await tx.workerJob.updateMany({where:{workspaceId:a.wid,pushState:'SENDING',pushAt:{lte:new Date(+now-60_000)}},data:{pushState:'UNKNOWN'}});await tx.workerJob.updateMany({where:{workspaceId:a.wid,pushState:'PENDING',OR:[{pushAt:{lte:new Date(+now-300_000)}},{readAt:{not:null}}]},data:{pushState:'SKIPPED'}});if(!pushEnabled(process.env)||!(await this.gate(tx,a.wid)).enabled)return null;const ctl=await this.ctl(tx,a.wid);if(!ctl?.pushDeviceId||!ctl.pushTokenCiphertext||!ctl.pushFamilyId)return null;if(!await this.activePushFamily(tx,a,ctl.pushFamilyId)){await tx.workerControl.update({where:{id:ctl.id},data:{pushDeviceId:null,pushTokenCiphertext:null,pushTokenHash:null,pushFamilyId:null,pushPlatform:null}});return null;}await tx.workerJob.updateMany({where:{workspaceId:a.wid,pushState:'PENDING',pushTargetId:{not:ctl.pushDeviceId}},data:{pushState:'SKIPPED'}});const row=await tx.workerJob.findFirst({where:{workspaceId:a.wid,pushState:'PENDING',pushTargetId:ctl.pushDeviceId},orderBy:{pushAt:'asc'}});if(!row)return null;const token=decryptContact(ctl.pushTokenCiphertext,`push:${a.wid}:${ctl.pushDeviceId}`,pushKey(process.env));await tx.workerJob.update({where:{id:row.id},data:{pushState:'SENDING',pushAt:now}});return {id:row.id,target:ctl.pushDeviceId,token};});}
 async maySendPush(a:Actor){return this.scope(a,async(tx,a)=>(await this.gate(tx,a.wid)).enabled);}
 async finishPush(a:Actor,claim:{id:string;target:string},result:PushResult|'SKIPPED'){return this.scope(a,async(tx,a)=>{await tx.workerJob.updateMany({where:{workspaceId:a.wid,id:claim.id,pushTargetId:claim.target,pushState:'SENDING'},data:{pushState:result,pushAt:new Date()}});});}

 list(h:unknown,w:unknown,l:unknown,c:unknown,inbox=false){const p=page(l,c);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const rows=await tx.workerJob.findMany({where:{workspaceId:a.wid,...(inbox?{notificationCount:{gt:0}}:{}),...(p.cursor?{id:{gt:p.cursor}}:{})},select,orderBy:{id:'asc'},take:p.limit+1});const items=rows.slice(0,p.limit);return {items,nextCursor:rows.length>p.limit?items.at(-1)!.id:null,externalActions:false};});}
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
  if((row.sourceKind==='ZALO_GMF'&&(!z||z.actor.uid!==a.uid||z.actor.wid!==a.wid||!z.groups.includes(row.sourceGroup)))||!gate.settings.groups.includes(row.sourceGroup)||(gate.settings.senders.length&&!gate.settings.senders.includes(row.sourceSender))){await tx.workerJob.update({where:{id:row.id},data:{...terminal,status:'DEAD',reason:'SOURCE_REVOKED'}});return 'DEAD';}
  const result=await this.bot.recordInScope(tx,a,{message:row.message!,group:row.sourceGroup,sender:row.sourceSender});const count=notificationCount(result.items),ctl=await this.ctl(tx,a.wid);const push=count>0&&pushEnabled(process.env)&&ctl?.pushDeviceId&&ctl.pushFamilyId&&await this.activePushFamily(tx,a,ctl.pushFamilyId)?{pushState:'PENDING',pushTargetId:ctl.pushDeviceId,pushAt:now}:{};await tx.workerJob.update({where:{id:row.id},data:{...terminal,status:'DONE',reason:null,result:result.items,notificationCount:notificationCount(result.items),...push}});return 'DONE';
 });}
 async failure(a:Actor,claim:{id:string;leaseToken:string},permanent=false){return this.scope(a,async(tx,a)=>{const now=new Date(),row=await tx.workerJob.findFirst({where:{id:claim.id,workspaceId:a.wid}});if(!row||!ownsLease(row,claim.leaseToken,now))return 'STALE';const f=failedAttempt(row.attempts,now,row.expiresAt,permanent);await tx.workerJob.update({where:{id:row.id},data:{status:f.status,availableAt:f.availableAt,reason:f.reason,leaseToken:null,leaseUntil:null,...(f.status==='DEAD'?{message:null}:{})}});return f.status;});}
 async tick(a:Actor){const claim=await this.claim(a);if(!claim)return 'IDLE';try{return await this.process(a,claim);}catch(err){const permanent=(err instanceof ContractError||err instanceof IdentityError)&&[400,413,422].includes(err.status);return this.failure(a,claim,permanent);}}
}
