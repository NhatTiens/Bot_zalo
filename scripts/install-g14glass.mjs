import {readFileSync,writeFileSync,mkdirSync,existsSync,lstatSync,copyFileSync,mkdtempSync,renameSync,unlinkSync} from 'node:fs';
import {resolve,dirname,join,basename} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash,randomUUID} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const manifest={
  "apps/customer-web/public/style.css": {
    "old": "43bd0343e8693d9cf579dfd2ddda8606f16ff1b79288f80afcd8dfca57e3c91f",
    "new": "bb0e44acbc73c3486dc102ca3d1f6971ac792f84fbfccc54f72cf111905757f8"
  },
  "updates/g14c/files/apps/customer-web/public/style.css": {
    "old": "43bd0343e8693d9cf579dfd2ddda8606f16ff1b79288f80afcd8dfca57e3c91f",
    "new": "bb0e44acbc73c3486dc102ca3d1f6971ac792f84fbfccc54f72cf111905757f8"
  },
  "apps/customer-web/public/index.html": {
    "old": "954549900066983cfedab38267c2c51c08b570ced7f9080a9653110087549642",
    "new": "55137478a9ae1c7947d596ee35393d4d2b81f4d5d154ed8d98d1f84507063c4e"
  },
  "updates/g14c/files/apps/customer-web/public/index.html": {
    "old": "954549900066983cfedab38267c2c51c08b570ced7f9080a9653110087549642",
    "new": "55137478a9ae1c7947d596ee35393d4d2b81f4d5d154ed8d98d1f84507063c4e"
  },
  "apps/customer-web/public/manifest.webmanifest": {
    "old": "cef21d4b07f78c751c3d4b14946d33a93df1e4050f9a1873d41a98ea63095aaa",
    "new": "7477201749a0da647e93b42a3bb7a33a19fdc38540591265bf243e3cafc5d287"
  },
  "updates/g14c/files/apps/customer-web/public/manifest.webmanifest": {
    "old": "cef21d4b07f78c751c3d4b14946d33a93df1e4050f9a1873d41a98ea63095aaa",
    "new": "7477201749a0da647e93b42a3bb7a33a19fdc38540591265bf243e3cafc5d287"
  },
  "updates/g14c/manifest.json": {
    "old": "4a9ca855e4843333a876e08e380ce21b53caccf5dcc7b4ae1753727f8bfc5743",
    "new": "16899e19cea137b8c9fc266b5d95fce9a992bcd717ef4640d092f4e93db2a26e"
  },
  "scripts/install-g14c.mjs": {
    "old": "7f985677bbaf0ea8f45f0fe9cfb786c7992f59e3a0e0e4cbe3f506ef8f3085e9",
    "new": "f94ba349a637e3d6019dba15e8a2593d1eef4450ac998512c00fd507c001d8ff"
  }
};
const digest=b=>createHash('sha256').update(b).digest('hex');const norm=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'));
function safe(base,rel){let p=base;for(const s of rel.split('/')){if(!s||s==='.'||s==='..')throw Error('Bad path');p=join(p,s);if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('Linked path refused: '+rel);}return p;}
export function plan(base,payloadRoot=root){const changes=[];for(const [rel,h] of Object.entries(manifest)){const target=safe(base,rel),newBytes=readFileSync(safe(payloadRoot,'updates/g14glass/files/'+rel));if(digest(newBytes)!==h.new)throw Error('Payload checksum: '+rel);if(!existsSync(target)||!lstatSync(target).isFile())throw Error('Install G14C.1 first: '+rel);const old=readFileSync(target),sha=digest(norm(old));if(sha===h.new)continue;if(sha!==h.old)throw Error('Local edit refused: '+rel);changes.push({rel,target,old,newBytes});}return changes;}
export function apply(base,payloadRoot=root){const changes=plan(base,payloadRoot);if(!changes.length)return {count:0,backup:null};const backup=mkdtempSync(join(dirname(base),basename(base)+'-glass-backup-'));for(const x of changes){const f=safe(backup,x.rel);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,x.old,{flag:'wx'});}const done=[];try{for(const x of changes){if(!readFileSync(x.target).equals(x.old))throw Error('Concurrent change: '+x.rel);const tmp=x.target+'.glass-'+randomUUID();try{writeFileSync(tmp,x.newBytes,{flag:'wx'});renameSync(tmp,x.target);}finally{if(existsSync(tmp))unlinkSync(tmp);}done.push(x);}}catch(e){for(const x of done.reverse()){if(readFileSync(x.target).equals(x.newBytes))writeFileSync(x.target,x.old);}throw e;}return {count:changes.length,backup};}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{if(process.argv.slice(2).some(a=>a!=='--apply'))throw Error('Unknown option');if(process.argv.includes('--apply'))console.log(JSON.stringify(apply(root)));else console.log('Preview: '+plan(root).map(x=>x.rel).join('\n'));}catch(e){console.error(e.message);process.exitCode=1;}}
