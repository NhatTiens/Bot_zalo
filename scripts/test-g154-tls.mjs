// Real TLS handshake + route restrictions. Ephemeral certificates, no actual provider.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkServerIdentity} from 'node:tls';import http from 'node:http';import https from 'node:https';import net from 'node:net';
import {once} from 'node:events';
import {makePki} from './g154-pki.mjs';
import {stagingTls} from '../apps/customer-web/staging-policy.mjs';
import {createStagingWeb} from '../apps/customer-web/staging.mjs';
export const bind=async server=>{server.listen(0,'127.0.0.1');await once(server,'listening');return server.address().port;};
export async function freePort(){const s=net.createServer();const p=await bind(s);await new Promise(r=>s.close(r));return p;}
export const close=async s=>{if(s?.listening){s.closeAllConnections?.();await new Promise(r=>s.close(r));}};
export async function exerciseTls(apiPort,exercise){
 const root=mkdtempSync(join(tmpdir(),'zat-g154-'));let gateway;
 try{
  const paths=makePki(join(root,'trusted')),other=makePki(join(root,'untrusted')),read=p=>readFileSync(p);
  const certs={key:read(paths.key),cert:read(paths.cert),ca:read(paths.ca)},client={ca:certs.ca,key:read(paths.clientKey),cert:read(paths.clientCert)};
  const port=await freePort(),config=stagingTls({...certs,port,apiPort});assert.throws(()=>stagingTls({...certs,key:read(other.key),port,apiPort}));assert.throws(()=>stagingTls({...certs,ca:read(other.ca),port,apiPort}));
  gateway=createStagingWeb(config);gateway.listen(port,'127.0.0.1');await once(gateway,'listening');
  const origin=config.origin;
  function request(path,method='GET',body,headers={},credentials=client){
   return new Promise((resolve,reject)=>{const bytes=body===undefined?undefined:Buffer.from(typeof body==='string'?body:JSON.stringify(body));const req=https.request(origin+path,{method,...credentials,rejectUnauthorized:true,checkServerIdentity:(_,cert)=>checkServerIdentity('127.0.0.1',cert),agent:false,timeout:8000,headers:{...(method!=='GET'?{origin,'content-type':'application/json'}:{}),...(bytes?{'content-length':bytes.length}:{}),...headers}},res=>{const data=[];res.on('data',x=>data.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(data).toString()}));res.on('error',reject);});req.on('timeout',()=>req.destroy(Error('TLS request timeout')));req.on('error',reject);req.end(bytes);});
  }
  await assert.rejects(request('/','GET',undefined,{}, {ca:certs.ca}),'Missing client certificate must fail');
  await assert.rejects(request('/','GET',undefined,{}, {ca:certs.ca,key:read(other.clientKey),cert:read(other.clientCert)}),'Untrusted client must fail');
  await assert.rejects(request('/','GET',undefined,{}, {ca:read(other.ca),key:client.key,cert:client.cert}),'Wrong server CA must fail');
  await assert.rejects(request('/','GET',undefined,{}, {ca:certs.ca,key:certs.key,cert:certs.cert}),'Server certificate is not a client certificate');

  const home=await request('/');assert.equal(home.status,200);assert.ok(home.headers['strict-transport-security']);assert.ok(home.headers['content-security-policy']);assert.equal(home.headers['cache-control'],'no-store');
  for(const [path,method] of [['/api/v1/integrations/zalo/webhook','POST'],['/api/global-gate','POST'],['/health/ready','GET'],['/docs-json','GET'],['/api/v1/meta','GET'],['/api/v1/%2e%2e/admin','GET']])assert.equal((await request(path,method,method==='POST'?{}:undefined)).status,404,path);
  for(const headers of [{host:'invalid.example'},{origin:'https://invalid.example'},{'sec-fetch-site':'cross-site'},{'x-forwarded-for':'127.0.0.1'},{'content-encoding':'gzip'}])assert.equal((await request('/api/v1/auth/login','POST',{},headers)).status,403);
  assert.equal((await request('/api/v1/auth/login','POST','x'.repeat(65537))).status,413);
  assert.equal((await request('/api/v1/auth/login','POST','{broken')).status,400);
  await exercise(request);
  return {tls:true,clientCertRequired:true,invalidClientDenied:true,wrongServerCaDenied:true,serverCertAsClientDenied:true,hostOriginVerified:true,providerAndAdminRoutesDenied:true,maxBodyEnforced:true};
 }finally{await close(gateway);rmSync(root,{recursive:true,force:true});}
}
import {fileURLToPath} from 'node:url';import {resolve} from 'node:path';
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let calls=0;const upstream=http.createServer(async(req,res)=>{calls++;assert.equal(req.url,'/api/v1/auth/login');assert.equal(req.method,'POST');assert.equal(req.headers['x-forwarded-for'],undefined);for await(const _ of req){}res.writeHead(200,{'content-type':'application/json'});res.end('{"synthetic":true}');});
 try{const port=await bind(upstream);const result=await exerciseTls(port,async request=>{const r=await request('/api/v1/auth/login','POST',{synthetic:true});assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.body),{synthetic:true});assert.equal(calls,1);});console.log(JSON.stringify({event:'g154_tls_pass',...result}));}finally{await close(upstream);}
}
