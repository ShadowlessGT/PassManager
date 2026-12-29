import {spawnSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {unzipSync} from 'fflate';
import {googleRest} from './lib/p016-google-rest.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {protectLocal} from './lib/p016-test-accounts.mjs';

// Cloud reads only. Source archives and function configuration are DPAPI encrypted locally.
const {headers}=await productionReadAccess();
async function read(url) {
  const r=await googleRest(url,{headers});
  if(r.status!==200)throw Error('Rollback snapshot read failed: HTTP '+r.status);
  return r.result;
}
const rulesBase='https://firebaserules.googleapis.com/v1/projects/'+PRODUCTION_ID;
const release=await read(rulesBase+'/releases/cloud.firestore');
if(!release.rulesetName?.startsWith('projects/'+PRODUCTION_ID+'/rulesets/'))throw Error('Unexpected rules target');
const rules=await read('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
const base='https://firestore.googleapis.com/v1/projects/'+PRODUCTION_ID+'/databases/(default)/collectionGroups/';
const index=await read(base+'chunkStaging/indexes');
const overrides={};
for(const [group,field] of [['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext']])
  overrides[group]=await read(base+group+'/fields/'+encodeURIComponent(field));
const fn=await read('https://cloudfunctions.googleapis.com/v2/projects/'+PRODUCTION_ID+'/locations/europe-west3/functions/deleteOwnAccount');
const source=fn.buildConfig?.source?.storageSource||fn.buildConfig?.sourceProvenance?.resolvedStorageSource;
if(!source?.bucket || !source?.object)throw Error('Previous function source unavailable');
const uri='https://storage.googleapis.com/storage/v1/b/'+encodeURIComponent(source.bucket)+'/o/'+encodeURIComponent(source.object)+
  '?alt=media'+(source.generation?'&generation='+encodeURIComponent(source.generation):'');
const config=['url = '+JSON.stringify(uri),'header = '+JSON.stringify('Authorization: '+headers.Authorization),
  'silent','show-error','fail','max-time = 60'].join('\n')+'\n';
const download=spawnSync('curl.exe',['--config','-'],{input:config,timeout:65000,maxBuffer:64*1024*1024});
if(download.status!==0)throw Error('Previous function archive unavailable');
const zip=unzipSync(new Uint8Array(download.stdout),{filter:f=>/(^|\/)(index\.js|accountDeletion\.js)$/.test(f.name)});
if(!Object.keys(zip).some(n=>n.endsWith('accountDeletion.js')) || !Object.keys(zip).some(n=>n.endsWith('index.js')))
  throw Error('Previous function archive incomplete');
const snapshot={project:PRODUCTION_ID,capturedAt:new Date().toISOString(),release,rules,index,overrides,
  function:fn,sourceZip:download.stdout.toString('base64')};
const plain=JSON.stringify(snapshot),encrypted=protectLocal(plain);
if(protectLocal(encrypted,true)!==plain)throw Error('DPAPI snapshot verification failed');
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');mkdirSync(dir,{recursive:true});
const path=join(dir,new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex')+'.dpapi');
writeFileSync(path,encrypted,{flag:'wx'});
console.log('PASS encrypted local rollback snapshot and DPAPI roundtrip');
console.log('Previous function source SHA-256:',createHash('sha256').update(download.stdout).digest('hex'));
console.log('Snapshot stored under ParolaProductionQualification/rollback in the local Windows profile.');
