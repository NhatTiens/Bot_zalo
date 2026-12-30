import {createHash} from 'node:crypto';
const hash=(...xs)=>createHash('sha256').update(JSON.stringify(xs)).digest('hex');
const id=x=>typeof x==='string'&&/^[1-9]\d{0,30}$/.test(x);
export const groupKey=(owner,group)=>'pq:'+hash('group',owner,group);
export const ownerTag=owner=>hash('account',owner).slice(0,12);
export const isKey=k=>typeof k==='string'&&/^pq:[a-f0-9]{64}$/.test(k);
export function validSelection(groups,items){
 return Array.isArray(groups)&&groups.length>0&&groups.length<=60&&new Set(groups).size===groups.length&&
  groups.every(k=>isKey(k)&&items.some(i=>i.key===k));
}
export async function loadGroups(api,owner){
 if(!id(owner))throw Error('ACCOUNT_SCHEMA');
 const ids=(await api.getAllGroups())?.gridVerMap;
 if(!ids||Array.isArray(ids)||typeof ids!=='object')throw Error('GROUP_SCHEMA');
 const list=Object.keys(ids).filter(id),items=[];
 if(list.length>10000)throw Error('GROUP_LIMIT');
 for(let i=0;i<list.length;i+=20){
  const part=list.slice(i,i+20);
  const info=(await api.getGroupInfo(part))?.gridInfoMap;
  if(!info||typeof info!=='object')throw Error('GROUP_SCHEMA');
  for(const gid of part){
   const g=info[gid];
   if(!g||typeof g.name!=='string'||(g.groupId!=null&&String(g.groupId)!==gid))continue;
   const name=g.name.replace(/[\x00-\x1F\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,140);
   if(name)items.push({key:groupKey(owner,gid),name});
  }
 }
 if(list.length&&!items.length)throw Error('GROUP_SCHEMA');
 return {items:items.sort((a,b)=>a.name.localeCompare(b.name,'vi')),missing:list.length-items.length};
}
// Filter by thread before looking at text. No SDK objects or private IDs cross IPC.
export function identityOf(event,owner,selected,from,now=Date.now()){
 if(!id(owner)||event?.type!==1||event.isSelf!==false||!id(event.threadId))return null;
 const group=groupKey(owner,event.threadId);
 if(!selected.has(group))return null;
 const m=event.data;
 if(!m||m.idTo!==event.threadId||!id(m.uidFrom)||m.uidFrom===owner||!id(m.msgId))return null;
 if(!/^\d{10}(?:\d{3})?$/.test(String(m.ts)))return null;
 const stamp=Number(m.ts)*(String(m.ts).length===10?1000:1);
 if(!Number.isSafeInteger(from)||stamp<Math.max(from,now-300000)||stamp>now+30000)return null;
 return {group,sender:'pu:'+hash('sender',owner,m.uidFrom),eventId:hash('event',owner,event.threadId,m.msgId)};
}
export function selectText(event,owner,selected,from,now=Date.now()){
 const source=identityOf(event,owner,selected,from,now);
 if(!source)return null;
 const m=event.data;
 if(typeof m.content!=='string'||m.content.length>12000||m.content.includes('\0')||!m.content.trim())return null;
 return {...source,message:m.content};
}
