// Integration test only. Never accepts a production project or remote emulator.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDoc,getDocFromServer,getDocs,collection,serverTimestamp} from 'firebase/firestore';
import {createServer} from 'vite';

const project='demo-parola-p016-callable';
if(process.env.GCLOUD_PROJECT!==project || process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8289' ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9299') throw Error('Isolated demo emulators required');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const adminApp=require('firebase-admin/app').initializeApp({projectId:project});
const authAdmin=require('firebase-admin/auth').getAuth(adminApp);
const store=require('firebase-admin/firestore').getFirestore(adminApp);
const password='Synthetic callable test only 2026';
const users={};
for(const name of ['operator','target','other']) {
  users[name]=await authAdmin.createUser({email:name+'@example.test',password});
}
await authAdmin.setCustomUserClaims(users.operator.uid,{parolaCloudMigrationAdmin:true});
const apps=[];
async function login(name){
  const app=initializeApp({apiKey:'synthetic-key',projectId:project,appId:'synthetic-app'},name);
  apps.push(app);
  const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9299',{disableWarnings:true});
  const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8289);
  const user=(await signInWithEmailAndPassword(auth,name+'@example.test',password)).user;
  return {db,uid:user.uid,token:await user.getIdToken()};
}
async function call(name,token,data){
  const response=await fetch('http://127.0.0.1:5101/'+project+'/europe-west3/'+name,{
    method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify({data})});
  const body=await response.json();return {status:response.status,body};
}
try {
  const [operator,target,other]=await Promise.all(['operator','target','other'].map(login));
  const change={uid:target.uid,state:'enabled',expectedRevision:0};
  for(const token of [null,'invalid-token',target.token,other.token]){
    const denied=await call('setCloudFormatAccess',token,change);
    assert.ok(denied.status===401||denied.status===403);
  }
  assert.equal((await call('getCloudFormatAccess',target.token,{uid:target.uid})).status,403);
  assert.deepEqual((await call('getCloudFormatAccess',operator.token,{uid:target.uid})).body.result,{state:'legacy',revision:0});
  assert.deepEqual((await call('setCloudFormatAccess',operator.token,change)).body.result,{state:'enabled',revision:1});
  assert.notEqual((await call('setCloudFormatAccess',operator.token,change)).status,200);
  await assert.rejects(setDoc(doc(target.db,'cloudFormatAccess',target.uid),{state:'enabled'}));
  await assert.rejects(getDoc(doc(other.db,'cloudFormatAccess',target.uid)));
  assert.equal((await getDoc(doc(other.db,'cloudFormatAccess',other.uid))).exists(),false);
  const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
  try{
    const {uploadChunked,downloadChunked,downloadChunkGeneration,listChunkMetadata}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
    const {deriveVaultKey,newSalt,encryptVault,decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
    const {newVault,blankEntry}=await vite.ssrLoadModule('/src/types.ts');
    const salt=newSalt(),key=await deriveVaultKey(password,salt);
    const legacy=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'Legacy'}]},key,salt);
    await setDoc(doc(target.db,'vaults',target.uid),{envelope:legacy,updatedAt:serverTimestamp()});
    // Random synthetic attachment forces multiple parts, with full payload comparison.
    const bytes=Buffer.alloc(1100000);for(let i=0;i<bytes.length;i++)bytes[i]=(i*71+(i>>>8))%256;
    const original={...newVault(),entries:[{...blankEntry(),title:'Synthetic',images:['data:image/png;base64,'+bytes.toString('base64')],notes:'Synthetic attachment'}]};
    const envelope=await encryptVault(original,key,salt);
    await uploadChunked(target.db,target.uid,()=>target.uid,envelope,legacy.nonce+':'+legacy.updatedAt,'test-device');
    assert.deepEqual(await decryptVault(await downloadChunked(target.db,target.uid,()=>target.uid),key),original);
    const archives=await getDocs(collection(target.db,'vaults',target.uid,'generations'));
    assert.ok(archives.docs.some(d=>d.data().envelope?.ciphertext===legacy.ciphertext && d.data().envelope?.nonce===legacy.nonce));
    await assert.rejects(setDoc(doc(target.db,'vaults',target.uid),{envelope:legacy,updatedAt:serverTimestamp()}));
    await assert.rejects(getDocFromServer(doc(target.db,'vaults',target.uid)));
    await assert.rejects(uploadChunked(other.db,other.uid,()=>other.uid,envelope,null,'other-device'));
    await setDoc(doc(other.db,'vaults',other.uid),{envelope:{...envelope,ciphertext:'A'.repeat(100)},updatedAt:serverTimestamp()});
    assert.equal((await getDocFromServer(doc(other.db,'vaults',other.uid))).exists(),true);
    const frozen=await call('setCloudFormatAccess',operator.token,{...change,state:'frozen',expectedRevision:1});
    assert.deepEqual(frozen.body.result,{state:'frozen',revision:2});
    await assert.rejects(uploadChunked(target.db,target.uid,()=>target.uid,{...envelope,nonce:'B'.repeat(16)},envelope.nonce+':'+envelope.updatedAt,'test-device'));
    assert.deepEqual(await decryptVault(await downloadChunked(target.db,target.uid,()=>target.uid),key),original);
    assert.deepEqual((await call('setCloudFormatAccess',operator.token,{...change,expectedRevision:2})).body.result,
      {state:'enabled',revision:3});
    const history=await listChunkMetadata(target.db,target.uid,()=>target.uid);
    assert.ok(history.length>0);
    const restored=await downloadChunkGeneration(target.db,target.uid,history[0].id,()=>target.uid);
    assert.deepEqual(await decryptVault(restored,key),original);
    assert.equal((await store.collection('cloudFormatAccess').doc(target.uid).collection('events').get()).size,3);
    assert.equal((await store.doc('cloudFormatAccess/'+other.uid).get()).exists,false);
  }finally{await vite.close();}
  console.log('PASS: isolated callable authorization, per-UID migration, legacy protection, freeze and complete restore');
}finally{
  for(const app of apps)await deleteApp(app);
  await require('firebase-admin/app').deleteApp(adminApp);
}
