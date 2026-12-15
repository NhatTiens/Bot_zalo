import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {integrationStatus} from '../../packages/integration/mock.ts';
const home='<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zalo Auto Tutor | G1</title><style>body{font:16px system-ui;max-width:700px;margin:64px auto;padding:0 24px;color:#172b3a}small{color:#52616b}a{color:#126c65}hr{border:0;border-top:1px solid #ddd}</style><h1>Zalo Auto Tutor Platform</h1><small>0.2.0 · G1 Design Baseline</small><hr><p>Bộ khung phát triển độc lập. Tích hợp bên ngoài đã tắt.</p><p><a href="/health/live">Kiểm tra tiến trình</a> · <a href="/api/v1/meta">Thông tin nền tảng</a></p><p>Chưa phải hệ thống production.</p></html>';
export function createDevServer(){return createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
  if(req.method!=='GET')return send(405,{error:'METHOD_NOT_ALLOWED'});
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(home);}
  if(req.url==='/health/live')return send(200,{status:'ok',scope:'process-only'});
  if(req.url==='/api/v1/meta')return send(200,{version:'0.2.0',phase:'G1',productionReady:false,integration:integrationStatus});
  return send(404,{error:'NOT_FOUND'});
});}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||3000);
  if(!['127.0.0.1','::1'].includes(host)||!Number.isInteger(port)||port<1||port>65535)throw new Error('G1 requires loopback host and valid port');
  createDevServer().listen(port,host,()=>console.log(`G1 running on http://${host}:${port}`));
}
