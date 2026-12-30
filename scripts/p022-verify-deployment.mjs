import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {protectLocal} from './lib/p016-test-accounts.mjs';
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');
const files=readdirSync(dir).filter(f=>f.includes('-p022-')&&f.endsWith('.dpapi')).sort();
if(files.length<3)throw Error('P0.22 snapshots missing');
const read=f=>JSON.parse(protectLocal(readFileSync(join(dir,f),'utf8'),true));
const before=read(files.at(-2)),after=read(files.at(-1));
if(before.project!=='password-manager-parola'||after.project!==before.project)throw Error('Unexpected project');
const hash=s=>createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex');
const source=after.rules.source.files.find(f=>f.name==='firestore.rules').content;
const functions=s=>Object.fromEntries(s.functions.map(f=>[f.name,[f.state,f.revision]]));
const result={rulesMatch:hash(source)===hash(readFileSync('firestore.rules','utf8')),
  functionsUnchanged:JSON.stringify(functions(before))===JSON.stringify(functions(after)),
  databaseLocationUnchanged:before.database.locationId===after.database.locationId};
console.log(JSON.stringify(result));
if(Object.values(result).some(v=>!v))throw Error('Unexpected deployment state');
