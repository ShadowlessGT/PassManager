// Real Spark Auth and Firestore rules test. Administrative grants are seeded directly
// for synthetic accounts; this does not verify deployed administrative callables.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,terminate,doc,collection,setDoc,getDocFromServer,getDocsFromServer,serverTimestamp,setLogLevel,disableNetwork,enableNetwork} from 'firebase/firestore';
import {createServer} from 'vite';
import {loadEnv} from 'vite';
import {stagingAccess,STAGING_ID} from './lib/p016-staging-guard.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';
import {testAccounts} from './lib/p016-test-accounts.mjs';

const env=loadEnv('p016-staging',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==STAGING_ID)throw Error('Staging configuration required');
const {headers}=await stagingAccess();
const accounts=testAccounts(), clients=[];
setLogLevel('silent');
const timeout=setTimeout(()=>{console.error('Staging test timed out');process.exit(1);},240000);
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
async function login(role) {
  const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId:STAGING_ID,appId:env.VITE_FIREBASE_APP_ID},'p016-live-'+role);
  const db=getFirestore(app);clients.push({app,db});
  const user=(await signInWithEmailAndPassword(getAuth(app),accounts[role].email,accounts[role].password)).user;
  assert.equal(user.uid,accounts[role].uid);
  const result=await user.getIdTokenResult();
  assert.equal(result.claims.aud,STAGING_ID);
  return {uid:user.uid,db,token:result.token,admin:result.claims.parolaCloudMigrationAdmin===true};
}
function crc32(buf) {
  let c=0xffffffff;
  for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}
  return (c^0xffffffff)>>>0;
}
function png() {
  const w=800,h=800,raw=Buffer.alloc((w*3+1)*h);
  for(let y=0;y<h;y++)randomBytes(w*3).copy(raw,y*(w*3+1)+1);
  const chunk=(type,data)=>{const t=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);
    len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([len,t,data,crc]);};
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
  return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
