import {fields,invalid,uuid} from '../auth/security.ts';
import {requestHash,ContractError} from '../foundation/contracts.ts';
import {encryptContact,decryptContact} from '../tutor/rules.ts';
import {conflict} from './rules.ts';
export const JOB_TTL=60*60*1000, RETENTION_DAYS=90, RETENTION_BATCH=25, JOB_BATCH=20;
export const terminalStatuses=['REJECTED','WITHDRAWN','DECLINED'];
export function confirmed(raw:unknown){const b=fields(raw,['confirm']);if(b.confirm!==true)throw invalid();}
export function enqueueInput(raw:unknown){const b=fields(raw,['eventId','code','intent','confirm']);if(b.confirm!==true||b.intent!=='APPLY'||typeof b.code!=='string'||!(/^[A-Z0-9_-]{1,64}$/).test(b.code))throw invalid();return {eventId:uuid(b.eventId),code:b.code};}
export function jobDecision(job:{expiresAt:Date;recruitmentVersion:number},current:{version:number;status:string;activeAssignment:boolean},now:Date){if(+job.expiresAt<=+now)return 'EXPIRED';if(current.version!==job.recruitmentVersion||current.status!=='FILLED'||!current.activeAssignment)return 'SKIPPED';return 'READY';}
export function retentionEligible(row:{status:string;closedAt:Date|null;redactedAt:Date|null;activeAssignment:boolean},now:Date){return !row.redactedAt&&!row.activeAssignment&&terminalStatuses.includes(row.status)&&row.closedAt!==null&&+row.closedAt<=+now-RETENTION_DAYS*86400000;}
export function retentionHash(wid:string,rows:{id:string;version:number}[]){return requestHash({wid,days:RETENTION_DAYS,rows:rows.map(x=>({id:x.id,version:x.version})).sort((a,b)=>a.id.localeCompare(b.id))});}
export function retentionInput(raw:unknown){const b=fields(raw,['confirm','previewHash']);if(b.confirm!==true||typeof b.previewHash!=='string'||!(/^[a-f0-9]{64}$/).test(b.previewHash))throw invalid();return b.previewHash;}
export function cvTextInput(raw:unknown){const b=fields(raw,['text','consentConfirmed','confirm']);if(b.confirm!==true||b.consentConfirmed!==true||typeof b.text!=='string')throw invalid();const text=b.text.replace(/\r\n/g,'\n').normalize('NFC').trim();if(!text||Buffer.byteLength(text,'utf8')>8192||/[\x00-\x08\x0b-\x1f\x7f\uD800-\uDFFF]/u.test(text))throw invalid();return text;}
export function cvKey(raw:string|undefined){if(!raw||!(/^[a-fA-F0-9]{64}$/).test(raw))throw new ContractError(503,'CV_KEY_UNAVAILABLE','CV storage is not configured');return raw;}
export function sealCv(text:string,wid:string,aid:string,key:string|undefined){return encryptContact(text,`org-cv:${wid}:${aid}`,cvKey(key));}
export function openCv(value:string,wid:string,aid:string,key:string|undefined){const k=cvKey(key);try{return decryptContact(value,`org-cv:${wid}:${aid}`,k);}catch{throw new ContractError(503,'CV_UNAVAILABLE','CV cannot be decrypted');}}
export function cvClearInput(raw:unknown){const b=fields(raw,['confirm','consentWithdrawn']);if(b.confirm!==true||b.consentWithdrawn!==true)throw invalid();}
export function assertJobReady(state:string){if(state!=='READY')throw conflict('Draft is no longer available');}
export function monthRange(raw:unknown){const b=fields(raw,['month','confirm']);if(b.confirm!==true||typeof b.month!=='string'||!(/^(20\d{2})-(0[1-9]|1[0-2])$/).test(b.month))throw invalid();const [y,m]=b.month.split('-').map(Number);return {month:b.month,start:new Date(Date.UTC(y!,m!-1,1)-7*3600000),end:new Date(Date.UTC(y!,m!,1)-7*3600000)};}
export function periodFees(rows:{kind:string;amountVnd:number}[]){let receivedVnd=0,refundedVnd=0;for(const row of rows){if(row.kind==='RECEIVE')receivedVnd+=row.amountVnd;else if(row.kind==='REFUND')refundedVnd+=row.amountVnd;else throw conflict('Invalid ledger kind');}return {receivedVnd,refundedVnd,netVnd:receivedVnd-refundedVnd,entries:rows.length};}

export function workerPolicyInput(raw:unknown){const b=fields(raw,['replyWorkerEnabled','retentionEnabled','confirm']);if(b.confirm!==true||typeof b.replyWorkerEnabled!=='boolean'||typeof b.retentionEnabled!=='boolean')throw invalid();return {replyWorkerEnabled:b.replyWorkerEnabled,retentionEnabled:b.retentionEnabled};}
export function workerActor(env:Record<string,string|undefined>){if(env.ORG_WORKER_ENABLED!=='true')return null;return {uid:uuid(env.ORG_WORKER_OWNER_ID),wid:uuid(env.ORG_WORKER_WORKSPACE_ID)};}
export function retentionDue(enabled:boolean,last:Date|null,now:Date){return enabled&&(!last||+last<=+now-86400000);}
