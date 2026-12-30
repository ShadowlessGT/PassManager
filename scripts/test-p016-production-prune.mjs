// Bounded real pruning test, restricted to the prepared synthetic target.
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,terminate} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {createServer,loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';
if(process.argv[2]!=='--approved-synthetic-pruning')throw Error('Explicit qualification flag required');
const a=identities(),env=loadEnv('p016-v40',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==PRODUCTION_ID)throw Error('Wrong project');
const apps=['operator','target'].map(role=>initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,projectId:PRODUCTION_ID},'prune-'+role));
const db=getFirestore(apps[1]),vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
const call=async(i,name,data)=>(await httpsCallable(getFunctions(apps[i],'europe-west3'),name)(data)).data;
let granted=false,enabled=false,revision=0;
try{
 for(let i=0;i<2;i++){
  const role=['operator','target'][i],u=(await signInWithEmailAndPassword(getAuth(apps[i]),a[role].email,a[role].password)).user;
  assert.equal(u.uid,a[role].uid);
 }
 await authAdmin('grant','operator');granted=true;await getAuth(apps[0]).currentUser.getIdToken(true);
 const old=await call(0,'getCloudFormatAccess',{uid:a.target.uid});assert.equal(old.state,'legacy');
 const access=await call(0,'setCloudFormatAccess',{uid:a.target.uid,state:'enabled',expectedRevision:old.revision});
 revision=access.revision;enabled=true;
 const {uploadChunked,downloadChunked,downloadChunkGeneration}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
 const {newSalt,deriveVaultKey,encryptVault,decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
 const {newVault,blankEntry}=await vite.ssrLoadModule('/src/types.ts');
 const salt=newSalt(),key=await deriveVaultKey('synthetic pruning only',salt),ids=[],versions=[];
 const midnight=new Date();midnight.setUTCHours(0,0,0,0);
 let expected=null;
 for(let i=0;i<22;i++){
  const data={...newVault(),entries:[{...blankEntry(),title:'Synthetic retention '+i}]};
  const envelope=await encryptVault(data,key,salt);envelope.updatedAt=midnight.getTime()+1000*(i+1);
  await uploadChunked(db,a.target.uid,()=>a.target.uid,envelope,expected,'retention-test');
  const head=(await getDocFromServer(doc(db,'vaults',a.target.uid,'chunkHeads','current'))).data();
  ids.push(head.generationId);versions.push(data);expected=envelope.nonce+':'+envelope.updatedAt;
 }
 const result=await call(1,'pruneOwnChunkGeneration',{head:ids.at(-1),target:ids[0],protectedIds:ids.slice(-2)});
 assert.equal(result.pruned,true);
 await assert.rejects(downloadChunkGeneration(db,a.target.uid,ids[0],()=>a.target.uid),/CLOUD_PRUNED/);
 const current=await downloadChunked(db,a.target.uid,()=>a.target.uid);
 assert.deepEqual(await decryptVault(current,key),versions.at(-1));
 const previous=await downloadChunkGeneration(db,a.target.uid,ids.at(-2),()=>a.target.uid);
 assert.deepEqual(await decryptVault(previous,key),versions.at(-2));
 console.log('PASS real synthetic pruning; current and previous generations preserved');
}finally{
 if(enabled)try{await call(0,'setCloudFormatAccess',{uid:a.target.uid,state:'frozen',expectedRevision:revision});}
 catch{console.error('Freeze unconfirmed');process.exitCode=1;}
 if(granted)await authAdmin('revoke','operator');
 await terminate(db);await vite.close();for(const app of apps)await deleteApp(app);
}
