import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {backups,profile,readBackup,slotId,fresh,derive} from '../scripts/g158/storage.mjs';
import {lifecycle} from '../scripts/g158/lifecycle.mjs';
import {cleanEnv,command,urls} from '../scripts/g158/docker.mjs';
import {flags} from '../scripts/g158/server.mjs';
import {personalRuntime,personalCommand} from '../apps/api/src/integration/personal.ts';
import {createBridge} from '../apps/zalo-personal/bridge.mjs';
import {groupKey} from '../apps/zalo-personal/source.mjs';

const temp=t=>{
 const root=mkdtempSync(join(tmpdir(),'g158-synthetic-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));return root;
};
const fixture=Buffer.from('PGDMP-test-synthetic-private-record');
const synthetic={dump:async()=>fixture};
test('Windows Compose discovery survives the G15.8 environment filter without forwarding secrets',async()=>{
 const keys=['ProgramFiles','G156_BOT_TOKEN','DATABASE_URL','POSTGRES_PASSWORD','TUTOR_APP_PASSWORD'];
 const old=keys.map(k=>process.env[k]);
 let env;
 try{
  for(const k of keys)process.env[k]='synthetic-private-value';
  process.env.ProgramFiles='C:\\Program Files';
  env=cleanEnv();
 }finally{
  keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});
 }
 assert.equal(env.ProgramFiles,'C:\\Program Files');
 for(const k of keys.slice(1))assert.ok(!(k in env));
 const result=await command(process.execPath,['-e','process.stdout.write(process.env.ProgramFiles)'],env,'CHILD_FAILED');
 assert.equal(result.toString(),env.ProgramFiles);
});
test('Compose startup diagnostics classify failures and never print private stderr',async()=>{
 const script='console.error(process.argv[1], "synthetic-private-value");process.exitCode=1';
 for(const [reason,code] of [
  ['Ports are not available: exposing port TCP 127.0.0.1:55482','DB_PORT_IN_USE_OR_RESERVED'],
  ['bind: An attempt was made to access a socket in a way forbidden by its access permissions.','DB_PORT_IN_USE_OR_RESERVED'],
  ['no space left on device','DOCKER_DISK_FULL'],['Mounts denied','DB_MOUNT_FAILED'],
  ['failed to resolve reference postgres:16','DB_IMAGE_PULL_FAILED'],
  ['container example is unhealthy','DB_CONTAINER_NOT_READY'],['unexpected','DB_START_FAILED']
 ]){
  await assert.rejects(command(process.execPath,['-e',script,reason],cleanEnv(),'DB_START_FAILED'),{message:code});
 }
 await assert.rejects(command(process.execPath,['-e',script,'address already in use'],cleanEnv(),'DOCKER_COMPOSE_UNAVAILABLE'),{message:'DOCKER_COMPOSE_UNAVAILABLE'});
});
test('archive tamper, wrong mode, unrelated profile and foreign recovery key fail closed',async t=>{
 const root=temp(t),s=fresh('DEMO'),b=backups(root,s,synthetic);
 const file=await b.run(true),bytes=readFileSync(file);
 assert.ok(!bytes.includes(fixture));assert.ok(!bytes.includes(s.seed));
 assert.deepEqual(readBackup(file,fresh('DEMO',s.seed)).dump,fixture);
 assert.throws(()=>readBackup(file,fresh('PERSONAL',s.seed)));
 assert.throws(()=>readBackup(file,fresh('DEMO')));
 assert.equal(backups(root,s,synthetic).status().lastName,b.status().lastName);
 bytes[bytes.length-1]^=1;writeFileSync(file,bytes);
 assert.throws(()=>readBackup(file,s));assert.ok(backups(root,s,synthetic).status().failed);
});
test('manual backups survive retention, only this profile owns automatic copies',async t=>{
 const root=temp(t),s=fresh('DEMO'),copies=backups(root,s,synthetic);
 const manual=await copies.run(true);
 const other=await backups(root,fresh('DEMO'),synthetic).run();
 for(let i=0;i<16;i++)await copies.run();
 assert.ok(existsSync(manual));assert.ok(existsSync(other));
 const autos=readdirSync(join(root,'backups')).filter(n=>n.startsWith('auto-')&&!other.endsWith(n));
 assert.equal(autos.length,14);
});
test('failed backup keeps the last verified copy. Concurrent automatic operations share one dump',async t=>{
 let n=0;
 const copies=backups(temp(t),fresh('DEMO'),{dump:async()=>{if(n++)throw Error('offline');return fixture;}});
 const [a,b]=await Promise.all([copies.run(),copies.run()]);
 assert.equal(a,b);assert.equal(n,1);await assert.rejects(copies.run());
 assert.ok(copies.status().failed);assert.ok(existsSync(a));assert.ok(a.endsWith(copies.status().lastName));
});
test('profile and volume validation, isolation across roles, modes and generations',t=>{
 const root=temp(t);
 // Synthetic reversible transport only. Real Windows uses DPAPI, tested separately.
 const codec=bytes=>Buffer.from(bytes).reverse();
 const p=profile(root,'DEMO',codec),s=fresh('DEMO');s.active=slotId();p.save(s);
 assert.deepEqual(p.load(),s);
 assert.throws(()=>profile(root,'PERSONAL',codec).load());
 assert.throws(()=>p.save({...s,previous:s.active}));
 assert.throws(()=>urls(s,'../other',55482));assert.throws(()=>urls(s,s.active,80));
 assert.notEqual(urls(s,s.active,55482).app,urls(s,s.active,55482).migrator);
 assert.notEqual(urls(s,s.active,55482).app,urls(s,slotId(),55482).app);
 assert.notEqual(derive(s,'guardian'),derive(s,'postgres-archive'));
 writeFileSync(join(root,'profile.bin'),'broken');assert.throws(()=>p.load(),/CORRUPT/);
});
test('missing volume, missing rollback, damaged restore and reinitialization never create an empty owner',async t=>{
 const root=temp(t),s=fresh('DEMO');s.active=slotId();
 const store={load:()=>s,save:()=>assert.fail('incorrect save')};
 let calls=0;
 const run=lifecycle({root,mode:s.mode,store,driver:{open:async(_,id,create)=>{calls++;assert.equal(id,s.active);assert.equal(create,false);throw Error('missing');}}});
 await assert.rejects(run.use(()=>{}),/missing/);
 await assert.rejects(run.setup('synthetic-pass'),/ALREADY/);
 await assert.rejects(run.rollback(),/NO_PREVIOUS/);
 const path=join(root,'damaged');writeFileSync(path,Buffer.alloc(512));
 await assert.rejects(run.restore(path),/DAMAGED/);
 assert.equal(calls,1);
});
test('durable runtime requires development, dedicated loopback database and no other source',()=>{
 const old={...process.env};
 try{
  delete process.env.G157_MODE;
  const base=flags('DEMO','postgresql://tutor_app:fake@127.0.0.1:55482/tutor_dev','fake');
  Object.assign(process.env,base);
  assert.ok(personalRuntime(true));assert.equal(personalRuntime(false),false);
  for(const patch of [{G157_MODE:'DEMO'},{APP_ENV:'test'},{HOST:'0.0.0.0'},{G157_LOCAL_DISPOSABLE:'true'},{G154_STAGING:'true'},{G156_BOT_ENABLED:'true'},{PUSH_ENABLED:'true'},{DATABASE_URL:base.DATABASE_URL.replace('dev','test')}]){
   delete process.env.G157_MODE;Object.assign(process.env,base,patch);assert.equal(personalRuntime(true),false);
  }
  assert.equal(personalCommand({action:'backup'}).action,'backup');
  for(const cmd of [{action:'backup',file:'file'},{action:'rollback'},{action:'restore'},{action:'reset'},{action:'key'}])assert.throws(()=>personalCommand(cmd));
 }finally{for(const key of Object.keys(process.env))if(!(key in old))delete process.env[key];Object.assign(process.env,old);}
});
test('DB choices override stale cached choices and are intersected with current group membership',()=>{
 const child=Object.assign(new EventEmitter(),{kill(){},connected:true,send(){}});
 const bridge=createBridge({spawn:()=>child});
 const [a,b,c]=['1','2','3'].map(id=>groupKey('555',id));
 bridge.connect(true,[a,c]);
 child.emit('message',{kind:'groups',items:[{name:'A',key:a},{name:'B',key:b}],suggested:[b],tag:'fake',missing:0});
 assert.deepEqual(bridge.snapshot().selected,[a]);assert.equal(bridge.snapshot().phase,'READY');bridge.disconnect();
});
test('Windows profile DPAPI recovery and atomic replacement',{skip:process.platform!=='win32'},t=>{
 const path=temp(t),s=fresh('DEMO');s.active=slotId();const store=profile(path,'DEMO');
 store.save(s);assert.deepEqual(store.load(),s);
 assert.ok(!readFileSync(join(path,'profile.bin')).includes(s.seed));
 const next={...s,active:slotId(),previous:s.active};store.save(next);assert.deepEqual(store.load(),next);
});
