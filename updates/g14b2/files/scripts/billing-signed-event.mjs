// Synthetic offline verification only. No public endpoint and no provider credentials.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {openSync,closeSync,readSync,fstatSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pilotUrl} from './subscription-pilot.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,hex=/^[a-f0-9]{64}$/;
export function sign(raw,timestamp,key){if(!Buffer.isBuffer(raw)||raw.length<1||raw.length>4096||typeof timestamp!=='string'||!/^\d{10}$/.test(timestamp)||typeof key!=='string'||!hex.test(key))throw Error('Invalid event input');return createHmac('sha256',Buffer.from(key,'hex')).update('ZAT-SANDBOX-V1\n'+timestamp+'\n').update(raw).digest('hex');}
export function verify(raw,timestamp,signature,key,now=Date.now()){
 const expected=sign(raw,timestamp,key),age=Math.floor(now/1000)-Number(timestamp);
 if(!Number.isFinite(age)||age>300||age< -60||typeof signature!=='string'||!hex.test(signature)||!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(signature,'hex')))throw Error('Invalid signature or timestamp');
 const e=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));const fields=['type','currency','workspaceId','orderId','eventId','amountVnd'];
 if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).length!==fields.length||!fields.every(k=>Object.hasOwn(e,k))||e.type!=='SIMULATED_PAYMENT_CONFIRMED'||e.currency!=='VND'||![e.workspaceId,e.orderId,e.eventId].every(v=>typeof v==='string'&&uuid.test(v))||!Number.isInteger(e.amountVnd)||e.amountVnd<1||e.amountVnd>100000000)throw Error('Invalid event');return e;
}
export async function applyEvent(db,e){return (await db.query('SELECT ops_billing.simulate_settlement($1::uuid,$2::uuid,$3::uuid,$4::integer) AS version',[e.workspaceId,e.orderId,e.eventId,e.amountVnd])).rows[0];}
export function testUrl(raw){const u=new URL(pilotUrl(raw));if(u.pathname!=='/tutor_test'||u.hostname!=='127.0.0.1')throw Error('Disposable test DB required');return u.href;}
function readBounded(path){const fd=openSync(path,'r');try{const st=fstatSync(fd);if(!st.isFile()||st.size<1||st.size>4096)throw Error('Invalid file');const b=Buffer.alloc(4097);let n=0;while(n<b.length){const k=readSync(fd,b,n,b.length-n,null);if(!k)break;n+=k;}if(n>4096)throw Error('Too large');return b.subarray(0,n);}finally{closeSync(fd);}}
async function main(){const [cmd,file,ts,sig,confirm,...rest]=process.argv.slice(2);if(cmd!=='apply'||!file||confirm!=='--confirm-synthetic'||rest.length)throw Error('Explicit synthetic confirmation required');const e=verify(readBounded(file),ts,sig,process.env.G14B2_EVENT_KEY);const url=testUrl(process.env.MIGRATION_DATABASE_URL),{Client}=createRequire(new URL('../apps/api/package.json',import.meta.url))('pg');const db=new Client({connectionString:url,connectionTimeoutMillis:2000,statement_timeout:5000});try{await db.connect();const result=await applyEvent(db,e);console.log(JSON.stringify({simulationOnly:true,version:result.version,eventId:e.eventId}));}finally{await db.end();}}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Signed synthetic event refused. Check signature, time, order, amount, version and database. No automatic retry.');process.exitCode=1;});
