import {createHash} from 'node:crypto';
import {ContractError} from '../foundation/contracts.ts';
import {uuid} from '../auth/security.ts';
import type {Env} from './rules.ts';

type Actor={uid:string;wid:string};
type ChatType='PRIVATE'|'GROUP';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v);
const tokenValid=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{8,512}$/.test(v);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const hash=(parts:unknown[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const unavailable=()=>new ContractError(503,'BOT_PLATFORM_UNAVAILABLE','Bot platform unavailable');
export function botPlatformSource(botId:string,chatType:ChatType,chatId:string,senderId:string){
 return {group:'bot-platform:'+hash([botId,chatType,chatId]),sender:'bot-user:'+hash([botId,senderId])};
}
export function botPlatformConfig(env:Env){
 if(env.G156_BOT_ENABLED!=='true'||env.G156_BOT_AUTHORIZED!=='true')return null;
 if(env.G156_LOCAL_DISPOSABLE!=='true'||env.G154_STAGING==='true'||env.G15_PILOT_DISPOSABLE==='true'||env.G153_DISPOSABLE==='true'||env.G155_LOCAL_DISPOSABLE==='true'||env.ZALO_OA_DIRECT_ENABLED==='true'||env.G155_OA_DIRECT_AUTHORIZED==='true'||env.ZALO_WEBHOOK_ENABLED==='true'||env.G15_GMF_AUTHORIZED==='true'||env.PUSH_ENABLED==='true'||env.EXTERNAL_ACTIONS!=='false'||env.HOST!=='127.0.0.1'||!['development','test'].includes(env.APP_ENV??''))throw unavailable();
 const token=env.G156_BOT_TOKEN,botId=env.G156_BOT_ID,chatId=env.G156_CHAT_ID,senderId=env.G156_SENDER_ID,chatType=env.G156_CHAT_TYPE,start=env.G156_POLL_FROM;
 if(!tokenValid(token)||!id(botId)||!id(chatId)||!id(senderId)||(chatType!=='PRIVATE'&&chatType!=='GROUP')||!start||!/^\d{13}$/.test(start)||Number(start)>Date.now()+1000)throw unavailable();
 if(chatType==='PRIVATE'&&chatId!==senderId)throw unavailable();
 if(chatType==='GROUP'&&env.G156_GROUP_CONSENT!=='true')throw unavailable();
 let actor:Actor;try{actor={uid:uuid(env.G156_OWNER_ID),wid:uuid(env.G156_WORKSPACE_ID)};}catch{throw unavailable();}
 return {token,botId,chatId,senderId,chatType,actor,from:Number(start),...botPlatformSource(botId,chatType,chatId,senderId)} as const;
}
export type BotPlatformConfig=NonNullable<ReturnType<typeof botPlatformConfig>>;
export function botPlatformSourceAllowed(cfg:BotPlatformConfig|null,actor:Actor,group:string,sender:string){
 return !!cfg&&cfg.actor.uid===actor.uid&&cfg.actor.wid===actor.wid&&cfg.group===group&&cfg.sender===sender;
}
type BotErrorCode='TOKEN_REJECTED'|'RATE_LIMITED'|'PROVIDER_REJECTED'|'NETWORK_ERROR'|'UNKNOWN_SCHEMA'|'WEBHOOK_ACTIVE'|'GROUP_UNAVAILABLE'|'BOT_ID_MISMATCH';
type Method='getMe'|'getUpdates'|'getWebhookInfo';
type ProviderDiagnostic={method:Method;httpStatus?:number;providerCode?:number};
export class BotProviderError extends Error{
 readonly code:BotErrorCode;
 readonly diagnostic?:ProviderDiagnostic;
 constructor(code:BotErrorCode,diagnostic?:ProviderDiagnostic){super(code);this.code=code;this.diagnostic=diagnostic;this.name='BotProviderError';}
}
// Only local enum + bounded numeric codes. Never print provider descriptions, URLs or payloads.
export function botErrorLabel(e:BotProviderError){
 const d=e.diagnostic;
 return [e.code,d?.method?'method='+d.method:'',d?.httpStatus===undefined?'':'HTTP='+d.httpStatus,d?.providerCode===undefined?'':'providerCode='+d.providerCode].filter(Boolean).join(' ');
}
function providerCode(v:unknown){
 const n=typeof v==='string'&&/^\d{3}$/.test(v)?Number(v):v;
 return typeof n==='number'&&Number.isInteger(n)&&n>=100&&n<=599?n:undefined;
}
const MAX_BYTES=256*1024;
async function json(r:Response){
 const reader=r.body?.getReader();if(!reader)throw new BotProviderError('UNKNOWN_SCHEMA');
 const chunks:Buffer[]=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();throw new BotProviderError('UNKNOWN_SCHEMA');}chunks.push(Buffer.from(value));}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))) as unknown;
 }catch(e){if(e instanceof BotProviderError)throw e;throw new BotProviderError('UNKNOWN_SCHEMA');}finally{reader.releaseLock();}
}
async function request(token:string,method:Method,signal:AbortSignal|undefined,http:typeof fetch){
 if(!tokenValid(token))throw new BotProviderError('TOKEN_REJECTED',{method});
 let httpStatus:number|undefined;
 try{
  const timeout=AbortSignal.timeout(method==='getUpdates'?18000:6000);
  const r=await http('https://bot-api.zaloplatforms.com/bot'+token+'/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(method==='getUpdates'?{timeout:10}:{}),cache:'no-store',redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout});
  httpStatus=r.status;
  if(method==='getUpdates'&&r.status===408){await r.body?.cancel();return null;}
  let v:unknown;
  try{v=await json(r);}catch(e){
   if(r.ok)throw new BotProviderError('UNKNOWN_SCHEMA',{method,httpStatus});
   // Some non-2xx replies have no JSON at all. Keep the HTTP status, not the raw body.
  }
  if(method==='getWebhookInfo'&&record(v)&&record(v.result)&&v.result.url!==undefined&&v.result.url!==null&&v.result.url!=='')
   throw new BotProviderError('WEBHOOK_ACTIVE',{method,httpStatus});
  const c=record(v)?providerCode(v.error_code??v.error??v.code):undefined;
  const rejected=(r.status===401||c===401)?'TOKEN_REJECTED':(r.status===429||c===429)?'RATE_LIMITED':'PROVIDER_REJECTED';
  if(!r.ok)throw new BotProviderError(rejected,{method,httpStatus,providerCode:c});
  if(!record(v))throw new BotProviderError('UNKNOWN_SCHEMA',{method,httpStatus});
  if(v.ok!==true){
   if(method==='getUpdates'&&c===408)return null;
   throw new BotProviderError(rejected,{method,httpStatus,providerCode:c});
  }
  if(!Object.hasOwn(v,'result'))throw new BotProviderError('UNKNOWN_SCHEMA',{method,httpStatus});
  return v.result;
 }catch(e){if(e instanceof BotProviderError)throw e;throw new BotProviderError('NETWORK_ERROR',{method,httpStatus});}
}
export async function verifyBot(token:string,signal?:AbortSignal,http:typeof fetch=fetch){
 const r=await request(token,'getMe',signal,http);
 if(!record(r)||!id(r.id)||typeof r.can_join_groups!=='boolean')throw new BotProviderError('UNKNOWN_SCHEMA',{method:'getMe'});
 return {botId:r.id,canJoinGroups:r.can_join_groups};
}
// Never change or delete an existing webhook; use a dedicated test bot.
export async function verifyNoWebhook(token:string,signal?:AbortSignal,http:typeof fetch=fetch){
 const r=await request(token,'getWebhookInfo',signal,http);
 if(r===null)return;
 if(!record(r))throw new BotProviderError('UNKNOWN_SCHEMA',{method:'getWebhookInfo'});
 if(!Object.hasOwn(r,'url'))throw new BotProviderError('UNKNOWN_SCHEMA',{method:'getWebhookInfo'});
 if(r.url!==null&&r.url!=='')throw new BotProviderError('WEBHOOK_ACTIVE',{method:'getWebhookInfo'});
}
// Dedicated test Bot only. Provider documents getUpdates and Webhook as mutually
// exclusive. An inconclusive read does not prove webhook absence or authorize changes.
export async function preflightBotPolling(token:string,allowUnverified:boolean,signal?:AbortSignal,http:typeof fetch=fetch){
 try{await verifyNoWebhook(token,signal,http);return {state:'CONFIRMED' as const};}
 catch(e){
  if(!allowUnverified||signal?.aborted||!(e instanceof BotProviderError)||e.code!=='PROVIDER_REJECTED')throw e;
  const d=e.diagnostic,eligible=(n:number|undefined)=>n===400||n===403||n===404;
  if(d?.method!=='getWebhookInfo'||d.httpStatus===undefined||
     !(eligible(d.httpStatus)||(d.httpStatus>=200&&d.httpStatus<300&&eligible(d.providerCode)))||
     (d.providerCode!==undefined&&!eligible(d.providerCode)))throw e;
  return {state:'UNCONFIRMED' as const,diagnostic:botErrorLabel(e)};
 }
}
export function readBotText(v:unknown,now=Date.now(),from=now-300000){
 if(!record(v)||v.event_name!=='message.text.received'||!record(v.message))return null;
 const m=v.message;
 if(m.message_type!=='CHAT_TEXT'||!record(m.from)||m.from.is_bot!==false||!id(m.from.id)||!record(m.chat)||!id(m.chat.id)||(m.chat.chat_type!=='PRIVATE'&&m.chat.chat_type!=='GROUP')||!id(m.message_id))return null;
 if(m.chat.chat_type==='PRIVATE'&&m.chat.id!==m.from.id)return null;
 if(typeof m.date!=='number'||!Number.isSafeInteger(m.date)||m.date<Math.max(from,now-300000)||m.date>now+60000)return null;
 if(typeof m.text!=='string'||!m.text.trim()||m.text.length>12000||m.text.includes('\0'))return null;
 return {chatType:m.chat.chat_type as ChatType,chatId:m.chat.id,senderId:m.from.id,messageId:m.message_id,text:m.text,date:m.date};
}
export type BotText=NonNullable<ReturnType<typeof readBotText>>;
export function isPairingMessage(m:BotText,code:string,mode:ChatType){
 if(m.chatType!==mode||!/^G156-PAIR-[a-f0-9]{24}$/.test(code))return false;
 const text=m.text.trim();
 return mode==='PRIVATE'?text===code:text===code||(text.startsWith('@')&&text.endsWith(' '+code)&&!text.slice(0,-code.length).includes('\n'));
}
export async function nextBotUpdate(token:string,signal?:AbortSignal,http:typeof fetch=fetch){
 const r=await request(token,'getUpdates',signal,http);
 if(r===null)return null;
 if(!record(r)||typeof r.event_name!=='string')throw new BotProviderError('UNKNOWN_SCHEMA',{method:'getUpdates'});
 return r;
}
export function mapBotUpdate(v:unknown,cfg:BotPlatformConfig,now=Date.now()){
 const m=readBotText(v,now,cfg.from);
 if(!m||m.chatId!==cfg.chatId||m.chatType!==cfg.chatType||m.senderId!==cfg.senderId||m.text.includes('G156-PAIR-'))return null;
 // For a group, take only an explicit operator test listing. The provider Beta only
 // delivers interactions addressed to this bot. Strip a leading mention line, never infer a sender.
 let message=m.text;
 if(cfg.chatType==='GROUP'&&message.startsWith('@')){
  const first=message.indexOf('\n');
  if(first<0)return null;
  message=message.slice(first+1);
 }
 if(!message.trim())return null;
 return {source:'ZALO_BOT_PLATFORM' as const,authorized:true,eventId:hash([cfg.botId,cfg.chatType,cfg.chatId,m.messageId]),group:cfg.group,sender:cfg.sender,message};
}
