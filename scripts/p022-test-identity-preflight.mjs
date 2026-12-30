import {identities} from './p016-production-test-identities.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
// Read-only Auth lookup restricted to the locally designated synthetic identities.
const accounts=identities(),{headers}=await productionReadAccess(),result={};
for(const role of ['operator','target']){
  const a=accounts[role];
  const r=await googleRest('https://identitytoolkit.googleapis.com/v1/projects/'+PRODUCTION_ID+'/accounts:lookup',
    {method:'POST',headers,body:{localId:[a.uid]}});
  if(r.status!==200)throw Error('Synthetic identity lookup HTTP '+r.status);
  const u=r.result.users?.[0];
  result[role]={exists:!!u,identityMatches:!!u&&u.localId===a.uid&&u.email===a.email,
    disabled:u?!!u.disabled:null,adminClaim:u?JSON.parse(u.customAttributes??'{}').parolaCloudMigrationAdmin===true:null};
}
console.log(JSON.stringify(result,null,2));
