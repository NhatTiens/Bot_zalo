const {test}=require('node:test');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');const fs=require('node:fs/promises');const path=require('node:path');
const {createApp}=require('../dist/bootstrap.js');const {PrismaService}=require('../dist/database/prisma.service.js');const {adminClient}=require('../dist/database/prisma-client.js');
process.env.APP_ENV='test';
test('G3 actual HTTP/database: verification, token rotation, workspace isolation, RBAC, reset, privacy',async t=>{
 for(const [name,role] of [['DATABASE_URL','tutor_app'],['MIGRATION_DATABASE_URL','tutor_migrator']]){const u=new URL(process.env[name]);assert.equal(u.pathname,'/tutor_test');assert.equal(u.username,role);assert.ok(['localhost','127.0.0.1','db'].includes(u.hostname));}
 const app=await createApp();const admin=adminClient(process.env.MIGRATION_DATABASE_URL);t.after(async()=>{await app.close();await admin.$disconnect();});await app.listen(0,'127.0.0.1');const base=await app.getUrl()+'/api/v1';const db=app.get(PrismaService);
 const tag=randomUUID(),pa='Synthetic test password 41!',pb='Another synthetic password 42!';const ea=`a-${tag}@example.invalid`,eb=`b-${tag}@example.invalid`,ec=`c-${tag}@example.invalid`;const mailDir=path.resolve('data','dev-mail');
 async function req(method,route,body,token,headers={}){const r=await fetch(base+route,{method,headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
 async function mail(email,kind){for(const f of await fs.readdir(mailDir)){if(!f.endsWith('.json'))continue;const p=path.join(mailDir,f),m=JSON.parse(await fs.readFile(p,'utf8'));if(m.to===email&&m.kind===kind){await fs.unlink(p);return m.token;}}throw Error('Missing test mail');}
 async function register(email,p){let r=await req('POST','/auth/register',{email,password:p});assert.equal(r.status,200);assert.deepEqual(r.data,{accepted:true});assert.equal((await req('POST','/auth/login',{email,password:p})).status,401);const proof=await mail(email,'VERIFY');assert.equal((await req('POST','/auth/verify',{token:proof,password:p})).status,200);assert.equal((await req('POST','/auth/verify',{token:proof,password:p})).status,401);const login=await req('POST','/auth/login',{email,password:p,deviceLabel:'Test device'});assert.equal(login.status,200);return login.data;}
 let a=await register(ea,pa),b=await register(eb,pb);const aid=(await req('GET','/users/me',undefined,a.accessToken)).data.id,bid=(await req('GET','/users/me',undefined,b.accessToken)).data.id;
 assert.equal(await db.user.count(),0);assert.equal(await db.session.count(),0);assert.equal(await db.authChallenge.count(),0);assert.equal(await db.workspace.count(),0);
 const aw=await req('GET','/workspaces',undefined,a.accessToken);assert.equal(aw.status,200);assert.equal(aw.data.items.length,1);assert.equal(aw.data.items[0].kind,'PERSONAL');assert.equal((await req('GET',`/workspaces/${aw.data.items[0].id}/members`,undefined,b.accessToken)).status,404);
 const org=await req('POST','/workspaces',{name:'Synthetic org'},a.accessToken);assert.equal(org.status,201);const wid=org.data.id;
 assert.equal((await req('GET',`/workspaces/${wid}/members`,undefined,b.accessToken)).status,404);
 const inv=await req('POST',`/workspaces/${wid}/members`,{userId:bid,role:'VIEWER'},a.accessToken);assert.equal(inv.status,201);assert.equal((await req('GET','/workspaces',undefined,b.accessToken)).data.items.length,1);
 assert.equal((await req('POST',`/workspaces/${wid}/accept`,undefined,b.accessToken,{'if-match':'"1"'})).status,200);
 assert.equal((await req('GET','/workspaces',undefined,b.accessToken)).data.items.length,2);
 assert.equal((await req('GET',`/workspaces/${wid}/members`,undefined,b.accessToken)).status,403);
 assert.equal((await req('PATCH',`/workspaces/${wid}/members/${inv.data.id}`,{role:'OWNER'},a.accessToken,{'if-match':'"2"'})).status,400);
 assert.equal((await req('PATCH',`/workspaces/${wid}/members/${inv.data.id}`,{role:'MANAGER'},a.accessToken,{'if-match':'"1"'})).status,412);
 assert.equal((await req('PATCH',`/workspaces/${wid}/members/${inv.data.id}`,{revoke:true},a.accessToken,{'if-match':'"2"'})).status,200);
 assert.equal((await req('GET','/workspaces',undefined,b.accessToken)).data.items.length,1);
 const extra=(await req('POST','/auth/login',{email:eb,password:pb,deviceLabel:'Second device'})).data;assert.ok(extra.accessToken);const listed=await req('GET','/auth/sessions',undefined,b.accessToken);assert.equal(listed.status,200);assert.equal(listed.data.items.length,2);const other=listed.data.items.find(s=>!s.current);assert.ok(other);assert.equal((await req('DELETE',`/auth/sessions/${other.familyId}`,undefined,b.accessToken)).status,200);assert.equal((await req('GET','/users/me',undefined,extra.accessToken)).status,401);
 const old=b;let r=await req('POST','/auth/refresh',{refreshToken:b.refreshToken});assert.equal(r.status,200);b=r.data;assert.equal((await req('GET','/users/me',undefined,old.accessToken)).status,401);
 assert.equal((await req('POST','/auth/refresh',{refreshToken:old.refreshToken})).status,401);assert.equal((await req('GET','/users/me',undefined,b.accessToken)).status,401);
 // Account B: exercise refresh reuse, then explicitly test the real per-email limit.
 async function loginOk(email,password){const response=await req('POST','/auth/login',{email,password});assert.equal(response.status,200,'Expected successful login');assert.ok(response.data.accessToken);assert.ok(response.data.refreshToken);return response.data;}
 b=await loginOk(eb,pb);
 const race=await Promise.all([req('POST','/auth/refresh',{refreshToken:b.refreshToken}),req('POST','/auth/refresh',{refreshToken:b.refreshToken})]);
 assert.deepEqual(race.map(x=>x.status).sort(),[200,401]);assert.equal((await req('GET','/users/me',undefined,race.find(x=>x.status===200).data.accessToken)).status,401);
 // B's two registration logins, extra device and pre-race login total four attempts.
 b=await loginOk(eb,pb); // fifth
 const blocked=await req('POST','/auth/login',{email:eb,password:pb});
 assert.equal(blocked.status,429,'Sixth login must be rate limited');assert.equal(blocked.data.accessToken,undefined);
 // Account C: independent reset/privacy scenario; keep the production limiter unchanged.
 let c=await register(ec,pb);const meC=await req('GET','/users/me',undefined,c.accessToken);assert.equal(meC.status,200);const cid=meC.data.id;assert.ok(cid);
 assert.equal((await req('POST','/auth/forgot',{email:ec})).status,200);
 const reset=await mail(ec,'RESET');const newpass='New synthetic password 432!';
 assert.equal((await req('POST','/auth/reset',{token:reset,password:newpass})).status,200);
 assert.equal((await req('GET','/users/me',undefined,c.accessToken)).status,401);
 assert.equal((await req('POST','/auth/refresh',{refreshToken:c.refreshToken})).status,401);
 assert.equal((await req('POST','/auth/reset',{token:reset,password:newpass})).status,401);
 assert.equal((await req('POST','/auth/login',{email:ec,password:pb})).status,401);
 c=await loginOk(ec,newpass);
 const reauth=await req('POST','/auth/reauth',{password:newpass},c.accessToken);assert.equal(reauth.status,200);const proof=reauth.data.reauthProof;assert.ok(proof);
 const key=randomUUID();let privacy=await req('POST','/privacy/requests',{kind:'DELETE',reauthProof:proof},c.accessToken,{'idempotency-key':key});assert.equal(privacy.status,202);assert.equal(privacy.data.state,'QUEUED');assert.equal((await req('GET','/users/me',undefined,c.accessToken)).status,401);assert.equal((await admin.user.findUnique({where:{id:cid}})).status,'DELETION_PENDING');
 // Dedicated test DB only; cleanup synthetic rows, including dependent records.
 const ws=await admin.workspace.findMany({where:{ownerUserId:{in:[aid,bid,cid]}},select:{id:true}}),ids=ws.map(w=>w.id);
 await admin.$transaction([admin.auditLog.deleteMany({where:{workspaceId:{in:ids}}}),admin.idempotencyKey.deleteMany({where:{workspaceId:{in:ids}}}),admin.membership.deleteMany({where:{workspaceId:{in:ids}}}),admin.workspace.deleteMany({where:{id:{in:ids}}}),admin.session.deleteMany({where:{userId:{in:[aid,bid,cid]}}}),admin.authChallenge.deleteMany({where:{userId:{in:[aid,bid,cid]}}}),admin.privacyRequest.deleteMany({where:{userId:{in:[aid,bid,cid]}}}),admin.identityAudit.deleteMany({where:{userId:{in:[aid,bid,cid]}}}),admin.user.deleteMany({where:{id:{in:[aid,bid,cid]}}})]);
});
