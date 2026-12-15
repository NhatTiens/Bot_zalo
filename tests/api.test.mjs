import test from 'node:test';import assert from 'node:assert/strict';import {createDevServer} from '../apps/api/dev-server.mjs';
test('local HTTP smoke: health, metadata, 404, 405',async t=>{
 const s=createDevServer();await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve);});t.after(()=>new Promise(resolve=>s.close(resolve)));
 const u=`http://127.0.0.1:${s.address().port}`;
 assert.equal((await (await fetch(u+'/health/live')).json()).status,'ok');
 const meta=await (await fetch(u+'/api/v1/meta')).json();assert.equal(meta.version,'0.2.0');assert.equal(meta.phase,'G1');assert.equal(meta.productionReady,false);assert.equal(meta.integration.externalActions,false);
 assert.equal((await fetch(u+'/')).status,200);assert.equal((await fetch(u+'/missing')).status,404);assert.equal((await fetch(u+'/',{method:'POST'})).status,405);
});
