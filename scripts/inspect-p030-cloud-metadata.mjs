// Read-only production metadata inspection. Never request ciphertext, key
// wrappers, Firebase ID tokens or vault payloads.
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {googleRest} from './lib/p016-google-rest.mjs';

const project='password-manager-parola',email=process.env.PAROLA_DIAGNOSTIC_EMAIL;
if(!email)throw Error('Set PAROLA_DIAGNOSTIC_EMAIL for the authorized account');
const require=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/package.json'));
const auth=require('./lib/auth.js');
const account=auth.getProjectDefaultAccount(process.cwd())||auth.getGlobalDefaultAccount();
if(!account?.tokens?.refresh_token)throw Error('Firebase CLI login required');
let token;
try {token=await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);}
catch{throw Error('Firebase CLI reauthentication required');}
if(!token?.access_token || token.access_token===account.tokens.refresh_token)throw Error('Firebase CLI reauthentication required');
const headers={Authorization:'Bearer '+token.access_token};
async function request(url,options={}){
  const r=await googleRest(url,{...options,headers});
  return {status:r.status,data:r.result};
}
const lookup=await request('https://identitytoolkit.googleapis.com/v1/projects/'+project+
  '/accounts:lookup?fields=users(localId,email,disabled)',{method:'POST',body:{email:[email]}});
if(lookup.status!==200){console.log(JSON.stringify({project,cliTokenRefreshed:true,authLookupHttp:lookup.status},null,2));process.exit(1);}
const users=(lookup.data.users??[]).filter(u=>u.email?.toLowerCase()===email.toLowerCase());
if(users.length!==1 || !users[0].localId)throw Error('Unique account not confirmed');
const uid=users[0].localId;
if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Unexpected UID format');
const base='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents';
const parent=base+'/vaults/'+uid;
const mask=(fields)=>fields.map(f=>'mask.fieldPaths='+encodeURIComponent(f)).join('&');
async function list(collection,fields){
  let page='',items=[];
  do{
    const r=await request(parent+'/'+collection+'?pageSize=100&'+mask(fields)+(page?'&pageToken='+encodeURIComponent(page):''));
    if(r.status!==200)return {status:r.status,items};
    items.push(...(r.data.documents??[]));page=r.data.nextPageToken??'';
  }while(page);
  return {status:200,items};
}
const count=await request(parent+':runAggregationQuery',{method:'POST',body:{
  structuredAggregationQuery:{structuredQuery:{from:[{collectionId:'incrementalObjects'}]},
    aggregations:[{alias:'count',count:{}}]}}});
const keys=await list('incrementalKeys',['format','uid','vaultId','keyId']);
const commits=await list('incrementalCommits',['sequence','protocol','createdAt']);
const objects=await list('incrementalObjects',['format','context.kind','context.objectId','context.vaultId','context.uid','context.parents']);
const access=await request(base+'/incrementalAccess/'+uid+'?'+mask(['state']));
const gc=await request(base+'/incrementalGcLocks/'+uid+'?'+mask(['expiresAtMs']));
const legacyChunk=await request(parent+'/chunkHeads/current?'+mask(['revision','generationId']));
const legacyRoot=await request(parent+'?'+mask(['updatedAt']));
const release=await request('https://firebaserules.googleapis.com/v1/projects/'+project+'/releases/cloud.firestore');
const policy=await request('https://cloudresourcemanager.googleapis.com/v1/projects/'+project+':getIamPolicy?fields=auditConfigs',
  {method:'POST',body:{}});
const firestoreAudit=(policy.data.auditConfigs??[]).filter(c=>['allServices','firestore.googleapis.com','datastore.googleapis.com'].includes(c.service))
  .flatMap(c=>(c.auditLogConfigs??[]).map(l=>({service:c.service,type:l.logType})));
let rulesMatch=null;
if(release.status===200 && release.data.rulesetName?.startsWith('projects/')){
  const rules=await request('https://firebaserules.googleapis.com/v1/'+release.data.rulesetName);
  const source=rules.data.source?.files?.map(f=>f.content).join('\n');
  if(rules.status===200 && source)rulesMatch=source.replace(/\r\n/g,'\n').trim()===readFileSync('firestore.rules','utf8').replace(/\r\n/g,'\n').trim();
}
const head=await request(parent+'/incrementalHeads/current?'+mask(['sequence','protocol','keyId','vaultId','root.kind','root.objectId','root.revision']));
const field=(d,k)=>d?.fields?.[k];
const hf=head.status===200?head.data.fields??{}:{};
const headKey=hf.keyId?.stringValue,root=hf.root?.mapValue?.fields??{},revision=root.revision?.stringValue;
const object=revision&&/^[A-Za-z0-9_-]{1,128}$/.test(revision)
  ?await request(parent+'/incrementalObjects/'+revision+'?'+mask(['format','context.kind','context.objectId'])):null;
const commit=revision&&/^[A-Za-z0-9_-]{1,128}$/.test(revision)
  ?await request(parent+'/incrementalCommits/'+revision+'?'+mask(['sequence','protocol'])):null;
