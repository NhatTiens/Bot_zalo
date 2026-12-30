import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {maxDumpBytes} from '../backup-crypto.mjs';
import {check,derive,isSlot,LocalError} from './storage.mjs';
export const repo=fileURLToPath(new URL('../../',import.meta.url));
// Compose can include credentials and local paths in stderr. Return fixed codes only.
function startError(err,stderr){
 if(err.killed||err.code==='ETIMEDOUT')return 'DB_START_TIMEOUT';
 const text=String(stderr);
 if(/ports? (?:are |is )?not available|port is already allocated|address already in use|bind: .*forbidden by its access permissions/i.test(text))return 'DB_PORT_IN_USE_OR_RESERVED';
 if(/no space left on device|not enough space on the disk/i.test(text))return 'DOCKER_DISK_FULL';
 if(/mounts denied|invalid mount config|error while creating mount source path|not a directory/i.test(text))return 'DB_MOUNT_FAILED';
 if(/pull access denied|failed to (?:pull|resolve reference)|error getting credentials|manifest unknown|toomanyrequests/i.test(text))return 'DB_IMAGE_PULL_FAILED';
 if(/unhealthy|container .+ exited|dependency failed to start/i.test(text))return 'DB_CONTAINER_NOT_READY';
 return 'DB_START_FAILED';
}
export function command(exe,args,env,code,input,timeout=120000){
 return new Promise((resolve,reject)=>{
  const child=execFile(exe,args,{cwd:repo,env,encoding:'buffer',maxBuffer:maxDumpBytes+4096,windowsHide:true,timeout},
   (err,stdout,stderr)=>{
    if(!err)return resolve(stdout);
    reject(new LocalError(code==='DB_START_FAILED'?startError(err,stderr):code));
   });
  child.stdin.on('error',()=>{});
  child.stdin.end(input);
 });
}
export function urls(state,slot,port){
 check(isSlot(slot)&&Number.isInteger(port)&&port>=1024&&port<=65535,'INVALID_TARGET');
 const app=derive(state,'app/'+slot),migrator=derive(state,'migrator/'+slot);
 const host='@127.0.0.1:'+port+'/tutor_dev';
 return {app,migrator,adminUrl:'postgresql://tutor_migrator:'+migrator+host,
  runtimeUrl:'postgresql://tutor_app:'+app+host+'?schema=public&connection_limit=5&pool_timeout=2&connect_timeout=2'};
}
export function cleanEnv(){
 const out={};
 // Windows Docker CLI searches %ProgramFiles%\Docker\cli-plugins for Compose.
 for(const key of ['PATH','PATHEXT','SystemRoot','WINDIR','SystemDrive','COMSPEC','APPDATA','LOCALAPPDATA','ProgramData','ProgramFiles','USERPROFILE','HOME','TMP','TEMP','DOCKER_CONFIG','DOCKER_CONTEXT','DOCKER_HOST','LD_LIBRARY_PATH'])
  if(process.env[key])out[key]=process.env[key];
 return out;
}
export async function localDocker(){
 const env=cleanEnv();
 const endpoint=env.DOCKER_HOST||(await command('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],env,'DOCKER_CONTEXT_UNAVAILABLE')).toString().trim();
 check(/^(npipe|unix):\/\//i.test(endpoint),'LOCAL_DOCKER_REQUIRED');
 if(env.DOCKER_CONTEXT&&env.DOCKER_HOST)throw new LocalError('AMBIGUOUS_DOCKER_CONTEXT');
 const os=await command('docker',['info','--format','{{.OSType}}'],env,'START_DOCKER_DESKTOP');
 check(os.toString().trim()==='linux','LINUX_CONTAINERS_REQUIRED');
 await command('docker',['compose','version'],env,'DOCKER_COMPOSE_UNAVAILABLE');
}
// Retry only a Docker bind failure. Keep the same labelled volume and the same credentials.
export async function startBound(port,auto,webPort,up,down){
 const candidates=[...new Set(auto?[port,15482,25482,35482,45482,55482]:[port])].filter(p=>p!==webPort);
 for(const [i,candidate] of candidates.entries()){
  try{
   await up(candidate);
   return candidate;
  }catch(e){
   if(!(e instanceof LocalError)||e.message!=='DB_PORT_IN_USE_OR_RESERVED'||i+1===candidates.length)throw e;
   await down();
  }
 }
 throw new LocalError('INVALID_PORT');
}
export function dockerDriver(port,{temporary=false,auto=false,webPort=3088}={}){
 const created=new Set();
 return {
  async open(s,id,create){
   const project='tutor-g158-'+id,volume=project+'-data';
   let cfg=urls(s,id,port);
   const env={...cleanEnv(),POSTGRES_PASSWORD:cfg.migrator,TUTOR_APP_PASSWORD:cfg.app,G158_DB_PORT:String(port),G158_VOLUME:volume};
   const docker=(args,code,input,timeout)=>command('docker',args,env,code,input,timeout);
   const compose=(args,code)=>docker(['compose','--env-file','infrastructure/.env.example','-f','infrastructure/compose.g158.yaml','-p',project,...args],code,undefined,300000);
   const label=derive(s,'volume/'+id);
   const verify=async()=>{
    const r=JSON.parse((await docker(['volume','inspect',volume],'MISSING_VOLUME_RESTORE_REQUIRED')).toString())[0];
    check(r.Name===volume&&r.Driver==='local'&&r.Labels?.['autotutor.g158']===label,'VOLUME_MISMATCH');
   };
   await compose(['config','--quiet'],'DB_COMPOSE_CONFIG_INVALID');
   if(create){
    const names=(await docker(['volume','ls','--format','{{.Name}}'],'VOLUME_LIST_FAILED')).toString().split(/\r?\n/);
    check(!names.includes(volume),'TARGET_NOT_EMPTY');
    await docker(['volume','create','--label','autotutor.g158='+label,volume],'VOLUME_CREATE_FAILED');
    created.add(volume);
   }
   await verify();
   const close=()=>compose(['down','--timeout','12'],'DB_SHUTDOWN_FAILED');
   try{
    const chosen=await startBound(port,auto,webPort,async candidate=>{
     env.G158_DB_PORT=String(candidate);
     await compose(['up','-d','--wait','db'],'DB_START_FAILED');
    },close);
    if(port!==chosen)console.log('G15.10 DB using alternate local port '+chosen);
    port=chosen;
    cfg=urls(s,id,port);
    const cid=(await compose(['ps','-q','db'],'DB_CONTAINER_MISSING')).toString().trim();
    check(/^[a-f0-9]{12,64}$/.test(cid),'INVALID_CONTAINER');
    const info=JSON.parse((await docker(['inspect','--type','container',cid],'DB_INSPECT_FAILED')).toString())[0];
    const bindings=info.NetworkSettings?.Ports?.['5432/tcp'];
    check(info.Config.Labels?.['com.docker.compose.project']===project&&info.Config.Labels?.['com.docker.compose.service']==='db'&&
     info.Mounts.some(x=>x.Name===volume&&x.Destination==='/var/lib/postgresql/data')&&
     bindings?.length===1&&bindings[0].HostIp==='127.0.0.1'&&bindings[0].HostPort===String(port),'UNSAFE_DB_CONTAINER');
    return {...cfg,id,close,
     dump:()=>docker(['exec',cid,'pg_dump','-w','-U','tutor_migrator','-d','tutor_dev','-Fc'],'DUMP_FAILED_OR_TOO_LARGE'),
     restore:dump=>docker(['exec','-i',cid,'pg_restore','-w','-U','tutor_migrator','-d','tutor_dev','--single-transaction','--exit-on-error'],'RESTORE_SQL_FAILED',dump)};
   }catch(e){await close().catch(()=>{});throw e;}
  },
  // Only the synthetic test runner owns throwaway volumes. No deletion of operator volumes.
  async cleanTests(){
   check(temporary,'NON_TEST_CLEANUP_FORBIDDEN');
   for(const name of created)await command('docker',['volume','rm',name],cleanEnv(),'TEST_VOLUME_CLEANUP_FAILED');
  }
 };
}
