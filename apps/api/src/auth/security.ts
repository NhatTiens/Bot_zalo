import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
export class IdentityError extends Error {
  readonly status:number; readonly code:string;
  constructor(status:number,code:string,message:string){super(message);this.status=status;this.code=code;}
}
export const denied=()=>new IdentityError(401,'UNAUTHORIZED','Invalid or expired credentials');
export const invalid=()=>new IdentityError(400,'BAD_REQUEST','Invalid input');
export function text(v:unknown,min:number,max:number):string {if(typeof v!=='string'||v.length<min||v.length>max)throw invalid();return v;}
export function email(v:unknown):string {const s=text(v,3,254).trim().toLowerCase();if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(s)||s.split('@')[0]!.length>64)throw invalid();return s;}
export function password(v:unknown):string {const s=text(v,12,128);if(Buffer.byteLength(s,'utf8')>512)throw invalid();return s;}
export function uuid(v:unknown):string {const s=text(v,36,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))throw invalid();return s.toLowerCase();}
export function fields(v:unknown,required:string[],optional:string[]=[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw invalid();const o=v as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(o,k))||Object.keys(o).some(k=>![...required,...optional].includes(k)))throw invalid();return o;}
export const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
export type TokenKind='a'|'r'|'v'|'p'|'q';
export function mint(kind:TokenKind,uid:string){return `${kind}.${uuid(uid)}.${randomBytes(32).toString('base64url')}`;}
export function parseToken(raw:unknown,kind:TokenKind){if(typeof raw!=='string'||raw.length!==82)throw denied();const [prefix,id,secret]=raw.split('.');if(prefix!==kind||!id||!secret||!(/^[A-Za-z0-9_-]{43}$/).test(secret))throw denied();try{return {uid:uuid(id),hash:sha(raw)};}catch{throw denied();}}
export function bearer(header:unknown){if(typeof header!=='string'||!header.startsWith('Bearer '))throw denied();return parseToken(header.slice(7),'a');}
const options={N:131072,r:8,p:1,maxmem:160*1024*1024};let active=0;
async function derive(p:string,salt:Buffer):Promise<Buffer>{if(active>=2)throw new IdentityError(429,'RATE_LIMITED','Try again later');active++;try{return await new Promise<Buffer>((resolve,reject)=>scrypt(p,salt,32,options,(e,k)=>e?reject(e):resolve(k)));}finally{active--;}}
export async function hashPassword(p:string){const salt=randomBytes(16);return `scrypt$131072$8$1$${salt.toString('hex')}$${(await derive(password(p),salt)).toString('hex')}`;}
export async function verifyPassword(p:string,stored:string|null|undefined){const m=stored?.match(/^scrypt\$131072\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{64})$/);const key=await derive(password(p),Buffer.from(m?.[1]??'0'.repeat(32),'hex'));return !!m&&timingSafeEqual(key,Buffer.from(m[2]!,'hex'));}
export const ACCESS_MS=15*60_000, FAMILY_MS=30*24*60*60_000;
export const CHALLENGE_MS={VERIFY:24*60*60_000,RESET:30*60_000,REAUTH:5*60_000};
export const roles=['OWNER','MANAGER','RECRUITER','SUPPORT','VIEWER'] as const;
export function staffRole(v:unknown){if(!['MANAGER','RECRUITER','SUPPORT','VIEWER'].includes(String(v))||typeof v!=='string')throw invalid();return v;}
export function requireOwner(role:string){if(role!=='OWNER')throw new IdentityError(403,'FORBIDDEN','Permission denied');}
export function refreshDecision(s:{revokedAt:Date|null;rotatedAt:Date|null;expiresAt:Date},now:Date):'ROTATE'|'REVOKE_FAMILY'|'DENY'{if(s.expiresAt<=now)return 'DENY';if(s.rotatedAt)return 'REVOKE_FAMILY';return s.revokedAt?'DENY':'ROTATE';}
export function page(limit:unknown,cursor:unknown){const raw=limit===undefined?'25':text(limit,1,3);if(!/^\d{1,3}$/.test(raw))throw invalid();const l=Number(raw);if(!Number.isInteger(l)||l<1||l>100)throw invalid();return {limit:l,cursor:cursor===undefined?undefined:uuid(cursor)};}
export class LocalLimiter {private readonly entries=new Map<string,{count:number;until:number}>(); private readonly maxKeys:number; constructor(maxKeys=10000){this.maxKeys=maxKeys;} hit(key:string,max:number,now=Date.now(),windowMs=60_000){for(const [k,v] of this.entries){if(v.until<=now)this.entries.delete(k);}const prev=this.entries.get(key);if(!prev&&this.entries.size>=this.maxKeys)throw new IdentityError(429,'RATE_LIMITED','Try again later');const item=prev??{count:0,until:now+windowMs};if(item.count>=max)throw new IdentityError(429,'RATE_LIMITED','Try again later');item.count++;this.entries.set(key,item);}}
