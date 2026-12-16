// Optional Chromium UI regression with synthetic upstream only. Playwright installed separately.
import assert from 'node:assert/strict';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createWeb} from '../apps/customer-web/server.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const id='11111111-1111-4111-8111-111111111111',token=`a.${id}.${'a'.repeat(43)}`,refresh=`r.${id}.${'r'.repeat(43)}`;
let ready=true,queued=new Map(),submissions=0,read=false,drafts=0;const callPaths=[];
const backend=http.createServer(async(req,res)=>{
 let raw='';for await(const c of req)raw+=c;const b=raw?JSON.parse(raw):{},p=req.url.split('?')[0].slice(8),m=req.method;callPaths.push(`${m} ${p}`);
 function send(j,s=200){res.writeHead(s,{'content-type':'application/json'});res.end(JSON.stringify(j));}
 if(p==='auth/login')return send({accessToken:token,refreshToken:refresh,expiresIn:900});
 if(req.headers.authorization!==`Bearer ${token}`)return send({},401);
 if(p==='users/me')return send({email:'g15@example.invalid'});
 if(p==='workspaces')return send({items:[{id,kind:'PERSONAL',role:'OWNER',name:'Synthetic personal'}],nextCursor:null});
 if(req.headers['x-workspace-id']!==id)return send({},404);
 if(p==='finance/dashboard')return send({period:'2026-12',projectedVnd:'0',earnedVnd:'0',estimatedDueVnd:'0'});
 if(p==='tutor-worker/control')return send({enabled:ready,botEnabled:ready,globalPaused:!ready});
 if(p==='integrations/zalo/pilot')return send({manualReady:ready,gmfReady:false,blockers:ready?[]:['GLOBAL_STOP'],gmfBlockers:['GMF_NOT_CONFIGURED_OR_APPROVED'],heartbeatRecent:ready,globalPaused:!ready,allowedGroupCount:1,approvedGmfGroupCount:0,queue:{pending:queued.size,running:0,done:0,dead:0,oldestOutstandingAt:null},sources:{manual:{count:queued.size},gmf:{count:0,lastAcceptedAt:null}}});
 if(p==='tutor-bot/simulate')return send({items:[{listing:{code:'SYN123'},subject:'Toan',decision:{status:'MATCHED'}}]});
 if(p==='tutor-bot/draft'&&m==='POST'){assert.equal(b.confirm,true);assert.equal(b.code,'SYN123');drafts++;return send({status:'DRAFT_ONLY',delivered:false,externalActions:false,text:'Synthetic draft'},201);}
 if(p==='tutor-worker/inbox'&&m==='GET')return send({items:[{id,status:'DONE',readAt:read?'2026-12-16T08:00:00Z':null}],nextCursor:null});
 if(p===`tutor-worker/inbox/${id}/read`&&m==='POST'){read=true;return send({accepted:true});}
 if(p==='tutor-worker/jobs'&&m==='POST'){
  assert.equal(b.authorized,true);assert.equal(b.source,'MANUAL_IMPORT');submissions++;
  if(!ready)return send({},409);
  const duplicate=queued.has(b.eventId);queued.set(b.eventId,b);return send({id,duplicate,status:'PENDING',externalActions:false},201);
 }
 return send({items:[],nextCursor:null});
});
const start=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));const stop=s=>new Promise(r=>{s.closeAllConnections();s.close(r);});
const apiPort=await start(backend),web=createWeb({apiPort}),port=await start(web),url=`http://127.0.0.1:${port}`;let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url);await page.locator('input[name=email]').fill('g15@example.invalid');await page.locator('input[name=password]').fill('synthetic-only');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await page.locator('#nav [data-page=connection]').click();await page.getByRole('heading',{name:'Trạng thái kết nối'}).waitFor();
 await page.locator('input[name=eventId]').fill('browser-g15-1');await page.locator('input[name=group]').fill('synthetic-group');await page.locator('input[name=sender]').fill('synthetic-sender');await page.locator('textarea[name=message]').fill('Synthetic message');
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Đưa một tin vào hàng đợi'}).click();assert.equal(submissions,0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Đưa một tin vào hàng đợi'}).click();await page.getByText('Đã tiếp nhận vào hàng đợi:',{exact:false}).waitFor();assert.equal(submissions,1);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Đưa một tin vào hàng đợi'}).click();await page.getByText('Đã ghi nhận trước đó:',{exact:false}).waitFor();assert.equal(queued.size,1);
 await page.locator('#nav [data-page=simulate]').click();await page.locator('input[name=group]').fill('synthetic-group');await page.locator('input[name=sender]').fill('synthetic-sender');await page.locator('textarea[name=message]').fill('Synthetic listing');await page.getByRole('button',{name:'Phân tích',exact:true}).click();await page.getByRole('button',{name:'Tạo nháp phản hồi'}).waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Tạo nháp phản hồi'}).click();await page.getByText('Bản nháp chưa gửi', {exact:false}).waitFor();assert.equal(drafts,1);
 await page.locator('#nav [data-page=inbox]').click();await page.getByRole('button',{name:'Đánh dấu đã đọc'}).click();await page.getByRole('button',{name:'Đánh dấu đã đọc'}).waitFor({state:'detached'});assert.equal(read,true);
 await page.locator('#nav [data-page=connection]').click();await page.getByRole('heading',{name:'Trạng thái kết nối'}).waitFor();ready=false;await page.getByRole('button',{name:'Cập nhật trạng thái'}).click();await page.getByText('Điều kiện cần xử lý: GLOBAL_STOP',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Đưa một tin vào hàng đợi'}).isDisabled(),true);
 await page.setViewportSize({width:390,height:844});await page.locator('#mobile-nav [data-more]').click();await page.locator('#nav [data-page=connection]').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);assert.equal(callPaths.some(x=>x.includes('webhook')),false);console.log('G15 Chromium desktop/mobile viewport: login, redacted status, confirm/cancel, replay, draft, inbox read, stop, layout PASS. Synthetic upstream.');
}finally{await browser?.close();await stop(web);await stop(backend);}
