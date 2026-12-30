import http from 'node:http';
import https from 'node:https';
import {createStagingBudget,validStagingHeaders} from './staging-policy.mjs';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const uuid='[0-9a-fA-F-]{36}';
const routes={GET:[/^(users\/me|workspaces|classes|students|calendar\/(events|busy)|finance\/(dashboard|invoices)|tutor-bot\/(config|history)|tutor-worker\/(control|inbox|jobs)|integrations\/zalo\/pilot|tutor-applications|intermediary\/(dashboard|recruitments)|subscription\/(personal|organization)|billing\/(personal|organization))$/,new RegExp(`^intermediary/recruitments/${uuid}(/applicants)?$`),new RegExp(`^workspaces/${uuid}/members$`)],POST:[/^(auth\/(login|refresh|logout)|workspaces|students|classes|calendar\/busy|tutor-bot\/(simulate|stop|draft)|tutor-worker\/jobs|integrations\/zalo\/oa\/poll|billing\/(personal|organization)\/orders)$/],PUT:[/^(tutor-worker\/control|tutor-bot\/config)$/,new RegExp(`^students/${uuid}$`)]};
// G14C.2: explicit customer routes only; no admin or provider endpoints.
const id='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const lesson=`${id}(?::|%3[Aa])\\d{4}-\\d{2}-\\d{2}(?::|%3[Aa])\\d{1,4}`;
const more={GET:[/^(calendar\/rules|finance\/(preview|summary|ledger|credits|reminder))$/,new RegExp(`^classes/${id}(/(revisions|status-history))?$`),new RegExp(`^finance/invoices/${id}$`)],POST:[/^(calendar\/(rules|makeups)|finance\/(invoices\/issue|receipts|allocations|refunds)|auth\/reauth|data\/(export|import\/(preview|apply)))$/,new RegExp(`^classes/${id}/revisions$`),new RegExp(`^tutor-worker/inbox/${id}/read$`)],PUT:[new RegExp(`^classes/${id}$`),new RegExp(`^calendar/(rules|busy)/${id}$`),new RegExp(`^calendar/lessons/${lesson}/attendance$`),new RegExp(`^calendar/makeups/${id}/attendance$`)],PATCH:[new RegExp(`^classes/${id}/status$`)],DELETE:[new RegExp(`^calendar/(busy|makeups)/${id}$`)]};
for(const [method,patterns] of Object.entries(more))(routes[method]??=[]).push(...patterns);
const assets={'/release.js':['release.js','text/javascript; charset=utf-8'],'/operations.js':['operations.js','text/javascript; charset=utf-8'],'/monitor.js':['monitor.js','text/javascript; charset=utf-8'],'/planning.js':['planning.js','text/javascript; charset=utf-8'],'/atlas.js':['atlas.js','text/javascript; charset=utf-8'],'/desk.js':['desk.js','text/javascript; charset=utf-8'],'/phone.js':['phone.js','text/javascript; charset=utf-8'],'/profiles.js':['profiles.js','text/javascript; charset=utf-8'],'/advanced-sample.js':['advanced-sample.js','text/javascript; charset=utf-8'],'/analysis.js':['analysis.js','text/javascript; charset=utf-8'],'/examples.js':['examples.js','text/javascript; charset=utf-8'],'/personal.js':['personal.js','text/javascript; charset=utf-8'],'/teaching.js':['teaching.js','text/javascript; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/icon-192.png':['icon-192.png','image/png'],'/icon-512.png':['icon-512.png','image/png']};
const staticFiles=Object.fromEntries(Object.entries(assets).map(([url,[file,type]])=>[url,[readFileSync(new URL('./public/'+file,import.meta.url)),type]]));
const MAX=64*1024, RESPONSE_MAX=8*1024*1024;
export function allowed(method,path){return !!routes[method]?.some(r=>r.test(path));}
function port(n){if(!/^\d{1,5}$/.test(String(n))||Number(n)<1||Number(n)>65535)throw Error('Invalid port');return Number(n);}
function error(res,status){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({code:'WEB_'+status}));}
export function createWeb({apiPort=3000,staging=null,phoneAdmin=null,ocr=null}={}){
 apiPort=port(apiPort);
 const budget=staging?createStagingBudget():null;
 const handle=async(req,res)=>{
  const mapImages=!staging&&process.env.G158_PERSISTENT==='true'&&['DEMO','PERSONAL'].includes(process.env.G158_MODE);
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'"+(mapImages?" https://tile.openstreetmap.org":"")+"; connect-src 'self'; manifest-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  const origin=staging?.origin??`http://127.0.0.1:${server.address()?.port}`;
  if(staging){res.setHeader('Strict-Transport-Security','max-age=86400');if(!validStagingHeaders(req,origin))return error(res,403);const release=budget.acquire();if(!release){res.setHeader('Retry-After','60');return error(res,429);}res.once('finish',release);res.once('close',release);}
  if(req.headers.host!==new URL(origin).host||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==origin))return error(res,403);
  if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.length>2048)return error(res,400);
  const rawPath=req.url.split('?')[0];
  if(req.method==='GET'&&Object.hasOwn(staticFiles,rawPath)){const [bytes,type]=staticFiles[rawPath];res.writeHead(200,{'Content-Type':type});return res.end(bytes);}
  const local157=['DEMO','PERSONAL'].includes(process.env.G157_MODE)&&process.env.G157_LOCAL_DISPOSABLE==='true';
  const local158=['DEMO','PERSONAL'].includes(process.env.G158_MODE)&&process.env.G158_PERSISTENT==='true';
  const personalLocal=!staging&&(local157||local158)&&
   rawPath==='/api/v1/integrations/zalo/personal'&&['GET','POST'].includes(req.method);
  const phoneLocal=!staging&&local158&&phoneAdmin&&req.url==='/api/v1/phone-admin'&&['GET','POST'].includes(req.method);
  const picture=!staging&&local158&&ocr&&req.url==='/api/v1/local-ocr'&&['GET','POST'].includes(req.method);
  const localLimit=picture?5600000:MAX;
  const reportsLocal=!staging&&local158&&((req.method==='GET'&&req.url==='/api/v1/tutor-worker/operations')||((req.method==='GET'||(req.method==='POST'&&process.env.G158_MODE==='DEMO'))&&req.url==='/api/v1/tutor-bot/alerts')||(req.method==='POST'&&req.url==='/api/v1/tutor-bot/analytics'));
  const learningLocal=!staging&&local158&&['/api/v1/tutor-bot/planner','/api/v1/tutor-bot/learning','/api/v1/tutor-bot/sources','/api/v1/tutor-bot/quick','/api/v1/tutor-bot/checked'].includes(req.url)&&['GET','POST'].includes(req.method);
  const cancelLocal=!staging&&local158&&req.method==='POST'&&new RegExp('^/api/v1/tutor-applications/'+id+'/cancel$').test(req.url);
  if(!reportsLocal&&!cancelLocal&&!picture&&!learningLocal&&!phoneLocal&&!personalLocal&&(!rawPath.startsWith('/api/v1/')||!allowed(req.method,rawPath.slice(8))))return error(res,404);
  const method=req.method;
  if(method!=='GET'&&(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json'))return error(res,403);
  const headers={Accept:'application/json'};
  for(const k of ['authorization','x-workspace-id','if-match','idempotency-key']){const v=req.headers[k];if(v!==undefined){if(typeof v!=='string'||v.length>256)return error(res,400);headers[k]=v;}}
  try{
   let body;
   if(method!=='GET'){
    if(Number(req.headers['content-length']??0)>localLimit){req.resume();return error(res,413);}
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>localLimit){error(res,413);return;}chunks.push(chunk);}body=Buffer.concat(chunks);headers['Content-Type']='application/json';
    try{const j=JSON.parse(body);if(!j||Array.isArray(j)||typeof j!=='object')return error(res,400);}catch{return error(res,400);}
   }
   if(phoneLocal||picture){
    // Use the existing authenticated personal workspace check. Its private
    // snapshot (possibly including a QR) must never reach the phone service.
    const auth=await fetch('http://127.0.0.1:'+apiPort+'/api/v1/integrations/zalo/personal',{headers,redirect:'manual',signal:AbortSignal.timeout(7000)});
    if(!auth.ok){await auth.body?.cancel();return error(res,auth.status===401?401:403);}
    const state=await auth.json();
    if(!state.storage)return error(res,403);
    try{
     const input=body?JSON.parse(body):null;
     if(picture){
      const result=await ocr(input,state.enabled);
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      return res.end(JSON.stringify({...result,ready:state.enabled,epoch:state.epoch,demo:state.demo,watching:state.phase==='WATCHING'}));
     }
     if(input?.action==='test'&&!state.enabled)return error(res,409);
     const result=await phoneAdmin(input);
     res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});
     return res.end(JSON.stringify({...result,ready:state.enabled,watching:state.phase==='WATCHING'}));
    }catch(e){return error(res,[400,403,404,409,422,429,504].includes(e.status)?e.status:503);}
   }
   const upstream=await fetch(`http://127.0.0.1:${apiPort}${req.url}`,{method,headers,body,redirect:'manual',signal:AbortSignal.timeout(15000)});
   if(upstream.status<200||upstream.status>=300){await upstream.body?.cancel();return error(res,upstream.status>=300&&upstream.status<400?502:upstream.status);}
   if(!upstream.headers.get('content-type')?.startsWith('application/json')){await upstream.body?.cancel();return error(res,502);}
   const chunks=[];let size=0;for await(const chunk of upstream.body){size+=chunk.length;if(size>RESPONSE_MAX)return error(res,502);chunks.push(chunk);}const bytes=Buffer.concat(chunks);try{JSON.parse(bytes);}catch{return error(res,502);}
   res.writeHead(upstream.status,{'Content-Type':'application/json; charset=utf-8'});res.end(bytes);
  }catch{if(!res.headersSent)error(res,503);else res.end();}
 };
 const server=staging?https.createServer({...staging.tls,maxHeaderSize:8192,handshakeTimeout:5000},handle):http.createServer(handle);
 server.requestTimeout=20000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=40;
 if(staging){server.maxConnections=32;server.maxRequestsPerSocket=100;}return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const webPort=port(process.env.G14C_WEB_PORT??3083),apiPort=port(process.env.G14C_API_PORT??3000);if(webPort===apiPort)throw Error('Distinct ports required');
 createWeb({apiPort}).listen(webPort,'127.0.0.1',()=>console.log(`G14C local customer web: http://127.0.0.1:${webPort}`));
}
