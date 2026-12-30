import {photoSource,readPhoto} from './photo.mjs';
import {loadGroups,selectText,validSelection,ownerTag} from './source.mjs';
// The SDK handles the QR exchange. Never forward session data or SDK errors.
export async function runProvider({client,events,remember,resume,vault,emit,listen,fail}){
 let ownSession,stored,api,phase='LOGIN_FAILED';
 try{
  if(resume){
   phase='SESSION_EXPIRED';
   if(!remember||!(stored=vault.readVault()))throw Error();
   try{api=await client.login(stored.session)}
   catch(e){
    // Only explicit network failures qualify for a bounded retry. Unknown
    // login errors still require the owner to check the session manually.
    if(['ENETUNREACH','ENOTFOUND','EAI_AGAIN','ETIMEDOUT','ECONNRESET','EHOSTUNREACH','UND_ERR_CONNECT_TIMEOUT'].includes(e?.code??e?.cause?.code))phase='DISCONNECTED';
    throw Error();
   }
   ownSession=stored.session;
  }else{
   api=await client.loginQR({},event=>{
    if(event.type===events.QRCodeGenerated)emit({kind:'qr',image:event.data.image});
    if(event.type===events.QRCodeScanned)emit({kind:'scanned'});
    if(event.type===events.QRCodeExpired||event.type===events.QRCodeDeclined){
     phase=event.type===events.QRCodeExpired?'QR_EXPIRED':'QR_DECLINED';
     event.actions.abort();
    }
    if(event.type===events.GotLoginInfo&&remember)ownSession=event.data;
   });
  }
  const owner=api.getOwnId(),tag=ownerTag(owner);
  if(stored&&stored.tag!==tag)throw Error();
  emit({kind:'loading'});
  phase='GROUP_LOAD_FAILED';
  const {items,missing}=await loadGroups(api,owner);
  let selected=new Set(),from=0,epoch=0,started=false,connected=false;
  const suggested=(stored?.groups??[]).filter(k=>items.some(x=>x.key===k)).slice(0,60);
  const save=groups=>{
   if(!remember)return;
   try{
    if(!ownSession)throw Error();
    vault.saveVault({session:ownSession,tag,groups});
   }catch{emit({kind:'vaultError'});}
  };
  if(!resume)save([]);
  phase='LISTENER_FAILED';
  let ticket=null,loading=null;
 function stopImages(){ticket=null;loading?.abort();loading=null}
 const stream=api.listener;
  stream.on('message',event=>{
   if(!connected||!selected.size)return;
   const input=selectText(event,owner,selected,from);
   if(input){emit({kind:'text',epoch,input});return}
   if(!ticket)return;
   const source=photoSource(event,owner,selected,from);
   if(!source)return;
   if(loading){emit({kind:'photoError',ticket,epoch});return}
   const ctl=loading=new AbortController(),current=ticket;
   readPhoto(source.url,ctl.signal).then(bytes=>{
    if(connected&&ticket===current)emit({kind:'photo',epoch,ticket,input:source.identity,image:bytes.toString('base64')});
   }).catch(()=>{if(ticket===current)emit({kind:'photoError',ticket,epoch})}).finally(()=>{if(loading===ctl)loading=null});

  });
  stream.on('connected',()=>{
   connected=true;from=Date.now();
   if(selected.size)emit({kind:'online',epoch});
  });
  stream.on('disconnected',()=>{stopImages();connected=false;emit({kind:'offline'});});
  stream.on('closed',()=>fail('DISCONNECTED'));
  stream.on('error',()=>emit({kind:'networkError'}));
  listen(command=>{
   if(command.kind==='ocr'){
    if(command.epoch!==epoch)return;
    stopImages();if(connected&&typeof command.ticket==='string'&&selected.size)ticket=command.ticket;
    return;
   }
   if(command.kind==='pause'){stopImages();selected.clear();epoch=0;return;}
   if(command.kind!=='watch'||!validSelection(command.groups,items))return;
   stopImages();selected=new Set(command.groups);epoch=command.epoch;from=Date.now();
   save(command.groups);
   if(!started){
    started=true;
    try{stream.start({retryOnClose:true});}catch{return fail('LISTENER_FAILED');}
   }else if(connected)emit({kind:'online',epoch});
  });
  emit({kind:'groups',items,missing,suggested,tag});
 }catch{fail(phase);}
}
