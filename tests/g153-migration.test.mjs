import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

// Test only launch mechanics using a fake CLI: no database or credentials required.
test('migration wrapper always runs Prisma from apps/api, independent of caller directory',t=>{
 const root=mkdtempSync(join(tmpdir(),'zat-migrate-cwd-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const api=join(root,'apps','api'),scripts=join(api,'scripts'),cliDir=join(api,'node_modules','prisma','build');
 mkdirSync(scripts,{recursive:true});mkdirSync(cliDir,{recursive:true});
 const wrapper=join(scripts,'migrate.cjs');copyFileSync(new URL('../apps/api/scripts/migrate.cjs',import.meta.url),wrapper);
 writeFileSync(join(cliDir,'index.js'),"console.log(JSON.stringify({cwd:process.cwd(),args:process.argv.slice(2),db:process.env.DATABASE_URL,hasMigration:!!process.env.MIGRATION_DATABASE_URL}));");
 const migration='postgresql://tutor_migrator:synthetic@127.0.0.1:5432/tutor_test';
 const env={...process.env,MIGRATION_DATABASE_URL:migration,DATABASE_URL:'invalid-runtime-url'};
 for(const cwd of [root,api,tmpdir()]){
  const r=spawnSync(process.execPath,[wrapper],{cwd,env,encoding:'utf8',timeout:10000,windowsHide:true});
  assert.equal(r.status,0,r.stderr);const data=JSON.parse(r.stdout.trim());
  assert.equal(realpathSync(data.cwd),realpathSync(api));assert.deepEqual(data.args,['migrate','deploy']);
  assert.equal(data.db,migration);assert.equal(data.hasMigration,false);
 }
 const unsafe=spawnSync(process.execPath,[wrapper],{cwd:root,env:{...env,MIGRATION_DATABASE_URL:'postgresql://tutor_app:synthetic@127.0.0.1:5432/tutor_test'},encoding:'utf8',timeout:10000,windowsHide:true});
 assert.notEqual(unsafe.status,0);assert.match(unsafe.stderr,/Migration allowed only on isolated G2 databases/);assert.equal(unsafe.stdout,'');
});
