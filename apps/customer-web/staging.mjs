import {createWeb} from './server.mjs';
import {readStagingConfig} from './staging-policy.mjs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export function createStagingWeb(config){return createWeb({apiPort:config.apiPort,staging:config});}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const config=readStagingConfig(process.env),server=createStagingWeb(config);
  server.on('error',()=>{console.error('Staging listener failed');process.exitCode=1;});
  server.listen(config.port,'127.0.0.1',()=>console.log(JSON.stringify({event:'staging_https_ready',origin:config.origin,clientCertificateRequired:true,providerIngress:false})));
  const stop=()=>{server.close();server.closeAllConnections();};process.once('SIGINT',stop);process.once('SIGTERM',stop);
 }catch{console.error('Staging configuration refused');process.exitCode=1;}
}