const rows=Array.isArray(count.data)?count.data:[count.data];
const objectCount=rows.find(x=>x.result?.aggregateFields?.count)?.result.aggregateFields.count.integerValue;
const keyNames=keys.items.map(d=>d.name.split('/').at(-1));
const contexts=objects.items.map(d=>field(d,'context')?.mapValue?.fields??{});
const keyVaults=new Set(keys.items.map(d=>field(d,'vaultId')?.stringValue).filter(Boolean));
const kindCounts={};
for(const c of contexts){const k=c.kind?.stringValue??'unknown';kindCounts[k]=(kindCounts[k]??0)+1;}
const roots=contexts.filter(c=>c.kind?.stringValue==='manifest' && c.objectId?.stringValue==='root');
// The audit query is read-only and projects only timestamps, method and status.
// Data Access logs may be disabled or unavailable to the CLI identity.
function auditStatus(projection='entries(timestamp,protoPayload(methodName,status(code))),nextPageToken'){
  const url='https://logging.googleapis.com/v2/entries:list?fields='+encodeURIComponent(projection);
  const body={resourceNames:['projects/'+project],filter:
    'resource.type="firestore_database" AND protoPayload.serviceName="firestore.googleapis.com" AND protoPayload.status.code!=0 AND protoPayload.resourceName:"vaults/'+uid+'" AND timestamp>="'+
    new Date(Date.now()-7*86400000).toISOString()+'"',orderBy:'timestamp desc',pageSize:100};
  const config=['url = '+JSON.stringify(url),'request = "POST"','max-time = 45','silent','show-error',
    'header = '+JSON.stringify('Authorization: Bearer '+token.access_token),
    'header = "Content-Type: application/json"','data-binary = '+JSON.stringify(JSON.stringify(body)),
    'write-out = "\\n%{http_code}"'].join('\n')+'\n';
  const p=spawnSync('curl.exe',['--config','-'],{input:config,encoding:'utf8',timeout:50000,maxBuffer:2*1024*1024});
  if(p.status!==0)return {transport:'unavailable'};
  const cut=p.stdout.lastIndexOf('\n'),status=Number(p.stdout.slice(cut+1));
  if(status!==200){
    let reason='';try{reason=String(JSON.parse(p.stdout.slice(0,cut)).error?.message??'').replaceAll(uid,'[uid]').slice(0,350);}catch{}
    if(status===400 && projection!=='entries(timestamp),nextPageToken')return {firstHttp:status,
      fallback:auditStatus('entries(timestamp),nextPageToken')};
    return {http:status,reason};
  }
  const data=JSON.parse(p.stdout.slice(0,cut));
  return {http:status,count:data.entries?.length??0,more:!!data.nextPageToken,
    errors:(data.entries??[]).map(e=>({timestamp:e.timestamp,method:e.protoPayload?.methodName,code:e.protoPayload?.status?.code}))};
}
console.log(JSON.stringify({
  project,cliTokenRefreshed:true,authAccountFound:true,uid,accountDisabled:users[0].disabled===true,
  incrementalObjects:{http:count.status,count:objectCount===undefined?null:Number(objectCount),expected:381},
  keyEnvelopes:{http:keys.status,count:keys.items.length,formats:keys.items.map(d=>Number(field(d,'format')?.integerValue??0))},
  stagedMetadata:{http:objects.status,count:contexts.length,kindCounts,rootCandidates:roots.length,
    rootMatchesKeyVault:roots.filter(c=>keyVaults.has(c.vaultId?.stringValue)).length,
    rootWithoutParents:roots.filter(c=>!(c.parents?.arrayValue?.values??[]).length).length,
    allOwnerMatches:contexts.every(c=>c.uid?.stringValue===uid),
    keyOwnerMatches:keys.items.every(d=>field(d,'uid')?.stringValue===uid)},
  guards:{accessHttp:access.status,frozen:field(access.data,'state')?.stringValue==='frozen',
    gcLockHttp:gc.status,gcLockActive:gc.status===200 && Number(field(gc.data,'expiresAtMs')?.integerValue??0)>Date.now()},
  legacy:{chunkHeadHttp:legacyChunk.status,rootHttp:legacyRoot.status},
  productionRulesMatchRepository:rulesMatch,
  auditConfiguration:{http:policy.status,firestoreAudit},
  audit: process.argv.includes('--audit')?auditStatus():{status:'not requested'},
  head:{http:head.status,exists:head.status===200,sequence:Number(hf.sequence?.integerValue??0),
    protocol:Number(hf.protocol?.integerValue??0),keyPresent:!!headKey&&keyNames.includes(headKey),
    rootKind:root.kind?.stringValue??null,rootObjectIsRoot:root.objectId?.stringValue==='root'},
  commits:{http:commits.status,count:commits.items.length,
    sequences:commits.items.map(d=>Number(field(d,'sequence')?.integerValue??0)).sort((a,b)=>a-b).slice(-10)},
  headRootObjectHttp:object?.status??null,headCommitHttp:commit?.status??null,
  headCommitSequence:commit?.status===200?Number(field(commit.data,'sequence')?.integerValue??0):null
},null,2));
