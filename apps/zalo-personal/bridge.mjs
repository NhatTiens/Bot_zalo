import {intake} from './intake.mjs';
import {desk} from '../local-ocr/desk.mjs';
import {readFileSync} from 'node:fs';
import {randomInt} from 'node:crypto';
import {sample1510} from '../customer-web/public/advanced-sample.js';
import {batch159,sample1514} from '../customer-web/public/examples.js';
import {fork} from 'node:child_process';
import {groupKey,isKey,selectText,validSelection} from './source.mjs';
import {forgetVault,hasVault} from './vault.mjs';
const failures=new Set(['SESSION_EXPIRED','QR_EXPIRED','QR_DECLINED','GROUP_LOAD_FAILED','LOGIN_FAILED','LISTENER_FAILED','DISCONNECTED','PROVIDER_ERROR','SDK_UNAVAILABLE']);
const sample='BH157. Toán 11\nOnline\nYêu cầu: SV nam KN\nLịch: 2b/tuần 90p/b, T2,4 tối 7h30\nHP: 350k/b\nPhí: 0%';
const demoGroups=['101','102','103'].map((id,i)=>({key:groupKey('777',id),name:['Gia sư Toán • TP.HCM','Lớp dạy trực tuyến','Trao đổi giáo trình'][i]}));
function launch(){
 const env={};
 for(const k of ['SystemRoot','WINDIR','LOCALAPPDATA','TEMP','TMP','USERPROFILE','APPDATA','ProgramData','SystemDrive','COMSPEC'])
  if(process.env[k])env[k]=process.env[k];
 return fork(new URL('./child.mjs',import.meta.url),[],{execArgv:[],env,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
}
export function createBridge({demo=false,remember=false,spawn=launch,onMatches,onManual,observe=()=>{}}={}){
 let child=null,phase='IDLE',items=[],selected=[],qr=null,tag=null,epoch=0,timer,missing=0,warning=null,ready=false;
 let received=0,duplicates=0,skipped=0,errors=0,matched=0,last=null,receive;
 const queue=intake({onDrop(){errors++;warning='OVERFLOW';observe('overflow')}});
 const measured=async(input,active)=>{
   const t=performance.now();
   try{return await receive(input,active)}
   finally{observe('compute',performance.now()-t)}
 };
 let mobileSample=null,demoSeq=demo?randomInt(100000,1000000):0,ipcDropped=0;
 const alerts=[];
 let enabledCheck=async()=>false,photoTicket=null;
 const ocr=desk({snapshot:()=>({phase,epoch,selected}),admit,allowed:input=>enabledCheck(input),
  observe,switchMode:ticket=>{photoTicket=ticket;if(!demo&&child)send({kind:'ocr',ticket,epoch})}});
 function clearPhotos(){queue.clear();ocr.reset();photoTicket=null}

 let preferred;
 function deadline(ms,reason){
  clearTimeout(timer);
  if(ms)timer=setTimeout(()=>end(reason),ms).unref();
 }
 function end(reason='IDLE'){
  clearPhotos();const old=child;
  child=null;epoch++;ready=false;qr=null;tag=null;selected=[];items=[];missing=0;phase=reason;deadline(0);
  alerts.length=0;
  if(old)old.kill();
 }
 function send(command){
  const target=child;
  if(!target?.connected)return end('DISCONNECTED');
  try{target.send(command,e=>{if(e&&child===target)end('DISCONNECTED');});}catch{end('DISCONNECTED');}
 }
 function admit(input,n,valid=()=>true){
  const active=()=>valid()&&epoch===n&&phase==='WATCHING'&&selected.includes(input?.group);
  if(!active())return;
  const started=performance.now();
  return queue.offer(input,async()=>{
   if(!active())return;
   try{
   observe('wait',performance.now()-started);
   const result=await measured(input,active);
   if(!active())return;
   if(result.state==='DUPLICATE'){duplicates++;return result;}
   if(result.state!=='DONE'){skipped++;return;}
   received++;last=Date.now();observe('intake',performance.now()-started);
   if(result.matches.length&&onMatches){
    try{onMatches(result.matches,{started,epoch:n,group:input.group,sender:input.sender,configVersion:result.configVersion,controlVersion:result.controlVersion,bookVersion:result.bookVersion});}
    catch{warning='PHONE_STORAGE_ERROR';}
   }
   for(const item of [...result.matches].reverse()){
    alerts.unshift({...item,seq:++matched,at:last,group:input.group});
    if(alerts.length>25)alerts.pop();
   }
  return result;
   }catch{if(active()){errors++;warning='PROCESSING_FAILED';observe('processingError')}}
  });
 }
 function event(m){
  switch(m?.kind){
   case 'qr':
    if(typeof m.image!=='string'||m.image.length>400000||!/^iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(m.image))return end('LOGIN_FAILED');
    qr=m.image;phase='QR';deadline(110000,'QR_EXPIRED');break;
   case 'scanned':qr=null;phase='SCANNED';deadline(100000,'QR_EXPIRED');break;
   case 'loading':qr=null;phase='LOADING';deadline(120000,'GROUP_LOAD_FAILED');break;
   case 'groups':
    if(!Array.isArray(m.items)||m.items.length>10000||!m.items.every(g=>isKey(g.key)&&typeof g.name==='string'&&g.name.length<=140))return end('GROUP_LOAD_FAILED');
    qr=null;deadline(0);items=m.items.map(({key,name})=>({key,name}));
    const suggested=(preferred??m.suggested??[]).filter(k=>items.some(g=>g.key===k));
    selected=validSelection(suggested,items)?[...suggested]:[];
    tag=m.tag;missing=m.missing;phase='READY';ready=true;break;
   case 'online':if(m.epoch===epoch&&selected.length&&ready){phase='WATCHING';deadline(0);if(warning==='NETWORK')warning=null;}break;
   case 'networkError':warning='NETWORK';break;
   case 'photo':void ocr.capture(m);break;
   case 'photoError':ocr.problem(m.epoch,m.ticket);break;
   case 'offline':clearPhotos();if(['WATCHING','STARTING'].includes(phase)){phase='STARTING';deadline(60000,'DISCONNECTED');}break;
   case 'failure':end(failures.has(m.reason)?m.reason:'PROVIDER_ERROR');break;
   case 'vaultError':warning='VAULT_ERROR';break;
   case 'overload':
    if(m.epoch===epoch&&Number.isSafeInteger(m.count)&&m.count>0){
     ipcDropped+=m.count;errors+=m.count;warning='OVERFLOW';observe('overflow',m.count);
    }
    break;
   case 'text':admit(m.input,m.epoch);break;
  }
 }
 return {
  ocrEnabled(){return !!photoTicket},
  checkOcr(fn){enabledCheck=fn;},
  async ocr(b,ready){
   if(b?.action==='demo'){
    if(!demo||!ready||!photoTicket||!ocr.status().enabled||Object.keys(b).length!==1)throw Object.assign(Error(),{status:409});
    const image=readFileSync(new URL('../../tests/fixtures/g1515/lop-mau.png',import.meta.url)).toString('base64');
    const t=Date.now(),id=String(101+demoGroups.findIndex(g=>g.key===selected[0]));
    const {message,...input}=selectText({type:1,threadId:id,isSelf:false,data:{uidFrom:'888',idTo:id,ts:String(t),msgId:String(t),content:'demo'}},'777',new Set(selected),t,t);
    await ocr.capture({epoch,ticket:photoTicket,input,image});return ocr.status();
   }
   return ocr.handle(b,ready);
  },
  bind(fn){receive=fn;},close(){end();return queue.wait();},
  load(){const q=queue.status();return {...q,dropped:q.dropped+ipcDropped,ipcDropped,ocr:ocr.load()}},
  snapshot(){return {demo,remember,hasSaved:!demo&&hasVault(),phase,ready,qr,tag,items,selected,epoch,warning,missing,received,matched,duplicates,skipped,errors,last,alerts};},
  accepts(groups,n){return ready&&epoch===n&&validSelection(groups,items);},
  connect(resume,saved,automatic=false){
   if(!automatic)onManual?.();
   preferred=saved;
   end();warning=null;received=matched=duplicates=skipped=errors=0;last=null;
   if(demo){event({kind:'groups',items:demoGroups,suggested:[],tag:'DEMO',missing:0});return;}
   phase='CONNECTING';deadline(45000,'LOGIN_FAILED');
   try{
    const proc=child=spawn();
    proc.on('message',m=>{if(proc===child)event(m);});
    proc.on('error',()=>{if(proc===child)end('SDK_UNAVAILABLE');});
    proc.on('exit',()=>{if(proc===child)end('DISCONNECTED');});
    send({kind:'begin',resume,remember});
   }catch{end('SDK_UNAVAILABLE');}
  },
  watch(groups,n,automatic=false){
   if(!automatic)onManual?.();
   if(!this.accepts(groups,n))return false;
   clearPhotos();selected=[...groups];epoch++;phase='STARTING';deadline(45000,'LISTENER_FAILED');
   if(demo)event({kind:'online',epoch});
   else send({kind:'watch',groups:selected,epoch});
   return true;
  },
  pause(){onManual?.();
   if(!ready)return;
   clearPhotos();epoch++;phase='PAUSED';deadline(0);
   if(!demo)send({kind:'pause'});
  },
  forget(){onManual?.();end();warning=null;if(!demo)forgetVault();},
  disconnect(){onManual?.();end();warning=null;},
  simulate(which){
   if(!demo||phase!=='WATCHING')return false;
   const index=demoGroups.findIndex(g=>g.key===selected[0]),id=String(101+index);
   const t=Date.now();
   const mobile=which==='fresh1511'||which==='repeat1511';
   if((mobile||which==='batch1514')&&!this.storage)return false;
   if(which==='fresh1511'){
    demoSeq=demoSeq===999999?100000:demoSeq+1;
    mobileSample=sample.replace('BH157','LM'+demoSeq).replace('T2,4','T3,5');
   }
   if(mobile&&!mobileSample)return false;
   const fake={type:1,threadId:id,isSelf:false,data:{uidFrom:'888',idTo:id,ts:String(t),msgId:String(t),content:which==='batch1514'?sample1514:mobile?mobileSample:which==='batch1510'?sample1510:which==='batch159'?batch159:which==='low'?sample.replace('BH157','BH158').replace('350k','100k'):sample}};
   admit(selectText(fake,'777',new Set(selected),t,t),epoch);return true;
  }
 };
}
