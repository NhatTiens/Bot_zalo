import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {pilotUrl} from './subscription-pilot.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function integer(v,min,max){if(!/^(0|[1-9]\d*)$/.test(v)||!Number.isSafeInteger(Number(v))||Number(v)<min||Number(v)>max)throw Error('Invalid integer');return Number(v);}
export function parseBilling(args){
 if(args.length===1&&args[0]==='prices')return {action:'prices'};
 if(args.length===2&&args[0]==='orders'&&uuid.test(args[1]))return {action:'orders',wid:args[1]};
 if(args.at(-1)!=='--confirm-synthetic')throw Error('Explicit synthetic confirmation required');
 if(args[0]==='price'&&args.length===7){const [,plan,days,amount,version,enabled]=args;if(!['TUTOR_PRO','INTERMEDIARY','CENTER'].includes(plan)||!['30','365'].includes(days)||!['true','false'].includes(enabled))throw Error('Invalid price');return {action:'price',plan,days:Number(days),amount:integer(amount,1,100000000),version:integer(version,0,2147483646),enabled:enabled==='true'};}
 if(args[0]==='settle'&&args.length===6){const [,wid,order,event,amount]=args;if(![wid,order,event].every(x=>uuid.test(x)))throw Error('Invalid UUID');return {action:'settle',wid,order,event,amount:integer(amount,1,100000000)};}
 throw Error('Invalid command');
}
export async function runBilling(db,p){
 if(p.action==='prices')return (await db.query('SELECT plan,days,amount_vnd,version,enabled FROM ops_billing.prices ORDER BY plan,days')).rows;
 if(p.action==='orders')return (await db.query("SELECT request_id,plan,days,amount_vnd,price_version,base_version,created_at,expires_at,CASE WHEN settlement_id IS NOT NULL THEN 'SIMULATED' WHEN expires_at<=(clock_timestamp() AT TIME ZONE 'UTC') THEN 'EXPIRED' ELSE 'PENDING' END AS status,entitlement_version,entitlement_expires_at FROM ops_billing.orders WHERE workspace_id=$1::uuid ORDER BY created_at DESC LIMIT 100",[p.wid])).rows;
 if(p.action==='price'){
  const q=p.version===0?await db.query('INSERT INTO ops_billing.prices(plan,days,amount_vnd,version,enabled) VALUES($1,$2,$3,1,$4) ON CONFLICT DO NOTHING RETURNING version',[p.plan,p.days,p.amount,p.enabled]):await db.query('UPDATE ops_billing.prices SET amount_vnd=$3,enabled=$4,version=version+1 WHERE plan=$1 AND days=$2 AND version=$5 RETURNING version',[p.plan,p.days,p.amount,p.enabled,p.version]);
  if(q.rowCount!==1)throw Error('Price version changed');return q.rows[0];
 }
 if(p.action==='settle')return (await db.query('SELECT ops_billing.simulate_settlement($1::uuid,$2::uuid,$3::uuid,$4::integer) AS version',[p.wid,p.order,p.event,p.amount])).rows[0];
 throw Error('Invalid action');
}
async function main(){const p=parseBilling(process.argv.slice(2)),url=pilotUrl(process.env.MIGRATION_DATABASE_URL);const require=createRequire(new URL('../apps/api/package.json',import.meta.url));const {Client}=require('pg');const db=new Client({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:5000});try{await db.connect();console.log(JSON.stringify(await runBilling(db,p),null,2));}finally{await db.end();}}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Synthetic billing command refused or failed. Verify local test database, amount, UUID, price or entitlement version. No automatic retry.');process.exitCode=1;});
