import {createRequire} from 'node:module';
import {join} from 'node:path';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {googleRest} from './lib/p016-google-rest.mjs';

// Production inspection only. No deployment, account creation or document writes.
const id='password-manager-parola';
const require=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/package.json'));
const auth=require('./lib/auth.js');
const account=auth.getProjectDefaultAccount(process.cwd())||auth.getGlobalDefaultAccount();
if(!account?.tokens?.refresh_token)throw Error('Firebase CLI authentication required');
const cached=account.tokens;
const token=cached.access_token && cached.expires_at>Date.now()+60000 ? cached :
  await auth.getAccessToken(cached.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
if(!token?.access_token || token.access_token===cached.refresh_token)throw Error('Firebase CLI reauthentication required');
const headers={Authorization:'Bearer '+token.access_token};
async function read(url) {
  const r=await googleRest(url,{headers});
  if(r.status!==200)throw Error('Read-only inspection '+new URL(url).hostname+' HTTP '+r.status);
  return r.result;
}
const project=await read('https://firebase.googleapis.com/v1beta1/projects/'+id);
if(project.projectId!==id || !/^\d+$/.test(String(project.projectNumber)))throw Error('Unexpected production project');
const number=String(project.projectNumber);
const billing=await read('https://cloudbilling.googleapis.com/v1/projects/'+id+'/billingInfo');
const db=await read('https://firestore.googleapis.com/v1/projects/'+id+'/databases/(default)');
const release=await read('https://firebaserules.googleapis.com/v1/projects/'+id+'/releases/cloud.firestore');
if(!release.rulesetName?.startsWith('projects/'+id+'/rulesets/') && !release.rulesetName?.startsWith('projects/'+number+'/rulesets/'))
  throw Error('Unexpected production rules target');
const rules=await read('https://firebaserules.googleapis.com/v1/'+release.rulesetName);
const source=rules.source?.files?.find(f=>f.name==='firestore.rules')?.content;
if(!source)throw Error('Production rules source unavailable');
const dir='tools/p016-production-audit-local';mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/firestore.production.rules',source);
const local=readFileSync('firestore.rules','utf8');
const services={};
for(const service of ['cloudfunctions.googleapis.com','cloudbuild.googleapis.com','artifactregistry.googleapis.com','run.googleapis.com']) {
  const r=await googleRest('https://serviceusage.googleapis.com/v1/projects/'+number+'/services/'+service,{headers});
  services[service]=r.status===200?r.result.state:'HTTP '+r.status;
}
const functions={},runtimeAccounts=new Set();
for(const version of ['v1','v2']) {
  let page='',list=[];
  do {
    const url='https://cloudfunctions.googleapis.com/'+version+'/projects/'+id+'/locations/-/functions'+(page?'?pageToken='+encodeURIComponent(page):'');
    const r=await googleRest(url,{headers});
    if(r.status!==200){functions[version]={status:'HTTP '+r.status};break;}
    for(const f of r.result.functions||[])if(f.serviceConfig?.serviceAccountEmail)runtimeAccounts.add(f.serviceConfig.serviceAccountEmail);
    list.push(...(r.result.functions||[]).map(f=>({name:f.name,runtime:f.runtime||f.buildConfig?.runtime,
      state:f.state||f.status,updated:f.updateTime||f.updateTime})));
    page=r.result.nextPageToken||'';
  }while(page);
  if(!functions[version])functions[version]=list;
}
// These POST methods only evaluate permissions or aggregate counts. They do not modify resources.
const requested=['cloudfunctions.functions.create','cloudfunctions.functions.update','cloudfunctions.functions.get',
  'cloudfunctions.functions.sourceCodeGet','cloudbuild.builds.create','artifactregistry.repositories.uploadArtifacts',
  'run.services.setIamPolicy','firebaseauth.users.create','firebaseauth.users.update',
  'firebaserules.rulesets.create','firebaserules.releases.update','datastore.indexes.create','datastore.indexes.update'];
const permissionResult=await googleRest('https://cloudresourcemanager.googleapis.com/v1/projects/'+id+':testIamPermissions',
  {method:'POST',headers,body:{permissions:requested}});
const permissions=permissionResult.status===200?{granted:permissionResult.result.permissions||[],
  unconfirmed:requested.filter(p=>!(permissionResult.result.permissions||[]).includes(p))}:'HTTP '+permissionResult.status;
const serviceAccountChecks=[];
for(const email of runtimeAccounts) {
  const r=await googleRest('https://iam.googleapis.com/v1/projects/-/serviceAccounts/'+encodeURIComponent(email)+':testIamPermissions',
    {method:'POST',headers,body:{permissions:['iam.serviceAccounts.actAs']}});
  serviceAccountChecks.push(r.status===200?(r.result.permissions||[]).includes('iam.serviceAccounts.actAs'):'HTTP '+r.status);
}
const defaultRuntime=number+'-compute@developer.gserviceaccount.com';
const defaultActAs=await googleRest('https://iam.googleapis.com/v1/projects/-/serviceAccounts/'+encodeURIComponent(defaultRuntime)+':testIamPermissions',
  {method:'POST',headers,body:{permissions:['iam.serviceAccounts.actAs']}});
const policy=await googleRest('https://cloudresourcemanager.googleapis.com/v1/projects/'+id+':getIamPolicy',
  {method:'POST',headers,body:{}});
const runtimeRoles=policy.status===200?[...runtimeAccounts].map(email=>
  (policy.result.bindings||[]).filter(b=>(b.members||[]).includes('serviceAccount:'+email)).map(b=>b.role).sort()):'HTTP '+policy.status;
async function count(collection,filter) {
  const structuredQuery={from:[{collectionId:collection,allDescendants:collection==='chunkHeads'}],
    ...(filter?{where:{fieldFilter:{field:{fieldPath:'state'},op:'EQUAL',value:{stringValue:filter}}}}:{})};
  const r=await googleRest('https://firestore.googleapis.com/v1/projects/'+id+'/databases/(default)/documents:runAggregationQuery',
    {method:'POST',headers,body:{structuredAggregationQuery:{structuredQuery,aggregations:[{alias:'count',count:{}}]}}});
  if(r.status!==200)return 'HTTP '+r.status;
  const rows=Array.isArray(r.result)?r.result:[r.result];
  const value=rows.find(x=>x.result?.aggregateFields?.count)?.result.aggregateFields.count.integerValue;
  return value===undefined?'unconfirmed':Number(value);
}
const counts={chunkHeads:await count('chunkHeads'),enabledGrants:await count('cloudFormatAccess','enabled'),
  frozenGrants:await count('cloudFormatAccess','frozen')};
const prefix='https://firestore.googleapis.com/v1/projects/'+id+'/databases/(default)/collectionGroups/';
const index=await googleRest(prefix+'chunkStaging/indexes',{headers});
const overrides={};
for(const [group,field] of [['parts','data'],['vaults','envelope.ciphertext'],['generations','envelope.ciphertext']]) {
  const r=await googleRest(prefix+group+'/fields/'+encodeURIComponent(field),{headers});
  overrides[group]=r.status===200?{indexCount:r.result.indexConfig?.indexes?.length||0,
    inherited:r.result.indexConfig?.usesAncestorConfig===true}:'HTTP '+r.status;
}
const result={project:id,number,billingEnabled:billing.billingEnabled===true,
  billingAccountLinked:!!billing.billingAccountName,database:{location:db.locationId,type:db.type},services,functions,
  permissions,serviceAccountActAs:serviceAccountChecks,runtimeRoles,
  existingRuntimeMatchesDefault:runtimeAccounts.size===1 && runtimeAccounts.has(defaultRuntime),
  defaultRuntimeActAs:defaultActAs.status===200?(defaultActAs.result.permissions||[]).includes('iam.serviceAccounts.actAs'):'HTTP '+defaultActAs.status,counts,
  rulesMatch:source===local,productionRulesSha256:createHash('sha256').update(source).digest('hex'),
  localRulesSha256:createHash('sha256').update(local).digest('hex'),
  chunkIndex:index.status===200?(index.result.indexes||[]).map(i=>({state:i.state,fields:i.fields?.map(f=>f.fieldPath)})):'HTTP '+index.status,
  overrides};
writeFileSync(dir+'/inspection.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
