import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,terminate} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {createServer,loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
if(process.argv[2]!=='--approved-synthetic-maintenance')throw Error('Explicit qualification flag required');
const env=loadEnv('p016-v40',process.cwd(),'VITE_'),a=identities();
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const apps=['operator','target'].map(r=>initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'maintenance-'+r));
const db=getFirestore(apps[1]),vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
const call=async(i,n,d)=>(await httpsCallable(getFunctions(apps[i],'europe-west3'),n)(d)).data;
let granted=false,enabled=false,revision=0;
try{
 for(let i=0;i<2;i++){
  const role=['operator','target'][i],u=(await signInWithEmailAndPassword(getAuth(apps[i]),a[role].email,a[role].password)).user;
  assert.equal(u.uid,a[role].uid);
 }
 await authAdmin('grant','operator');granted=true;
 await getAuth(apps[0]).currentUser.getIdToken(true);
 const old=await call(0,'getCloudFormatAccess',{uid:a.target.uid});
 assert.equal(old.state,'legacy');revision=old.revision;
 const access=await call(0,'setCloudFormatAccess',{uid:a.target.uid,state:'enabled',expectedRevision:revision});
 revision=access.revision;enabled=true;
 await assert.rejects(call(1,'cleanupOwnChunkStaging',{uid:a.operator.uid}),e=>e.code==='functions/permission-denied');
 assert.deepEqual(await call(1,'cleanupOwnChunkStaging',{uid:a.target.uid}),{cleaned:0});
 const {uploadChunked,downloadChunked}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
 const {newSalt,deriveVaultKey,encryptVault,decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
 const {newVault,blankEntry}=await vite.ssrLoadModule('/src/types.ts');
 const salt=newSalt(),key=await deriveVaultKey('synthetic maintenance only',salt);
 const data={...newVault(),entries:[{...blankEntry(),title:'Synthetic maintenance'}]};
 const envelope=await encryptVault(data,key,salt);
 await uploadChunked(db,a.target.uid,()=>a.target.uid,envelope,null,'maintenance-test');
 const head=(await getDocFromServer(doc(db,'vaults',a.target.uid,'chunkHeads','current'))).data();
 await assert.rejects(call(1,'pruneOwnChunkGeneration',{head:head.generationId,target:head.generationId,protectedIds:[]}),
  e=>e.code==='functions/failed-precondition');
 assert.deepEqual(await decryptVault(await downloadChunked(db,a.target.uid,()=>a.target.uid),key),data);
 console.log('PASS real cleanup, foreign UID denial and protected-head prune rejection');
}finally{
 if(enabled)try{await call(0,'setCloudFormatAccess',{uid:a.target.uid,state:'frozen',expectedRevision:revision});}catch{console.error('Freeze unconfirmed');process.exitCode=1;}
 if(granted)await authAdmin('revoke','operator');
 await terminate(db);await vite.close();for(const app of apps)await deleteApp(app);
}
