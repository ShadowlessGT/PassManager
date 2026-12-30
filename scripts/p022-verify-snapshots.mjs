import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {protectLocal} from './lib/p016-test-accounts.mjs';
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');
const paths=readdirSync(dir).filter(p=>p.includes('-p022-')&&p.endsWith('.dpapi')).sort();
if(paths.length<2)throw Error('Two P0.22 snapshots required');
const read=p=>JSON.parse(protectLocal(readFileSync(join(dir,p),'utf8'),true));
const a=read(paths.at(-2)),b=read(paths.at(-1));
if(a.project!=='password-manager-parola'||b.project!==a.project)throw Error('Unexpected project');
const stableDatabase=d=>Object.fromEntries(['name','locationId','type','concurrencyMode','appEngineIntegrationMode',
  'pointInTimeRecoveryEnablement','deleteProtectionState','databaseEdition','cmekConfig','freeTier'].map(k=>[k,d[k]]));
const changedDatabaseFields=[...new Set([...Object.keys(a.database),...Object.keys(b.database)])]
  .filter(k=>JSON.stringify(a.database[k])!==JSON.stringify(b.database[k]));
console.log('Changed database metadata fields:',JSON.stringify(changedDatabaseFields));
const keys=['release','rules','indexes','fields','billing','functions'];
keys.push('database');
const da=stableDatabase(a.database),db=stableDatabase(b.database);
const equal=Object.fromEntries(keys.map(k=>[k,JSON.stringify(a[k])===JSON.stringify(b[k])]));
equal.database=JSON.stringify(da)===JSON.stringify(db);
console.log(JSON.stringify(equal));
if(Object.values(equal).some(v=>!v))throw Error('Production drift detected');
