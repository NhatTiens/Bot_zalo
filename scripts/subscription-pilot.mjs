import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function pilotUrl(raw){const u=new URL(raw??'');if(!['postgres:','postgresql:'].includes(u.protocol)||u.username!=='tutor_migrator'||!['127.0.0.1','localhost'].includes(u.hostname)||!['/tutor_dev','/tutor_test'].includes(u.pathname)||!u.password||u.search||u.hash)throw Error('Isolated local migrator URL required');return u.toString();}
export function parsePilot(args){
 if(args.length===2&&args[0]==='show'&&uuid.test(args[1]))return {action:'show',wid:args[1]};
 if(args.length!==9||args[0]!=='set'||args[8]!=='--confirm-synthetic')throw Error('Explicit synthetic confirmation required');
 const [,wid,request,version,plan,days,enforce,reason]=args;
 if(!uuid.test(wid)||!uuid.test(request)||!/^(0|[1-9]\d*)$/.test(version)||Number(version)>=2147483647||!['FREE','TUTOR_PRO','INTERMEDIARY','CENTER'].includes(plan)||!/^(0|[1-9]\d*)$/.test(days)||(plan==='FREE'?Number(days)!==0:Number(days)<1||Number(days)>366)||!['true','false'].includes(enforce)||!['TRIAL','MANUAL_GRANT','REVOKE','PILOT'].includes(reason))throw Error('Invalid pilot grant');
 return {action:'set',wid,request,version:Number(version),plan,days:Number(days),enforce:enforce==='true',reason};
}
async function main(){const p=parsePilot(process.argv.slice(2)),url=pilotUrl(process.env.MIGRATION_DATABASE_URL);const require=createRequire(new URL('../apps/api/package.json',import.meta.url));const {Client}=require('pg');const db=new Client({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:5000});try{await db.connect();if(p.action==='show'){const q=await db.query('SELECT version,plan,enforce,expires_at,changed_at,reason FROM ops_subscription.events WHERE workspace_id=$1::uuid ORDER BY version DESC LIMIT 1',[p.wid]);console.log(JSON.stringify(q.rows[0]??{version:0,plan:'FREE',enforce:false},null,2));}else{const q=await db.query('SELECT ops_subscription.set_plan($1::uuid,$2::uuid,$3::integer,$4::text,$5::integer,$6::boolean,$7::text) AS version',[p.wid,p.request,p.version,p.plan,p.days,p.enforce,p.reason]);console.log(JSON.stringify(q.rows[0]));}}finally{await db.end();}}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Pilot command refused or failed. Check local synthetic database, UUID, plan, version and request ID. No automatic retry.');process.exitCode=1;});
