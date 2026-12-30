import {sender} from './intake.mjs';
import {runProvider} from './provider.mjs';
import * as vault from './vault.mjs';
if(!process.send)process.exit(2);
const emit=sender((data,done)=>{
 if(process.connected)process.send(data,e=>{if(e)process.exit(1);else done?.()});
});
let ending=false;
function fail(reason){
 if(ending)return;
 ending=true;
 if(process.connected)process.send({kind:'failure',reason},()=>process.exit(1));
 else process.exit(1);
}
process.on('uncaughtException',()=>fail('PROVIDER_ERROR'));
process.on('unhandledRejection',()=>fail('PROVIDER_ERROR'));
process.on('disconnect',()=>process.exit(0));
process.once('message',async command=>{
 if(command.kind!=='begin')return fail('PROVIDER_ERROR');
 try{
  const {Zalo,LoginQRCallbackEventType}=await import('zca-js');
  const client=new Zalo({selfListen:false,checkUpdate:false,logging:false});
  await runProvider({client,events:LoginQRCallbackEventType,remember:command.remember===true,
   resume:command.resume===true,vault,emit,listen:fn=>process.on('message',fn),fail});
 }catch{fail('SDK_UNAVAILABLE');}
});
