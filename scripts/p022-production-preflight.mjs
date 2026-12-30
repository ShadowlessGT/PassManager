import {createHash,randomBytes} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {productionReadAccess,PRODUCTION_ID as id} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
import {protectLocal} from './lib/p016-test-accounts.mjs';

// Read-only. No document contents or user records are requested.
const {headers}=await productionReadAccess();
async function read(url) {
  const r=await googleRest(url,{headers});
  if(r.status!==200)throw Error('Read '+new URL(url).hostname+' HTTP '+r.status);
  return r.result;
}
const rulesBase='https://firebaserules.googleapis.com/v1/projects/'+id;
const release=await read(rulesBase+'/releases/cloud.firestore');
if(!release.rulesetName?.startsWith('projects/'+id+'/rulesets/'))throw Error('Unexpected rules target');
const rules=await read('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
const source=rules.source?.files?.find(f=>f.name==='firestore.rules')?.content;
if(!source)throw Error('Rules source missing');
const base='https://firestore.googleapis.com/v1/projects/'+id+'/databases/(default)';
const database=await read(base),indexes=await read(base+'/collectionGroups/-/indexes');
const fields={};
for(const [group,field] of [['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext'],['incrementalObjects','ciphertext']]){
  const r=await googleRest(base+'/collectionGroups/'+group+'/fields/'+encodeURIComponent(field),{headers});
  fields[group+'.'+field]=r.status===200?r.result:{httpStatus:r.status};
}
const billing=await read('https://cloudbilling.googleapis.com/v1/projects/'+id+'/billingInfo');
const functions=[];
let cursor='';
do{
  const page=await read('https://cloudfunctions.googleapis.com/v2/projects/'+id+'/locations/-/functions'+(cursor?'?pageToken='+encodeURIComponent(cursor):''));
  functions.push(...(page.functions??[]).map(f=>({name:f.name,state:f.state,revision:f.serviceConfig?.revision})));
  cursor=page.nextPageToken??'';
}while(cursor);
const snapshot={project:id,capturedAt:new Date().toISOString(),release,rules,database,indexes,fields,billing,functions};
const plain=JSON.stringify(snapshot),encrypted=protectLocal(plain);
if(protectLocal(encrypted,true)!==plain)throw Error('DPAPI verification failed');
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');
mkdirSync(dir,{recursive:true});
const path=join(dir,new Date().toISOString().replace(/[:.]/g,'-')+'-p022-'+randomBytes(4).toString('hex')+'.dpapi');
writeFileSync(path,encrypted,{flag:'wx'});
const digest=s=>createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex');
const local=readFileSync('firestore.rules','utf8');
console.log(JSON.stringify({project:id,capturedAt:snapshot.capturedAt,location:database.locationId,billingEnabled:billing.billingEnabled,
  rulesRelease:release.rulesetName,liveRulesSha256:digest(source),localRulesSha256:digest(local),rulesMatch:digest(source)===digest(local),
  indexes:(indexes.indexes??[]).map(i=>({group:i.name?.split('/collectionGroups/')[1]?.split('/')[0],state:i.state,fields:i.fields?.map(f=>f.fieldPath)})),
  fields:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,{status:v.httpStatus??200,indexConfig:v.indexConfig}])),
  functions,rollbackSnapshot:path},null,2));
