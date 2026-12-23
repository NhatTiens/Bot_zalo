import {createHash,timingSafeEqual,createSign} from 'node:crypto';
import {ContractError} from '../foundation/contracts.ts';
import {fields,uuid,text,invalid} from '../auth/security.ts';
const denied=()=>new ContractError(403,'INTEGRATION_DENIED','Integration denied');
const unavailable=()=>new ContractError(503,'INTEGRATION_UNAVAILABLE','Integration unavailable');
export type Env=Record<string,string|undefined>;
export function zaloConfig(env:Env){
 if(env.G154_STAGING==='true'||env.ZALO_WEBHOOK_ENABLED!=='true')return null;
 // A local operator must separately attest provider authorization outside synthetic tests.
 // This is a deployment interlock, not verification of provider permissions.
 if(env.APP_ENV!=='test'&&env.G15_GMF_AUTHORIZED!=='true')return null;
 const id=(s:unknown)=>{if(typeof s!=='string'||!/^[a-zA-Z0-9_.:-]{1,100}$/.test(s))throw unavailable();return s;};
 const secret=env.ZALO_OA_SECRET;if(!secret||secret.length<16||secret.length>512)throw unavailable();
 const groups=(env.ZALO_ALLOWED_GROUPS??'').split(',').map(s=>s.trim()).filter(Boolean).map(id);if(!groups.length||groups.length>60)throw unavailable();
 return {appId:id(env.ZALO_APP_ID),oaId:id(env.ZALO_OA_ID),secret,groups,actor:{uid:uuid(env.ZALO_OWNER_ID),wid:uuid(env.ZALO_WORKSPACE_ID)}};
}
export function signedZalo(raw:Buffer,signature:unknown,cfg:NonNullable<ReturnType<typeof zaloConfig>>,now=Date.now()){
 if(!Buffer.isBuffer(raw)||raw.length<2||raw.length>65536||typeof signature!=='string'||!/^mac=[0-9a-f]{64}$/i.test(signature))throw denied();
 let event:any;try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw denied();}
 if(!event||typeof event!=='object'||Array.isArray(event)||event.app_id!==cfg.appId||event.oa_id!==cfg.oaId||typeof event.timestamp!=='string'||!/^\d{13}$/.test(event.timestamp))throw denied();
 const stamp=Number(event.timestamp);if(stamp>now+60_000||now-stamp>300_000)throw denied();
 const expected=createHash('sha256').update(cfg.appId).update(raw).update(event.timestamp).update(cfg.secret).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature.slice(4),'hex')))throw denied();
 // Only inbound GMF text; no downloads, links, contact cards or outgoing messages.
 if(event.event_name!=='user_send_group_text')return null;
 const group=event.recipient?.id,sender=event.sender?.id,msg=event.message;
 const id=(x:unknown)=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(x);
 if(!id(group)||!cfg.groups.includes(group)||!id(sender)||!msg||typeof msg!=='object'||Array.isArray(msg)||msg.attachments!=null)throw denied();
 const mid=msg.msg_id??msg.message_id;if(!id(mid)||(msg.msg_id!=null&&msg.message_id!=null&&msg.msg_id!==msg.message_id))throw denied();
 const message=text(msg.text,1,12000);if(!message.trim()||message.includes('\0'))throw denied();
 return {source:'ZALO_GMF',authorized:true,eventId:createHash('sha256').update(JSON.stringify([cfg.oaId,group,mid])).digest('hex'),group:group as string,sender:sender as string,message};
}
export function deviceInput(raw:unknown){const b=fields(raw,['token','platform','consent']);const token=text(b.token,20,4096);if(!/^[A-Za-z0-9_:.\-]+$/.test(token)||!['ANDROID','IOS'].includes(String(b.platform))||b.consent!==true)throw invalid();return {token,platform:b.platform as 'ANDROID'|'IOS',hash:createHash('sha256').update(token).digest('hex')};}
export function pushKey(env:Env){const k=env.PUSH_TOKEN_KEY;if(!k||! /^[a-f0-9]{64}$/i.test(k))throw unavailable();return k;}
export function pushEnabled(env:Env){return env.G154_STAGING!=='true'&&env.PUSH_ENABLED==='true'&&env.APP_ENV!=='test';}
export type Account={project_id:string;client_email:string;private_key:string};
export function accountInput(raw:unknown):Account{const x=raw as Partial<Account>|null;if(!x||typeof x.project_id!=='string'||! /^[a-z][a-z0-9-]{4,62}$/.test(x.project_id)||typeof x.client_email!=='string'||! /^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/.test(x.client_email)||typeof x.private_key!=='string'||x.private_key.length>16000||!x.private_key.startsWith('-----BEGIN PRIVATE KEY-----'))throw unavailable();return {project_id:x.project_id,client_email:x.client_email,private_key:x.private_key};}
const TOKEN_URL='https://oauth2.googleapis.com/token';
const b64=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url');
export function assertion(a:Account,now=Date.now()){const t=Math.floor(now/1000),s=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:a.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:TOKEN_URL,iat:t,exp:t+3600});return s+'.'+createSign('RSA-SHA256').update(s).end().sign(a.private_key,'base64url');}
export function pushPayload(token:string){return {message:{token,notification:{title:'Zalo Auto Tutor',body:'Có thông báo mới. Mở ứng dụng để xem.'},android:{priority:'HIGH',ttl:'300s'},apns:{headers:{'apns-push-type':'alert','apns-priority':'10','apns-expiration':String(Math.floor(Date.now()/1000)+300)},payload:{aps:{sound:'default'}}}}};}
export type PushResult='ACCEPTED'|'REJECTED'|'UNKNOWN';
export class FcmSender {
 private access?:{token:string;until:number};
 private readonly a:Account; private readonly http:typeof fetch;
 constructor(a:Account,http:typeof fetch=fetch){this.a=a;this.http=http;}
 private async bearer(){if(this.access&&this.access.until>Date.now()+60_000)return this.access.token;const r=await this.http(TOKEN_URL,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:assertion(this.a)}),redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw unavailable();const data=await r.json() as {access_token?:unknown;expires_in?:unknown};if(typeof data.access_token!=='string'||data.access_token.length>8192||!data.access_token||typeof data.expires_in!=='number'||data.expires_in<60||data.expires_in>86400)throw unavailable();this.access={token:data.access_token,until:Date.now()+Math.min(data.expires_in,3600)*1000};return this.access.token;}
 async send(token:string):Promise<PushResult>{let bearer:string;try{bearer=await this.bearer();}catch{return 'REJECTED';}try{const r=await this.http(`https://fcm.googleapis.com/v1/projects/${this.a.project_id}/messages:send`,{method:'POST',headers:{authorization:`Bearer ${bearer}`,'content-type':'application/json'},body:JSON.stringify(pushPayload(token)),redirect:'error',signal:AbortSignal.timeout(10000)});if(r.ok){const data=await r.json() as {name?:unknown};return typeof data.name==='string'&&data.name.startsWith('projects/')?'ACCEPTED':'UNKNOWN';}if(r.status===401)this.access=undefined;return r.status>=400&&r.status<500?'REJECTED':'UNKNOWN';}catch{return 'UNKNOWN';}}
}
