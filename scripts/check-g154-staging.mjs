// A second-terminal TLS probe, never imports the local CA into the OS trust store.
import https from 'node:https';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {stagingPort} from '../apps/customer-web/staging-policy.mjs';
const port=stagingPort(process.argv[2]),dir=process.argv[3];assert.ok(dir&&process.argv.length===4);
const ca=readFileSync(join(dir,'ca.pem')),cert=readFileSync(join(dir,'client.pem')),key=readFileSync(join(dir,'client.key'));
function check(path,client){return new Promise((resolve,reject)=>{const req=https.get({host:'127.0.0.1',port,path,ca,...(client?{cert,key}:{}),rejectUnauthorized:true,agent:false,timeout:5000},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});req.on('timeout',()=>req.destroy(Error('Timeout')));req.on('error',reject);});}
await assert.rejects(check('/',false));assert.equal(await check('/',true),200);assert.equal(await check('/api/v1/users/me',true),401);assert.equal(await check('/api/v1/integrations/zalo/webhook',true),404);console.log('G15.4 PRIVATE HTTPS PASS: trusted client, missing client rejected, application login required, webhook disabled.');
