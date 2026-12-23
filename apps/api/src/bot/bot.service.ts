import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {requireSubscription} from '../subscription/access';
import {IdentityService} from '../auth/identity.service';
import {requireGlobalWorker} from '../database/worker-gate';
import {snapshot} from '../calendar/calendar.service';
import {addDays} from '../calendar/rules';
import {fields,invalid,page} from '../auth/security';
import {assertVersion,ContractError,requestHash} from '../foundation/contracts';
import {botDefaults,configInput,simulationInput,parseMessage,evaluate,tomorrow,draft,type Config} from './rules';
type Tx=Prisma.TransactionClient;
type Actor={uid:string;wid:string};
@Injectable()
export class BotService {
 constructor(private readonly identity:IdentityService){}
 async config(tx:Tx,wid:string){const r=await tx.botConfig.findUnique({where:{workspaceId:wid}});return {settings:r?configInput(r.settings):botDefaults(),version:r?.version??1};}
 private async audit(tx:Tx,a:Actor,action:string,id:string){await tx.auditLog.create({data:{workspaceId:a.wid,actorId:a.uid,action,resourceType:'TUTOR_BOT',resourceId:id,result:'OK'}});}
 getConfig(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>({...await this.config(tx,a.wid),externalActions:false}));}
 setConfig(h:unknown,w:unknown,raw:unknown,v:string|undefined){const settings=configInput(raw);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.config(tx,a.wid);assertVersion(v,old.version);if(settings.enabled)await requireGlobalWorker(tx);if(settings.enabled)await requireSubscription(tx,a.wid,'TUTOR_WORKER');const r=await tx.botConfig.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,settings,version:2},update:{settings,version:{increment:1}}});await this.audit(tx,a,'BOT_CONFIG_UPDATED',r.id);return {settings,version:r.version,externalActions:false};});}
 stop(h:unknown,w:unknown){return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const old=await this.config(tx,a.wid);const settings:Config={...old.settings,enabled:false};const r=await tx.botConfig.upsert({where:{workspaceId:a.wid},create:{workspaceId:a.wid,settings,version:2},update:{settings,version:{increment:1}}});await this.audit(tx,a,'BOT_STOPPED',r.id);return {settings,version:r.version,externalActions:false};});}
 async calculate(tx:Tx,a:Actor,b:ReturnType<typeof simulationInput>){const {settings,version}=await this.config(tx,a.wid);const now=new Date(),from=tomorrow(now);const cal=await snapshot(tx,a.wid,addDays(from,-1),addDays(from,29),now,true);const listings=parseMessage(b.message,b.group);return {version,results:listings.flatMap(c=>{return (c.subjects.length?c.subjects:[null]).map(subject=>({listing:c,subject,decision:evaluate(subject?{...c,subjects:[subject]}:c,settings,b,cal,from,now),identity:requestHash({group:b.group,code:c.code??c.fingerprint,subject})}));}).sort((x,y)=>y.decision.priority-x.decision.priority)};}
 simulate(h:unknown,w:unknown,raw:unknown){const b=simulationInput(raw);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const calc=await this.calculate(tx,a,b);return {mode:'SIMULATION',externalActions:false,configVersion:calc.version,items:calc.results};});}
 record(h:unknown,w:unknown,raw:unknown){const b=simulationInput(raw);return this.identity.withPersonalWorkspace(h,w,(tx,a)=>this.recordInScope(tx,a,b));}
 async recordInScope(tx:Tx,a:Actor,b:ReturnType<typeof simulationInput>,durablePersonal=false){const calc=await this.calculate(tx,a,b);const results:Array<{id:string;duplicate:boolean;status:string}>=[];for(const x of calc.results){const old=await tx.botDecision.findUnique({where:{workspaceId_fingerprint:{workspaceId:a.wid,fingerprint:x.identity}}});if(old){results.push({id:old.id,duplicate:true,status:old.status});continue;}if(!durablePersonal&&await tx.botDecision.count({where:{workspaceId:a.wid}})>=1000)throw new ContractError(422,'BOT_HISTORY_LIMIT','History limit reached');const details={code:x.listing.code,subject:x.subject,sourceGroup:b.group,sourceSender:b.sender,decision:x.decision,configVersion:calc.version};const row=await tx.botDecision.create({data:{workspaceId:a.wid,fingerprint:x.identity,status:x.decision.status,details}});await this.audit(tx,a,'BOT_DECISION_RECORDED',row.id);results.push({id:row.id,duplicate:false,status:row.status});}return {items:results,externalActions:false};}

 history(h:unknown,w:unknown,l:unknown,c:unknown){const p=page(l,c);return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const rows=process.env.G158_PERSISTENT==='true'?
  await tx.botDecision.findMany({where:{workspaceId:a.wid},orderBy:[{createdAt:'desc'},{id:'desc'}],...(p.cursor?{cursor:{id:p.cursor},skip:1}:{}),take:p.limit+1}):
  await tx.botDecision.findMany({where:{workspaceId:a.wid,...(p.cursor?{id:{gt:p.cursor}}:{})},orderBy:{id:'asc'},take:p.limit+1});const items=rows.slice(0,p.limit);return {items,nextCursor:rows.length>p.limit?items.at(-1)!.id:null};});}
 createDraft(h:unknown,w:unknown,raw:unknown){const b=fields(raw,['message','group','sender','subject','code','confirm']);if(b.confirm!==true||typeof b.subject!=='string'||typeof b.code!=='string')throw invalid();const source=simulationInput({message:b.message,group:b.group,sender:b.sender});return this.identity.withPersonalWorkspace(h,w,async(tx,a)=>{const calc=await this.calculate(tx,a,source);const xs=calc.results.filter(x=>x.subject===b.subject&&x.listing.code===b.code);if(xs.length!==1)throw invalid();const x=xs[0]!,d=x.decision;if(d.status==='REJECTED'||!d.schedule||d.review.some(r=>r!=='PROPOSED_SCHEDULE'&&r!=='TRAVEL_REVIEW'))throw new ContractError(409,'BOT_REVIEW_REQUIRED','Resolve unclear terms before drafting');return {text:draft(x.listing,x.subject!,d.schedule),status:'DRAFT_ONLY',externalActions:false,delivered:false,checkedFrom:d.checkedFrom,checkedUntilExclusive:d.checkedUntilExclusive};});}
}
