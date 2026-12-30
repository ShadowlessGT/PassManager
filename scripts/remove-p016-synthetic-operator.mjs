import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {loadEnv} from 'vite';
import {identities} from './p016-production-test-identities.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
if(process.argv[2]!=='--approved-synthetic-cleanup')throw Error('Explicit cleanup flag required');
const a=identities(),env=loadEnv('p016-v40',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const {headers}=await productionReadAccess();
const authUrl='https://identitytoolkit.googleapis.com/v1/projects/'+PRODUCTION_ID+'/accounts:lookup';
const lookup=await googleRest(authUrl,{method:'POST',headers,body:{localId:[a.operator.uid,a.target.uid]}});
if(lookup.status!==200)throw Error('Auth lookup failed');
const operator=lookup.result.users?.find(u=>u.localId===a.operator.uid);
assert.equal(operator?.email,a.operator.email);
assert.notEqual(JSON.parse(operator.customAttributes||'{}').parolaCloudMigrationAdmin,true);
assert.ok(!lookup.result.users?.some(u=>u.localId===a.target.uid));
for(const path of ['vaults/'+a.operator.uid,'cloudFormatAccess/'+a.operator.uid]){
 const r=await googleRest('https://firestore.googleapis.com/v1/projects/'+PRODUCTION_ID+'/databases/(default)/documents/'+path,{headers});
 assert.equal(r.status,404);
}
const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'p016-cleanup-operator');
try{
 const u=(await signInWithEmailAndPassword(getAuth(app),a.operator.email,a.operator.password)).user;
 assert.equal(u.uid,a.operator.uid);
 const result=await httpsCallable(getFunctions(app,'europe-west3'),'deleteOwnAccount')({confirm:'DELETE'});
 assert.deepEqual(result.data,{deleted:true});
 const check=await googleRest(authUrl,{method:'POST',headers,body:{localId:[a.operator.uid,a.target.uid]}});
 if(check.status!==200)throw Error('Final lookup failed');
 assert.equal((check.result.users||[]).length,0);
 console.log('PASS both synthetic Auth accounts removed; no operator vault or grant existed');
}finally{await deleteApp(app);}
