// Loaded only for the owner of the local G15.7/G15.8 workspace.
const path='integrations/zalo/personal';
const phases={
 IDLE:'Chưa kết nối',CONNECTING:'Đang kết nối…',QR:'Đang chờ quét QR',SCANNED:'Xác nhận trên điện thoại',
 LOADING:'Đang lấy danh sách nhóm…',READY:'Chọn nhóm để bắt đầu',STARTING:'Đang mở kết nối nhận tin…',
 WATCHING:'Đang theo dõi',PAUSED:'Đã tạm dừng',QR_EXPIRED:'Mã QR hết hạn. Tạo mã mới để tiếp tục.',
 QR_DECLINED:'Đăng nhập đã bị từ chối.',LOGIN_FAILED:'Không đăng nhập được. Kiểm tra mạng hoặc tạo lại mã QR.',
 SESSION_EXPIRED:'Phiên không còn dùng được. Hãy đăng nhập lại bằng QR.',DISCONNECTED:'Mất kết nối. Kiểm tra phiên Zalo Web rồi kết nối lại.',
 GROUP_LOAD_FAILED:'Không tải được danh sách nhóm. Hãy kết nối lại.',LISTENER_FAILED:'Không thể mở luồng nhận tin. Kiểm tra phiên Zalo Web.',
 PROVIDER_ERROR:'Kết nối Zalo gián đoạn. Thử kết nối lại.',SDK_UNAVAILABLE:'Thiếu thư viện kết nối. Khởi động lại không dùng -SkipInstall.'
};
const warnings={PHONE_STORAGE_ERROR:'Không ghi được dữ liệu điện thoại. Kiểm tra dung lượng và khởi động lại.',VAULT_ERROR:'Không lưu được phiên Windows. Bạn có thể cần quét lại.',NETWORK:'Đang kiểm tra lại kết nối mạng.',
 OVERFLOW:'Quá nhiều tin đồng thời. Một số tin đã bị bỏ qua.',PROCESSING_FAILED:'Có tin chưa xử lý được. Kiểm tra bộ lọc và giới hạn 1.000 bản ghi.'};
