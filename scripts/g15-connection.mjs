// G15.1: local operator bridge. No Zalo credentials, no provider calls, no auto sends.
import {pathToFileURL} from 'node:url';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!v.includes('\0');
export function manualInput(v){
 if(!object(v)||Object.keys(v).sort().join(',')!=='authorized,eventId,group,message,sender'||v.authorized!==true||!str(v.eventId,128)||!/^[A-Za-z0-9_.:-]+$/.test(v.eventId)||!str(v.group,100)||!str(v.sender,100)||!str(v.message,12000))throw Error('INVALID_MANUAL_INPUT');
 return {source:'MANUAL_IMPORT',eventId:v.eventId,group:v.group.trim(),sender:v.sender.trim(),message:v.message,authorized:true};
}
export function snapshot(config,control,integration,sub,history,now=Date.now()){
 const s=config?.settings;
 if(!object(s)||!Array.isArray(s.groups)||!s.groups.every(g=>str(g,100))||!Array.isArray(s.senders)||!s.senders.every(g=>str(g,100))||![s.enabled,control?.enabled,control?.botEnabled,control?.globalPaused,integration?.zaloReceiveConfigured,integration?.zaloSend,integration?.pushConfigured,integration?.deviceRegistered,sub?.features?.tutorWorker].every(v=>typeof v==='boolean')||s.enabled!==control.botEnabled)throw Error('INCONSISTENT_OR_UNSUPPORTED_API');
 const stamp=Date.parse(control.heartbeatAt??'');const recent=Number.isFinite(stamp)&&stamp<=now+5000&&now-stamp<=60000;
 const blockers=[];if(!s.enabled)blockers.push('BOT_DISABLED');if(!control.enabled)blockers.push('WORKER_DISABLED');if(control.globalPaused)blockers.push('GLOBAL_STOP');if(!sub.features.tutorWorker)blockers.push('SUBSCRIPTION_REQUIRED');if(!s.groups.length)blockers.push('NO_GROUPS_CONFIGURED');if(!recent)blockers.push('HEARTBEAT_MISSING_OR_STALE');
 const gm=history.items.filter(x=>x.sourceKind==='ZALO_GMF');const last=gm.map(x=>Date.parse(x.createdAt)).filter(Number.isFinite).sort((a,b)=>b-a)[0];
 return {mode:'LOCAL_PILOT',botEnabled:s.enabled,workerEnabled:control.enabled,globalPaused:control.globalPaused,subscriptionAllowsWorker:sub.features.tutorWorker,heartbeatRecent:recent,configuredGroupCount:s.groups.length,configuredSenderCount:s.senders.length,manualReady:blockers.length===0,blockers,zalo:{personalQrSupported:false,oaGmfConfiguredForWorkspace:integration.zaloReceiveConfigured,providerConnectionVerified:false,authorizedGroupMembershipVerified:false,historicalGmfJobsInSample:gm.length,lastGmfJobInSample:last===undefined?null:new Date(last).toISOString(),sendSupported:integration.zaloSend},history:{sampleSize:history.items.length,complete:history.complete},push:{configured:integration.pushConfigured,registeredForThisSession:integration.deviceRegistered,deviceDeliveryVerified:false},externalZaloSend:false};
}
async function readJson(r){if(!r.headers.get('content-type')?.includes('application/json'))throw Error('INVALID_API_RESPONSE');let size=0;const parts=[];for await(const c of r.body??[]){size+=c.length;if(size>2*1024*1024)throw Error('RESPONSE_TOO_LARGE');parts.push(Buffer.from(c));}try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw Error('INVALID_API_RESPONSE');}}
export async function run(input,{fetcher=fetch,now=Date.now}={}){
 if(!object(input)||!str(input.email,320)||!str(input.password,1024)||!Number.isInteger(input.port)||input.port<1||input.port>65535||!['status','submit'].includes(input.mode)||input.workspaceId!=null&&!uuid(input.workspaceId))throw Error('INVALID_ARGUMENTS');
 const manual=input.mode==='submit'?manualInput(input.manual):null;
 const root=`http://127.0.0.1:${input.port}/api/v1/`;let access,refresh,wid,report,logoutConfirmed=false,primaryError;
 const request=async(method,path,body,scope=true)=>{
  let r;try{r=await fetcher(root+path,{method,headers:{accept:'application/json',...(access?{authorization:'Bearer '+access}:{}),...(scope&&wid?{'x-workspace-id':wid}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});}catch{throw Error('NETWORK_OR_TIMEOUT');}
  if(!r.ok){await r.body?.cancel();throw Error('HTTP_'+r.status+'_'+path.split('?')[0].replaceAll('/','_'));}return readJson(r);
 };
 try{
  const session=await request('POST','auth/login',{email:input.email,password:input.password,deviceLabel:'G15.1 local connection check'},false);
  if(!str(session?.accessToken,8192)||!str(session?.refreshToken,8192))throw Error('INVALID_LOGIN_RESPONSE');access=session.accessToken;refresh=session.refreshToken;
  const workspaces=[];let cursor;const seen=new Set();for(let i=0;i<4;i++){const p=await request('GET','workspaces?limit=25'+(cursor?'&cursor='+cursor:''),undefined,false);if(!Array.isArray(p?.items))throw Error('INVALID_WORKSPACE_RESPONSE');workspaces.push(...p.items);cursor=p.nextCursor;if(!cursor)break;if(!uuid(cursor)||seen.has(cursor))throw Error('INVALID_CURSOR');seen.add(cursor);}
  const options=workspaces.filter(x=>x.kind==='PERSONAL'&&x.role==='OWNER'&&uuid(x.id));const selected=input.workspaceId?options.find(x=>x.id===input.workspaceId):!cursor&&options.length===1?options[0]:null;if(!selected)throw Error('SELECT_PERSONAL_OWNER_WORKSPACE');wid=selected.id;
  const cfg=await request('GET','tutor-bot/config'),ctl=await request('GET','tutor-worker/control'),integ=await request('GET','integrations/status'),sub=await request('GET','subscription/personal');
  const jobs=[];cursor=undefined;seen.clear();for(let i=0;i<4;i++){const p=await request('GET','tutor-worker/jobs?limit=25'+(cursor?'&cursor='+cursor:''));if(!Array.isArray(p?.items))throw Error('INVALID_JOB_RESPONSE');jobs.push(...p.items);cursor=p.nextCursor;if(!cursor)break;if(!uuid(cursor)||seen.has(cursor))throw Error('INVALID_CURSOR');seen.add(cursor);}
  report=snapshot(cfg,ctl,integ,sub,{items:jobs,complete:!cursor},now());
  if(manual){if(!report.manualReady)throw Error('MANUAL_BLOCKED_'+report.blockers.join('_'));if(!cfg.settings.groups.includes(manual.group)||(cfg.settings.senders.length&&!cfg.settings.senders.includes(manual.sender)))throw Error('SOURCE_NOT_ALLOWED');
   // No retries. Caller must preserve eventId and use same payload for any later manual retry.
   const j=await request('POST','tutor-worker/jobs',manual);if(!uuid(j?.id)||typeof j.duplicate!=='boolean'||j.externalActions!==false||!['PENDING','RUNNING','DONE','DEAD'].includes(j.status))throw Error('INVALID_ENQUEUE_RESPONSE');report.submission={id:j.id,status:j.status,duplicate:j.duplicate,externalZaloSend:false};}
 }catch(e){primaryError=e;}
 finally{if(access&&refresh){try{await request('POST','auth/logout',{refreshToken:refresh},false);logoutConfirmed=true;}catch{logoutConfirmed=false;}access=refresh=undefined;}}
 if(primaryError){const msg=String(primaryError.message);throw Error((/^(INVALID_[A-Z_]+|INCONSISTENT_OR_UNSUPPORTED_API|SELECT_PERSONAL_OWNER_WORKSPACE|NETWORK_OR_TIMEOUT|HTTP_\d{3}_[a-z_]+|MANUAL_BLOCKED_[A-Z_]+|SOURCE_NOT_ALLOWED|RESPONSE_TOO_LARGE)$/.test(msg)?msg:'LOCAL_CHECK_FAILED')+(logoutConfirmed?'':' (session revocation not confirmed if login succeeded)'));}
 return {...report,logoutConfirmed};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{let n=0,parts=[];for await(const c of process.stdin){n+=c.length;if(n>65536)throw Error('INPUT_TOO_LARGE');parts.push(c);}const input=JSON.parse(Buffer.concat(parts).toString('utf8').replace(/^\uFEFF/,''));console.log(JSON.stringify(await run(input),null,2));}catch(e){const m=String(e.message);console.error(/^[A-Z0-9_]+(?: \(session revocation not confirmed if login succeeded\))?$/.test(m)?m:'LOCAL_CHECK_FAILED');process.exitCode=1;}}
