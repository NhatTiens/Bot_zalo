import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {ContractError} from '../foundation/contracts.ts';
import {fields,uuid,invalid} from '../auth/security.ts';
export const policies=['ADVANCE_MONTH','EARNED_SESSION','EARNED_HOUR','PACKAGE'] as const;
export const statuses=['ACTIVE','PAUSED','ENDED'] as const;
export type ClassStatus=typeof statuses[number];
export function clean(v:unknown,max=200){if(typeof v!=='string')throw invalid();const s=v.normalize('NFC').trim();if(!s||s.length>max||/[\x00-\x1f\x7f]/.test(s))throw invalid();return s;}
export function list(v:unknown){if(!Array.isArray(v)||v.length>100)throw invalid();return [...new Set(v.map(x=>clean(x)))];}
export function integer(v:unknown,min:number,max:number){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw invalid();return v;}
export function dateOnly(v:unknown):string{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'2100-12-31')throw invalid();const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw invalid();return v;}
export const dbDate=(v:string)=>new Date(dateOnly(v)+'T00:00:00Z');
export const isoDate=(v:Date)=>v.toISOString().slice(0,10);
export function todayVN(now=new Date()){return isoDate(new Date(now.getTime()+7*3600000));}
export function billing(v:unknown){if(v!=='ADVANCE_MONTH'&&v!=='EARNED_SESSION'&&v!=='EARNED_HOUR'&&v!=='PACKAGE')throw new ContractError(422,'UNSUPPORTED_POLICY','Supported policies: monthly advance, per-session, per-hour, package');return v;}
export const price=(v:unknown)=>integer(v,1,9000000000000000);
export const profileDefaults=()=>({subjects:[] as string[],gradeLevels:[] as string[],qualifications:[] as string[],gapMinutes:30,includeMakeupsInMatching:false,timezone:'Asia/Ho_Chi_Minh',experienceYears:0,teachingModes:[] as string[],areas:[] as string[],version:1});
export function profileInput(raw:unknown){const b=fields(raw,['subjects','gradeLevels','qualifications','gapMinutes','includeMakeupsInMatching','timezone'],['experienceYears','teachingModes','areas']);if(typeof b.includeMakeupsInMatching!=='boolean'||b.timezone!=='Asia/Ho_Chi_Minh')throw invalid();const modes=list(b.teachingModes??[]);if(modes.some(m=>!['ONLINE','OFFLINE'].includes(m)))throw invalid();return {subjects:list(b.subjects),gradeLevels:list(b.gradeLevels),qualifications:list(b.qualifications),gapMinutes:integer(b.gapMinutes,0,1440),includeMakeupsInMatching:b.includeMakeupsInMatching,timezone:b.timezone,experienceYears:integer(b.experienceYears??0,0,80),teachingModes:modes,areas:list(b.areas??[])};}
export function studentInput(raw:unknown){const b=fields(raw,['alias'],['guardianAlias','guardianContact']);return {alias:clean(b.alias),...(Object.hasOwn(b,'guardianAlias')?{guardianAlias:b.guardianAlias===null?null:clean(b.guardianAlias,100)}:{}),...(Object.hasOwn(b,'guardianContact')?{guardianContact:b.guardianContact===null?null:clean(b.guardianContact,200)}:{})};}
export function classInput(raw:unknown){const b=fields(raw,['studentId','name','startDate','priceVnd','billingPolicy']);return {studentId:uuid(b.studentId),name:clean(b.name),startDate:dateOnly(b.startDate),priceVnd:price(b.priceVnd),billingPolicy:billing(b.billingPolicy)};}
export function revisionInput(raw:unknown){const b=fields(raw,['effectiveFrom','priceVnd','billingPolicy']);return {effectiveFrom:dateOnly(b.effectiveFrom),priceVnd:price(b.priceVnd),billingPolicy:billing(b.billingPolicy)};}
export function revisionBoundary(next:string,last:string,today:string){if(dateOnly(next)<=dateOnly(last)||next<=dateOnly(today))throw new ContractError(409,'REVISION_DATE_CONFLICT','New revision must start after today and the last revision');}
export function statusInput(raw:unknown):ClassStatus{const b=fields(raw,['status']);if(typeof b.status!=='string'||!statuses.includes(b.status as ClassStatus))throw invalid();return b.status as ClassStatus;}
export function transition(from:string,to:ClassStatus){if(from===to||from==='ENDED'||!statuses.includes(from as ClassStatus))throw new ContractError(409,'INVALID_CLASS_TRANSITION','Class status transition not allowed');}
export function searchInput(v:unknown){return v===undefined?undefined:clean(v,100);}
export function filterStatus(v:unknown,allowed:readonly string[]){if(v===undefined)return undefined;if(typeof v!=='string'||!allowed.includes(v))throw invalid();return v;}
function key(raw:string|undefined){if(!raw||!/^([a-fA-F0-9]{64})$/.test(raw))throw new ContractError(503,'CONTACT_KEY_UNAVAILABLE','Guardian contact storage is not configured');return Buffer.from(raw,'hex');}
export function encryptContact(value:string,scope:string,raw=process.env.GUARDIAN_CONTACT_KEY){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(raw),iv);c.setAAD(Buffer.from(scope));const data=Buffer.concat([c.update(value,'utf8'),c.final()]);return ['v1',iv.toString('hex'),c.getAuthTag().toString('hex'),data.toString('hex')].join(':');}
export function decryptContact(value:string,scope:string,raw=process.env.GUARDIAN_CONTACT_KEY){const k=key(raw);try{const [v,iv,tag,data]=value.split(':');if(v!=='v1'||!iv||!tag||!data||!/^[a-f0-9]{24}$/.test(iv)||!/^[a-f0-9]{32}$/.test(tag)||!/^(?:[a-f0-9]{2})+$/.test(data))throw Error();const d=createDecipheriv('aes-256-gcm',k,Buffer.from(iv,'hex'));d.setAAD(Buffer.from(scope));d.setAuthTag(Buffer.from(tag,'hex'));return Buffer.concat([d.update(Buffer.from(data,'hex')),d.final()]).toString('utf8');}catch{throw new ContractError(503,'CONTACT_UNAVAILABLE','Guardian contact cannot be decrypted');}}

// Monthly fee changes or transitions into/out of a monthly policy must begin a new month.
export function billingRevisionBoundary(date:string,previous:string,next:string){if((previous==='PACKAGE')!==(next==='PACKAGE'))throw new ContractError(409,'PACKAGE_POLICY_BOUNDARY','Create a separate class for package billing');if((previous==='ADVANCE_MONTH'||next==='ADVANCE_MONTH')&&!dateOnly(date).endsWith('-01'))throw new ContractError(409,'MONTHLY_REVISION_BOUNDARY','Monthly fee or policy revisions must begin on the first day of a month');}