const fold=s=>s.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d');
export async function personalPanel({api,el,block,money,active}){
 let state=await api('GET',path),chosen=new Set(state.selected),locked=false,signature='',lastAlert=state.matched;
 let notify=false,revision=0,localError='',errorUntil=0;
 const box=block('Zalo cá nhân'),header=el('div',undefined,'pg-head'),title=el('strong'),status=el('span'),msg=el('p','','pg-hint');
 box.classList.add('pg-panel');
 const controls=el('div',undefined,'pg-actions'),screen=el('div'),stats=el('div',undefined,'pg-stats'),feed=el('div',undefined,'pg-feed');
 const issue=el('p','','pg-warning');issue.setAttribute('role','alert');status.setAttribute('role','status');
 const store=el('div',undefined,'pg-store'),summary=el('div'),saved=el('strong'),latest=el('span'),detail=el('small');
 const lockHint=el('p','','pg-warning');
 let cooldown=0;
 const backup=btn('Sao lưu ngay',async()=>{
  if(locked||Date.now()<cooldown)return;
  backup.disabled=true;backup.textContent='Đang sao lưu…';
  try{await post('backup');cooldown=Date.now()+15000;}
  finally{storage(state);}
 });
 summary.append(saved,latest,detail);store.append(summary,backup);
 header.append(title,status);box.replaceChildren(header,store,lockHint,msg,issue,controls,screen,stats,feed);
 function storage(s){
  const data=s.storage;
  store.hidden=!data;lockHint.hidden=true;
  if(!data)return;
  saved.textContent=(s.demo?'Dữ liệu mẫu':'Dữ liệu cá nhân')+' trên máy · '+data.groups+' nhóm đã lưu · '+data.decisions+' kết quả';
  const time=data.lastAt?new Date(data.lastAt).toLocaleString('vi-VN'):'Chưa có';
  latest.textContent=data.failed?'Sao lưu thất bại. Kiểm tra dung lượng lưu trữ.':'Sao lưu gần nhất · '+time;
  detail.textContent=data.lastName||'Tự động sao lưu sau mỗi 6 giờ và khi thoát bình thường.';
  const wait=Math.ceil((cooldown-Date.now())/1000);
  backup.disabled=data.running||wait>0;
  backup.textContent=data.running?'Đang sao lưu…':wait>0?'Sao lưu lại sau '+wait+'s':'Sao lưu ngay';
  lockHint.hidden=data.worker&&data.bot&&!data.globalPaused;
  lockHint.textContent=data.globalPaused?'Hệ thống đang dừng toàn cục.':'Đang dừng xử lý. Kiểm tra dữ liệu, sau đó vào Bot & bộ lọc để bật lại '+(!data.worker&&!data.bot?'Bot và Worker':!data.worker?'Worker':'Bot')+'.';
 }
 const error=e=>{localError=e?.message||'Không cập nhật được trạng thái.';errorUntil=Date.now()+9000;issue.hidden=false;issue.textContent=localError;};
 function btn(text,fn,cls=''){
  const b=el('button',text,cls);b.type='button';b.onclick=()=>Promise.resolve().then(fn).catch(error);return b;
 }
 async function post(action,extra={}){
  if(locked)return;
  locked=true;revision++;errorUntil=0;
  try{
   await api('POST',path,{body:{action,...extra}});
   const next=await api('GET',path);
   if(['connect','resume','watch','forget','disconnect'].includes(action))signature='';
   update(next);
  }finally{locked=false;}
 }
 function connection(s){
  const waiting=['CONNECTING','QR','SCANNED','LOADING'].includes(s.phase);
  if(waiting)controls.append(btn('Hủy kết nối',()=>post('disconnect')));
  else{
   if(s.hasSaved&&s.remember)controls.append(btn('Dùng phiên đã lưu',()=>post('resume'),'primary'));
   controls.append(btn(s.demo?'Mở danh sách mẫu':'Tạo mã QR',()=>post('connect'),s.remember&&s.hasSaved?'':'primary'));
  }
  if(s.hasSaved)controls.append(btn('Quên phiên trên máy',forget));
  if(s.phase==='QR'&&s.qr){
   const canvas=el('canvas');canvas.className='pg-qr';canvas.setAttribute('aria-label','Mã QR đăng nhập Zalo cá nhân');
   screen.append(canvas,el('p','Mở Zalo trên điện thoại, quét mã và kiểm tra thiết bị trước khi xác nhận. Không chia sẻ ảnh mã QR.','pg-hint'));
   try{
    const bytes=Uint8Array.from(atob(s.qr),v=>v.charCodeAt(0));
    createImageBitmap(new Blob([bytes],{type:'image/png'})).then(bitmap=>{
     canvas.width=bitmap.width;canvas.height=bitmap.height;canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
    }).catch(()=>error(Error('Mã QR không hiển thị được. Hủy và tạo mã mới.')));
   }catch{error(Error('Mã QR không hợp lệ.'));}
  }
 }
 function forget(){if(confirm('Dừng nhận tin và xóa phiên đã lưu trên máy này?'))return post('forget');}
 function picker(s){
  const search=el('input');search.type='search';search.placeholder='Tìm nhóm theo tên';search.setAttribute('aria-label','Tìm nhóm');
  const list=el('div',undefined,'pg-list'),bar=el('div',undefined,'pg-actions'),count=el('span'),hint=el('p','','pg-hint');
  const apply=btn('Theo dõi nhóm đã chọn',()=>post('watch',{groups:[...chosen],epoch:state.epoch}),'primary');
  const paint=()=>{
   const n=chosen.size;
   count.textContent=n+' / '+s.items.length+' nhóm đã chọn';
   const dirty=n!==state.selected.length||state.selected.some(k=>!chosen.has(k));
   hint.hidden=!(dirty&&['WATCHING','STARTING'].includes(state.phase));
   hint.textContent=n?'Danh sách cũ vẫn hoạt động cho đến khi bạn cập nhật.':'Để ngừng nhận tin từ tất cả các nhóm, bấm Dừng theo dõi.';
   apply.disabled=n===0||n>60||state.phase==='STARTING'||!lockHint.hidden;
   apply.textContent=n>60?'Chọn tối đa 60 nhóm':state.phase==='WATCHING'?'Cập nhật nhóm':'Bắt đầu theo dõi';
  };
  const rows=s.items.map(g=>{
   const label=el('label'),input=el('input');input.type='checkbox';input.checked=chosen.has(g.key);
   input.addEventListener('change',()=>{if(input.checked)chosen.add(g.key);else chosen.delete(g.key);paint();});
   label.append(input,el('span',g.name),el('small',g.key.slice(-6)));
   list.append(label);return {label,input,name:fold(g.name)};
  });
  search.oninput=()=>{for(const r of rows)r.label.hidden=!r.name.includes(fold(search.value.trim()));};
  if(!s.items.length)list.append(el('p','Chưa tìm thấy nhóm trong tài khoản.','pg-hint'));
  const clear=btn('Bỏ chọn hết',()=>{chosen.clear();for(const r of rows)r.input.checked=false;paint();});
  bar.append(count,clear,apply);screen.append(search,list,bar,hint);paint();
  if(s.missing)screen.append(el('p',s.missing+' nhóm chưa tải được tên. Ngắt kết nối rồi thử lại.','pg-hint'));
  if(s.phase==='WATCHING'||s.phase==='STARTING')controls.append(btn('Dừng theo dõi',()=>post('pause'),'pg-stop'));
  controls.append(btn('Ngắt kết nối',()=>post('disconnect')));
  if(s.hasSaved)controls.append(btn('Quên phiên trên máy',forget));
  if('Notification' in window){
   const permission=btn(notify?'Tắt báo trên máy':'Bật báo trên máy',async()=>{
    if(notify)notify=false;
    else{
     notify=await Notification.requestPermission()==='granted';
     if(!notify)throw Error('Trình duyệt chưa cấp quyền thông báo.');
    }
    permission.textContent=notify?'Tắt báo trên máy':'Bật báo trên máy';
   });
   controls.append(permission);
  }
  if(s.demo&&s.phase==='WATCHING')controls.append(btn('Thử lớp 350k',()=>post('sample')),btn('Thử lớp 100k',()=>post('low')),...(s.storage?[btn('Thử AI 6 lớp',()=>post('batch1514')),btn('Thử tin 3 lớp',()=>post('batch159')),btn('Thử 5 lớp nâng cao',()=>post('batch1510')),btn('Tạo lớp mới G15.11',()=>post('fresh1511')),btn('Đăng lại lớp G15.11',()=>post('repeat1511'))]:[]));
 }
 function update(s){
  storage(s);
  const key=JSON.stringify([s.phase,s.epoch,s.hasSaved,s.tag,s.qr?.slice(-80),lockHint.hidden]);
  const changed=key!==signature;
  if(s.epoch!==state.epoch||s.tag!==state.tag||!signature)chosen=new Set(s.selected);
  if(s.tag!==state.tag||s.matched<lastAlert)lastAlert=0;
  state=s;
  title.textContent=s.demo?'Zalo cá nhân · Mô phỏng':'Zalo cá nhân';
  status.textContent=s.phase==='WATCHING'&&!s.enabled?'Đang bị chặn bởi bộ lọc hoặc Worker':phases[s.phase]||'Chưa kết nối';
  status.className=s.phase==='WATCHING'&&s.enabled?'pg-on':'';
  msg.textContent=s.ready?'Chỉ chọn nhóm được phép xử lý. Tin riêng và tin tự gửi sẽ bị bỏ qua. Giữ trang này mở để nhận báo trên máy.':
   s.demo?'Dùng dữ liệu mẫu, không đăng nhập Zalo.':'Thư viện không chính thức có thể khiến tài khoản bị hạn chế. '+(s.remember?'Phiên và nhóm chọn được lưu bằng DPAPI của người dùng Windows này.':'Phiên mới chỉ dùng trong lần chạy này.');
  issue.textContent=Date.now()<errorUntil?localError:s.storage&&s.warning==='PROCESSING_FAILED'?'Có tin chưa xử lý được. Kiểm tra Worker và kết nối cơ sở dữ liệu.':(warnings[s.warning]||'');issue.hidden=!issue.textContent;
  if(changed){signature=key;controls.replaceChildren();screen.replaceChildren();if(s.ready)picker(s);else connection(s);}
  stats.replaceChildren();feed.replaceChildren();stats.hidden=!s.ready;feed.hidden=!s.ready;
  if(!s.ready)return;
  for(const [name,val] of [['Đang theo dõi',s.phase==='WATCHING'&&s.enabled?s.selected.length:0],['Đã xử lý',s.received],['Phù hợp',s.matched],['Trùng',s.duplicates],['Bỏ qua',s.skipped],['Lỗi',s.errors]]){
   const metric=el('div');metric.append(el('small',name),el('strong',String(val)));stats.append(metric);
  }
  if(!s.alerts.length)feed.append(el('p','Chưa có lớp phù hợp trong phiên này.','pg-hint'));
  if(s.ranking&&s.alerts.length)feed.append(el('p','Tối đa 25 lớp gần nhất · Ưu tiên nguồn đã chọn, sau đó '+({NET:'thực nhận theo giờ cao',NEAR:'đường đi ngắn',FEE:'phí thấp'})[s.ranking],'pg-hint'));
  for(const item of s.alerts){
   const row=el('div'),offer=[item.code,[item.subject,item.grade].filter(Boolean).join(' '),Number.isInteger(item.score)?item.score+'/100':null,item.pay?money(item.pay)+'/buổi':null,Number.isInteger(item.net)?'Còn '+money(item.net)+'/buổi':null].filter(Boolean).join(' · ');
   row.append(el('strong',offer),el('span',(item.rank?.preferred?'Ưu tiên · ':'')+(s.items.find(g=>g.key===item.group)?.name||'Nhóm đã chọn')),el('time',new Date(item.at).toLocaleTimeString('vi-VN')));
   feed.append(row);
   if(notify&&item.seq>lastAlert&&s.enabled&&s.phase==='WATCHING'){
    try{new Notification(s.demo?'Lớp mẫu phù hợp':'Lớp gia sư phù hợp',{body:offer,tag:item.id});}catch{error(Error('Trình duyệt không hiển thị được thông báo.'));}
   }
  }
  lastAlert=s.matched;
 }
 update(state);
 async function refresh(){
  if(!active()||!box.isConnected)return;
  if(!locked){
   const started=revision;
   try{const next=await api('GET',path);if(started===revision&&!locked&&box.isConnected&&active())update(next);}
   catch(e){error(e);}
  }
  setTimeout(refresh,2000);
 }
 setTimeout(refresh,1750);
 return box;
}
