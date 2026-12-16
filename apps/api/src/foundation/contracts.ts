import {createHash, randomUUID} from 'node:crypto';
export const integration = Object.freeze({provider:'mock',mode:'offline',externalActions:false});
export const metadata = Object.freeze({version:'0.15.0-rc.1',phase:'G15',productionReady:false,integration});
export class ContractError extends Error {
  readonly status: number; readonly code: string;
  constructor(status:number, code:string, message:string) {super(message);this.status=status;this.code=code;}
}
export function requestId(): string {return randomUUID();}
export function assertUuid(value:string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new ContractError(400,'INVALID_ID','Invalid identifier');
  return value.toLowerCase();
}
export function assertVersion(ifMatch:string|undefined, actual:number): void {
  if (!ifMatch || !/^"[1-9]\d*"$/.test(ifMatch)) throw new ContractError(400,'INVALID_VERSION','If-Match version is required');
  if (!Number.isSafeInteger(actual) || actual<1 || ifMatch!==`"${actual}"`) throw new ContractError(412,'VERSION_MISMATCH','Resource version changed');
}
function canonical(value:unknown):string {
  if (value===null || typeof value==='string' || typeof value==='boolean' || (typeof value==='number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (typeof value==='object' && value && [Object.prototype,null].includes(Object.getPrototypeOf(value))) {
    const obj=value as Record<string,unknown>; return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+canonical(obj[k])).join(',')+'}';
  }
  throw new ContractError(400,'INVALID_JSON','Invalid JSON value');
}
export function requestHash(payload:unknown):string {return createHash('sha256').update(canonical(payload)).digest('hex');}
export function assertIdempotencyKey(key:string|undefined):string {
  if (!key || !/^[A-Za-z0-9._:-]{1,128}$/.test(key)) throw new ContractError(400,'INVALID_IDEMPOTENCY_KEY','Valid Idempotency-Key required');
  return key;
}
export function checkReplay(oldHash:string,newHash:string):void {
  if(oldHash!==newHash) throw new ContractError(409,'IDEMPOTENCY_CONFLICT','Idempotency key already used with another request');
}
export function errorBody(status:number,id:string,code?:string,message?:string) {
  const known:Record<number,[string,string]>={400:['BAD_REQUEST','Invalid request'],401:['UNAUTHORIZED','Authentication required'],403:['FORBIDDEN','Permission denied'],404:['NOT_FOUND','Resource not found'],405:['METHOD_NOT_ALLOWED','Method not allowed'],409:['CONFLICT','Request conflicts with current state'],412:['VERSION_MISMATCH','Resource version changed'],413:['PAYLOAD_TOO_LARGE','Request too large'],422:['VALIDATION_FAILED','Invalid input'],429:['RATE_LIMITED','Too many requests'],503:['NOT_READY','Dependency unavailable']};
  const pair=known[status]??['INTERNAL_ERROR','Internal server error'];
  return {code:status>=500?pair[0]:(code??pair[0]),message:status>=500?pair[1]:(message??pair[1]),requestId:id};
}
