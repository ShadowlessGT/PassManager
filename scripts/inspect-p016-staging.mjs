import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stagingAccess,STAGING_ID,STAGING_NUMBER} from './lib/p016-staging-guard.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';

const {headers}=await stagingAccess();
async function get(url) {
  const r=await googleRest(url,{headers});
  if(r.status!==200)throw Error('Staging inspection HTTP '+r.status+' at '+new URL(url).hostname);
  return r.result;
}
const base='https://firebase.googleapis.com/v1beta1/projects/'+STAGING_ID;
const project=await get(base);
const analytics=await googleRest(base+'/analyticsDetails',{headers});
if(![200,404].includes(analytics.status))throw Error('Cannot verify Analytics association');
const db=await get('https://firestore.googleapis.com/v1/projects/'+STAGING_ID+'/databases/(default)');
const auth=await get('https://identitytoolkit.googleapis.com/admin/v2/projects/'+STAGING_ID+'/config');
const web=await get(base+'/webApps'),android=await get(base+'/androidApps');
const release=await get('https://firebaserules.googleapis.com/v1/projects/'+STAGING_ID+'/releases/cloud.firestore');
if(!release.rulesetName?.startsWith('projects/'+STAGING_ID+'/rulesets/'))throw Error('Unexpected rules target');
const rules=await get('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
const source=rules.source?.files?.find(f=>f.name==='firestore.rules')?.content;
const local=readFileSync('firestore.rules','utf8');
const prefix='https://firestore.googleapis.com/v1/projects/'+STAGING_ID+'/databases/(default)/collectionGroups/';
const indexes=await get(prefix+'chunkStaging/indexes');
const overrides=[];
for(const [group,field] of [['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext']]) {
  const f=await get(prefix+group+'/fields/'+encodeURIComponent(field));
  overrides.push({group,disabled:!!f.indexConfig && !(f.indexConfig.indexes||[]).length && f.indexConfig.usesAncestorConfig!==true,
    inherited:f.indexConfig?.usesAncestorConfig===true,indexCount:f.indexConfig?.indexes?.length||0});
}
const digest=s=>createHash('sha256').update(s||'').digest('hex');
const result={project:project.projectId,number:String(project.projectNumber),billing:'Spark (billing disabled)',
  analyticsLinked:analytics.status===200 && !!analytics.result.analyticsProperty,
  database:{location:db.locationId,type:db.type,deleteProtection:db.deleteProtectionState},
  auth:{emailPassword:auth.signIn?.email?.enabled===true,anonymous:auth.signIn?.anonymous?.enabled===true},
  apps:{web:(web.apps||[]).length,android:(android.apps||[]).length,
    stagingPackage:(android.apps||[]).some(a=>a.packageName==='com.shadowlessstudios.passwordmanager.staging')},
  rulesMatch:digest(source)===digest(local),indexes:(indexes.indexes||[]).map(i=>({scope:i.queryScope,state:i.state,
    fields:i.fields?.map(f=>f.fieldPath)})),overrides};
if(result.project!==STAGING_ID || result.number!==STAGING_NUMBER)throw Error('Unexpected project');
console.log(JSON.stringify(result,null,2));
