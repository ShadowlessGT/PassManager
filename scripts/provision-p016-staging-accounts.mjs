import {loadEnv} from 'vite';
import {stagingAccess,STAGING_ID} from './lib/p016-staging-guard.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
import {testAccounts} from './lib/p016-test-accounts.mjs';

const env=loadEnv('p016-staging',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==STAGING_ID || !env.VITE_FIREBASE_API_KEY)throw Error('Staging configuration required');
const {headers}=await stagingAccess();
console.log('Staging project verified');
const accounts=testAccounts(true);
console.log('Local DPAPI account store ready');
const root='https://identitytoolkit.googleapis.com/v1/projects/'+STAGING_ID+'/accounts';
async function post(url,body) {
  const r=await googleRest(url,{method:'POST',headers,body});
  if(r.status<200 || r.status>=300) {
    const code=String(r.result?.error?.message||'').match(/^[A-Z][A-Z0-9_]+/)?.[0]||'UNKNOWN';
    let message=String(r.result?.error?.message||'');
    for(const secret of [env.VITE_FIREBASE_API_KEY,headers.Authorization,...Object.values(accounts).flatMap(a=>[a.password,a.email,a.uid])])
      if(secret)message=message.replaceAll(secret,'[redacted]');
    throw Error('Staging account operation failed: HTTP '+r.status+' '+code+' '+message.slice(0,160));
  }
  return r.result;
}
for(const [role,a] of Object.entries(accounts)) {
  console.log('Checking synthetic '+role+' account');
  const found=await post(root+':lookup',{localId:[a.uid]});
  if(found.users?.length) {
    if(found.users[0].email!==a.email)throw Error('Unexpected staging account identity');
  } else {
    await post(root,{
      localId:a.uid,email:a.email,password:a.password,displayName:'Parola staging '+role,emailVerified:true});
  }
  if(role==='operator')await post(root+':update',{localId:a.uid,customAttributes:JSON.stringify({parolaCloudMigrationAdmin:true})});
  console.log('Synthetic '+role+' account ready');
}
