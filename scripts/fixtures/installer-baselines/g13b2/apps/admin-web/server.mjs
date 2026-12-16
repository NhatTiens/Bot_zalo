import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {statfs} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenPattern=/^[a-f0-9]{64}$/;
const hash=x=>createHash('sha256').update(x).digest();
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&timingSafeEqual(hash(a),hash(b));
const random=()=>randomBytes(32).toString('hex');
const port=(v,d)=>{const s=v??String(d);if(!/^\d{1,5}$/.test(s)||Number(s)<1024||Number(s)>65535)throw Error('Invalid port');return Number(s);};
export function config(env){
 if(!tokenPattern.test(env.G13_ADMIN_TOKEN??'')||/^([a-f0-9])\1{63}$/.test(env.G13_ADMIN_TOKEN))throw Error('G13_ADMIN_TOKEN must be a random 64-character hex token');
 let db;try{db=new URL(env.G13_DB_URL);}catch{throw Error('G13_DB_URL required');}
 if(!['postgresql:','postgres:'].includes(db.protocol)||db.username!=='tutor_ops_reader'||!db.password||db.hostname!=='127.0.0.1'||!['/tutor_dev','/tutor_test'].includes(db.pathname)||db.search||db.hash)throw Error('G13 requires dedicated reader on loopback isolated database');
 return {token:env.G13_ADMIN_TOKEN,db:db.href,port:port(env.G13_PORT,3080),apiPort:port(env.G13_API_PORT,3000)};
}
export function cursor(v){if(v===null)return null;if(!uuid.test(v))throw Error('Invalid cursor');return v.toLowerCase();}
export function page(rows){if(!Array.isArray(rows)||rows.length>51)throw Error('Invalid page');return {items:rows.slice(0,50),next:rows.length===51?rows[49].id:null};}
export function sessions(token,now=Date.now){let active=null;let attempts=[];return {
 login(input){const t=now();attempts=attempts.filter(x=>x>t-60000);if(attempts.length>=5)return {status:429};attempts.push(t);if(!tokenPattern.test(input??'')||!same(input,token))return {status:401};const id=random();active={digest:hash(id),expires:t+15*60000};return {status:200,id};},
 valid(id){return !!active&&now()<active.expires&&typeof id==='string'&&tokenPattern.test(id)&&timingSafeEqual(active.digest,hash(id));},
 logout(){active=null;}
 };}
