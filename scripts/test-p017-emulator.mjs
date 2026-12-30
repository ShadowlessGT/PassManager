import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateKeyPairSync,sign} from 'node:crypto';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDocFromServer,setDoc,serverTimestamp} from 'firebase/firestore';
import {createServer} from 'vite';

if(!process.env.FIRESTORE_EMULATOR_HOST || !/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))
  throw Error('Local Firestore emulator required');
const require=createRequire(import.meta.url);
const adminRequire=createRequire(new URL('../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=adminRequire('firebase-admin/app');
const {getFirestore,FieldValue}=adminRequire('firebase-admin/firestore');
const {activateIncremental,rotateWrappingKey}=require('../functions/incrementalSync.js');
const {registerDevice,payload}=require('../functions/incrementalDevice.js');
const projectId='demo-parola-p017';
const app=initializeApp({projectId},'p017-test'),store=getFirestore(app);
const env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync('firestore.rules','utf8')}});
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try {
  const {deriveVaultKey,newSalt,encryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
  const {createSyncKey,wrapSyncKey,wrapRotatedSyncKey}=await vite.ssrLoadModule('/src/incrementalKeyring.ts');
  const {blankEntry,newVault}=await vite.ssrLoadModule('/src/types.ts');
  const {planIncremental,restoreIncremental}=await vite.ssrLoadModule('/src/incrementalVault.ts');
  const {sendSyncPlan,prepareSync}=await vite.ssrLoadModule('/src/incrementalSync.ts');
  const uid='test-owner',db=env.authenticatedContext(uid).firestore(),other=env.authenticatedContext('other').firestore();
  const frozenUid='frozen-before-head',frozenDb=env.authenticatedContext(frozenUid).firestore();
  const testSalt=newSalt(),testKey=await deriveVaultKey('synthetic frozen test',testSalt);
  const legacyEnvelope=await encryptVault(newVault(),testKey,testSalt);
  const legacyRoot=doc(frozenDb,'vaults',frozenUid);
  await assertSucceeds(setDoc(legacyRoot,{envelope:legacyEnvelope,updatedAt:serverTimestamp()}));
  await store.doc('incrementalAccess/'+frozenUid).set({state:'frozen',revision:1});
  await store.doc('cloudFormatAccess/'+frozenUid).set({state:'enabled',revision:1});
  await assertFails(setDoc(legacyRoot,{envelope:legacyEnvelope,updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(frozenDb,'vaults',frozenUid,'generations','test'),{envelope:legacyEnvelope,updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(frozenDb,'vaults',frozenUid,'chunkStaging','a'.repeat(64)),{state:'uploading',createdAt:serverTimestamp()}));
  const salt=newSalt(),wrapping=await deriveVaultKey('synthetic test master',salt);
  const identity={uid,vaultId:crypto.randomUUID(),master:await createSyncKey()};
  const vault={...newVault(),entries:[{...blankEntry(),title:'synthetic',password:'test value',images:['data:image/png;base64,'+'A'.repeat(300000)]}]};
  const plan=await planIncremental(identity,vault);
  const objectRef=id=>doc(db,'vaults',uid,'incrementalObjects',id);
  await assertFails(setDoc(objectRef(plan.objects[0].context.revision),plan.objects[0]));
  await store.doc('incrementalAccess/'+uid).set({state:'enabled',revision:1});
  const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=pair.publicKey.export({format:'jwk'});
  await registerDevice(store,uid,{deviceId:'device',consent:true,publicKey:{kty:jwk.kty,crv:jwk.crv,x:jwk.x,y:jwk.y}},
    ()=>FieldValue.serverTimestamp(),Math.floor(Date.now()/1000));
  const proof=(action,data)=>sign('sha256',payload(action,uid,data),{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const wrapped=await wrapSyncKey(identity.master,wrapping,uid,identity.vaultId,'key1',salt);
  await assertSucceeds(setDoc(doc(db,'vaults',uid,'incrementalKeys','key1'),wrapped));
  await assertFails(setDoc(doc(db,'incrementalAccess',uid),{state:'enabled'}));
  await assertFails(setDoc(doc(other,'vaults',uid,'incrementalObjects',plan.objects[0].context.revision),plan.objects[0]));
  let head=null;
  const transport={
    async head(){const s=await getDocFromServer(doc(db,'vaults',uid,'incrementalHeads','current'));return s.exists()?s.data():null;},
    async fetch(r){const s=await getDocFromServer(objectRef(r.revision));if(!s.exists())throw Error('missing');return s.data();},
    async fetchRevision(id){const s=await getDocFromServer(objectRef(id));if(!s.exists())throw Error('missing');return s.data();},
    async stage(o){const ref=objectRef(o.context.revision),s=await getDocFromServer(ref);if(!s.exists())await setDoc(ref,o);else assert.deepEqual(s.data(),o);},
    async activate(root,expected,baseline){const data={uid,vaultId:identity.vaultId,keyId:'key1',deviceId:'device',root,expected,baseline,gcEpoch:0};
      data.deviceSignature=proof('activate',data);const result=await activateIncremental(store,uid,data,()=>FieldValue.serverTimestamp());return result.sequence;}
  };
  await assert.rejects(transport.activate(plan.snapshot.root,null,'unexpected'),/BASELINE_CHANGED|INCOMPLETE/);
  assert.equal(await sendSyncPlan(transport,plan,null,null,identity),1);
  head=await transport.head();assert.equal(head.root.revision,plan.snapshot.root.revision);
  await assertFails(setDoc(objectRef(plan.objects[0].context.revision),plan.objects[0]));
  await assertFails(getDocFromServer(doc(other,'vaults',uid,'incrementalHeads','current')));
  await assertFails(setDoc(doc(db,'vaults',uid),{envelope:{v:1},updatedAt:serverTimestamp()}));
  await assertFails(getDocFromServer(doc(db,'vaults',uid,'chunkHeads','current')));
  await assertSucceeds(getDocFromServer(doc(db,'vaults',uid,'incrementalHeads','current')));
  const changed=structuredClone(vault);changed.entries[0].password='new synthetic';
  const next=await prepareSync(identity,transport,plan.snapshot,changed);assert.equal(next.status,'ready');
  assert.equal(await sendSyncPlan(transport,next.plan,next.expected,null,identity),2);
  const restored=await restoreIncremental(identity,next.plan.snapshot.root,r=>transport.fetch(r));
  assert.deepEqual(restored.vault.entries,changed.entries);
  const historic=await restoreIncremental(identity,plan.snapshot.root,r=>transport.fetch(r));
  assert.deepEqual(historic.vault.entries,vault.entries);
  const nextMaster=await createSyncKey();
  const wrapped2=await wrapRotatedSyncKey(nextMaster,wrapping,identity.master,uid,identity.vaultId,'key2','key1',salt);
  await setDoc(doc(db,'vaults',uid,'incrementalKeys','key2'),wrapped2);
  const rekeyed=await planIncremental({...identity,master:nextMaster},changed,next.plan.snapshot,{},true);
  for(const object of rekeyed.objects)await transport.stage(object);
  const rotation={vaultId:identity.vaultId,deviceId:'device',keyId:'key2',expectedKeyId:'key1',expectedRoot:next.plan.snapshot.root.revision,
    root:rekeyed.snapshot.root,gcEpoch:0};rotation.deviceSignature=proof('rotate',rotation);
  await rotateWrappingKey(store,uid,rotation,()=>FieldValue.serverTimestamp());
  assert.equal((await transport.head()).keyId,'key2');
  await store.doc('incrementalAccess/'+uid).update({state:'frozen'});
  await assert.rejects(transport.activate(next.plan.snapshot.root,plan.snapshot.root.revision,null),/FROZEN/);
  console.log('P017_FIRESTORE_EMULATOR_OK');
} finally {await vite.close();await env.cleanup();await store.terminate();await deleteApp(app);}
