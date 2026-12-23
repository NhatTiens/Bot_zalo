// Ephemeral private PKI exclusively for local test/staging rehearsal. Never commit generated material.
import {mkdirSync,writeFileSync,chmodSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export function makePki(dir,openssl=process.env.G154_OPENSSL??'openssl'){
 mkdirSync(dir,{mode:0o700}); // refuses an existing directory
 const at=name=>join(dir,name);const run=(...args)=>{const r=spawnSync(openssl,args,{stdio:'ignore',windowsHide:true,timeout:30000});if(r.error||r.status!==0)throw Error('OpenSSL PKI generation failed (install OpenSSL or set G154_OPENSSL to its executable path)');};
 const conf=at('pki.cnf');writeFileSync(conf,'[req]\ndistinguished_name=dn\n[dn]\n[ca]\nbasicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign,cRLSign\n[server]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:127.0.0.1\n[client]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=clientAuth\n',{mode:0o600});
 run('req','-new','-x509','-newkey','rsa:2048','-nodes','-keyout',at('ca.key'),'-out',at('ca.pem'),'-sha256','-days','7','-subj','/CN=G154 Local Test CA','-config',conf,'-extensions','ca');
 for(const type of ['server','client']){
  run('req','-new','-newkey','rsa:2048','-nodes','-keyout',at(type+'.key'),'-out',at(type+'.csr'),'-subj','/CN=G154 '+type,'-config',conf);
  run('x509','-req','-in',at(type+'.csr'),'-CA',at('ca.pem'),'-CAkey',at('ca.key'),'-set_serial','0x'+randomBytes(16).toString('hex'),'-out',at(type+'.pem'),'-days','2','-sha256','-extfile',conf,'-extensions',type);
 }
 for(const type of ['ca','server','client'])chmodSync(at(type+'.key'),0o600);
 return {ca:at('ca.pem'),cert:at('server.pem'),key:at('server.key'),clientCert:at('client.pem'),clientKey:at('client.key')};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const path=process.argv[2];if(!path||existsSync(path))throw Error('Specify a new private directory');makePki(resolve(path));console.log('Synthetic local TLS certificates created. Keep private and delete after testing.');}catch(e){console.error(e.message);process.exitCode=1;}
}
