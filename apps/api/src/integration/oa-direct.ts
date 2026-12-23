import {createHash,timingSafeEqual} from 'node:crypto';
import {ContractError} from '../foundation/contracts.ts';
import {uuid} from '../auth/security.ts';
import type {Env} from './rules.ts';

// G15.5: restricted OA 1:1 text pilot. Configuration is not proof of authorization/delivery.
const denied=()=>new ContractError(403,'INTEGRATION_DENIED','Integration denied');
const unavailable=()=>new ContractError(503,'INTEGRATION_UNAVAILABLE','Integration unavailable');
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(v);
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function oaDirectConfig(env:Env){
 if(env.G154_STAGING==='true'||env.G15_PILOT_DISPOSABLE==='true'||env.G153_DISPOSABLE==='true'||env.ZALO_OA_DIRECT_ENABLED!=='true'||env.G155_OA_DIRECT_AUTHORIZED!=='true')return null;
 // The OA direct pilot remains receive-only and must not share a live GMF/Push configuration.
 if(env.ZALO_WEBHOOK_ENABLED==='true'||env.PUSH_ENABLED==='true'||env.EXTERNAL_ACTIONS!=='false')throw unavailable();
 if(env.APP_ENV!=='test'&&env.APP_ENV!=='development')throw unavailable();
 const appId=env.ZALO_DIRECT_APP_ID,oaId=env.ZALO_DIRECT_OA_ID,mode=env.ZALO_DIRECT_MODE;
 if(!validId(appId)||!validId(oaId)||(mode!=='LOCAL_POLL'&&mode!=='WEBHOOK'))throw unavailable();
 const senders=(env.ZALO_DIRECT_ALLOWED_SENDERS??'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!senders.length||senders.length>60||!senders.every(validId))throw unavailable();
 let actor:{uid:string;wid:string};
 try{actor={uid:uuid(env.ZALO_DIRECT_OWNER_ID),wid:uuid(env.ZALO_DIRECT_WORKSPACE_ID)};}catch{throw unavailable();}
 const base={appId,oaId,senders:[...new Set(senders)],group:'oa-direct:'+oaId,actor};
 if(mode==='WEBHOOK'){
  const secret=env.ZALO_DIRECT_OA_SECRET;
  if(!secret||secret.length<16||secret.length>512||secret.trim()!==secret)throw unavailable();
  return {...base,mode,secret} as const;
 }
 const token=env.ZALO_DIRECT_ACCESS_TOKEN,start=env.ZALO_DIRECT_POLL_FROM;
 // Single known, consenting test user only, exact decimal ID to avoid JS rounding.
 if(senders.length!==1||!/^[1-9]\d{0,24}$/.test(senders[0]!)||!/^[1-9]\d{0,24}$/.test(oaId)||!token||token.length>8192||!/^[\x21-\x7e]+$/.test(token)||!start||!/^\d{13}$/.test(start))throw unavailable();
 const from=Number(start);if(from>Date.now()+1000)throw unavailable();
 return {...base,mode,token,from} as const;
}
export type OaDirectConfig=NonNullable<ReturnType<typeof oaDirectConfig>>;
export function signedOaDirect(raw:Buffer,signature:unknown,cfg:OaDirectConfig,now=Date.now()){
 if(cfg.mode!=='WEBHOOK')throw denied();
 if(!Buffer.isBuffer(raw)||raw.length<2||raw.length>65536||typeof signature!=='string'||!/^mac=[0-9a-f]{64}$/i.test(signature))throw denied();
 let e:unknown;
 try{e=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw denied();}
 if(!isRecord(e)||e.app_id!==cfg.appId||typeof e.timestamp!=='string'||!/^\d{13}$/.test(e.timestamp))throw denied();
 const ts=Number(e.timestamp);
 // Strict pilot freshness. Delayed retries with the original timestamp can be refused.
 if(ts>now+60000||now-ts>300000)throw denied();
 const expected=createHash('sha256').update(cfg.appId).update(raw).update(e.timestamp).update(cfg.secret).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature.slice(4),'hex')))throw denied();
 if(e.oa_id!==undefined&&e.oa_id!==cfg.oaId)throw denied();
 // Only the official user_send_text event. Never fetch or process attachments or OA outgoing messages.
 if(e.event_name!=='user_send_text')return null;
 if(!isRecord(e.recipient)||e.recipient.id!==cfg.oaId||!isRecord(e.sender)||!validId(e.sender.id))throw denied();
 // Consume no unrelated message content. A signed event from an unconsented sender is acknowledged/ignored.
 if(!cfg.senders.includes(e.sender.id))return null;
 const m=e.message;
 if(!isRecord(m)||m.attachments!=null)throw denied();
 const mid=m.msg_id??m.message_id;
 if(!validId(mid)||(m.msg_id!=null&&m.message_id!=null&&m.msg_id!==m.message_id))throw denied();
 if(typeof m.text!=='string'||!m.text.trim()||m.text.length>12000||m.text.includes('\0'))throw denied();
 return {source:'ZALO_OA_DIRECT' as const,authorized:true,eventId:createHash('sha256').update(JSON.stringify([cfg.oaId,mid])).digest('hex'),group:cfg.group,sender:e.sender.id,message:m.text};
}
export function oaDirectSourceAllowed(cfg:OaDirectConfig|null,actor:{uid:string;wid:string},group:string,sender:string){
 return !!cfg&&cfg.actor.uid===actor.uid&&cfg.actor.wid===actor.wid&&group===cfg.group&&cfg.senders.includes(sender);
}
