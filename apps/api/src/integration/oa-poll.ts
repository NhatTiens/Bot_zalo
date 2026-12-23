import {createHash} from 'node:crypto';
import {ContractError} from '../foundation/contracts.ts';
import type {OaDirectConfig} from './oa-direct.ts';
type PollConfig=Extract<OaDirectConfig,{mode:'LOCAL_POLL'}>;
const err=(code='OA_API_UNAVAILABLE')=>new ContractError(503,code,'OA API unavailable');
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const decimal=(v:unknown)=>typeof v==='string'&&/^\d{1,25}$/.test(v)?v:typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?String(v):null;
const MAX=256*1024;
async function readJson(r:Response){
 const reader=r.body?.getReader();
 if(!reader)throw err();
 let size=0;const chunks:Buffer[]=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();throw err();}chunks.push(Buffer.from(value));}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))) as unknown;
 }finally{reader.releaseLock();}
}
async function get(url:string,token:string,http:typeof fetch){
 try {
  const r=await http(url,{method:'GET',headers:{access_token:token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!r.ok){await r.body?.cancel();throw err(r.status===429?'OA_API_RATE_LIMITED':'OA_API_HTTP_ERROR');}
  const v=await readJson(r);
  if(!isRecord(v)||v.error!==0||!Object.hasOwn(v,'data'))throw err('OA_API_REJECTED');
  return v.data;
 }catch(e){if(e instanceof ContractError)throw e;throw err();}
}
export async function verifyOaProfile(cfg:Pick<PollConfig,'oaId'|'token'>,http:typeof fetch=fetch){
 const data=await get('https://openapi.zalo.me/v2.0/oa/getoa',cfg.token,http);
 if(!isRecord(data)||decimal(data.oaid??data.oa_id)!==cfg.oaId||(data.oaid!==undefined&&data.oa_id!==undefined&&decimal(data.oaid)!==decimal(data.oa_id)))throw err('OA_ID_MISMATCH_OR_UNKNOWN');
}
export function parseConversation(data:unknown,cfg:PollConfig,now=Date.now()){
 if(!Array.isArray(data)||data.length>10)throw err('OA_API_UNKNOWN_SCHEMA');
 const out=[];
 for(const m of data){
  if(!isRecord(m)||m.src!==1||m.type!=='text'||decimal(m.from_id)!==cfg.senders[0]||decimal(m.to_id)!==cfg.oaId)continue;
  if(typeof m.time!=='number'||!Number.isSafeInteger(m.time)||m.time<Math.max(cfg.from,now-300000)||m.time>now+60000)continue;
  if(typeof m.message_id!=='string'||!/^[A-Za-z0-9_.:-]{1,80}$/.test(m.message_id)||typeof m.message!=='string'||!m.message.trim()||m.message.length>12000||m.message.includes('\0'))continue;
  out.push({source:'ZALO_OA_DIRECT' as const,authorized:true,eventId:createHash('sha256').update(JSON.stringify([cfg.oaId,m.message_id])).digest('hex'),group:cfg.group,sender:cfg.senders[0]!,message:m.message,time:m.time});
 }
 return out.sort((a,b)=>a.time-b.time).map(({time,...input})=>input);
}
export async function pollConversation(cfg:PollConfig,http:typeof fetch=fetch,now=Date.now()){
 await verifyOaProfile(cfg,http);
 const sender=cfg.senders[0];
 if(!sender||!/^[1-9]\d{0,24}$/.test(sender))throw err();
 // The API specifies a long (JSON number); never parse the ID through JS Number.
 const query=new URLSearchParams({data:'{"user_id":'+sender+',"offset":0,"count":10}'});
 const data=await get('https://openapi.zalo.me/v2.0/oa/conversation?'+query,cfg.token,http);
 return parseConversation(data,cfg,now);
}

// Optional bootstrap: look up only one manually tagged, consenting test user.
export async function lookupTaggedTestUser(cfg:Pick<PollConfig,'oaId'|'token'>,tag:string,http:typeof fetch=fetch){
 if(!/^G155-TEST-[A-Za-z0-9_-]{1,40}$/.test(tag))throw err('OA_TEST_TAG_INVALID');
 await verifyOaProfile(cfg,http);
 const query=new URLSearchParams({data:JSON.stringify({offset:0,count:2,tag_name:tag})});
 const data=await get('https://openapi.zalo.me/v3.0/oa/user/getlist?'+query,cfg.token,http);
 if(!isRecord(data)||data.total!==1||!Array.isArray(data.users)||data.users.length!==1||!isRecord(data.users[0]))throw err('OA_TEST_TAG_NOT_UNIQUE');
 const uid=decimal(data.users[0].user_id);
 if(!uid||!/^[1-9]\d{0,24}$/.test(uid))throw err('OA_TEST_USER_ID_INVALID');
 return uid;
}