async function denied(promise){await assert.rejects(promise,e=>e.code==='permission-denied');}
async function grant(uid,state,revision) {
  const url='https://firestore.googleapis.com/v1/projects/'+STAGING_ID+'/databases/(default)/documents/cloudFormatAccess/'+uid;
  const r=await googleRest(url,{method:'PATCH',headers,body:{fields:{state:{stringValue:state},revision:{integerValue:String(revision)}}}});
  assert.equal(r.status,200);
}
let target,granted=false,grantRevision=0,stage='authentication';
try {
  const operator=await login('operator');target=await login('target');const control=await login('control');
  assert.equal(operator.admin,true);assert.equal(target.admin,false);assert.equal(control.admin,false);
  console.log('PASS real Auth tokens, audience and synthetic claims');
  stage='authorization and legacy control';
  const invalid=await googleRest('https://firestore.googleapis.com/v1/projects/'+STAGING_ID+'/databases/(default)/documents/cloudFormatAccess/'+target.uid,
    {headers:{Authorization:'Bearer invalid-token'}});
  assert.ok([401,403].includes(invalid.status));
  await denied(setDoc(doc(target.db,'cloudFormatAccess',target.uid),{state:'enabled',revision:1}));
  await denied(getDocFromServer(doc(control.db,'cloudFormatAccess',target.uid)));
  const {uploadChunked,downloadChunked,downloadChunkGeneration,listChunkMetadata}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
  const {syncPendingCloud}=await vite.ssrLoadModule('/src/cloudSync.ts');
  const {deriveVaultKey,newSalt,encryptVault,decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
  const {newVault,blankEntry}=await vite.ssrLoadModule('/src/types.ts');
  const salt=newSalt(),key=await deriveVaultKey('synthetic staging master only',salt);
  const legacy=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'Synthetic legacy'}]},key,salt);
  const controlRoot=doc(control.db,'vaults',control.uid);
  const controlSnapshot=await getDocFromServer(controlRoot);
  const controlEnvelope=controlSnapshot.exists()?controlSnapshot.data().envelope:null;
  await assert.rejects(uploadChunked(control.db,control.uid,()=>control.uid,legacy,
    controlEnvelope?controlEnvelope.nonce+':'+controlEnvelope.updatedAt:null,'control'),e=>e.code==='permission-denied');
  if(!controlSnapshot.exists())await setDoc(controlRoot,{envelope:legacy,updatedAt:serverTimestamp()});
  assert.ok((await getDocFromServer(controlRoot)).exists());
  const head=await getDocFromServer(doc(target.db,'vaults',target.uid,'chunkHeads','current'));
  if(!head.exists()) {
    const root=await getDocFromServer(doc(target.db,'vaults',target.uid));
    if(!root.exists())await setDoc(doc(target.db,'vaults',target.uid),{envelope:legacy,updatedAt:serverTimestamp()});
  }
  const previous=(await downloadChunked(target.db,target.uid,()=>target.uid));
  stage='large migration';
  const grantUrl='https://firestore.googleapis.com/v1/projects/'+STAGING_ID+'/databases/(default)/documents/cloudFormatAccess/'+target.uid;
  const existingGrant=await googleRest(grantUrl,{headers});
  if(![200,404].includes(existingGrant.status))throw Error('Cannot inspect synthetic grant');
  grantRevision=Number(existingGrant.result.fields?.revision?.integerValue||0)+1;
  await grant(target.uid,'enabled',grantRevision);granted=true;
  const original={...newVault(),entries:[{...blankEntry(),title:'Synthetic large',images:[png()],notes:'Synthetic attachment'}]};
  const envelope=await encryptVault(original,key,salt);
  assert.ok(envelope.ciphertext.length>900000);
  const revision=e=>e?e.nonce+':'+e.updatedAt:null;
  await uploadChunked(target.db,target.uid,()=>target.uid,envelope,revision(previous),'staging-test');
  assert.deepEqual(await decryptVault(await downloadChunked(target.db,target.uid,()=>target.uid),key),original);
  if(!head.exists()) {
    const archives=await getDocsFromServer(collection(target.db,'vaults',target.uid,'generations'));
    assert.ok(archives.docs.some(d=>d.data().envelope?.ciphertext===previous.ciphertext));
  }
  await denied(getDocFromServer(doc(control.db,'vaults',target.uid,'chunkHeads','current')));
  await denied(setDoc(doc(target.db,'vaults',target.uid),{envelope:legacy,updatedAt:serverTimestamp()}));
  const changed={...original,entries:[...original.entries,{...blankEntry(),title:'Synthetic addition'}]};
  const next=await encryptVault(changed,key,salt);let ack=false,verified=false;
  const pending={envelope:next,count:2,sourceNonce:next.nonce,expectedRevision:revision(envelope)};
  const ports={allowed:()=>true,local:async()=>next,
    download:()=>downloadChunked(target.db,target.uid,()=>target.uid),
    upload:(e,r)=>uploadChunked(target.db,target.uid,()=>target.uid,e,r,'staging-test'),
    verified:()=>{verified=true;},acknowledge:async()=>{ack=true;}};
  stage='offline and resumed sync';
  await disableNetwork(target.db);
  try {await assert.rejects(syncPendingCloud(pending,ports),e=>e.code==='unavailable');assert.equal(ack,false);}
  finally {await enableNetwork(target.db);}
  await syncPendingCloud(pending,ports);
  stage='conflict and history';
  assert.ok(ack&&verified);
  await assert.rejects(uploadChunked(target.db,target.uid,()=>target.uid,envelope,revision(previous),'staging-test'),/CLOUD_CONFLICT/);
  const history=await listChunkMetadata(target.db,target.uid,()=>target.uid);
  assert.ok(history.length>=2);
  const restored=await downloadChunkGeneration(target.db,target.uid,history[1].id,()=>target.uid);
  assert.deepEqual(await decryptVault(restored,key),original);
  stage='freeze';
  await grant(target.uid,'frozen',++grantRevision);granted=false;
  await assert.rejects(uploadChunked(target.db,target.uid,()=>target.uid,{...next,nonce:'B'.repeat(16)},revision(next),'staging-test'),e=>e.code==='permission-denied');
  assert.deepEqual(await decryptVault(await downloadChunked(target.db,target.uid,()=>target.uid),key),changed);
  console.log('PASS real Firestore UID isolation, legacy protection, large image, sync confirmation, history and freeze');
  console.log('LIMIT: grant seeded by IAM; deployed callables, expired tokens and browser restart not verified');
} catch(error) {
  console.error('Staging test failed at',stage+':',error.code||error.name);process.exitCode=1;
} finally {
  if(granted&&target)try{await grant(target.uid,'frozen',++grantRevision);}catch{console.error('Synthetic grant freeze not confirmed');process.exitCode=1;}
  for(const {app,db} of clients){await terminate(db);await deleteApp(app);}
  await vite.close();clearTimeout(timeout);
}
