import {mkdir,writeFile,lstat,chmod} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
export type Mail={to:string;kind:'VERIFY'|'RESET';token:string;expiresAt:Date};
// Never send mail or expose proof via API/log. Local development operator only.
export async function deliverDevMail(mail:Mail){const dir=resolve('data','dev-mail');await mkdir(dir,{recursive:true,mode:0o700});const info=await lstat(dir);if(!info.isDirectory()||info.isSymbolicLink())throw Error('Invalid mail spool');if(process.platform!=='win32')await chmod(dir,0o700);await writeFile(join(dir,`${randomUUID()}.json`),JSON.stringify(mail),{flag:'wx',mode:0o600});}
