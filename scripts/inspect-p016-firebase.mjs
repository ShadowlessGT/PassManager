// Read-only infrastructure inspection using the existing Firebase CLI login.
// Never requests document contents or prints credentials.
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const require=createRequire(import.meta.url);
const auth=require(join(process.env.APPDATA,'npm','node_modules','firebase-tools','lib','auth.js'));
const account=auth.getProjectDefaultAccount(process.cwd()) || auth.getGlobalDefaultAccount();
if(!account?.tokens?.refresh_token)throw Error('Firebase CLI login required');
const token=await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
const project='password-manager-parola';
async function get(url){
  try{
    const r=await fetch(url,{headers:{Authorization:'Bearer '+token.access_token}});
    return r.ok?{status:r.status,data:await r.json()}:{status:r.status};
  }catch{return {status:'network-error'};}
}
const db='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)';
const [database,billing,backups,indexes,release]=await Promise.all([
  get(db),get('https://cloudbilling.googleapis.com/v1/projects/'+project+'/billingInfo'),
  get(db+'/backupSchedules'),get(db+'/collectionGroups/-/indexes'),
  get('https://firebaserules.googleapis.com/v1/projects/'+project+'/releases/cloud.firestore')
]);
const permissions=['firebaserules.releases.update','firebaserules.rulesets.create',
  'datastore.indexes.create','cloudfunctions.functions.create','cloudfunctions.functions.update',
  'serviceusage.services.use','iam.serviceAccounts.actAs'];
let iam={status:'network-error'};
try{
  // testIamPermissions evaluates permissions without changing policy.
  const r=await fetch('https://cloudresourcemanager.googleapis.com/v1/projects/'+project+':testIamPermissions',{
    method:'POST',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({permissions})
  });
  iam={status:r.status,...(r.ok?{granted:(await r.json()).permissions??[]}: {})};
}catch{}
let rules={status:release.status};
if(release.data?.rulesetName){
  const set=await get('https://firebaserules.googleapis.com/v1/'+release.data.rulesetName);
  rules={status:set.status,rulesetName:release.data.rulesetName,updated:release.data.updateTime};
  if(set.data?.source?.files){
    const files=set.data.source.files;
    const source=files.map(f=>f.content).join('\n');
    rules.sha256=createHash('sha256').update(source).digest('hex');
    rules.hasChunkHeads=source.includes('chunkHeads');
    rules.hasLegacyReadGuard=source.includes('allow read: if owner(uid) && !chunkActive(uid)');
    rules.matchesRepository=source.replace(/\r\n/g,'\n').trim()===readFileSync('firestore.rules','utf8').replace(/\r\n/g,'\n').trim();
    const out='tools/play-release/out';mkdirSync(out,{recursive:true});
    writeFileSync(join(out,'firebase-rules-before-v40.json'),JSON.stringify({project,rulesetName:rules.rulesetName,files},null,2));
  }
}
const result={
  project,database:{status:database.status,locationId:database.data?.locationId,type:database.data?.type,
    pitr:database.data?.pointInTimeRecoveryEnablement,deleteProtection:database.data?.deleteProtectionState},
  billing:{status:billing.status,enabled:billing.data?.billingEnabled},
  backupSchedules:{status:backups.status,count:backups.data?.backupSchedules?.length??(backups.status===200?0:undefined)},
  indexes:{status:indexes.status,count:indexes.data?.indexes?.length??(indexes.status===200?0:undefined)},
  rules,iam
};
console.log(JSON.stringify(result,null,2));
