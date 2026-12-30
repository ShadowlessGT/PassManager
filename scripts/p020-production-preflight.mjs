import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
import {protectLocal} from './lib/p016-test-accounts.mjs';

// Read-only. No vault documents, user records or secret payloads are fetched.
const {headers}=await productionReadAccess();
const read=async url=>{const r=await googleRest(url,{headers});if(r.status!==200)throw Error('Preflight '+new URL(url).hostname+' HTTP '+r.status);return r.result;};
const id=PRODUCTION_ID, rulesBase='https://firebaserules.googleapis.com/v1/projects/'+id;
const release=await read(rulesBase+'/releases/cloud.firestore');
if(!release.rulesetName?.startsWith('projects/'+id+'/rulesets/'))throw Error('Unexpected rules target');
const rules=await read('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
const base='https://firestore.googleapis.com/v1/projects/'+id+'/databases/(default)';
const database=await read(base);
const indexes=await read(base+'/collectionGroups/-/indexes');
const fields={};
for(const [group,field] of [['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext'],['incrementalObjects','ciphertext']]){
  const r=await googleRest(base+'/collectionGroups/'+group+'/fields/'+encodeURIComponent(field),{headers});
  fields[group+'.'+field]=r.status===200?r.result:{httpStatus:r.status};
}
const functions={};let token='';
do{
  const page=await read('https://cloudfunctions.googleapis.com/v2/projects/'+id+'/locations/-/functions'+(token?'?pageToken='+encodeURIComponent(token):''));
  for(const f of page.functions||[])functions[f.name.split('/').at(-1)]=f;
  token=page.nextPageToken||'';
}while(token);
const sources={};
for(const name of ['deleteOwnAccount','cleanupOwnChunkStaging','pruneOwnChunkGeneration']){
  const f=functions[name],s=f?.buildConfig?.sourceProvenance?.resolvedStorageSource||f?.buildConfig?.source?.storageSource;
  if(!s?.bucket||!s?.object)throw Error('Rollback source unavailable for '+name);
  const key=[s.bucket,s.object,s.generation||''].join('/');
  if(!sources[key]){
    const url='https://storage.googleapis.com/storage/v1/b/'+encodeURIComponent(s.bucket)+'/o/'+encodeURIComponent(s.object)+'?alt=media'+(s.generation?'&generation='+encodeURIComponent(s.generation):'');
    const config=['url = '+JSON.stringify(url),'header = '+JSON.stringify('Authorization: '+headers.Authorization),'silent','fail','max-time = 60'].join('\n')+'\n';
    const p=spawnSync('curl.exe',['--config','-'],{input:config,timeout:65000,maxBuffer:64*1024*1024,windowsHide:true});
    if(p.status!==0||!p.stdout.length)throw Error('Rollback archive unavailable for '+name);
    sources[key]={sha256:createHash('sha256').update(p.stdout).digest('hex'),archive:p.stdout.toString('base64')};
  }
}
const billing=await read('https://cloudbilling.googleapis.com/v1/projects/'+id+'/billingInfo');
const snapshot={capturedAt:new Date().toISOString(),project:id,database,release,rules,indexes,fields,functions,sources,billing};
const plain=JSON.stringify(snapshot),encrypted=protectLocal(plain);
if(protectLocal(encrypted,true)!==plain)throw Error('DPAPI roundtrip failed');
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification','rollback');
mkdirSync(dir,{recursive:true});
const path=join(dir,new Date().toISOString().replace(/[:.]/g,'-')+'-p020-'+randomBytes(4).toString('hex')+'.dpapi');
writeFileSync(path,encrypted,{flag:'wx'});
const source=rules.source?.files?.find(f=>f.name==='firestore.rules')?.content;
if(!source)throw Error('Rules source missing');
const digest=s=>createHash('sha256').update(s).digest('hex');
console.log(JSON.stringify({capturedAt:snapshot.capturedAt,project:id,location:database.locationId,billingEnabled:billing.billingEnabled,
  rulesRelease:release.rulesetName,liveRulesSha256:digest(source),localRulesSha256:digest(readFileSync('firestore.rules')),
  indexes:(indexes.indexes||[]).map(i=>({name:i.name,state:i.state,fields:i.fields?.map(f=>f.fieldPath)})),
  fieldOverrides:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,{httpStatus:v.httpStatus,indexConfig:v.indexConfig}])),
  functions:Object.fromEntries(Object.entries(functions).map(([n,f])=>[n,{name:f.name,state:f.state,updateTime:f.updateTime,
    revision:f.serviceConfig?.revision,runtime:f.buildConfig?.runtime}])),
  rollbackSnapshot:path,archiveHashes:Object.values(sources).map(s=>s.sha256)},null,2));
