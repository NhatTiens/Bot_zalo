import {screening,report} from './intel.service';
import {extraSignals,type Detail} from './safety';
import {board,changePlanner,plannerState,holdLocations} from './planning.service';
import {routePoints,roadService} from './road';
import {profileZone} from './planning';
import {network,adjacent,location,allowedTrip} from './optimizer';
import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {requireSubscription} from '../subscription/access';
import {IdentityService} from '../auth/identity.service';
import {requireGlobalWorker} from '../database/worker-gate';
import {snapshot} from '../calendar/calendar.service';
import {addDays} from '../calendar/rules';
import {buildModel,readMemory,updateMemory,stats,features} from './learning';
import {fields,invalid,page,uuid} from '../auth/security';
import {assertVersion,ContractError,requestHash} from '../foundation/contracts';
import {matchMessage,type prepareListings} from './matching';
import {personalIdentity} from './insights';
import {botDefaults,configInput,simulationInput,tomorrow,draft,type Config} from './rules';
import {clash,emptyDirectory,readDirectory,changeDirectory,overview,indexDirectory,badges,type Origin} from './directory';
import {quickPlan,quickInput,settingsKey,type Stored} from './quick';
import {conflict,effectiveStatus} from '../application/rules';
import {parseMessage,looksLikeListing} from './rules';
type Tx=Prisma.TransactionClient;
type EventContext={
 settings:Config;version:number;
 parsed:ReturnType<typeof prepareListings>;
 book:ReturnType<typeof emptyDirectory>;
 onMatch:(id:string,details:Prisma.JsonValue)=>void;
};
type Actor={uid:string;wid:string};
@Injectable()
export class BotService {
 constructor(private readonly identity:IdentityService){}
 async config(tx:Tx,wid:string):Promise<{settings:Config;version:number}>{const r=await tx.botConfig.findUnique({where:{workspaceId:wid}});return {settings:r?configInput(r.settings):botDefaults(),version:r?.version??1};}
 private async audit(tx:Tx,a:Actor,action:string,id:string){await tx.auditLog.create({data:{workspaceId:a.wid,actorId:a.uid,action,resourceType:'TUTOR_BOT',resourceId:id,result:'OK'}});}
 getConfig(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>({...await this.config(tx,a.wid),externalActions:false}));}
 setConfig(h:unknown,w:unknown,raw:unknown,v:string|undefined){
  const input=configInput(raw);
  return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.saveInScope(tx,a,input,v));
 }
 async saveInScope(tx:Tx,a:Actor,input:Config,v:string|undefined){
   const old=await this.config(tx,a.wid);
   assertVersion(v,old.version);
   // Older clients may save the basic filter. Preserve advanced profiles until explicitly changed.
   const settings=old.settings.advanced&&!input.advanced?
     configInput({...input,advanced:old.settings.advanced}):input;
   if(settings.enabled)await requireGlobalWorker(tx);
   if(settings.enabled)await requireSubscription(tx,a.wid,'TUTOR_WORKER');
   const ids=settings.advanced?.places.map(p=>p.classId)??[];
   if(ids.length&&await tx.teachingClass.count({where:{workspaceId:a.wid,id:{in:ids}}})!==ids.length)throw invalid();
   const row=await tx.botConfig.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,settings,version:2},update:{settings,version:{increment:1}}});
   if(row.version!==old.version+1)throw new ContractError(409,'VERSION_CONFLICT','Refresh configuration');
   await this.audit(tx,a,'BOT_CONFIG_UPDATED',row.id);
   return {settings,version:row.version,externalActions:false};
 }
 stop(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.config(tx,a.wid);const settings:Config={...old.settings,enabled:false};const r=await tx.botConfig.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,settings,version:2},update:{settings,version:{increment:1}}});await this.audit(tx,a,'BOT_STOPPED',r.id);return {settings,version:r.version,externalActions:false};});}
 private readonly roads=roadService();
 async planner(h:unknown,w:unknown,raw?:unknown){
  this.checkDesk();
  const action=(raw as {action?:unknown})?.action;
  if(action==='route'){
   // Never keep the workspace locked during a network request.
   const points=await this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
    const state=await plannerState(tx,a.wid);
    return routePoints(state.data,raw,state.version);
   });
   return this.roads(points);
  }
  if(action==='sync'){
   return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
    const state=await plannerState(tx,a.wid);
    const z=profileZone(state.data,raw,state.version);
    const cfg=await this.config(tx,a.wid),p=cfg.settings.advanced;
    if(!p||cfg.version!==(raw as {configVersion:number}).configVersion)throw conflict('Check advanced profile');
    const old=p.zones.find(x=>x.name===z.name);
    if(old)Object.assign(old,z);else p.zones.push(z);
    await this.saveInScope(tx,a,configInput(cfg.settings),'"'+cfg.version+'"');
    return {updated:true};
   });
  }
  if(action==='demo'){
   if(process.env.G158_MODE!=='DEMO')throw invalid();
   const b=fields(raw,['action','version','confirm']);
   if(b.confirm!==true)throw invalid();
   return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
    const {settings:s}=await this.config(tx,a.wid);
    if(!s.enabled||!s.groups[0]||b.version!==(await plannerState(tx,a.wid)).version)throw conflict('Select demo group');
    await this.requireActive(tx,a);
    const results=[];
    for(const [code,day,pay] of [['PL201','T3,5',380],['PL202','T3,5',420],['PL203','T4,6',320]] as const){
     const message=code+'. Toán 11 online\nSV nam\n'+day+' 19h30-21h\nHP '+pay+'k/b\nPhí 0%';
     results.push(await this.recordInScope(tx,a,{message,group:s.groups[0],sender:s.senders[0]||'planner-demo'},true));
    }
    return {matched:results.flatMap(r=>r.items).filter(x=>x.status==='MATCHED').length};
   });
  }
  if(raw!==undefined&&action!=='optimize')
   return this.identity.withPersonalWorkspace(h,w,(tx,a)=>changePlanner(tx,a,raw));
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   if(action==='optimize')await this.requireActive(tx,a);
   return board(tx,a.wid,await this.config(tx,a.wid),await this.directory(tx,a.wid),raw);
  });
 }
 async screenInScope(tx:Tx,wid:string,ids:string[]){
  this.checkDesk();
  return screening(tx,wid,await this.directory(tx,wid),ids);
 }
 analytics(h:unknown,w:unknown,body:unknown){
  this.checkDesk();
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>report(tx,a.wid,await this.directory(tx,a.wid),body));
 }
 alertExamples(h:unknown,w:unknown,raw:unknown){
  this.checkDesk();
  if(process.env.G158_MODE!=='DEMO')throw invalid();
  const b=fields(raw,['action','version','confirm']);
  if(b.action!=='examples'||b.confirm!==true)throw invalid();
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   const {version,settings:s}=await this.config(tx,a.wid);
   if(version!==b.version||!s.enabled||!s.groups[0])throw conflict('Check Demo group and configuration');
   await this.requireActive(tx,a);
   let inserted=0;
   for(const [code,note] of [
    ['QZ2201','Không cần đặt cọc.'],
    ['QZ2202','Yêu cầu đặt cọc 100k.'],
    ['QZ2203','Chuyển khoản trước để giữ chỗ. Gửi mã OTP.'],
   ] as const){
    const message='Trung tâm: Gia Sư Mẫu\n'+code+'. Toán 11 online\nSV nam\nT3,5 19h30-21h\nHP 300k/b\nPhí 0%\nLiên hệ: '+note;
    const r=await this.recordInScope(tx,a,{message,group:s.groups[0],sender:s.senders[0]||'planner-demo'},true);
    inserted+=r.items.filter(x=>!x.duplicate).length;
   }
   return {inserted,externalActions:false};
  });
 }
 alerts(h:unknown,w:unknown){
  this.checkDesk();
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   const rows=await tx.botDecision.findMany({where:{workspaceId:a.wid},orderBy:[{createdAt:'desc'},{id:'desc'}],take:100,select:{id:true,details:true,status:true,createdAt:true}});
   const risk=await this.screenInScope(tx,a.wid,rows.map(r=>r.id));
   return {demo:process.env.G158_MODE==='DEMO',items:rows.map(r=>{
    const d=r.details as Detail;
    return {id:r.id,code:d.code,subject:d.subject,grade:d.analysis?.grade,status:r.status,at:r.createdAt,risk:risk(d,r.id)};
   }),externalActions:false};
  });
 }
 private checkDesk(){if(!this.localAI())throw new ContractError(404,'NOT_FOUND','Unavailable');}
 async directory(tx:Tx,wid:string){
   if(!this.localAI())return emptyDirectory();
   return readDirectory(await tx.botDirectory.findUnique({where:{workspaceId:wid}}));
 }
 sources(h:unknown,w:unknown,raw?:unknown){
  this.checkDesk();
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
    const book=await this.directory(tx,a.wid);
    if(raw!==undefined){
     const id=(raw as {decisionId?:unknown})?.decisionId;
     const row=id===undefined?null:await tx.botDecision.findFirst({where:{workspaceId:a.wid,id:uuid(id)},select:{details:true}});
     if(id!==undefined&&(!row||(row.details as {capture?:string})?.capture==='OCR_FILE'))throw invalid();
     const next=changeDirectory(book,raw,row?.details as Origin|undefined);
     const data={entries:next.entries,version:next.version};
     if(book.version===1)await tx.botDirectory.create({data:{workspaceId:a.wid,...data}});
     else if((await tx.botDirectory.updateMany({where:{workspaceId:a.wid,version:book.version},data})).count!==1)throw clash();
     await this.audit(tx,a,'BOT_DIRECTORY_CHANGED',a.wid);
     return {version:next.version};
    }
    const rows=await tx.$queryRaw<(Origin&{status:string;count:number})[]>`
     SELECT details->>'sourceGroup' AS "sourceGroup", details->>'sourceSender' AS "sourceSender",
      details->>'centerKey' AS "centerKey", status, count(*)::int AS count
     FROM (SELECT details,status FROM bot_decisions WHERE workspace_id=${a.wid}::uuid
       ORDER BY created_at DESC,id DESC LIMIT 5000) AS recent
     GROUP BY 1,2,3,4`;
    return overview(book,rows);
  });
 }
 checkedImage(h:unknown,w:unknown,raw:unknown){
   this.checkDesk();
   const {message,group,sender,confirm}=fields(raw,['message','group','sender','confirm']);
   if(confirm!==true)throw invalid();
   const b=simulationInput({message,group,sender});
   return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
    await this.requireActive(tx,a);
    const {settings:s}=await this.config(tx,a.wid);
    if(!s.enabled||!s.groups.includes(b.group)||(s.senders.length&&!s.senders.includes(b.sender))||!parseMessage(b.message,b.group).some(looksLikeListing))throw invalid();
    return this.recordInScope(tx,a,b,true,'OCR_FILE');
   });
 }
 private async requireActive(tx:Tx,a:Actor){
   await requireGlobalWorker(tx);await requireSubscription(tx,a.wid,'TUTOR_WORKER');
   const worker=await tx.workerControl.findUnique({where:{workspaceId:a.wid}});
   if(!worker?.enabled)throw conflict('Worker paused');
   return worker.version;
 }
 quick(h:unknown,w:unknown,raw:unknown){this.checkDesk();return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.quickInScope(tx,a,raw));}
 async quickInScope(tx:Tx,a:Actor,raw:unknown){
  this.checkDesk();
  const q=quickInput(raw),now=new Date(),from=tomorrow(now);
  const row=await tx.botDecision.findFirst({where:{id:q.id,workspaceId:a.wid,status:'MATCHED'}});
  if(!row)throw invalid();
  const d=row.details as Stored;
  const old=await tx.tutorApplication.findUnique({where:{workspaceId_fingerprint:{workspaceId:a.wid,fingerprint:requestHash({group:d.sourceGroup,code:d.code,subject:d.subject})}},include:{reservation:true}});
  if(old){
   if((old.source as {decisionId?:string}).decisionId!==q.id)throw conflict('Existing application');
   return {existing:true,status:effectiveStatus(old.status,old.reservation,now),id:old.id,until:old.reservation.expiresAt,externalActions:false};
  }
  const worker=await this.requireActive(tx,a);
  const cfg=await this.config(tx,a.wid),planning=await plannerState(tx,a.wid);
  const cal=await snapshot(tx,a.wid,addDays(from,-1),addDays(from,29),now,false);
  const plan=quickPlan(q,d,cfg,await this.directory(tx,a.wid),cal,now);
  if(planning.data.legs.length){
   const net=network(planning.data,cfg.settings,cal.gap),loc=location(d);
   const trip=net.trip(loc);
   if(!loc||!trip||!allowedTrip(d,net,plan.terms,trip,0)||!adjacent(net,cal,await holdLocations(tx,a.wid))(plan.slots,loc))throw conflict('Review travel time');
  }
  const risk=(await this.screenInScope(tx,a.wid,[q.id]))(d,q.id);
  const stamp=requestHash({stamp:plan.stamp,worker,planner:planning.version,risk});
  if(q.action==='preview')return {existing:false,stamp,risk,offer:plan.offer,hours:plan.hours,money:plan.money,fee:plan.terms.feePercent,draft:plan.draft,externalActions:false};
  if(q.stamp!==stamp||q.style==='ASK'||(risk.requiresReview&&!q.reviewedRisk))throw conflict('Preview is stale');
  if(await tx.tutorApplication.count({where:{workspaceId:a.wid}})>=1000)throw conflict('Application limit reached');
  const hold=await tx.calendarReservation.create({data:{workspaceId:a.wid,slots:plan.slots,expiresAt:new Date(now.getTime()+q.ttl*60000)}});
  const app=await tx.tutorApplication.create({data:{workspaceId:a.wid,fingerprint:plan.identity,source:{decisionId:q.id,code:plan.code,subject:plan.subject,group:plan.group,sender:plan.sender,sourceHash:row.fingerprint},terms:plan.terms,reservationId:hold.id}});
  await this.audit(tx,a,'APPLICATION_SUBMITTED_MANUALLY',app.id);
  return {existing:false,status:app.status,id:app.id,until:hold.expiresAt,externalActions:false};
 }
 private localAI(){
  return process.env.G158_PERSISTENT==='true'&&process.env.APP_ENV==='development'&&process.env.HOST==='127.0.0.1'&&['DEMO','PERSONAL'].includes(process.env.G158_MODE??'');
 }
 private async memory(tx:Tx,wid:string){
  return readMemory(await tx.botLearning.findUnique({where:{workspaceId:wid}}));
 }
 async aiInScope(tx:Tx,wid:string){
  if(!this.localAI())return null;
  const m=await this.memory(tx,wid);
  if(!m.enabled)return null;
  const rows=m.votes.length?await tx.botDecision.findMany({where:{workspaceId:wid,id:{in:m.votes.map(v=>v.id)}},select:{id:true,details:true}}):[];
  return buildModel(m,rows);
 }
 async learnInScope(tx:Tx,a:Actor,raw:unknown,mobile=false){
  if(!this.localAI())throw new ContractError(404,'NOT_FOUND','Unavailable');
  const m=await this.memory(tx,a.wid),next=updateMemory(m,raw,mobile);
  const b=raw as {action:string;id?:string;choice?:string};
  if(b.action==='feedback'){
   const row=await tx.botDecision.findFirst({where:{workspaceId:a.wid,id:uuid(b.id)},select:{details:true}});
   if(!row||!features(row.details))throw invalid();
  }
  const data={votes:next.votes,version:next.version,enabled:next.enabled};
  await tx.botLearning.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,...data},update:data});
  await this.audit(tx,a,b.action==='feedback'?'BOT_AI_FEEDBACK':b.action==='clear'?'BOT_AI_CLEARED':'BOT_AI_TOGGLED',a.wid);
  return stats(next);
 }
 learning(h:unknown,w:unknown){
  if(!this.localAI())throw new ContractError(404,'NOT_FOUND','Unavailable');
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>stats(await this.memory(tx,a.wid)));
 }
 learn(h:unknown,w:unknown,raw:unknown){
  return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.learnInScope(tx,a,raw));
 }
 async calculate(tx:Tx,a:Actor,b:ReturnType<typeof simulationInput>,personal=false,event?:EventContext){
  const {settings,version}=event??await this.config(tx,a.wid);
  const now=new Date(),from=tomorrow(now);
  const cal=await snapshot(tx,a.wid,addDays(from,-1),addDays(from,29),now,true);
  const book=event?.book??await this.directory(tx,a.wid);
  return {version,bookVersion:book.version,configKey:settingsKey(settings),...matchMessage(settings,b,cal,from,now,personal,book,this.localAI(),event?.parsed)};
 }
 simulate(h:unknown,w:unknown,raw:unknown){
  const b=simulationInput(raw);
  return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{
   const calc=await this.calculate(tx,a,b),predict=await this.aiInScope(tx,a.wid);
   const screen=this.localAI()?await this.screenInScope(tx,a.wid,[]):null;
   return {mode:'SIMULATION',externalActions:false,configVersion:calc.version,totalPosts:calc.totalPosts,
    items:calc.results.map(({safety,...x})=>({...x,...(screen?{risk:screen({...x,code:x.listing.code,safety,sourceGroup:b.group,sourceSender:b.sender},'preview')}:{}),...(predict?{preference:predict(x)}:{}),listing:{...x.listing,area:x.analysis.area}}))};
  });
 }
 record(h:unknown,w:unknown,raw:unknown){const b=simulationInput(raw);return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.recordInScope(tx,a,b));}
 async recordInScope(tx:Tx,a:Actor,b:ReturnType<typeof simulationInput>,durablePersonal=false,capture?:'OCR_GROUP'|'OCR_FILE',event?:EventContext){
  const calc=await this.calculate(tx,a,b,durablePersonal,event);
  const candidates=calc.results.map(x=>{
   const blocked=x.sourcePolicy==='BLOCK';
   const identity=durablePersonal?personalIdentity(x.listing,x.subject):x.identity;
   // A rejected source must not suppress a later, permitted posting of the same class.
   const key=blocked?requestHash({blocked:true,group:b.group,identity}):identity;
   return {...x,key,legacyKey:blocked?key:x.identity};
  });
  const existing=await tx.botDecision.findMany({
   where:{workspaceId:a.wid,fingerprint:{in:candidates.flatMap(c=>[c.key,c.legacyKey])}},
   select:{fingerprint:true,id:true,status:true,details:true}
  });
  const known=new Map(existing.map(row=>[row.fingerprint,row]));
  const items=[];
  for(const x of candidates){
   // Preserve the original group-local key for decisions already written by G15.8.
   const old=known.get(x.key)??known.get(x.legacyKey);
   if(old){
    if(x.safety){
     const signals=extraSignals(old.details as Detail,x.safety);
     if(signals.length)await tx.botRiskNote.createMany({data:signals.map(signal=>({workspaceId:a.wid,decisionId:old.id,signal})),skipDuplicates:true});
    }
    items.push({id:old.id,duplicate:true,status:old.status});continue;}
   if(!durablePersonal&&await tx.botDecision.count({where:{workspaceId:a.wid}})>=1000)
    throw new ContractError(422,'BOT_HISTORY_LIMIT','History limit reached');
   const details={...(x.safety?{safety:x.safety}:{}),code:x.listing.code,subject:x.subject,decision:x.decision,analysis:x.analysis,...(x.advanced?{advanced:x.advanced}:{}),
    ...(this.localAI()?{centerKey:x.centerKey,configKey:calc.configKey,...(capture?{capture}:{})}:{}),
    sourceGroup:b.group,sourceSender:b.sender,configVersion:calc.version};
   const row=await tx.botDecision.create({data:{workspaceId:a.wid,fingerprint:x.key,status:x.decision.status,details}});
   known.set(x.key,row);
   if(row.status==='MATCHED')event?.onMatch(row.id,row.details);
   await this.audit(tx,a,'BOT_DECISION_RECORDED',row.id);
   items.push({id:row.id,duplicate:false,status:row.status});
  }
  return {items,externalActions:false,...(this.localAI()?{bookVersion:calc.bookVersion}:{})};
 }

 history(h:unknown,w:unknown,l:unknown,c:unknown){const p=page(l,c);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const rows=process.env.G158_PERSISTENT==='true'?
  await tx.botDecision.findMany({where:{workspaceId:a.wid},orderBy:[{createdAt:'desc'},{id:'desc'}],...(p.cursor?{cursor:{id:p.cursor},skip:1}:{}),take:p.limit+1}):
  await tx.botDecision.findMany({where:{workspaceId:a.wid,...(p.cursor?{id:{gt:p.cursor}}:{})},orderBy:{id:'asc'},take:p.limit+1});const predict=await this.aiInScope(tx,a.wid);
  const book=await this.directory(tx,a.wid),lookup=indexDirectory(book);
  const screen=this.localAI()?await screening(tx,a.wid,book,rows.map(r=>r.id)):null;
  const items=rows.slice(0,p.limit).map(row=>({...row,...(screen?{risk:screen(row.details,row.id)}:{}),...(this.localAI()?{sources:badges(lookup((row.details??{}) as Origin)),sourceVersion:book.version}:{}),...(predict?{preference:predict(row.details,row.id)}:{})}));
  return {items,nextCursor:rows.length>p.limit?items.at(-1)!.id:null};});}
 createDraft(h:unknown,w:unknown,raw:unknown){const b=fields(raw,['message','group','sender','subject','code','confirm']);if(b.confirm!==true||typeof b.subject!=='string'||typeof b.code!=='string')throw invalid();const source=simulationInput({message:b.message,group:b.group,sender:b.sender});return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const calc=await this.calculate(tx,a,source);const xs=calc.results.filter(x=>x.subject===b.subject&&x.listing.code===b.code);if(xs.length!==1)throw invalid();const x=xs[0]!,d=x.decision;if(d.status==='REJECTED'||!d.schedule||d.review.some(r=>r!=='PROPOSED_SCHEDULE'&&r!=='TRAVEL_REVIEW'))throw new ContractError(409,'BOT_REVIEW_REQUIRED','Resolve unclear terms before drafting');return {text:draft(x.listing,x.subject!,d.schedule),status:'DRAFT_ONLY',externalActions:false,delivered:false,checkedFrom:d.checkedFrom,checkedUntilExclusive:d.checkedUntilExclusive};});}
}
