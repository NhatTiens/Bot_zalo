import {parseMessage} from '../bot/rules.ts';
import {ingress} from '../worker/rules.ts';
import {fields,invalid} from '../auth/security.ts';
import {readConfig} from '../foundation/config.ts';
export type Input={group:string;sender:string;eventId:string;message:string};
type Receipt={state:'DONE'|'SKIPPED'|'DUPLICATE';matches:{id:string;code:string|null;subject:string|null;pay:number|null}[]};
export type PersonalBridge={
 bind(fn:(input:Input,active:()=>boolean)=>Promise<Receipt>):void;
 snapshot():{demo:boolean;remember:boolean;phase:string;ready:boolean;epoch:number;hasSaved:boolean;selected:string[]};
 connect(resume:boolean,preferred?:string[]):void;
 storage?():{lastAt:string|null;lastName:string|null;running:boolean;failed:boolean};
 backup?():Promise<void>;
 watch(groups:string[],epoch:number):boolean;accepts(groups:string[],epoch:number):boolean;
 pause():void;forget():void;disconnect():void;simulate(which:string):boolean;
};
export function personalRuntime(demo:boolean){
 const e=process.env;
 const persistent=e.G158_PERSISTENT==='true';
 if(e.HOST!=='127.0.0.1'||e.EXTERNAL_ACTIONS!=='false')return false;
 if(persistent){
  if(e.APP_ENV!=='development'||e.G158_MODE!==(demo?'DEMO':'PERSONAL')||e.G157_LOCAL_DISPOSABLE==='true'||e.G157_MODE)return false;
 }else if(e.G157_MODE!==(demo?'DEMO':'PERSONAL')||e.G157_LOCAL_DISPOSABLE!=='true')return false;
 if(!demo&&(e.APP_ENV!=='development'||process.platform!=='win32'))return false;
 if(['G154_STAGING','G155_LOCAL_DISPOSABLE','G15_PILOT_DISPOSABLE','G153_DISPOSABLE','G156_LOCAL_DISPOSABLE','G156_BOT_ENABLED','G156_BOT_AUTHORIZED','ZALO_WEBHOOK_ENABLED','G15_GMF_AUTHORIZED','ZALO_OA_DIRECT_ENABLED','G155_OA_DIRECT_AUTHORIZED','PUSH_ENABLED'].some(k=>e[k]==='true'))return false;
 const url=new URL(readConfig(e).databaseUrl);
 return url.hostname==='127.0.0.1'&&url.pathname===(persistent?'/tutor_dev':'/tutor_test');
}
export function personalCommand(raw:unknown){
 const b=fields(raw,['action'],['groups','epoch']);
 if(typeof b.action!=='string'||!['connect','resume','watch','pause','disconnect','forget','sample','low','backup'].includes(b.action))throw invalid();
 if(b.action==='watch'){
  if(!Number.isSafeInteger(b.epoch)||!Array.isArray(b.groups)||b.groups.length<1||b.groups.length>60||
   b.groups.some(x=>typeof x!=='string'||!/^pq:[a-f0-9]{64}$/.test(x))||new Set(b.groups).size!==b.groups.length)throw invalid();
 }else if(b.groups!==undefined||b.epoch!==undefined)throw invalid();
 return {action:b.action,groups:b.groups as string[],epoch:b.epoch as number};
}
export function preparePersonal(input:Input,demo:boolean){
 if(!/^pq:[a-f0-9]{64}$/.test(input.group)||!/^pu:[a-f0-9]{64}$/.test(input.sender)||!(/^[a-f0-9]{64}$/).test(input.eventId))throw invalid();
 const source=demo?'PERSONAL_DEMO':'ZALO_PERSONAL_QR';
 const b=ingress({...input,authorized:true,source},source);
 const candidates=parseMessage(b.message,b.group);
 if(!candidates.some(x=>x.subjects.length&&(x.code||x.pay.length||x.days.length||x.count||x.roles.length||x.grade)))return null;
 return b;
}