function cookie(req){const raw=req.headers.cookie??'';const matches=raw.split(';').map(x=>x.trim()).filter(x=>x.startsWith('g13session='));return matches.length===1?matches[0].slice(11):null;}
function headers(res){res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");res.setHeader('Cross-Origin-Resource-Policy','same-origin');}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));}
async function body(req){if(req.headers['content-type']!=='application/json')throw Error('Invalid content type');let n=0;const parts=[];for await(const b of req){n+=b.length;if(n>2048)throw Error('Body too large');parts.push(b);}return JSON.parse(Buffer.concat(parts).toString('utf8'));}
const asset=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']]].map(([p,[f,type]])=>[p,{type,data:readFileSync(new URL('public/'+f,import.meta.url))}]));
export function createAdmin({cfg,store,health,metrics,now=Date.now,log=()=>{}}){const auth=sessions(cfg.token,now);const audit=(event,status)=>log({event,status,at:new Date(now()).toISOString()});let busy=0;
 const server=createServer(async(req,res)=>{headers(res);try{
  const host=`127.0.0.1:${server.address()?.port??cfg.port}`,origin=`http://${host}`;
  if(req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1'){return json(res,403,{error:'FORBIDDEN'});}
  if(req.headers['sec-fetch-site']&& !['same-origin','none'].includes(req.headers['sec-fetch-site']))return json(res,403,{error:'FORBIDDEN'});
  const u=new URL(req.url,origin);if(u.origin!==origin)return json(res,403,{error:'FORBIDDEN'});
  const p=u.pathname;if(req.method==='GET'&&asset.has(p)&&!u.search){const a=asset.get(p);res.writeHead(200,{'Content-Type':a.type});return res.end(a.data);}
  if(req.method==='POST'&&req.headers.origin!==origin)return json(res,403,{error:'ORIGIN_REQUIRED'});
  if(req.method==='POST'&&p==='/api/login'&&!u.search){let b;try{b=await body(req);}catch{return json(res,400,{error:'INVALID_REQUEST'});}if(!b||typeof b!=='object'||Object.keys(b).length!==1||typeof b.token!=='string')return json(res,400,{error:'INVALID_REQUEST'});const r=auth.login(b.token);audit('admin_login',r.status);if(r.status===200)res.setHeader('Set-Cookie',`g13session=${r.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=900`);return json(res,r.status,r.status===200?{ok:true}:{error:r.status===429?'RATE_LIMITED':'UNAUTHORIZED'});}
  if(!auth.valid(cookie(req)))return json(res,401,{error:'UNAUTHORIZED'});
  if(req.method==='POST'&&p==='/api/logout'&&!u.search){auth.logout();res.setHeader('Set-Cookie','g13session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');audit('admin_logout',200);return json(res,200,{ok:true});}
  if(req.method!=='GET')return json(res,405,{error:'READ_ONLY'});
  if(busy>=2)return json(res,429,{error:'BUSY'});
  if(!['/api/snapshot','/api/accounts','/api/workspaces'].includes(p))return json(res,404,{error:'NOT_FOUND'});
  let after=null;if(p==='/api/snapshot'?!!u.search:[...u.searchParams.keys()].some(k=>k!=='after')||u.searchParams.getAll('after').length>1)return json(res,400,{error:'INVALID_REQUEST'});
  try{after=cursor(u.searchParams.get('after'));}catch{return json(res,400,{error:'INVALID_CURSOR'});}
  busy++;try{let data;if(p==='/api/snapshot'){const results=await Promise.allSettled([store.snapshot(),health(),metrics()]);data={database:results[0].status==='fulfilled'?'available':'unavailable',snapshot:results[0].status==='fulfilled'?results[0].value:null,api:results[1].status==='fulfilled'?results[1].value:{status:'unknown'},host:results[2].status==='fulfilled'?results[2].value:null};}else data=page(await store[p==='/api/accounts'?'accounts':'workspaces'](after));audit('admin_read_'+p.split('/').at(-1),200);return json(res,200,data);}catch{audit('admin_read_failed',503);return json(res,503,{error:'UNAVAILABLE'});}finally{busy--;}
 }catch{if(!res.headersSent)json(res,400,{error:'INVALID_REQUEST'});else res.end();}});
 server.requestTimeout=10000;server.headersTimeout=5000;server.keepAliveTimeout=2000;server.maxHeadersCount=32;server.maxConnections=32;return server;
}
export function createStore(pool){async function run(sql,args=[]){const r=await pool.query(sql,args);return r.rows[0]?.data;}return {snapshot:()=>run('SELECT ops_g13.snapshot() AS data'),accounts:after=>run('SELECT ops_g13.accounts($1::uuid) AS data',[after]),workspaces:after=>run('SELECT ops_g13.workspaces($1::uuid) AS data',[after])};}
export async function healthCheck(apiPort){try{const r=await fetch(`http://127.0.0.1:${apiPort}/health/ready`,{redirect:'error',signal:AbortSignal.timeout(3000)});await r.body?.cancel();return {status:r.ok?'ready':'not_ready',http:r.status};}catch{return {status:'unreachable'};}}
function cpu(){return os.cpus().reduce((a,c)=>{a.idle+=c.times.idle;a.total+=Object.values(c.times).reduce((x,y)=>x+y,0);return a;},{idle:0,total:0});}
export async function hostMetrics(){const first=cpu();await new Promise(r=>setTimeout(r,150));const second=cpu();const delta=second.total-first.total;let disk=null;try{const d=await statfs(process.cwd());disk={totalBytes:d.blocks*d.bsize,availableBytes:d.bavail*d.bsize};}catch{}return {cpuPercent:delta>0?Math.max(0,Math.min(100,Math.round(100*(1-(second.idle-first.idle)/delta)))):null,memoryTotal:os.totalmem(),memoryAvailable:os.freemem(),disk,scope:'admin-host-not-necessarily-vps'};}
async function main(){const cfg=config(process.env);const require=createRequire(new URL('../api/package.json',import.meta.url));const {Pool}=require('pg');const pool=new Pool({connectionString:cfg.db,max:2,connectionTimeoutMillis:2000,statement_timeout:3000,query_timeout:4000,idleTimeoutMillis:10000});pool.on('error',()=>console.error(JSON.stringify({event:'admin_db_idle_error'})));let check;try{check=await pool.query("SELECT current_user AS role, NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication AND NOT rolinherit AND NOT pg_has_role(current_user,'tutor_ops_scope','MEMBER') AND NOT pg_has_role(current_user,'tutor_migrator','MEMBER') AND NOT pg_has_role(current_user,'tutor_app','MEMBER') AND NOT has_any_column_privilege(current_user,'public.users','SELECT') AND NOT has_any_column_privilege(current_user,'public.applicant_cv_texts','SELECT') AS safe, has_function_privilege(current_user,'ops_g13.snapshot()','EXECUTE') AS allowed FROM pg_roles WHERE rolname=current_user");}catch{await pool.end();throw Error('Database check failed');}if(check.rows[0]?.role!=='tutor_ops_reader'||!check.rows[0]?.safe||!check.rows[0]?.allowed){await pool.end();throw Error('Unsafe database role');}const server=createAdmin({cfg,store:createStore(pool),health:()=>healthCheck(cfg.apiPort),metrics:hostMetrics,log:e=>console.log(JSON.stringify(e))});server.on('error',()=>{console.error('Admin listen failed');pool.end().finally(()=>{process.exitCode=1;});});server.listen(cfg.port,'127.0.0.1',()=>console.log(`G13 admin (local only): http://127.0.0.1:${cfg.port}`));const stop=()=>{server.close(()=>pool.end());server.closeAllConnections();};process.once('SIGINT',stop);process.once('SIGTERM',stop);}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main().catch(()=>{console.error('G13 startup failed; check dedicated reader, database provisioning and configuration. No credentials logged.');process.exitCode=1;});
