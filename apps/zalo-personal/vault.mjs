// DPAPI CurrentUser. Only protect new sessions created here with an explicit local opt-in.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {join,dirname,isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';
function file(){
 if(process.platform!=='win32'||!isAbsolute(process.env.LOCALAPPDATA||'.'))throw Error('WINDOWS_REQUIRED');
 return join(process.env.LOCALAPPDATA,'AutoTutor','G157','personal-v1.bin');
}
export function transform(input,protect){
 if(process.platform!=='win32')throw Error('WINDOWS_REQUIRED');
 const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const code="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+
   "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());"+
   "$o=[System.Security.Cryptography.ProtectedData]::"+(protect?'Protect':'Unprotect')+
   "($b,[Text.Encoding]::UTF8.GetBytes('AutoTutor/G157/v1'),[System.Security.Cryptography.DataProtectionScope]::CurrentUser);"+
   "[Console]::Out.Write([Convert]::ToBase64String($o))";
 const r=spawnSync(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',code],{
  windowsHide:true,input:input.toString('base64'),maxBuffer:1024*1024,timeout:10000,stdio:['pipe','pipe','ignore']
 });
 if(r.status!==0||!r.stdout?.length)throw Error('VAULT_UNAVAILABLE');
 return Buffer.from(r.stdout.toString('ascii').trim(),'base64');
}
export function readVault(){
 const path=file();
 if(!existsSync(path))return null;
 const value=JSON.parse(transform(readFileSync(path),false).toString('utf8'));
 if(value?.v!==1||!value.session||!Array.isArray(value.groups))throw Error('VAULT_INVALID');
 return value;
}
export function saveVault(value){
 const path=file(),temp=path+'.'+randomUUID();
 const encrypted=transform(Buffer.from(JSON.stringify({...value,v:1})),true);
 mkdirSync(dirname(path),{recursive:true});
 try{writeFileSync(temp,encrypted,{flag:'wx',mode:0o600});renameSync(temp,path);}
 finally{rmSync(temp,{force:true});}
}
export function forgetVault(){rmSync(file(),{force:true});}
export function hasVault(){return process.platform==='win32'&&existsSync(file());}
