import {readFileSync,writeFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,renameSync,unlinkSync} from 'node:fs';import {join,dirname,resolve,basename} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash,randomUUID} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const manifest={
  "apps/customer-web/server.mjs": {
    "old": [
      "24a58d87fe6af512fc2d3f25e2bb4a4b18d0ba3532fd5491dd57aade2aeabd13"
    ],
    "new": "45ba34cd8dcc6b03b5af84e8493ea2273ea6136f3e1354fe0a3c6373417485bd"
  },
  "apps/customer-web/public/app.js": {
    "old": [
      "02d5f390b769fb470886d359fd539aeb01b2e73257a4be58ac529316c3b297f0"
    ],
    "new": "be5f7805d2fd2b84d0b02d4a1346dea2cc70b88b28c2ad6f2b6125ab2b18a634"
  },
  "apps/customer-web/public/index.html": {
    "old": [
      "55137478a9ae1c7947d596ee35393d4d2b81f4d5d154ed8d98d1f84507063c4e",
      "954549900066983cfedab38267c2c51c08b570ced7f9080a9653110087549642"
    ],
    "new": "b414e0f9435939a6505308877abb27cd78168f4bea7dd1e0b75ea7c8e3adfe3c"
  },
  "apps/customer-web/public/style.css": {
    "old": [
      "43bd0343e8693d9cf579dfd2ddda8606f16ff1b79288f80afcd8dfca57e3c91f",
      "bb0e44acbc73c3486dc102ca3d1f6971ac792f84fbfccc54f72cf111905757f8"
    ],
    "new": "8e569be26562ff6216a054e27532510a2fdd2dd9d1c782ef0acc6fe51d3448e4"
  },
  "apps/customer-web/public/manifest.webmanifest": {
    "old": [
      "7477201749a0da647e93b42a3bb7a33a19fdc38540591265bf243e3cafc5d287",
      "cef21d4b07f78c751c3d4b14946d33a93df1e4050f9a1873d41a98ea63095aaa"
    ],
    "new": "cd7d5c47c32392a23304b6fc69c97b7f19af1078ffce298d713979cf073492fd"
  },
  "apps/customer-web/public/teaching.js": {
    "old": [],
    "new": "d0a389436dbeeafab8c7a09fa288b3a7f34e710209f8a7c98103e6ebb3bda271"
  },
  "scripts/g14c2-demo.mjs": {
    "old": [],
    "new": "98dccaf44294d445a46d228245c4b58741d83d8faf5f705cd0d171a28b073b2b"
  },
  "scripts/test-g14c2.ps1": {
    "old": [],
    "new": "5497abe81c386dbbb24feac92387eb22d766516fd34ebaf363641a50e99ac8d8"
  },
  "tests/g14c2-web.test.mjs": {
    "old": [],
    "new": "ea040854416e9db2b93b3e7a842ee2540a3fbe1146b90e7a93e08ba540ace658"
  },
  "docs/G14C2/README.md": {
    "old": [],
    "new": "bc03a3157fa7fae3a91bcaad44f7c4791642bb1d6e24fed8e2440320494ae02c"
  }
};
const digest=b=>createHash('sha256').update(b).digest('hex'),norm=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'));
function safe(base,rel){let p=base;for(const x of rel.split('/')){if(!x||x==='..'||x==='.')throw Error('Invalid path');p=join(p,x);if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('Linked path refused: '+rel);}return p;}
export function plan(base,payloadRoot=root){const changes=[];for(const [rel,h] of Object.entries(manifest)){const target=safe(base,rel),bytes=readFileSync(safe(payloadRoot,'updates/g14c2/files/'+rel));if(digest(bytes)!==h.new)throw Error('Payload checksum: '+rel);const old=existsSync(target)?readFileSync(target):null;if(old&&digest(norm(old))===h.new)continue;if(old&&!h.old.includes(digest(norm(old))))throw Error('Local edit refused: '+rel);if(!old&&h.old.length)throw Error('Install G14C.1 first: '+rel);changes.push({rel,target,old,bytes});}return changes;}
export function apply(base,payloadRoot=root){const changes=plan(base,payloadRoot);if(!changes.length)return {count:0,backup:null};const backup=mkdtempSync(join(dirname(base),basename(base)+'-g14c2-backup-'));for(const x of changes)if(x.old){const p=safe(backup,x.rel);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,x.old,{flag:'wx'});}const done=[];try{for(const x of changes){if(x.old?!existsSync(x.target)||!readFileSync(x.target).equals(x.old):existsSync(x.target))throw Error('Concurrent change: '+x.rel);mkdirSync(dirname(x.target),{recursive:true});const tmp=x.target+'.tmp-'+randomUUID();try{if(x.old){writeFileSync(tmp,x.bytes,{flag:'wx'});renameSync(tmp,x.target);}else writeFileSync(x.target,x.bytes,{flag:'wx'});}finally{if(existsSync(tmp))unlinkSync(tmp);}done.push(x);}}catch(e){for(const x of done.reverse())if(existsSync(x.target)&&readFileSync(x.target).equals(x.bytes)){if(x.old)writeFileSync(x.target,x.old);else unlinkSync(x.target);}throw e;}return {count:done.length,backup};}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{if(process.argv.slice(2).some(x=>x!=='--apply'))throw Error('Unknown option');if(process.argv.includes('--apply'))console.log(JSON.stringify(apply(root)));else console.log('Preview: '+plan(root).map(x=>x.rel).join('\n'));}catch(e){console.error(e.message);process.exitCode=1;}}
