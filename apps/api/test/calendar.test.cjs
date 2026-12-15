const {test}=require('node:test');const assert=require('node:assert/strict');const {randomUUID,randomBytes}=require('node:crypto');
const {adminClient}=require('../dist/database/prisma-client.js');const {createApp}=require('../dist/bootstrap.js');const {PrismaService}=require('../dist/database/prisma.service.js');const {mint,sha}=require('../dist/auth/security.js');
process.env.APP_ENV='test';
test('G5 actual HTTP/PostgreSQL: recurrence, gaps, makeup, reservations, concurrency and RLS',async t=>{
 for(const [name,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){const u=new URL(process.env[name]);assert.equal(u.pathname,'/tutor_test');assert.equal(u.username,role);assert.ok(['localhost','127.0.0.1','db'].includes(u.hostname));}
 const oldKey=process.env.GUARDIAN_CONTACT_KEY;process.env.GUARDIAN_CONTACT_KEY=randomBytes(32).toString('hex');
 const admin=adminClient(process.env.MIGRATION_DATABASE_URL);const users=[],workspaces=[];const app=await createApp();
 t.after(async()=>{try{await app.close();await admin.$transaction([admin.calendarReservation.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.calendarException.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.calendarBusy.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.calendarRule.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.classStatusEvent.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.classRevision.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.teachingClass.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.student.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.tutorProfile.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.auditLog.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.idempotencyKey.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.membership.deleteMany({where:{workspaceId:{in:workspaces}}}),admin.workspace.deleteMany({where:{id:{in:workspaces}}}),admin.session.deleteMany({where:{userId:{in:users}}}),admin.user.deleteMany({where:{id:{in:users}}})]);}finally{await admin.$disconnect();if(oldKey===undefined)delete process.env.GUARDIAN_CONTACT_KEY;else process.env.GUARDIAN_CONTACT_KEY=oldKey;}});
 await app.listen(0,'127.0.0.1');const base=await app.getUrl()+'/api/v1';const db=app.get(PrismaService);
 async function seed(){const u=await admin.user.create({data:{emailNormalized:`g5-${randomUUID()}@example.invalid`,passwordHash:'synthetic-unusable-hash',status:'ACTIVE',verifiedAt:new Date()}});users.push(u.id);const w=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:u.id}});workspaces.push(w.id);await admin.membership.create({data:{workspaceId:w.id,userId:u.id,role:'OWNER'}});const token=mint('a',u.id);await admin.session.create({data:{userId:u.id,familyId:randomUUID(),refreshHash:sha(mint('r',u.id)),accessHash:sha(token),accessExpiresAt:new Date(Date.now()+900000),expiresAt:new Date(Date.now()+3600000)}});return {uid:u.id,wid:w.id,token};}
 const a=await seed(),b=await seed();const org=await admin.workspace.create({data:{kind:'ORG',ownerUserId:a.uid}});workspaces.push(org.id);await admin.membership.create({data:{workspaceId:org.id,userId:a.uid,role:'OWNER'}});
 async function req(actor,method,path,body,headers={},wid=actor.wid){const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+actor.token,'x-workspace-id':wid,...(body!==undefined?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
 const key=()=>({'idempotency-key':randomUUID()}),version=n=>({'if-match':`"${n}"`});
 const day=(n)=>new Date(Date.now()+7*3600000+n*86400000).toISOString().slice(0,10),weekday=d=>new Date(d+'T00:00:00Z').getUTCDay()||7;
 const d=day(2),d2=day(3),d3=day(4),d9=day(9),until=day(12),sl=(date,start,end)=>({date,start,end}),versionKey=n=>({...key(),...version(n)});
 const student=await req(a,'POST','/students',{alias:'Synthetic G5'},key());assert.equal(student.status,201);
 const c=await req(a,'POST','/classes',{studentId:student.data.id,name:'Calendar class',startDate:day(0),priceVnd:200000,billingPolicy:'EARNED_SESSION'},key());assert.equal(c.status,201);const cid=c.data.id;
 assert.equal((await req(a,'POST','/calendar/check',{slots:[sl(d,570,600)]})).status,422);
 const ruleBody={classId:cid,effectiveFrom:d,slots:[{weekday:weekday(d),start:450,end:540},{weekday:weekday(d2),start:1170,end:1260}]};const rk=versionKey(1);
 let r=await req(a,'POST','/calendar/rules',ruleBody,rk);assert.equal(r.status,201,JSON.stringify(r.data));const rid=r.data.id;assert.equal(r.data.classVersion,2);assert.equal((await req(a,'POST','/calendar/rules',ruleBody,rk)).data.id,rid);
 assert.equal((await req(b,'GET',`/calendar/rules/${rid}`)).status,404);assert.equal((await req(b,'GET','/calendar/events?from='+d+'&until='+until,undefined,{},a.wid)).status,404);
 r=await req(a,'GET',`/calendar/lessons?from=${d}&until=${until}`);assert.equal(r.status,200);assert.equal(r.data.items.length,4);const lesson=r.data.items.find(x=>x.date===d);assert.equal(lesson.start,450);
 const check=async(slots)=>(await req(a,'POST','/calendar/check',{slots})).data;
 assert.equal((await check([sl(d,569,600)])).available,false);assert.equal((await check([sl(d,570,600)])).available,true);assert.equal((await check([sl(d,570,600),sl(d2,1200,1240)])).available,false);
 assert.equal((await req(a,'POST','/calendar/check',{slots:[sl(day(91),450,500)]})).status,422);
 const encoded=encodeURIComponent(lesson.id);r=await req(a,'PUT',`/calendar/lessons/${encoded}/attendance`,{classId:cid,date:d,start:450,status:'ABSENT_FREE'},version(1));assert.equal(r.status,200,JSON.stringify(r.data));const eid=r.data.id;
 // G111 calendar metadata
 const missed=await req(a,'GET',`/calendar/lessons?from=${d}&until=${until}`);assert.equal(missed.status,200);const original=missed.data.items.find(x=>x.id===lesson.id);assert.equal(original.exceptionId,eid);assert.equal(original.hasMakeup,false);assert.equal(original.version,2);assert.equal((await check([sl(d,450,540)])).available,true);
 r=await req(a,'POST','/calendar/makeups',{exceptionId:eid,slot:sl(d3,600,690)},versionKey(2));assert.equal(r.status,201,JSON.stringify(r.data));assert.equal((await check([sl(d3,600,690)])).available,true);assert.equal((await check([sl(d3,600,690)])).makeupsExcluded,true);
 const profile=await req(a,'GET','/profile');const {version:pv,...pbody}=profile.data;r=await req(a,'PUT','/profile',{...pbody,includeMakeupsInMatching:true},version(pv));assert.equal(r.status,200);assert.equal((await check([sl(d3,600,690)])).available,false);
 r=await req(a,'GET',`/calendar/lessons?from=${d}&until=${until}`);assert.equal(r.data.items.find(x=>x.kind==='MAKEUP').originalKey,lesson.id);assert.equal(r.data.items.find(x=>x.id===lesson.id).hasMakeup,true);
 assert.equal((await req(a,'POST','/calendar/makeups',{exceptionId:eid,slot:sl(d3,800,890)},versionKey(3))).status,409);
 const busyBody={from:d3,until:day(5),weekdays:[weekday(d3)],start:800,end:890,label:'Synthetic busy'};r=await req(a,'POST','/calendar/busy',busyBody,key());assert.equal(r.status,201);assert.equal((await check([sl(d3,800,890)])).available,false);const bid=r.data.id;
 assert.equal((await req(a,'POST','/calendar/busy',busyBody,key())).status,409);assert.equal((await req(a,'DELETE',`/calendar/busy/${bid}`,undefined,versionKey(1))).status,200);assert.equal((await check([sl(d3,800,890)])).available,true);
 const hold={slots:[sl(d3,900,990)],ttlMinutes:15};const race=await Promise.all([req(a,'POST','/calendar/reservations',hold,key()),req(a,'POST','/calendar/reservations',hold,key())]);assert.deepEqual(race.map(x=>x.status).sort(),[201,409]);const res=race.find(x=>x.status===201).data;assert.equal((await check(hold.slots)).available,false);assert.equal((await req(a,'DELETE',`/calendar/reservations/${res.id}`,undefined,versionKey(1))).status,200);assert.equal((await check(hold.slots)).available,true);
 r=await req(a,'POST','/calendar/reservations',hold,key());assert.equal(r.status,201);await admin.calendarReservation.update({where:{id:r.data.id},data:{expiresAt:new Date(Date.now()-1000)}});assert.equal((await check(hold.slots)).available,true);assert.ok((await req(a,'GET','/calendar/reservations')).data.items.some(x=>x.status==='EXPIRED'));
 // Effective date revision, with immutable prior rule.
 const expectedOldSlots=[...ruleBody.slots].sort((x,y)=>x.weekday-y.weekday||x.start-y.start);
 const newSlots=[{weekday:weekday(d9),start:720,end:810}];
 r=await req(a,'PUT',`/calendar/rules/${rid}`,{...ruleBody,effectiveFrom:d9,slots:newSlots},versionKey(2));
 assert.equal(r.status,200,JSON.stringify(r.data));assert.notEqual(r.data.id,rid);assert.equal(r.data.effectiveFrom,d9);assert.equal(r.data.classVersion,3);assert.deepEqual(r.data.slots,newSlots);
 // The API orders slots by ISO weekday, not the chronological order of the input dates.
 // Compare the entire immutable prior rule even when d is Sunday and d2 is Monday.
 const oldRule=await req(a,'GET',`/calendar/rules/${rid}`);
 assert.equal(oldRule.status,200,JSON.stringify(oldRule.data));assert.deepEqual(oldRule.data,{id:rid,classId:cid,effectiveFrom:d,slots:expectedOldSlots});
 assert.equal((await check([sl(d9,720,810)])).available,false);
 // Pause, create conflicting busy, reject resume, release busy, then resume.
 r=await req(a,'PATCH',`/classes/${cid}/status`,{status:'PAUSED'},versionKey(3));assert.equal(r.status,200);assert.equal((await check([sl(d9,720,810)])).available,true);
 r=await req(a,'POST','/calendar/busy',{from:d9,until:day(10),weekdays:[weekday(d9)],start:720,end:810},key());assert.equal(r.status,201);const pauseBusy=r.data.id;
 assert.equal((await req(a,'PATCH',`/classes/${cid}/status`,{status:'ACTIVE'},versionKey(4))).status,409);assert.equal((await req(a,'GET',`/classes/${cid}`)).data.status,'PAUSED');
 assert.equal((await req(a,'DELETE',`/calendar/busy/${pauseBusy}`,undefined,versionKey(1))).status,200);assert.equal((await req(a,'PATCH',`/classes/${cid}/status`,{status:'ACTIVE'},versionKey(4))).status,200);
 assert.equal(await db.calendarRule.count(),0);assert.equal(await db.calendarBusy.count(),0);assert.equal(await db.calendarException.count(),0);assert.equal(await db.calendarReservation.count(),0);
 await db.$transaction(async tx=>{await tx.$queryRaw`SELECT set_config('app.user_id', ${b.uid}, true)`;await tx.$queryRaw`SELECT set_config('app.workspace_id', ${a.wid}, true)`;assert.equal(await tx.calendarRule.count(),0);assert.equal(await tx.calendarException.count(),0);});
 await assert.rejects(()=>admin.calendarException.create({data:{workspaceId:b.wid,classId:cid,originalDate:new Date(d+'T00:00:00Z'),originalStart:450,status:'ABSENT_FREE'}}));
});
