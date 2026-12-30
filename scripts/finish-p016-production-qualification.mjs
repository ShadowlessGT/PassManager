import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,terminate} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {productionReadAccess,PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
if(process.argv[2]!=='--approved-synthetic-finish')throw Error('Explicit finish flag required');
const a=identities(),env=loadEnv('p016-v40',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const app1=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'finish-operator');
const app2=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'finish-target');
const db=getFirestore(app2);
const call=async(app,name,data)=>(await httpsCallable(getFunctions(app,'europe-west3'),name)(data)).data;
let granted=false;
function oldTokenCall(token){
 const config=['url = "https://europe-west3-password-manager-parola.cloudfunctions.net/getCloudFormatAccess"',
  'request = "POST"','header = "Content-Type: application/json"','header = '+JSON.stringify('Authorization: Bearer '+token),
  'data-binary = '+JSON.stringify(JSON.stringify({data:{uid:a.target.uid}})),'silent','show-error','max-time = 45','write-out = "\\n%{http_code}"'].join('\n')+'\n';
 const p=spawnSync('curl.exe',['--config','-'],{input:config,encoding:'utf8',timeout:50000});
 if(p.status!==0)throw Error('Callable transport failed');
 return Number(p.stdout.slice(p.stdout.lastIndexOf('\n')+1));
}
try{
 await authAdmin('grant','operator');granted=true;
 const op=(await signInWithEmailAndPassword(getAuth(app1),a.operator.email,a.operator.password)).user;
 assert.equal(op.uid,a.operator.uid);
 const token=await op.getIdToken();
 const state=await call(app1,'getCloudFormatAccess',{uid:a.target.uid});
 assert.equal(state.state,'frozen');
 await authAdmin('revoke','operator');granted=false;
 assert.ok([401,403].includes(oldTokenCall(token)));
 console.log('PASS operator permission revoked for previously issued token');
 const target=(await signInWithEmailAndPassword(getAuth(app2),a.target.email,a.target.password)).user;
 assert.equal(target.uid,a.target.uid);
 assert.equal((await getDocFromServer(doc(db,'cloudFormatAccess',target.uid))).data()?.state,'frozen');
 await assert.rejects(call(app2,'deleteOwnAccount',{confirm:'NO'}),e=>e.code==='functions/invalid-argument');
 await assert.rejects(call(app2,'deleteOwnAccount',{uid:a.operator.uid}),e=>e.code==='functions/invalid-argument');
 assert.deepEqual(await call(app2,'deleteOwnAccount',{confirm:'DELETE',uid:a.operator.uid}),{deleted:true});
 const {headers}=await productionReadAccess();
 for(const role of ['target','operator']){
  const r=await googleRest('https://identitytoolkit.googleapis.com/v1/projects/'+PRODUCTION_ID+'/accounts:lookup',
   {method:'POST',headers,body:{localId:[a[role].uid]}});
  if(r.status!==200)throw Error('Auth verification failed');
  assert.equal((r.result.users||[]).length,role==='target'?0:1);
 }
 console.log('PASS fresh synthetic target deletion; operator account unaffected');
}finally{
 if(granted)await authAdmin('revoke','operator');
 await terminate(db);await deleteApp(app1);await deleteApp(app2);
}
