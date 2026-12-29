import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {stagingAccess,STAGING_ID} from './lib/p016-staging-guard.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';

// Only the fixed, billing-disabled staging project can be modified. No Functions deployment.
const action=process.argv[2];
if(process.argv.length!==3 || !['apps','auth','rules','indexes','config'].includes(action))throw Error('Select a supported staging action');
const {headers}=await stagingAccess();
const firebase='https://firebase.googleapis.com/v1beta1/projects/'+STAGING_ID;
const rules='https://firebaserules.googleapis.com/v1/projects/'+STAGING_ID;
const firestore='https://firestore.googleapis.com/v1/projects/'+STAGING_ID+'/databases/(default)/collectionGroups/';
async function call(url,method='GET',body) {
  const response=await googleRest(url,{method,headers,body});
  if(response.status<200 || response.status>=300)throw Error('Staging API '+new URL(url).hostname+' '+method+' HTTP '+response.status);
  return response.result;
}
async function operation(op) {
  for(let i=0;i<60 && !op.done;i++) {
    if(!op.name?.startsWith('projects/'+STAGING_ID+'/') && !op.name?.startsWith('operations/'))throw Error('Unexpected operation target');
    await new Promise(r=>setTimeout(r,2000));
    op=await call('https://firebase.googleapis.com/v1beta1/'+op.name);
  }
  if(!op.done || op.error)throw Error('Staging app creation not confirmed');
}
async function appList(platform){return (await call(firebase+'/'+platform+'Apps')).apps||[];}
if(action==='apps') {
  for(const [platform,body] of [['web',{displayName:'Parola Staging Web'}],
    ['android',{displayName:'Parola Staging Android',packageName:'com.shadowlessstudios.passwordmanager.staging'}]]) {
    const existing=(await appList(platform)).find(a=>a.displayName===body.displayName);
    if(!existing)await operation(await call(firebase+'/'+platform+'Apps','POST',body));
    console.log(platform+' app present');
  }
}
if(action==='auth') {
  const app=(await appList('web')).find(a=>a.displayName==='Parola Staging Web');
  if(!app)throw Error('Missing staging web app');
  await operation(await call('https://firebase.googleapis.com/v1alpha/firebase:provisionFirebaseApp','POST',{
    parent:'projects/'+STAGING_ID,appNamespace:app.appId,webInput:{},
    firebaseAuthInput:{emailAuthProviderMode:'PROVIDER_ENABLED',anonymousAuthProviderMode:'PROVIDER_ENABLED'}}));
  const url='https://identitytoolkit.googleapis.com/admin/v2/projects/'+STAGING_ID+'/config';
  const config=await call(url);
  if(!config.signIn?.email?.enabled || !config.signIn?.anonymous?.enabled)throw Error('Auth configuration not confirmed');
  console.log('Email/password and anonymous auth enabled');
}
if(action==='rules') {
  const source=readFileSync('firestore.rules','utf8');
  const ruleset=await call(rules+'/rulesets','POST',{source:{files:[{name:'firestore.rules',content:source}]}});
  if(!ruleset.name?.startsWith('projects/'+STAGING_ID+'/rulesets/'))throw Error('Unexpected ruleset target');
  const name='projects/'+STAGING_ID+'/releases/cloud.firestore';
  const current=await googleRest(rules+'/releases/cloud.firestore',{headers});
  if(current.status===404)await call(rules+'/releases','POST',{name,rulesetName:ruleset.name});
  else if(current.status===200)await call(rules+'/releases/cloud.firestore','PATCH',{release:{name,rulesetName:ruleset.name}});
  else throw Error('Cannot inspect staging rules release');
  console.log('Firestore rules released');
}
if(action==='indexes') {
  const config=JSON.parse(readFileSync('firestore.indexes.json','utf8'));
  for(const index of config.indexes) {
    const url=firestore+encodeURIComponent(index.collectionGroup)+'/indexes';
    const fields=index.fields;
    const existing=(await call(url)).indexes||[];
    if(!existing.some(i=>i.queryScope===index.queryScope && fields.every((f,n)=>i.fields?.[n]?.fieldPath===f.fieldPath && i.fields[n].order===f.order)))
      await call(url,'POST',{queryScope:index.queryScope,fields});
  }
  for(const field of config.fieldOverrides) {
    if(field.indexes.length)throw Error('Unsupported field index override');
    const url=firestore+encodeURIComponent(field.collectionGroup)+'/fields/'+encodeURIComponent(field.fieldPath);
    await call(url+'?updateMask=indexConfig','PATCH',{indexConfig:{indexes:[]}});
  }
  console.log('Index configuration submitted; verify readiness separately');
}
if(action==='config') {
  const dir='tools/p016-staging-local';mkdirSync(dir,{recursive:true});
  for(const platform of ['web','android']) {
    const app=(await appList(platform)).find(a=>a.displayName===(platform==='web'?'Parola Staging Web':'Parola Staging Android'));
    if(!app)throw Error('Missing staging '+platform+' app');
    const config=await call(firebase+'/'+platform+'Apps/'+encodeURIComponent(app.appId)+'/config');
    if(platform==='web') {
      const c=config;
      if(c.projectId!==STAGING_ID)throw Error('Unexpected web project');
      writeFileSync('.env.p016-staging.local',Object.entries({VITE_FIREBASE_API_KEY:c.apiKey,VITE_FIREBASE_AUTH_DOMAIN:c.authDomain,
        VITE_FIREBASE_PROJECT_ID:c.projectId,VITE_FIREBASE_APP_ID:c.appId,VITE_P016_CHUNKED_CLOUD:'true',
        VITE_DELETE_ACCOUNT_BACKEND:'functions'}).map(([k,v])=>k+'='+v).join('\n')+'\n');
    } else {
      const data=Buffer.from(config.configFileContents,'base64');
      const c=JSON.parse(data.toString('utf8'));
      if(c.project_info.project_id!==STAGING_ID)throw Error('Unexpected Android project');
      writeFileSync(dir+'/google-services.json',data);
    }
  }
  console.log('Isolated local app configurations saved');
}
