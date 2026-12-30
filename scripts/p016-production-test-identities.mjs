import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {protectLocal} from './lib/p016-test-accounts.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const dir=join(process.env.LOCALAPPDATA,'ParolaProductionQualification');
export function identities(){
 const a=JSON.parse(protectLocal(readFileSync(join(dir,'accounts.dpapi'),'utf8'),true));
 const p=JSON.parse(readFileSync(join(dir,'identity-plan.json'),'utf8'));
 if(p.project!==PRODUCTION_ID||Object.keys(a).length!==2)throw Error('Unexpected identity plan');
 for(const role of ['operator','target'])if(a[role]?.uid!==p.accounts[role]?.uid||a[role]?.email!==p.accounts[role]?.email||!a[role].uid.startsWith('p016-test-'+role+'-'))throw Error('Identity mismatch');
 return a;
}
export async function authAdmin(action,role){
 if(!['create','grant','revoke'].includes(action)||!['operator','target'].includes(role)||action==='grant'&&role!=='operator')throw Error('Invalid action');
 const a=identities()[role],{headers}=await productionReadAccess();
 const base='https://identitytoolkit.googleapis.com/v1/projects/'+PRODUCTION_ID+'/accounts';
 async function post(url,body){const r=await googleRest(url,{method:'POST',headers,body});if(r.status!==200)throw Error('Auth operation HTTP '+r.status);return r.result;}
 const found=await post(base+':lookup',{localId:[a.uid]});
 if(action==='create'){
  const byEmail=await post(base+':lookup',{email:[a.email]});
  if(found.users?.length||byEmail.users?.length)throw Error('Synthetic identity already exists; inspect before proceeding');
  await post(base,{localId:a.uid,email:a.email,password:a.password,emailVerified:true,displayName:'Parola P016 synthetic '+role,
   ...(role==='operator'?{customAttributes:JSON.stringify({parolaCloudMigrationAdmin:true})}:{})});
 }else if(action==='grant'){
  if(found.users?.length!==1||found.users[0].email!==a.email)throw Error('Synthetic identity not confirmed');
  await post(base+':update',{localId:a.uid,customAttributes:JSON.stringify({parolaCloudMigrationAdmin:true})});
 }else{
  if(found.users?.length!==1||found.users[0].email!==a.email)throw Error('Synthetic identity not confirmed');
  await post(base+':update',{localId:a.uid,customAttributes:'{}',validSince:String(Math.floor(Date.now()/1000))});
 }
 console.log('PASS synthetic identity',role,action);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv[4]!=='--approved-synthetic-identities')throw Error('Explicit synthetic identity approval flag required');
 await authAdmin(process.argv[2],process.argv[3]);
}
