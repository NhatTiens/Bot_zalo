import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {randomUUID} from 'node:crypto';
import {PrismaService} from '../database/prisma.service';
import {ContractError,assertVersion,assertIdempotencyKey} from '../foundation/contracts';
import {ACCESS_MS,FAMILY_MS,CHALLENGE_MS,IdentityError,denied,invalid,email,password,text,uuid,mint,parseToken,bearer,sha,hashPassword,verifyPassword,refreshDecision,staffRole,requireOwner,page,LocalLimiter,fields} from './security';
import {deliverDevMail,Mail} from './dev-mail';
type Tx=Prisma.TransactionClient;
const ack={accepted:true};
const missing=()=>new IdentityError(404,'NOT_FOUND','Resource not found');
const conflict=()=>new IdentityError(409,'CONFLICT','Request conflicts with current state');
const summary={id:true,kind:true,name:true,version:true} as const;
@Injectable()
export class IdentityService {
  private readonly limiter=new LocalLimiter();
  constructor(private readonly db:PrismaService){}
  limit(ip:string,action:string){this.limiter.hit(`ip:${ip}:${action}`,action==='protected'?120:15);}
  private byEmail(e:string,action:string){this.limiter.hit(`email:${sha(e)}:${action}`,5,Date.now(),5*60_000);}
  private tx<T>(f:(tx:Tx)=>Promise<T>){return this.db.$transaction(f,{maxWait:2000,timeout:5000});}
  private async scope(tx:Tx,uid:string){await tx.$queryRaw`SELECT set_config('app.user_id', ${uid}, true)`;}
  private async emailScope(tx:Tx,e:string){await tx.$queryRaw`SELECT set_config('app.email', ${e}, true)`;}
  private async workspaceScope(tx:Tx,wid:string){await tx.$queryRaw`SELECT set_config('app.workspace_id', ${wid}, true)`;}
  private async lock(tx:Tx,uid:string){await this.scope(tx,uid);await tx.$queryRaw`SELECT id FROM users WHERE id=${uid}::uuid FOR UPDATE`;return tx.user.findUnique({where:{id:uid}});}
  private async audit(tx:Tx,uid:string,action:string){await tx.identityAudit.create({data:{userId:uid,action}});}
  private async wsAudit(tx:Tx,uid:string,wid:string,action:string,id:string){await tx.auditLog.create({data:{workspaceId:wid,actorId:uid,action,resourceType:'MEMBERSHIP',resourceId:id,result:'OK'}});}
  private async issueChallenge(tx:Tx,uid:string,kind:'VERIFY'|'RESET'|'REAUTH'){
    const now=new Date(),token=mint(kind==='VERIFY'?'v':kind==='RESET'?'p':'q',uid),expiresAt=new Date(now.getTime()+CHALLENGE_MS[kind]);
    // Do not invalidate outstanding email proof on anonymous resend (avoids lockout). Consume all of same kind when redeemed.
    if(kind==='REAUTH')await tx.authChallenge.updateMany({where:{userId:uid,kind,consumedAt:null},data:{consumedAt:now}});
    await tx.authChallenge.create({data:{userId:uid,kind,tokenHash:sha(token),expiresAt}});return {token,expiresAt};
  }
  private async consume(tx:Tx,uid:string,hash:string,kind:'VERIFY'|'RESET'|'REAUTH'){
    const now=new Date(),c=await tx.authChallenge.findUnique({where:{tokenHash:hash}});
    if(!c||c.userId!==uid||c.kind!==kind||c.consumedAt||c.expiresAt<=now)throw denied();
    await tx.authChallenge.updateMany({where:{userId:uid,kind,consumedAt:null},data:{consumedAt:now}});
  }
  private async personal(tx:Tx,uid:string){const wid=randomUUID();await this.workspaceScope(tx,wid);await tx.workspace.create({data:{id:wid,kind:'PERSONAL',name:'Gia sư cá nhân',ownerUserId:uid}});await tx.membership.create({data:{workspaceId:wid,userId:uid,role:'OWNER'}});await this.wsAudit(tx,uid,wid,'PERSONAL_CREATED',wid);}
  async register(body:unknown){const b=fields(body,['email','password']),e=email(b.email);password(b.password);this.byEmail(e,'register');
    // Password is intentionally chosen again during email verification. Pending credentials cannot log in.
    let mail:Mail|null=null;
    try{mail=await this.tx(async tx=>{await this.emailScope(tx,e);let u=await tx.user.findUnique({where:{emailNormalized:e}});if(!u){const uid=randomUUID();await this.scope(tx,uid);u=await tx.user.create({data:{id:uid,emailNormalized:e,passwordHash:'PENDING_NO_PASSWORD'}});}else{u=await this.lock(tx,u.id);}
      if(!u||u.status!=='PENDING')return null;const proof=await this.issueChallenge(tx,u.id,'VERIFY');await this.audit(tx,u.id,'VERIFY_REQUESTED');return {to:e,kind:'VERIFY' as const,...proof};});}catch(err){if((err as {code?:string}).code!=='P2002')throw err;}
    if(mail)await deliverDevMail(mail);return ack;
  }
  async verify(body:unknown){const b=fields(body,['token','password']),p=parseToken(b.token,'v'),hash=await hashPassword(password(b.password));return this.tx(async tx=>{const u=await this.lock(tx,p.uid);if(u?.status!=='PENDING')throw denied();await this.consume(tx,u.id,p.hash,'VERIFY');await tx.user.update({where:{id:u.id},data:{status:'ACTIVE',verifiedAt:new Date(),passwordHash:hash}});await this.personal(tx,u.id);await this.audit(tx,u.id,'EMAIL_VERIFIED');return ack;});}
  private async createSession(tx:Tx,uid:string,familyId:string,expiresAt:Date,deviceLabel:string){const now=Date.now(),accessToken=mint('a',uid),refreshToken=mint('r',uid),accessExpiresAt=new Date(Math.min(now+ACCESS_MS,expiresAt.getTime()));await tx.session.create({data:{userId:uid,familyId,expiresAt,deviceLabel,accessHash:sha(accessToken),refreshHash:sha(refreshToken),accessExpiresAt}});return {accessToken,refreshToken,expiresIn:Math.floor((accessExpiresAt.getTime()-now)/1000)};}
  async login(body:unknown){const b=fields(body,['email','password'],['deviceLabel']),e=email(b.email),p=password(b.password),label=b.deviceLabel===undefined?'Unknown device':text(b.deviceLabel,1,80);if(/[\x00-\x1f\x7f]/.test(label))throw invalid();this.byEmail(e,'login');
    const snapshot=await this.tx(async tx=>{await this.emailScope(tx,e);return tx.user.findUnique({where:{emailNormalized:e}});});
    if(!await verifyPassword(p,snapshot?.passwordHash)||snapshot?.status!=='ACTIVE'||!snapshot.verifiedAt)throw denied();
    return this.tx(async tx=>{const u=await this.lock(tx,snapshot.id);if(u?.status!=='ACTIVE'||!u.verifiedAt||u.passwordHash!==snapshot.passwordHash)throw denied();const result=await this.createSession(tx,u.id,randomUUID(),new Date(Date.now()+FAMILY_MS),label);await this.audit(tx,u.id,'LOGIN');return result;});
  }
  async refresh(body:unknown){const b=fields(body,['refreshToken']),p=parseToken(b.refreshToken,'r');const result=await this.tx(async tx=>{const u=await this.lock(tx,p.uid);if(u?.status!=='ACTIVE'||!u.verifiedAt)return null;const s=await tx.session.findUnique({where:{refreshHash:p.hash}});if(!s||s.userId!==u.id)return null;const now=new Date(),decision=refreshDecision(s,now);if(decision==='REVOKE_FAMILY'){await tx.session.updateMany({where:{userId:u.id,familyId:s.familyId,revokedAt:null},data:{revokedAt:now}});await this.audit(tx,u.id,'REFRESH_REUSE');return null;}if(decision==='DENY')return null;await tx.session.update({where:{id:s.id},data:{revokedAt:now,rotatedAt:now}});return this.createSession(tx,u.id,s.familyId,s.expiresAt,s.deviceLabel);});if(!result)throw denied();return result;}
  async forgot(body:unknown){const b=fields(body,['email']),e=email(b.email);this.byEmail(e,'forgot');const mail=await this.tx(async tx=>{await this.emailScope(tx,e);const found=await tx.user.findUnique({where:{emailNormalized:e}});if(!found)return null;const u=await this.lock(tx,found.id);if(u?.status!=='ACTIVE'||!u.verifiedAt)return null;const proof=await this.issueChallenge(tx,u.id,'RESET');await this.audit(tx,u.id,'RESET_REQUESTED');return {to:e,kind:'RESET' as const,...proof};});if(mail)await deliverDevMail(mail);return ack;}
  async reset(body:unknown){const b=fields(body,['token','password']),p=parseToken(b.token,'p'),hash=await hashPassword(password(b.password));return this.tx(async tx=>{const u=await this.lock(tx,p.uid);if(u?.status!=='ACTIVE'||!u.verifiedAt)throw denied();await this.consume(tx,u.id,p.hash,'RESET');await tx.user.update({where:{id:u.id},data:{passwordHash:hash}});await tx.session.updateMany({where:{userId:u.id,revokedAt:null},data:{revokedAt:new Date()}});await tx.authChallenge.updateMany({where:{userId:u.id,kind:'REAUTH',consumedAt:null},data:{consumedAt:new Date()}});await this.audit(tx,u.id,'PASSWORD_RESET');return ack;});}
  private async withActor<T>(header:unknown,fn:(tx:Tx,actor:{uid:string;familyId:string;sessionId:string;email:string;passwordHash:string})=>Promise<T>){const p=bearer(header);return this.tx(async tx=>{const u=await this.lock(tx,p.uid);if(u?.status!=='ACTIVE'||!u.verifiedAt)throw denied();const s=await tx.session.findUnique({where:{accessHash:p.hash}}),now=new Date();if(!s||s.userId!==u.id||s.revokedAt||!s.accessExpiresAt||s.accessExpiresAt<=now||s.expiresAt<=now)throw denied();return fn(tx,{uid:u.id,familyId:s.familyId,sessionId:s.id,email:u.emailNormalized,passwordHash:u.passwordHash});});}
  // G4: verified actor, transaction-local scope and personal owner check; same transaction as business writes.
  async withPersonalWorkspace<T>(header:unknown,workspace:unknown,fn:(tx:Tx,actor:{uid:string;wid:string;familyId:string})=>Promise<T>){
    const wid=uuid(workspace);
    return this.withActor(header,async(tx,a)=>{
      await this.workspaceScope(tx,wid);
      const w=await tx.workspace.findUnique({where:{id:wid}});
      const m=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:wid,userId:a.uid}}});
      if(w?.kind!=='PERSONAL'||w.status!=='ACTIVE'||w.ownerUserId!==a.uid||m?.status!=='ACTIVE'||m.role!=='OWNER')throw missing();
      await tx.$queryRaw`SELECT id FROM workspaces WHERE id=${wid}::uuid FOR UPDATE`;
      const current=await tx.workspace.findUnique({where:{id:wid}});
      const member=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:wid,userId:a.uid}}});
      if(current?.kind!=='PERSONAL'||current.status!=='ACTIVE'||current.ownerUserId!==a.uid||member?.status!=='ACTIVE'||member.role!=='OWNER')throw missing();
      return fn(tx,{uid:a.uid,wid,familyId:a.familyId});
    });
  }
  // G7: consumes a fresh one-time proof inside the already authorized transaction.
  async consumeDataProof(tx:Tx,uid:string,raw:unknown){const p=parseToken(raw,'q');if(p.uid!==uid)throw denied();await this.consume(tx,uid,p.hash,'REAUTH');}
  async me(header:unknown){return this.withActor(header,async(_tx,a)=>({id:a.uid,email:a.email,status:'ACTIVE'}));}
  async sessions(header:unknown){return this.withActor(header,async(tx,a)=>({items:(await tx.session.findMany({where:{userId:a.uid,revokedAt:null,expiresAt:{gt:new Date()}},select:{id:true,familyId:true,deviceLabel:true,createdAt:true,expiresAt:true},orderBy:{createdAt:'desc'},take:100})).map(s=>({...s,current:s.familyId===a.familyId}))}));}
  async logout(header:unknown,body:unknown){const b=fields(body,['refreshToken']),p=parseToken(b.refreshToken,'r');return this.withActor(header,async(tx,a)=>{const s=await tx.session.findUnique({where:{refreshHash:p.hash}});if(p.uid!==a.uid||!s||s.familyId!==a.familyId)throw denied();await tx.session.updateMany({where:{userId:a.uid,familyId:a.familyId,revokedAt:null},data:{revokedAt:new Date()}});await this.audit(tx,a.uid,'LOGOUT');return ack;});}
  async revoke(header:unknown,family:unknown){const id=uuid(family);return this.withActor(header,async(tx,a)=>{const count=await tx.session.updateMany({where:{userId:a.uid,familyId:id,revokedAt:null},data:{revokedAt:new Date()}});if(!count.count)throw missing();await this.audit(tx,a.uid,'SESSION_REVOKED');return ack;});}
  async listWorkspaces(header:unknown,limit:unknown,cursor:unknown){const p=page(limit,cursor);return this.withActor(header,async(tx,a)=>{const rows=await tx.membership.findMany({where:{userId:a.uid,status:'ACTIVE',workspace:{status:'ACTIVE'},...(p.cursor?{workspaceId:{gt:p.cursor}}:{})},orderBy:{workspaceId:'asc'},take:p.limit+1,select:{role:true,workspace:{select:summary}}});const items=rows.slice(0,p.limit).map(r=>({...r.workspace,role:r.role}));return {items,nextCursor:rows.length>p.limit?items.at(-1)!.id:null};});}
  async createOrg(header:unknown,body:unknown){const b=fields(body,['name']),name=text(b.name,1,200).trim();if(!name)throw invalid();return this.withActor(header,async(tx,a)=>{const wid=randomUUID();await this.workspaceScope(tx,wid);const w=await tx.workspace.create({data:{id:wid,name,kind:'ORG',ownerUserId:a.uid},select:summary});await tx.membership.create({data:{workspaceId:wid,userId:a.uid,role:'OWNER'}});await this.wsAudit(tx,a.uid,wid,'ORG_CREATED',wid);return {...w,role:'OWNER'};});}
  private async org(tx:Tx,uid:string,wid:string){await this.workspaceScope(tx,wid);const m=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:wid,userId:uid}}});if(!m||m.status!=='ACTIVE')throw missing();await tx.$queryRaw`SELECT id FROM workspaces WHERE id=${wid}::uuid FOR UPDATE`;const w=await tx.workspace.findUnique({where:{id:wid}}),current=await tx.membership.findUnique({where:{id:m.id}});if(w?.status!=='ACTIVE'||w.kind!=='ORG'||current?.status!=='ACTIVE')throw missing();return {w,m:current};}
  // G12: reuse authenticated actor, lock and re-read organization membership.
  async withOrgWorkspace<T>(header:unknown,workspace:unknown,fn:(tx:Tx,actor:{uid:string;wid:string;role:string})=>Promise<T>){
    const wid=uuid(workspace);return this.withActor(header,async(tx,a)=>{const {m}=await this.org(tx,a.uid,wid);return fn(tx,{uid:a.uid,wid,role:m.role});});
  }
  async members(header:unknown,w:unknown){const wid=uuid(w);return this.withActor(header,async(tx,a)=>{const {m}=await this.org(tx,a.uid,wid);requireOwner(m.role);return {items:await tx.membership.findMany({where:{workspaceId:wid},select:{id:true,userId:true,role:true,status:true,version:true},orderBy:{id:'asc'},take:100})};});}
  async invite(header:unknown,w:unknown,body:unknown){const wid=uuid(w),b=fields(body,['userId','role']),uid=uuid(b.userId),role=staffRole(b.role);return this.withActor(header,async(tx,a)=>{const {m}=await this.org(tx,a.uid,wid);requireOwner(m.role);if(uid===a.uid)throw conflict();const old=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:wid,userId:uid}}});if(old&&old.status!=='REVOKED')throw conflict();let row;try{row=old?await tx.membership.update({where:{id:old.id},data:{role,status:'INVITED',version:{increment:1}}}):await tx.membership.create({data:{workspaceId:wid,userId:uid,role,status:'INVITED'}});}catch(err){if((err as {code?:string}).code==='P2003')throw missing();throw err;}await this.wsAudit(tx,a.uid,wid,'MEMBER_INVITED',row.id);return row;});}
  async invitations(header:unknown){return this.withActor(header,async(tx,a)=>({items:await tx.membership.findMany({where:{userId:a.uid,status:'INVITED',workspace:{status:'ACTIVE'}},select:{id:true,role:true,version:true,workspace:{select:summary}},take:100})}));}
  async accept(header:unknown,w:unknown,version:string|undefined){const wid=uuid(w);return this.withActor(header,async(tx,a)=>{await this.workspaceScope(tx,wid);const m=await tx.membership.findUnique({where:{workspaceId_userId:{workspaceId:wid,userId:a.uid}}});if(m?.status!=='INVITED')throw missing();await tx.$queryRaw`SELECT id FROM workspaces WHERE id=${wid}::uuid FOR UPDATE`;const ws=await tx.workspace.findUnique({where:{id:wid}}),current=await tx.membership.findUnique({where:{id:m.id}});if(ws?.status!=='ACTIVE'||ws.kind!=='ORG'||current?.status!=='INVITED')throw missing();assertVersion(version,current.version);await tx.membership.update({where:{id:m.id},data:{status:'ACTIVE',version:{increment:1}}});await this.wsAudit(tx,a.uid,wid,'INVITE_ACCEPTED',m.id);return ack;});}
  async changeMember(header:unknown,w:unknown,id:unknown,version:string|undefined,body:unknown){const wid=uuid(w),mid=uuid(id),b=fields(body,[],['role','revoke']);if((b.role===undefined)===(b.revoke===undefined)||b.revoke!==undefined&&b.revoke!==true)throw invalid();const role=b.role===undefined?undefined:staffRole(b.role);return this.withActor(header,async(tx,a)=>{const {m}=await this.org(tx,a.uid,wid);requireOwner(m.role);const target=await tx.membership.findUnique({where:{workspaceId_id:{workspaceId:wid,id:mid}}});if(!target)throw missing();if(target.role==='OWNER'||target.status==='REVOKED')throw conflict();assertVersion(version,target.version);const row=await tx.membership.update({where:{id:mid},data:{...(role?{role}:{status:'REVOKED'}),version:{increment:1}}});await this.wsAudit(tx,a.uid,wid,role?'ROLE_CHANGED':'MEMBER_REVOKED',mid);return row;});}
  // Ownership transfer deliberately deferred: owner cannot be removed or delete while owning an org.
  async reauth(header:unknown,body:unknown){const b=fields(body,['password']),p=password(b.password);const snapshot=await this.withActor(header,async(_tx,a)=>a.passwordHash);if(!await verifyPassword(p,snapshot))throw denied();return this.withActor(header,async(tx,a)=>{if(a.passwordHash!==snapshot)throw denied();const proof=await this.issueChallenge(tx,a.uid,'REAUTH');return {reauthProof:proof.token,expiresIn:300};});}
  async privacy(header:unknown,body:unknown,key:string|undefined){const b=fields(body,['kind','reauthProof']),kind=b.kind;if(kind!=='EXPORT'&&kind!=='DELETE')throw invalid();const k=assertIdempotencyKey(key);if(k.length<16)throw invalid();const p=parseToken(b.reauthProof,'q');return this.withActor(header,async(tx,a)=>{if(p.uid!==a.uid)throw denied();const old=await tx.privacyRequest.findUnique({where:{userId_key:{userId:a.uid,key:k}}});if(old){if(old.kind!==kind)throw conflict();return {id:old.id,state:old.state};}if(kind==='DELETE'){const org=await tx.workspace.findFirst({where:{ownerUserId:a.uid,kind:'ORG',status:{not:'ARCHIVED'}}});if(org)throw new ContractError(409,'OWNER_TRANSFER_REQUIRED','Contact support to resolve organization ownership');}await this.consume(tx,a.uid,p.hash,'REAUTH');const row=await tx.privacyRequest.create({data:{userId:a.uid,kind,key:k}});if(kind==='DELETE'){await tx.user.update({where:{id:a.uid},data:{status:'DELETION_PENDING'}});await tx.session.updateMany({where:{userId:a.uid,revokedAt:null},data:{revokedAt:new Date()}});}await this.audit(tx,a.uid,`PRIVACY_${kind}_REQUESTED`);return {id:row.id,state:row.state};});}
  async privacyList(header:unknown){return this.withActor(header,async(tx,a)=>({items:await tx.privacyRequest.findMany({where:{userId:a.uid},select:{id:true,kind:true,state:true,createdAt:true},take:100,orderBy:{createdAt:'desc'}})}));}
}
