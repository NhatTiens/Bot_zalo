import {createHash} from 'node:crypto';
export const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/gi,'d').toLowerCase();
export const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
export function amount(s){s=norm(s).replace(/\s/g,'');let m=s.match(/^(\d+(?:[.,]\d+)?)tr(\d+)?$/);if(m)return Number(m[1].replace(',','.'))*1e6+(m[2]?Number('0.'+m[2])*1e6:0);m=s.match(/^(\d+(?:[.,]\d+)?)k$/);if(m)return Number(m[1].replace(',','.'))*1000;return /^\d[\d.,]*$/.test(s)?Number(s.replace(/[.,]/g,'')):null;}
const cash='\\d+(?:[.,]\\d+)*(?:tr\\d*|k|d|₫)?';
function fees(s){const f=[];for(const m of s.matchAll(new RegExp(`(${cash})\\s*(?:d|₫)?\\s*[/]\\s*(thang|\\d+\\s*b(?:uoi)?|b(?:uoi)?|90\\s*phut|h|gio)\\b`,'g'))){let a=amount(m[1].replace(/[d₫]$/,''));if(!a||a<1000)continue;let u=m[2],n= u.match(/^\d+/);f.push({amount:a,unit:u==='thang'?'month':u==='h'||u==='gio'?'hour':u.includes('phut')?'session':n?'bundle':'session',count:n&&!u.includes('phut')?Number(n[0]):1,index:m.index});}return f;}
export function parseDays(s){let a=[];for(const m of s.matchAll(/\bt(?:hu\s*)?\s*([2-7](?:\s*[,/ -]?\s*[2-7])*)(?:\s*,?\s*(cn))?|\b(cn|chu nhat)\b/g)){if(m[1])a.push(...m[1].match(/[2-7]/g).map(Number));if(m[2]||m[3])a.push(8);}return [...new Set(a)].sort();}
const clock=(h,m,period)=>{let a=Number(h),b=Number(m||0);if((period==='evening'||period==='afternoon')&&a<12)a+=12;return a<24&&b<60?a*60+b:null;};
function slots(s){
// A single comma-separated day list followed by a repeated period and one clock shares that clock.
const common=s.match(/^\s*(?:(?:sap xep|sx|ranh)\s+)?(toi|sang|chieu)\s+(t[2-7](?:\s*,\s*(?:t?[2-7]|cn))+?)\s+\1\s+(\d{1,2})\s*(?:h|g|:)\s*(\d{2})?\s*$/);
if(common){const period={toi:'evening',sang:'morning',chieu:'afternoon'}[common[1]],start=clock(common[3],common[4],period);return [{days:parseDays(common[2]),period,start,end:null,from:false}];}
const out=[];let lastDays=[];let segments=s.split(/\s+va\s+|\s*,\s*(?=(?:t[2-7]|cn\b)\s+(?:tu\s+\d|\d|sang\b|chieu\b|toi\b))/);for(const seg of segments){let ds=parseDays(seg);if(ds.length)lastDays=ds;let period=/\btoi\b/.test(seg)?'evening':/\bchieu\b/.test(seg)?'afternoon':/\bsang\b/.test(seg)?'morning':null;let times=[...seg.matchAll(/\b(\d{1,2})\s*(?:h|g|:)\s*(\d{2})?(?!\d)(?!\s*\/\s*b)/g)];let start=times.length?clock(times[0][1],times[0][2],period):null,end=times.length>1?clock(times[1][1],times[1][2],period):null;if(!ds.length&&!period&&start===null)continue;out.push({days:ds.length?ds:(lastDays.length?lastDays:[]),period,start,end,from:/\btu\s*\d/.test(seg)});}for(let i=0;i<out.length-1;i++){let a=out[i],b=out[i+1];if(!a.period&&a.start===null&&b.period){b.days=[...new Set([...a.days,...b.days])].sort();out.splice(i--,1);}}return out;}
function split(text){let blocks=[],cur=[];const flush=()=>{if(cur.length)blocks.push(cur.join('\n'));cur=[]};for(const line of text.split(/\r?\n/)){let n=norm(line).trim();if(!n)continue;if(/^(?:[a-z]{1,5}\d{2,}|\d{5,})[.\s]/.test(n)||/^lop\s*:\s*\d/.test(n)){flush();cur.push(line.trim());}else if(cur.length){if(/^[-–]{3,}$/.test(n))continue;if(/^[\p{Lu}\s]+$/u.test(line.trim())){flush();continue;}cur.push(line.trim());}}flush();return blocks;}
// A bare monetary suffix is a provisional monthly estimate, never an unconditional fact.
const compactRoleTail=/\b((?:sv|gv|gstn)(?:[ \t#]+(?:nam|nu|kn)(?:\s*\/\s*(?:nam|nu))?)*\s*#?)\s*[:=]?\s*(\d+(?:[.,]\d+)?(?:tr\d*|k))\s*[.]?$/;
function compactAddress(raw){
 // Strong address markers only, before the role tag. Preserve the original spelling.
 const parts=raw.split(/\.(?=\s|(?:sv|gv|gstn)\b)|\n/i).map(x=>x.trim());
 const last=parts.findIndex(x=>compactRoleTail.test(norm(x))||/^\s*(?:sv|gv|gstn)\b/i.test(x));
 const scope=last>=0?parts.slice(0,last+1):parts;
 for(const part of scope){
  if(!/^(?:to\s+\d|kp\s|khu pho\b|hem\s|duong\s|ap\s|thon\s|so nha\s|phuong\s|xa\s)/.test(norm(part)))continue;
  const address=part.split(/\s+(?:sv|gv|gstn)\b/i)[0].trim();
  if(address.length>=5&&address.length<=200)return address;
 }
 return null;
}
function parseBlock(raw,source){let s=norm(raw),lines=s.split('\n'),head=lines[0],id=head.match(/^([a-z]{1,5}\d{2,}|\d{5,})\b/)?.[1]?.toUpperCase()??null;
// Subject extraction is scoped to the subject heading, not addresses or fee text.
let subline=lines.find(x=>/^mon\s*:/.test(x));
let desc=subline?subline.replace(/^mon\s*:\s*/,''):head.replace(/^(?:[a-z]{1,5}\d{2,}|\d{5,})[.\s]+/,'');
if(!subline){desc=desc.split(/\.(?:\s+|$)|\b\d+\s*(?:b|buoi)\s*\/\s*(?:tuan|t\b)|\b(?:tg|lich|hp|luong|dc|dia chi)\s*:/)[0];if(desc.includes(':'))desc=desc.slice(desc.indexOf(':')+1);}
let grade=Number((lines.find(x=>/^lop\s*:/.test(x))??desc).match(/(?:lop\s*:\s*|\b)(1[0-2]|[1-9])\b/)?.[1])||null;
let subjects=[];for(const [name,re] of Object.entries({Toan:/\btoan\b/,Van:/\bvan\b/,Anh:/\b(?:anh|ta|tieng anh)\b/,Ly:/\b(?:ly|li|vat ly)\b/,Hoa:/\bhoa\b/,Sinh:/\bsinh\b(?!\s*vien)/,Python:/\bpython\b/,Cpp:/c\+\+/,DSA:/\bdsa\b/,SQL:/\bsql\b/,PLC:/\bplc\b/,Tin:/\btin hoc\b/})){if(re.test(desc))subjects.push(name);}
let compactTail=s.match(compactRoleTail);let req=lines.find(x=>/^yeu cau\s*:/.test(x))??(head.includes(':')?head.split(':')[0]:head);if((compactTail||!head.includes(':'))&&id&&!lines.some(x=>/^yeu cau\s*:/.test(x)))req=compactTail?.[1]??head.match(/\b(?:gv|sv|gstn)(?:[#\s]+(?:nu|nam|kn)(?:\s*\/\s*(?:nam|nu))?)*/)?.[0]??req;
if(compactTail){const negatives=s.match(/khong (?:nhan|lay) (?:sv|sinh vien|gv|giao vien)/g);if(negatives)req+=' '+negatives.join(' ');}
let roles=[];if(/\b(?:sv|sinh vien|svsp)\b/.test(req))roles.push('student');if(/\b(?:gv|giao vien)\b/.test(req))roles.push('teacher');if(/\b(?:gstn|tot nghiep|cu nhan)\b/.test(req))roles.push('graduate');let denied=[];for(const [r,re] of [['student',/khong (?:nhan|lay) (?:sv|sinh vien)/],['teacher',/khong (?:nhan|lay) (?:gv|giao vien)/]])if(re.test(req))denied.push(r);roles=roles.filter(x=>!denied.includes(x));let preferred=/\buu tien\b/.test(req)&&!/\bchi\b|bat buoc/.test(req);let gender=/\bnu\b/.test(req)&&!/\bnam\b/.test(req)?'female':/\bnam\b/.test(req)&&!/\bnu\b/.test(req)?'male':null;let experience=!/khong (?:can|yeu cau) (?:kn|kinh nghiem)/.test(req)&&/\b(?:kn|kinh nghiem)\b/.test(req);let years=Number(req.match(/(\d+)\s*nam\s*(?:kn|kinh nghiem)/)?.[1]??req.match(/(?:kn|kinh nghiem)\s*(?:tren|tu)?\s*(\d+)\s*nam/)?.[1])||0;
let sl=lines.find(x=>/^(?:tg|lich|day)\s*:/.test(x))??s;let count=Number(sl.match(/(\d+)\s*(?:b|buoi)\s*\/\s*(?:tuan|t\b)/)?.[1])||null;let d=sl.match(/(\d+)\s*(?:p|phut)\s*(?:\/\s*b|\b)/);let h=sl.match(/(\d+(?:[.,]\d+)?)\s*h\s*(?:\/\s*b|(?=\s*[.\n]|$))/);let duration=d?Number(d[1]):h?Number(h[1].replace(',','.'))*60:null;if(!duration){let dm=s.match(/\/\s*(\d+)\s*phut/);if(dm)duration=Number(dm[1]);}
// Remove duration/count fragments before looking for time expressions.
let sch=sl.replace(/^.*?(?:90p\/b|\d+\s*(?:p|phut)\s*\/\s*b|\d+(?:[.,]\d+)\s*h\s*(?:\/b)?)[, .]*/,'');if(sl===s){sch=s.match(/(?:sap xep|sx|ranh)\s+[^.\n]+/)?.[0]??s;}sch=sch.replace(/^\s*(?:tg|lich|day)\s*:/,'').replace(/\d+\s*(?:b|buoi)\s*\/\s*tuan/g,'');let options=slots(sch);let days=parseDays(sch);let flexible=/\b(?:sx|sap xep|ranh|linh hoat|thoa thuan)\b/.test(sch)||!!(count&&days.length>count);
let payline=lines.find(x=>/^(?:hp|hoc phi|luong)\s*:/.test(x))??s;let pay=fees(payline).map((f,i,all)=>{let prefix=payline.slice(i?all[i-1].index+1:0,f.index);let role=prefix.match(/\b(sv|gv|gstn)\s*:\s*$/)?.[1];return {...f,role:{sv:'student',gv:'teacher',gstn:'graduate'}[role]??null};});if(!pay.length&&compactTail&&!lines.some(x=>/^(?:hp|hoc phi|luong)\s*:/.test(x))){const a=amount(compactTail[2]);if(Number.isFinite(a)&&a>=1000)pay=[{amount:a,unit:'month',count:1,role:null,assumedMonthly:true}];}let feeText=s.match(/(?:le phi|phi nhan lop|phi)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*%/g)||[];let feeRates=feeText.map(x=>Number(x.match(/(\d+(?:[.,]\d+)?)\s*%/)[1].replace(',','.')));let free=/\b(?:khong (?:mat|ton|thu) phi|khong phi|mien phi|free (?:phi|lop)|phi\s*0\s*(?:d|₫|%))\b/.test(s)||/\bphi\s*0\s*%/.test(s);if(/khong\s+(?:duoc\s+)?mien phi/.test(s))free=false;let feeRate=free?0:feeRates[0]??null;let feeUnclear=(free&&feeRates.some(v=>v>0))||new Set(feeRates).size>1||/giam\s+\d+\s*%\s*phi|phi\s+(?:co dinh|thoa thuan)|(?:phi nhan lop|le phi|\bphi)\s*:?\s*\d+(?:[.,]\d+)?(?:k|tr|d)\b/.test(s);
let address=raw.split('\n').find(x=>/^(?:dc|đc|địa chỉ|d\/c|đ\/c)\s*:/i.test(x))?.split(':').slice(1).join(':').trim()??compactAddress(raw);let mode=/\b(?:online|zoom|google meet)\b/.test(s)?'online':address||/\b(?:offline|truc tiep|hem|duong)\b/.test(s)?'offline':'unknown';let contact=/\b(?:lh|lien he)\s*:/.test(s)?'private':'unknown';
return {id:id??'AUTO-'+hash([source?.group??'',subjects.join(','),grade,address?norm(address):s,count,duration].join('|')),code:id,subjects,grade,roles,denied,preferred,gender,experience,years,mode,address,contact,count,duration,days,options,flexible,pay,feeRate,feeUnclear,source,raw};}
export function parseMessage(text,source={}){return split(String(text)).map(x=>parseBlock(x,source)).filter(c=>c.subjects.length&&c.count);}
export function compensation(c,role,duration,defaultFee=30){let p=c.pay.find(x=>x.role===role)??c.pay.find(x=>!x.role);if(!p)return null;let sessions=c.count*4;let per=p.unit==='month'?p.amount/sessions:p.unit==='bundle'?p.amount/p.count:p.unit==='hour'?p.amount*duration/60:p.amount;let monthly=p.unit==='month'?p.amount:per*sessions;let rate=c.feeRate??defaultFee;return {per,monthly,rate,fee:Math.round(monthly*rate/100),net:Math.round(monthly*(1-rate/100)),hourly:per*60/duration,estimated:p.unit!=='month',original:p};}

// Preserve the original parser and the external class code. Split only the candidates.
export function splitSubjects(c){
 if(c.subjects.length<2)return [c];
 return c.subjects.map(subject=>({...structuredClone(c),subjectPart:subject,originalSubjects:[...c.subjects],subjects:[subject],termsVerified:false}));
}
export function parseCandidates(text,source={}){return parseMessage(text,source).flatMap(splitSubjects);}
export const subjectLabel=s=>({Toan:'Toán',Van:'Văn',Anh:'Tiếng Anh',Ly:'Vật lí',Hoa:'Hóa',Sinh:'Sinh',Tin:'Tin học',Cpp:'C++'})[s]??s;
export function candidateKey(c){const source=c.source??{};const base=`${source.center||source.group||'manual'}:${c.code??c.id}`;return c.subjectPart?`${base}:subject:${c.subjectPart}`:base;}
