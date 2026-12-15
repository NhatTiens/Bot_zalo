const {spawnSync}=require('node:child_process');
const raw=process.env.MIGRATION_DATABASE_URL;
if(!raw)throw new Error('MIGRATION_DATABASE_URL required; never use runtime credentials for migration');
let url;try{url=new URL(raw);}catch{throw new Error('Invalid migration URL');}
if(!['postgresql:','postgres:'].includes(url.protocol)||url.username!=='tutor_migrator'||!['localhost','127.0.0.1','db'].includes(url.hostname)||!['/tutor_dev','/tutor_test'].includes(url.pathname)||!url.password||url.search||url.hash)throw new Error('Migration allowed only on isolated G2 databases');
const env={...process.env,DATABASE_URL:raw};delete env.MIGRATION_DATABASE_URL;
const cli=require('node:path').join(__dirname,'../node_modules/prisma/build/index.js');
const result=spawnSync(process.execPath,[cli,'migrate','deploy'],{stdio:'inherit',env});
process.exitCode=result.status??1;
