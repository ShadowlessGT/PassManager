import {identities} from './p016-production-test-identities.mjs';
import {productionReadAccess,PRODUCTION_ID as project} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const accounts=identities(),{headers}=await productionReadAccess();
const docs='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents';
for(const [a,role] of [[accounts.target,'target'],[accounts.operator,'control']]){
  const u=await googleRest('https://identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts:lookup',
    {method:'POST',headers,body:{localId:[a.uid]}});
  if(u.status!==200)throw Error('Identity lookup failed');
  const user=u.result.users?.[0];
  if(user && (user.email!==a.email||user.displayName!=='Parola P022 synthetic '+role))throw Error('Unexpected identity');
  const cols=await googleRest(docs+'/vaults/'+a.uid+':listCollectionIds',{method:'POST',headers,body:{pageSize:100}});
  const ent=await googleRest(docs+'/accessEntitlements/'+a.uid,{headers});
  const root=await googleRest(docs+'/vaults/'+a.uid,{headers});
  console.log(JSON.stringify({role,identityExists:!!user,collectionStatus:cols.status,collections:cols.result.collectionIds??[],
    entitlementStatus:ent.status,rootStatus:root.status}));
}
