const {spawnSync}=require('node:child_process');
const raw=process.env.MIGRATION_DATABASE_URL;
if(!raw)throw new Error('MIGRATION_DATABASE_URL required; never use runtime credentials for migration');
let url;try{url=new URL(raw);}catch{throw new Error('Invalid migration URL');}
if(!['postgresql:','postgres:'].includes(url.protocol)||url.username!=='tutor_migrator'||!['localhost','127.0.0.1','db'].includes(url.hostname)||!['/tutor_dev','/tutor_test'].includes(url.pathname)||!url.password||url.search||url.hash)throw new Error('Migration allowed only on isolated G2 databases');
const env={...process.env,DATABASE_URL:raw};delete env.MIGRATION_DATABASE_URL;
const path=require('node:path');
const apiRoot=path.resolve(__dirname,'..');
const cli=path.join(apiRoot,'node_modules/prisma/build/index.js');
// Prisma resolves prisma.config.ts and relative schema paths from its working directory.
// Callers may launch this wrapper from the repository root (G15.3/G15.4) or apps/api.
const result=spawnSync(process.execPath,[cli,'migrate','deploy'],{cwd:apiRoot,stdio:'inherit',env});
process.exitCode=result.status??1;
