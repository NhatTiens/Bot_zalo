import {createApp} from './bootstrap';
import {readConfig} from './foundation/config';
async function main(){const config=readConfig(process.env);const app=await createApp();await app.listen(config.port,config.host);console.log(JSON.stringify({event:'startup',phase:'G10',port:config.port,externalActions:false}));}
main().catch(()=>{console.error(JSON.stringify({event:'startup_failed'}));process.exitCode=1;});
