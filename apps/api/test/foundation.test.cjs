const {test}=require('node:test');const assert=require('node:assert/strict');
const {createApp,openapi}=require('../dist/bootstrap.js');const {PrismaService}=require('../dist/database/prisma.service.js');
const {WorkspaceRepository}=require('../dist/database/workspace.repository.js');const {adminClient}=require('../dist/database/prisma-client.js');const {randomUUID}=require('node:crypto');
const g1=require('../../../docs/G1/openapi.json');
process.env.APP_ENV='test';
function requireTestUrl(raw,user){const u=new URL(raw);assert.equal(u.pathname,'/tutor_test');assert.equal(u.username,user);assert.ok(['localhost','127.0.0.1','db'].includes(u.hostname));return raw;}
test('G2 real HTTP + PostgreSQL integration, RLS, privileges and rollback',async t=>{
 requireTestUrl(process.env.DATABASE_URL,'tutor_app');const admin=adminClient(requireTestUrl(process.env.MIGRATION_DATABASE_URL,'tutor_migrator'));
 const app=await createApp();t.after(async()=>{await app.close();});await app.listen(0,'127.0.0.1');
 const base=await app.getUrl(),db=app.get(PrismaService),repo=app.get(WorkspaceRepository);
 let r=await fetch(base+'/health/live');assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'ok'});assert.ok(r.headers.get('x-request-id'));
 r=await fetch(base+'/health/ready');assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'ok'});
 r=await fetch(base+'/api/v1/meta');assert.equal(r.status,200);assert.equal((await r.json()).integration.externalActions,false);
 r=await fetch(base+'/api/v1/missing');assert.equal(r.status,404);let e=await r.json();assert.equal(e.code,'NOT_FOUND');assert.equal(e.requestId,r.headers.get('x-request-id'));
 r=await fetch(base+'/api/v1/missing',{method:'POST',headers:{'Content-Type':'application/json'},body:'{bad'});assert.equal(r.status,400);assert.equal((await r.json()).code,'BAD_REQUEST');
 const spec=openapi(app);for(const p of ['/health/live','/health/ready']){assert.ok(g1.paths[p].get);assert.ok(spec.paths[p].get);}assert.ok(spec.paths['/api/v1/meta'].get);assert.ok(Object.keys(spec.paths).length>=3);
 const old=db.ready.bind(db);db.ready=async()=>false;try{r=await fetch(base+'/health/ready');assert.equal(r.status,503);assert.equal((await r.json()).code,'NOT_READY');assert.equal((await fetch(base+'/health/live')).status,200);}finally{db.ready=old;}
 const tag=randomUUID();const a=await admin.user.create({data:{emailNormalized:`a-${tag}@example.invalid`,passwordHash:'synthetic-not-a-password'}});const b=await admin.user.create({data:{emailNormalized:`b-${tag}@example.invalid`,passwordHash:'synthetic-not-a-password'}});
 const wa=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:a.id}}),wb=await admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:b.id}});
 await admin.membership.createMany({data:[{workspaceId:wa.id,userId:a.id,role:'OWNER'},{workspaceId:wb.id,userId:b.id,role:'OWNER'}]});
 t.after(async()=>{try{await admin.$transaction([admin.auditLog.deleteMany({where:{workspaceId:{in:[wa.id,wb.id]}}}),admin.idempotencyKey.deleteMany({where:{workspaceId:{in:[wa.id,wb.id]}}}),admin.membership.deleteMany({where:{workspaceId:{in:[wa.id,wb.id]}}}),admin.workspace.deleteMany({where:{id:{in:[wa.id,wb.id]}}}),admin.user.deleteMany({where:{id:{in:[a.id,b.id]}}})]);}finally{await admin.$disconnect();}});
 assert.equal(await db.membership.count(),0);assert.equal(await db.workspace.count(),0);assert.equal(await db.user.count(),0);
 assert.equal(await repo.withMembership({userId:a.id},wa.id,async(tx,role)=>{assert.equal(role,'OWNER');assert.equal(await tx.membership.count(),1);assert.equal(await tx.workspace.count(),1);assert.equal(await tx.membership.count({where:{workspaceId:wb.id}}),0);return 'ok';}),'ok');
 assert.equal(await db.membership.count(),0);await assert.rejects(()=>repo.withMembership({userId:a.id},wb.id,async()=>null),{status:404});
 const key={workspaceId:wa.id,actorId:a.id,route:'synthetic',key:tag,requestHash:'a'.repeat(64),expiresAt:new Date(Date.now()+60000)};
 await assert.rejects(()=>repo.withMembership({userId:a.id},wa.id,async tx=>{await tx.idempotencyKey.create({data:key});throw Error('rollback');}),/rollback/);
 assert.equal(await admin.idempotencyKey.count({where:{workspaceId:wa.id}}),0);
 await repo.withMembership({userId:a.id},wa.id,tx=>tx.idempotencyKey.create({data:key}));
 await assert.rejects(()=>repo.withMembership({userId:a.id},wa.id,tx=>tx.idempotencyKey.create({data:key})));
 await assert.rejects(()=>repo.withMembership({userId:a.id},wa.id,tx=>tx.idempotencyKey.create({data:{...key,actorId:b.id,key:'cross-actor'}})));
 await assert.rejects(()=>repo.withMembership({userId:a.id},wa.id,tx=>tx.idempotencyKey.create({data:{...key,workspaceId:wb.id,actorId:b.id,key:'cross-workspace'}})));
 await assert.rejects(()=>admin.workspace.create({data:{kind:'PERSONAL',ownerUserId:a.id}}));
 await repo.withMembership({userId:a.id},wa.id,tx=>tx.auditLog.create({data:{workspaceId:wa.id,actorId:a.id,action:'TEST',resourceType:'TEST',result:'OK'}}));
 await assert.rejects(()=>repo.withMembership({userId:a.id},wa.id,tx=>tx.auditLog.deleteMany({where:{workspaceId:wa.id}})));
});
