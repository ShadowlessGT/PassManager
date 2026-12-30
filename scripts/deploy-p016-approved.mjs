import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
const stages={
 deletion:'functions:deleteOwnAccount',
 callables:'functions:getCloudFormatAccess,functions:setCloudFormatAccess,functions:cleanupOwnChunkStaging,functions:pruneOwnChunkGeneration',
 authcheck:'functions:getCloudFormatAccess,functions:setCloudFormatAccess',
 rules:'firestore:rules'
};
const stage=process.argv[2];
if(!Object.hasOwn(stages,stage)||process.argv[3]!=='--approved-production-deployment')throw Error('Explicit approved stage required');
const cli=join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/bin/firebase.js');
if(!existsSync(cli))throw Error('Firebase CLI missing');
const r=spawnSync(process.execPath,[cli,'deploy','--project','password-manager-parola','--only',stages[stage],'--non-interactive'],
 {stdio:'inherit',windowsHide:true,timeout:1200000,env:{...process.env,CI:'true'}});
if(r.status!==0)throw Error('Deployment not confirmed, inspect live state before retry');
