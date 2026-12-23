import {fields,invalid,text} from '../auth/security.ts';
import {simulationInput} from '../bot/rules.ts';
import {requestHash,ContractError} from '../foundation/contracts.ts';
export const MAX_ATTEMPTS=5, LEASE_MS=30_000, JOB_TTL_MS=24*60*60_000, MAX_JOBS=1000;
export function ingress(raw:unknown,source:'MANUAL_IMPORT'|'ZALO_GMF'|'ZALO_OA_DIRECT'|'ZALO_BOT_PLATFORM'|'ZALO_PERSONAL_QR'|'PERSONAL_DEMO'='MANUAL_IMPORT'){const b=fields(raw,['source','eventId','group','sender','message','authorized']);if(b.source!==source||b.authorized!==true)throw invalid();const eventId=text(b.eventId,1,128);if(!/^[A-Za-z0-9_.:-]+$/.test(eventId))throw invalid();const input=simulationInput({message:b.message,group:b.group,sender:b.sender});if(!input.message.trim()||/\x00/.test(input.message))throw invalid();return {...input,eventId,source,fingerprint:requestHash({source:b.source,eventId,group:input.group}),digest:requestHash(input)};}
export function controlInput(raw:unknown){const b=fields(raw,['enabled']);if(typeof b.enabled!=='boolean')throw invalid();return b.enabled;}
export function checkDuplicate(oldDigest:string,newDigest:string){if(oldDigest!==newDigest)throw new ContractError(409,'EVENT_CHANGED','Event identifier already used with different content');}
export function backoff(attempt:number){if(!Number.isInteger(attempt)||attempt<1||attempt>MAX_ATTEMPTS)throw invalid();return Math.min(60_000,1000*2**(attempt-1));}
export type LeaseRow={status:string;attempts:number;availableAt:Date;leaseUntil:Date|null;expiresAt:Date;leaseToken:string|null};
export function eligible(row:LeaseRow,now:Date){return row.expiresAt>now&&row.attempts<MAX_ATTEMPTS&&((row.status==='PENDING'&&row.availableAt<=now)||(row.status==='RUNNING'&&row.leaseUntil!==null&&row.leaseUntil<=now));}
export function deadReason(row:LeaseRow,now:Date){if(row.status!=='PENDING'&&row.status!=='RUNNING')return null;if(row.expiresAt<=now)return 'EXPIRED';if(row.status==='RUNNING'&&row.attempts>=MAX_ATTEMPTS&&row.leaseUntil!==null&&row.leaseUntil<=now)return 'ATTEMPTS_EXHAUSTED';return null;}
export function ownsLease(row:LeaseRow,token:string,now:Date){return row.status==='RUNNING'&&row.leaseToken===token&&row.leaseUntil!==null&&row.leaseUntil>now&&row.expiresAt>now;}
export function failedAttempt(attempt:number,now:Date,expiresAt:Date,permanent=false){const next=new Date(now.getTime()+backoff(attempt));if(permanent||attempt>=MAX_ATTEMPTS||next>=expiresAt)return {status:'DEAD' as const,availableAt:now,reason:permanent?'INVALID_INPUT':'ATTEMPTS_EXHAUSTED'};return {status:'PENDING' as const,availableAt:next,reason:'PROCESSING_FAILED'};}
export function notificationCount(items:ReadonlyArray<{duplicate:boolean;status:string}>){return items.filter(x=>!x.duplicate&&['MATCHED','REVIEW'].includes(x.status)).length;}
export const capabilities=Object.freeze({manualImport:true,authorizedZaloGroups:false,zaloReceive:false,zaloSend:false,pushAndroid:false,pushIos:false,externalActions:false});
