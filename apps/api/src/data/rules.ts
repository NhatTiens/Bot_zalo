import {ContractError,requestHash} from '../foundation/contracts.ts';
import {fields,invalid} from '../auth/security.ts';
import {studentInput,classInput} from '../tutor/rules.ts';
const bad=(m:string)=>new ContractError(422,'IMPORT_INVALID',m);
export const EXPORT_LIMIT=2000;
export const EXPORT_BYTES=8*1024*1024;
export function jsonSafe(v:unknown):unknown {
 return JSON.parse(JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x));
}
export function boundedRows<T>(rows:T[]):T[]{if(rows.length>EXPORT_LIMIT)throw new ContractError(413,'EXPORT_LIMIT','Export exceeds per-table limit; use operator backup');return rows;}
export function snapshot(data:Record<string,unknown>){const safe=jsonSafe(data);const result={schema:'zalo-auto-tutor-export/1',generatedAt:new Date().toISOString(),data:safe,sha256:requestHash(safe)};if(Buffer.byteLength(JSON.stringify(result))>EXPORT_BYTES)throw new ContractError(413,'EXPORT_LIMIT','Export exceeds size limit');return result;}
export function exportInput(raw:unknown){const b=fields(raw,['reauthProof'],['format','includeContacts']);if(b.format!==undefined&&b.format!=='json'&&b.format!=='xlsx')throw invalid();if(b.includeContacts!==undefined&&typeof b.includeContacts!=='boolean')throw invalid();return {reauthProof:b.reauthProof,format:b.format==='xlsx'?'xlsx' as const:'json' as const,includeContacts:b.includeContacts===true};}
function sourceId(v:unknown){if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(v))throw bad('Invalid source identifier');return v;}
export function starterInput(raw:unknown){const b=fields(raw,['schema','students','classes']);if(b.schema!=='zalo-auto-tutor-starter/1'||!Array.isArray(b.students)||!Array.isArray(b.classes))throw bad('Use the starter schema, not a full export');if(b.students.length<1||b.students.length+b.classes.length>100)throw bad('Import requires 1 to 100 total rows');
 const students=b.students.map(x=>{const s=fields(x,['sourceId','alias'],['guardianAlias']);return {sourceId:sourceId(s.sourceId),...studentInput({alias:s.alias,...(Object.hasOwn(s,'guardianAlias')?{guardianAlias:s.guardianAlias}:{})})};});
 const classes=b.classes.map(x=>{const c=fields(x,['sourceId','studentSourceId','name','startDate','priceVnd','billingPolicy']);const {studentId:_,...validated}=classInput({studentId:'00000000-0000-0000-0000-000000000000',name:c.name,startDate:c.startDate,priceVnd:c.priceVnd,billingPolicy:c.billingPolicy});return {sourceId:sourceId(c.sourceId),studentSourceId:sourceId(c.studentSourceId),...validated};});
 const ids=new Set(students.map(x=>x.sourceId));if(ids.size!==students.length||new Set(classes.map(x=>x.sourceId)).size!==classes.length)throw bad('Duplicate source identifier');if(classes.some(x=>!ids.has(x.studentSourceId)))throw bad('Class references missing student');
 // Detect duplicate normalized business rows within the same file (conservative MVP).
 const sn=new Set(students.map(x=>x.alias.toLocaleLowerCase('vi')));if(sn.size!==students.length)throw bad('Duplicate student alias; disambiguate aliases');const cn=new Set(classes.map(x=>JSON.stringify([x.studentSourceId,x.name.toLocaleLowerCase('vi'),x.startDate])));if(cn.size!==classes.length)throw bad('Duplicate class');
 const doc={schema:'zalo-auto-tutor-starter/1',students:students.sort((a,b)=>a.sourceId<b.sourceId?-1:a.sourceId>b.sourceId?1:0),classes:classes.sort((a,b)=>a.sourceId<b.sourceId?-1:a.sourceId>b.sourceId?1:0)};return {doc,digest:requestHash(doc),counts:{students:students.length,classes:classes.length},priceTotalVnd:classes.reduce((sum,x)=>sum+BigInt(x.priceVnd),0n).toString()};}
export function assertImportReady(prior:boolean,studentCount:number,classCount:number){if(!prior&&(studentCount||classCount))throw new ContractError(409,'IMPORT_NONEMPTY','Starter import requires an empty student/class workspace');}
export function applyInput(raw:unknown){const b=fields(raw,['document','digest','confirmation','reauthProof']);const plan=starterInput(b.document);if(b.confirmation!=='IMPORT_STARTER'||b.digest!==plan.digest)throw new ContractError(409,'IMPORT_PLAN_CHANGED','Preview and confirm the exact import document');return {...plan,reauthProof:b.reauthProof};}
