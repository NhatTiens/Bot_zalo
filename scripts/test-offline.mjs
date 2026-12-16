import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const list=dir=>readdirSync(new URL('../'+dir+'/',import.meta.url)).filter(f=>f.endsWith('.test.mjs')&&!f.endsWith('-db.test.mjs')).sort().map(f=>fileURLToPath(new URL('../'+dir+'/'+f,import.meta.url)));
const suites=[...list('tests'),...list('scripts')];
if(!suites.length)throw Error('No offline tests discovered');
const result=spawnSync(process.execPath,['--experimental-strip-types','--disable-warning=ExperimentalWarning','--test',...suites],{stdio:'inherit'});
process.exitCode=result.status??1;
