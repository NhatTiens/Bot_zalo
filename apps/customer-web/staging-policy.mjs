// Staging is an isolated, synthetic-only loopback TLS surface. No forwarded IP trust.
import {readFileSync,statSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {X509Certificate} from 'node:crypto';
import {createSecureContext} from 'node:tls';
export function stagingPort(value){if(!/^\d{4,5}$/.test(String(value))||Number(value)<1024||Number(value)>65535)throw Error('Invalid staging port');return Number(value);}
export function stagingFlags(env){
 for(const [k,v] of Object.entries({G154_STAGING:'true',APP_ENV:'test',EXTERNAL_ACTIONS:'false',PUSH_ENABLED:'false',ZALO_WEBHOOK_ENABLED:'false',G15_GMF_AUTHORIZED:'false',DOCS_ENABLED:'false'}))if(env[k]!==v)throw Error('Staging requires synthetic-only flags');
 if(env.HOST&&env.HOST!=='127.0.0.1')throw Error('Staging API must remain on loopback');
}
function pem(path){if(typeof path!=='string'||!isAbsolute(path)||!statSync(path).isFile()||statSync(path).size>65536)throw Error('Invalid TLS material file');return readFileSync(path);}
export function stagingTls({key,cert,ca,port,apiPort}){
 port=stagingPort(port);apiPort=stagingPort(apiPort);if(apiPort===port)throw Error('Distinct TLS and API ports required');
 const leaf=new X509Certificate(cert),authority=new X509Certificate(ca),now=Date.now(),valid=c=>Date.parse(c.validFrom)<=now&&Date.parse(c.validTo)>now;
 if(!valid(leaf)||!valid(authority)||!authority.ca||leaf.ca||leaf.checkIP('127.0.0.1')!=='127.0.0.1'||!leaf.verify(authority.publicKey))throw Error('Invalid staging server certificate');
 const tls={key,cert,ca,minVersion:'TLSv1.2',requestCert:true,rejectUnauthorized:true};
 createSecureContext(tls); // Reject unusable or mismatched key/cert before listening.
 return Object.freeze({port,apiPort,origin:'https://127.0.0.1:'+port,tls:Object.freeze(tls)});
}
export function readStagingConfig(env){
 stagingFlags(env);
 return stagingTls({port:env.G154_HTTPS_PORT??3443,apiPort:env.G154_API_PORT??3000,key:pem(env.G154_TLS_KEY_FILE),cert:pem(env.G154_TLS_CERT_FILE),ca:pem(env.G154_CLIENT_CA_FILE)});
}
// Fixed process-wide limits for a small, single-instance staging service. No unbounded per-IP map.
export function createStagingBudget({maxActive=12,maxRequests=240,windowMs=60000,now=Date.now}={}){
 let active=0,count=0,since=now();
 return {acquire(){const t=now();if(t-since>=windowMs||t<since){since=t;count=0;}if(count>=maxRequests||active>=maxActive)return null;count++;active++;let released=false;return ()=>{if(!released){released=true;active--;}};}};
}
export function validStagingHeaders(req,origin){
 if(req.socket.remoteAddress!=='127.0.0.1'||!req.socket.encrypted||!req.socket.authorized)return false;
 const headers=req.headers;
 if(headers.host!==new URL(origin).host||headers.origin&&headers.origin!==origin||headers['sec-fetch-site']&&!['same-origin','none'].includes(headers['sec-fetch-site']))return false;
 for(const k of ['host','origin','authorization','x-workspace-id','if-match','idempotency-key','content-type','content-length','transfer-encoding'])if((req.headersDistinct?.[k]?.length??0)>1)return false;
 if(headers['content-encoding']&&headers['content-encoding']!=='identity')return false;
 if(Object.keys(headers).some(k=>k==='forwarded'||k.startsWith('x-forwarded-')))return false;
 return true;
}
