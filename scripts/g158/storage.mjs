import {randomBytes,hkdfSync} from 'node:crypto';
import {mkdirSync,readFileSync,renameSync,rmSync,existsSync,openSync,closeSync,writeFileSync,fsyncSync,lstatSync,readdirSync} from 'node:fs';
import {join,basename} from 'node:path';
import {seal,unseal,maxDumpBytes} from '../backup-crypto.mjs';
import {transform} from '../../apps/zalo-personal/vault.mjs';

export const slotId=()=>randomBytes(12).toString('hex');
export const isSlot=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
export function check(ok,code){if(!ok)throw new LocalError(code);}
export class LocalError extends Error{}
export function fresh(mode,seed=randomBytes(32).toString('hex')){
 return validate({v:1,mode,seed,active:null,previous:null},mode);
}
function validate(s,mode){
 check(['PERSONAL','DEMO'].includes(mode)&&s?.v===1&&s.mode===mode&&typeof s.seed==='string'&&/^[0-9a-f]{64}$/.test(s.seed),'PROFILE_INVALID');
 check([s.active,s.previous].every(x=>x===null||isSlot(x))&&(!s.previous||(s.active&&s.active!==s.previous)),'PROFILE_SLOTS_INVALID');
 return s;
}
export function derive(s,purpose){
 validate(s,s.mode);
 return Buffer.from(hkdfSync('sha256',Buffer.from(s.seed,'hex'),'AutoTutor/G158/v1/'+s.mode,purpose,32)).toString('hex');
}
export function atomic(path,data){
 const tmp=path+'.'+slotId()+'.tmp';
 try{
  const fd=openSync(tmp,'wx',0o600);
  try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
  renameSync(tmp,path);
 }finally{rmSync(tmp,{force:true});}
}
// The local profile never contains a Dashboard password or a Zalo session.
export function profile(root,mode,codec=transform){
 mkdirSync(root,{recursive:true,mode:0o700});
 const path=join(root,'profile.bin');
 return {
  load(){
   if(!existsSync(path))return null;
   try{
    check(lstatSync(path).isFile()&&lstatSync(path).size<32768,'PROFILE_SIZE');
    return validate(JSON.parse(codec(readFileSync(path),false).toString('utf8')),mode);
   }catch{throw new LocalError('PROFILE_LOCKED_OR_CORRUPT');}
  },
  save(next){
   const buf=Buffer.from(JSON.stringify(validate(next,mode)));
   const protectedBytes=codec(buf,true);
   check(codec(protectedBytes,false).equals(buf),'PROFILE_ROUNDTRIP');
   atomic(path,protectedBytes);
  }
 };
}
export function readBackup(file,s){
 const info=lstatSync(file);
 check(info.isFile()&&info.size>40&&info.size<=maxDumpBytes+4096,'INVALID_BACKUP_SIZE');
 try{
  const result=unseal(readFileSync(file),derive(s,'postgres-archive'));
  check(result.manifest.source==='tutor_dev','INVALID_BACKUP');
  return result;
 }catch{throw new LocalError('BACKUP_DAMAGED_WRONG_PROFILE_OR_KEY');}
}
const autoPattern=/^auto-[0-9TZ-]{24}-[a-f0-9]{24}\.zatbak$/;
export function backups(root,s,db){
 const folder=join(root,'backups');
 mkdirSync(folder,{recursive:true,mode:0o700});
 const state={lastAt:null,lastName:null,running:false,failed:false};
 const files=()=>readdirSync(folder).filter(n=>autoPattern.test(n)||/^manual-[0-9TZ-]{24}-[a-f0-9]{24}\.zatbak$/.test(n))
  .filter(n=>lstatSync(join(folder,n)).isFile()).sort((a,b)=>b.slice(b.indexOf('-')+1).localeCompare(a.slice(a.indexOf('-')+1)));
 const newest=files()[0];
 if(newest)try{
  state.lastAt=readBackup(join(folder,newest),s).manifest.createdAt;state.lastName=newest;
 }catch{state.failed=true;}
 let running;
 async function create(manual){
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  const name=(manual?'manual-':'auto-')+stamp+'-'+slotId()+'.zatbak';
  const full=join(folder,name);
  const dump=await db.dump();
  atomic(full,seal(dump,'tutor_dev',derive(s,'postgres-archive')));
  const checkFile=readBackup(full,s);
  check(checkFile.dump.equals(dump),'BACKUP_READBACK_FAILED');
  Object.assign(state,{lastAt:checkFile.manifest.createdAt,lastName:name,failed:false});
  if(!manual){
   // Keep the newest 14 automatic copies. Never purge a manual, foreign or damaged file.
   for(const old of files().filter(f=>autoPattern.test(f)).slice(14)){
    const path=join(folder,old);
    try{readBackup(path,s);rmSync(path);}catch{/* preserve unknown files */}
   }
  }
  return full;
 }
 function run(manual=false){
  if(running)return manual?running.then(()=>run(true)):running;
  state.running=true;
  running=create(manual).catch(e=>{state.failed=true;throw e;}).finally(()=>{running=null;state.running=false;});
  return running;
 }
 return {status:()=>({...state}),run,wait:()=>running};
}
