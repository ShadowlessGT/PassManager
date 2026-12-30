import {identities} from './p016-production-test-identities.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
const {headers}=await productionReadAccess();
for(const [role,a] of Object.entries(identities())){
 const r=await googleRest('https://identitytoolkit.googleapis.com/v1/projects/'+PRODUCTION_ID+'/accounts:lookup',
  {method:'POST',headers,body:{localId:[a.uid]}});
 if(r.status!==200)throw Error('Lookup HTTP '+r.status);
 const u=r.result.users?.[0];let claims={};try{claims=JSON.parse(u?.customAttributes||'{}');}catch{}
 console.log(role,JSON.stringify({exists:!!u,uidMatches:u?.localId===a.uid,emailMatches:u?.email===a.email,
  disabled:!!u?.disabled,adminClaim:claims.parolaCloudMigrationAdmin===true}));
}
