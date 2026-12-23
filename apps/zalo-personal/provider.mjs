import {loadGroups,selectText,validSelection,ownerTag} from './source.mjs';
// The SDK handles the QR exchange. Never forward session data or SDK errors.
export async function runProvider({client,events,remember,resume,vault,emit,listen,fail}){
 let ownSession,stored,api,phase='LOGIN_FAILED';
 try{
  if(resume){
   phase='SESSION_EXPIRED';
   if(!remember||!(stored=vault.readVault()))throw Error();
   api=await client.login(stored.session);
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
  const stream=api.listener;
  stream.on('message',event=>{
   if(!connected||!selected.size)return;
   const input=selectText(event,owner,selected,from);
   if(input)emit({kind:'text',epoch,input});
  });
  stream.on('connected',()=>{
   connected=true;from=Date.now();
   if(selected.size)emit({kind:'online',epoch});
  });
  stream.on('disconnected',()=>{connected=false;emit({kind:'offline'});});
  stream.on('closed',()=>fail('DISCONNECTED'));
  stream.on('error',()=>emit({kind:'networkError'}));
  listen(command=>{
   if(command.kind==='pause'){selected.clear();epoch=0;return;}
   if(command.kind!=='watch'||!validSelection(command.groups,items))return;
   selected=new Set(command.groups);epoch=command.epoch;from=Date.now();
   save(command.groups);
   if(!started){
    started=true;
    try{stream.start({retryOnClose:true});}catch{return fail('LISTENER_FAILED');}
   }else if(connected)emit({kind:'online',epoch});
  });
  emit({kind:'groups',items,missing,suggested,tag});
 }catch{fail(phase);}
}
