import {createApp,openapi} from './bootstrap';
import {writeFileSync} from 'node:fs';
async function main(){const app=await createApp();try{writeFileSync('openapi.generated.json',JSON.stringify(openapi(app),null,2)+'\n');}finally{await app.close();}}
main().catch(()=>{console.error('OpenAPI generation failed');process.exitCode=1;});
