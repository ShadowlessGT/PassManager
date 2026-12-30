import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {protectLocal} from './lib/p016-test-accounts.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');
const file=readdirSync(dir).filter(x=>x.endsWith('.dpapi')).sort().at(-1);
if(!file)throw Error('Missing rollback snapshot');
const s=JSON.parse(protectLocal(readFileSync(join(dir,file),'utf8'),true));
if(s.project!==PRODUCTION_ID || !s.sourceZip || !s.function?.serviceConfig || !s.rules?.source?.files || !s.overrides || !s.index)throw Error('Incomplete rollback');
const digest=createHash('sha256').update(Buffer.from(s.sourceZip,'base64')).digest('hex');
if(digest!=='ae34467adb8a6d4d206a55616ec724cb8f373223ac98993a81f2b2dacd4f8f99')throw Error('Unexpected rollback archive');
const {headers}=await productionReadAccess();
async function read(url){const r=await googleRest(url,{headers});if(r.status!==200)throw Error('Read HTTP '+r.status);return r.result;}
const release=await read('https://firebaserules.googleapis.com/v1/projects/'+PRODUCTION_ID+'/releases/cloud.firestore');
if(release.rulesetName!==s.release.rulesetName)throw Error('Rules release drift');
const fn=await read('https://cloudfunctions.googleapis.com/v2/projects/'+PRODUCTION_ID+'/locations/europe-west3/functions/deleteOwnAccount');
if(fn.updateTime!==s.function.updateTime)throw Error('Function drift');
const base='https://firestore.googleapis.com/v1/projects/'+PRODUCTION_ID+'/databases/(default)/collectionGroups/';
const index=await read(base+'chunkStaging/indexes');
if(JSON.stringify(index.indexes||[])!==JSON.stringify(s.index.indexes||[]))throw Error('Index drift');
for(const [group,field] of [['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext']]){
 const live=await read(base+group+'/fields/'+encodeURIComponent(field));
 if(JSON.stringify(live.indexConfig)!==JSON.stringify(s.overrides[group].indexConfig))throw Error('Field index drift');
}
console.log('PASS DPAPI rollback, archive hash, configuration, live rules/function/index drift');
