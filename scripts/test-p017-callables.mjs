import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateKeyPairSync,sign} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDocFromServer,serverTimestamp} from 'firebase/firestore';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
import {createServer} from 'vite';
const project='demo-parola-p017-callable';
if(process.env.GCLOUD_PROJECT!==project || process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8289' ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9299')throw Error('Isolated demo emulators required');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const admin=require('firebase-admin/app').initializeApp({projectId:project});
const authAdmin=require('firebase-admin/auth').getAuth(admin),apps=[];
const {payload}=require('../functions/incrementalDevice.js');
const password='synthetic callable master only';
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try {
  const users={};
  for(const name of ['operator','owner','other','v37','v39','v40','multi','delete-test'])users[name]=await authAdmin.createUser({email:name+'@example.test',password});
  await authAdmin.setCustomUserClaims(users.operator.uid,{parolaCloudMigrationAdmin:true});
  async function login(name,instance=name){
    const app=initializeApp({apiKey:'synthetic',projectId:project,appId:'synthetic'},instance);apps.push(app);
    const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9299',{disableWarnings:true});
    const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8289);
    const functions=getFunctions(app,'europe-west3');connectFunctionsEmulator(functions,'127.0.0.1',5101);
    const user=(await signInWithEmailAndPassword(auth,name+'@example.test',password)).user;
    return {db,functions,uid:user.uid};
  }
  async function device(who,deviceId) {
    const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=pair.publicKey.export({format:'jwk'});
    await httpsCallable(who.functions,'registerIncrementalDevice')({deviceId,consent:true,
      publicKey:{kty:jwk.kty,crv:jwk.crv,x:jwk.x,y:jwk.y}});
    return async(action,data)=>sign('sha256',payload(action,who.uid,data),{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  }
  const operator=await login('operator'),owner=await login('owner'),other=await login('other');
  const adminDb=require('firebase-admin/firestore').getFirestore(admin);
  await adminDb.doc('incrementalAccess/'+other.uid).set({state:'frozen',revision:1});
  for(const name of ['cleanupOwnChunkStaging','pruneOwnChunkGeneration'])
    await assert.rejects(httpsCallable(other.functions,name)({uid:other.uid}),e=>e.code==='functions/failed-precondition');
  const grant=(who,data)=>httpsCallable(who.functions,'setIncrementalAccess')(data);
  const change={uid:owner.uid,state:'enabled',expectedRevision:0};
  await assert.rejects(grant(owner,change));await assert.rejects(grant(other,change));
  await assert.rejects(grant(operator,change));
  const qualificationDb=require('firebase-admin/firestore').getFirestore(admin);
  await qualificationDb.doc('incrementalQualificationAccounts/'+owner.uid).set({approved:true,purpose:'wrong-purpose'});
  await assert.rejects(grant(operator,change));
  await qualificationDb.doc('incrementalQualificationAccounts/'+owner.uid).set({approved:true,purpose:'synthetic-cloud-qualification'});
  await assert.rejects(setDoc(doc(owner.db,'incrementalQualificationAccounts',owner.uid),{approved:true}));
  assert.deepEqual((await grant(operator,change)).data,{state:'enabled',revision:1});
  await assert.rejects(grant(operator,change));
  const {createSyncKey,wrapSyncKey,wrapRotatedSyncKey,unwrapSyncKeyChain}=await vite.ssrLoadModule('/src/incrementalKeyring.ts');
  const {deriveVaultKey,newSalt,encryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
  const {planIncremental,restoreIncremental}=await vite.ssrLoadModule('/src/incrementalVault.ts');
  const {incrementalTransport,stageSyncKey}=await vite.ssrLoadModule('/src/incrementalTransport.ts');
  const {sendSyncPlan,prepareSync}=await vite.ssrLoadModule('/src/incrementalSync.ts');
  const {uploadChunked,downloadChunkGeneration}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
  const {exportEncryptedBackup,parseEncryptedBackup,validateImportedVault}=await vite.ssrLoadModule('/src/vaultTransfer.ts');
  const {decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
  const {resolveVaultConflicts}=await vite.ssrLoadModule('/src/incrementalReconcile.ts');
  const {blankEntry,newVault}=await vite.ssrLoadModule('/src/types.ts');
  const salt=newSalt(),wrapping=await deriveVaultKey(password,salt);
  const identity={uid:owner.uid,vaultId:crypto.randomUUID(),master:await createSyncKey()};
  const key=await wrapSyncKey(identity.master,wrapping,owner.uid,identity.vaultId,'key1',salt);
  await stageSyncKey(owner.db,key,()=>owner.uid);
  const ownerSigner=await device(owner,'device');
  const impostor=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).publicKey.export({format:'jwk'});
  await assert.rejects(httpsCallable(owner.functions,'registerIncrementalDevice')({deviceId:'device',consent:true,
    publicKey:{kty:impostor.kty,crv:impostor.crv,x:impostor.x,y:impostor.y}}));
  await assert.rejects(httpsCallable(other.functions,'registerIncrementalDevice')({deviceId:'device',consent:true,
    publicKey:{kty:impostor.kty,crv:impostor.crv,x:impostor.x,y:impostor.y}}));
  const transport=incrementalTransport(owner.db,owner.functions,owner.uid,identity.vaultId,'device','key1',()=>owner.uid,ownerSigner);
  const vault={...newVault(),entries:[{...blankEntry(),title:'Synthetic',password:'test',images:['data:image/png;base64,'+'A'.repeat(300000)]}]};
  const legacy=await encryptVault({...vault,entries:[{...vault.entries[0],images:[]}]},wrapping,salt);
  await setDoc(doc(owner.db,'vaults',owner.uid),{envelope:legacy,updatedAt:serverTimestamp()});
  const plan=await planIncremental(identity,vault);
  assert.equal(await sendSyncPlan(transport,plan,null,legacy.nonce+':'+legacy.updatedAt,identity),1);
  assert.deepEqual((await httpsCallable(owner.functions,'getIncrementalLegacyArchive')({})).data.legacyEnvelope,legacy);
  await assert.rejects(httpsCallable(other.functions,'getIncrementalLegacyArchive')({}));
  assert.deepEqual((await restoreIncremental(identity,plan.snapshot.root,r=>transport.fetch(r))).vault.entries,vault.entries);
  await assert.rejects(getDocFromServer(doc(other.db,'vaults',owner.uid,'incrementalHeads','current')));
  await assert.rejects(setDoc(doc(owner.db,'incrementalAccess',owner.uid),{state:'enabled'}));
  await assert.rejects(httpsCallable(other.functions,'activateIncrementalSync')({uid:owner.uid,vaultId:identity.vaultId,keyId:'key1',deviceId:'device',root:plan.snapshot.root,expected:null,baseline:null}));
  const salt2=newSalt(),wrapping2=await deriveVaultKey('synthetic rotated password',salt2);
  const nextMaster=await createSyncKey();
  await stageSyncKey(owner.db,await wrapRotatedSyncKey(nextMaster,wrapping2,identity.master,owner.uid,identity.vaultId,'key2','key1',salt2),()=>owner.uid);
  const rekeyed=await planIncremental({...identity,master:nextMaster},vault,plan.snapshot,{},true);
  for(const object of rekeyed.objects)await transport.stage(object);
  const rotation={vaultId:identity.vaultId,deviceId:'device',keyId:'key2',expectedKeyId:'key1',expectedRoot:plan.snapshot.root.revision,root:rekeyed.snapshot.root,gcEpoch:0};
  rotation.deviceSignature=await ownerSigner('rotate',rotation);
  await assert.rejects(httpsCallable(other.functions,'rotateIncrementalDataKey')(rotation));
  assert.deepEqual((await httpsCallable(owner.functions,'rotateIncrementalDataKey')(rotation)).data,{keyId:'key2',sequence:2});
  const fetchKey=async id=>(await getDocFromServer(doc(owner.db,'vaults',owner.uid,'incrementalKeys',id))).data();
  const rotated=await unwrapSyncKeyChain(await fetchKey('key2'),wrapping2,owner.uid,identity.vaultId,'key2',fetchKey);
  assert.deepEqual((await restoreIncremental({...identity,...rotated},plan.snapshot.root,r=>transport.fetch(r))).vault.entries,vault.entries);
  assert.deepEqual((await restoreIncremental({...identity,...rotated},rekeyed.snapshot.root,r=>transport.fetch(r))).vault.entries,vault.entries);
  await assert.rejects(restoreIncremental(identity,rekeyed.snapshot.root,r=>transport.fetch(r)));
  // A lease blocks activation and never permits deleting a committed or recent object.
  const gc=httpsCallable(owner.functions,'incrementalGarbageCollection');
  await assert.rejects(httpsCallable(other.functions,'incrementalGarbageCollection')({action:'begin'}));
  const lease=(await gc({action:'begin'})).data;
  await assert.rejects(gc({action:'begin'}));
  await assert.rejects(gc({action:'delete',token:lease.token,ids:[plan.snapshot.root.revision]}));
  const entryRevision=Object.values(plan.snapshot.manifest.refs).find(r=>r.kind==='entry').revision;
  await assert.rejects(gc({action:'delete',token:lease.token,ids:[entryRevision]}));
  assert.equal((await gc({action:'scan',token:lease.token})).data.ids.length,0);
  await assert.rejects(httpsCallable(owner.functions,'activateIncrementalSync')({uid:owner.uid,vaultId:identity.vaultId,keyId:'key2',deviceId:'device',root:plan.snapshot.root,expected:null,baseline:null,gcEpoch:0}));
  await gc({action:'end',token:lease.token});
  // Advance only the isolated server helper's test clock to exercise 30-day retention.
  const {beginGc,scanGc,deleteGc,endGc}=require('../functions/incrementalGc.js');
  const changed=structuredClone(vault);changed.entries[0].notes='synthetic orphan';
  const abandoned=await planIncremental(identity,changed,plan.snapshot);
  const orphan=abandoned.objects.find(o=>o.context.kind==='entry');await transport.stage(orphan);
  const future=Date.now()+31*86400000,simulated=await beginGc(adminDb,owner.uid,future);
  assert.ok((await scanGc(adminDb,owner.uid,simulated.token,null,future)).ids.includes(orphan.context.revision));
  await assert.rejects(deleteGc(adminDb,owner.uid,simulated.token,[entryRevision],future));
  assert.deepEqual(await deleteGc(adminDb,owner.uid,simulated.token,[orphan.context.revision],future),{deleted:1});
  await endGc(adminDb,owner.uid,simulated.token);
  assert.equal((await getDocFromServer(doc(owner.db,'vaults',owner.uid,'incrementalObjects',orphan.context.revision))).exists(),false);
  // Synthetic V37/V39 single-root and V40 segmented formats. Migration never
  // rewrites the original backups; the rollback export is a V1 .parola envelope.
  for(const version of ['v37','v39','v40']) {
    const who=await login(version),s=newSalt(),wrap=await deriveVaultKey(password,s);
    const original=await encryptVault(vault,wrap,s),base=adminDb.doc('vaults/'+who.uid);
    await adminDb.doc('incrementalAccess/'+who.uid).set({state:'enabled',revision:1});
    if(version==='v40') {
      await adminDb.doc('cloudFormatAccess/'+who.uid).set({state:'enabled',revision:1});
      await uploadChunked(who.db,who.uid,()=>who.uid,original,null,'synthetic-device');
    } else {
      await setDoc(doc(who.db,'vaults',who.uid),{envelope:original,updatedAt:serverTimestamp()});
      if(version==='v39')await setDoc(doc(who.db,'vaults',who.uid,'generations','legacy1'),{envelope:original,updatedAt:serverTimestamp()});
    }
    const beforeRoot=await base.get(),beforeChunk=await base.collection('chunkHeads').doc('current').get();
    const id={uid:who.uid,vaultId:crypto.randomUUID(),master:await createSyncKey()};
    await stageSyncKey(who.db,await wrapSyncKey(id.master,wrap,who.uid,id.vaultId,'key1',s),()=>who.uid);
    const t=incrementalTransport(who.db,who.functions,who.uid,id.vaultId,'device','key1',()=>who.uid,await device(who,'device'));
    const migrated=await planIncremental(id,await decryptVault(original,wrap));
    assert.equal(await sendSyncPlan(t,migrated,null,original.nonce+':'+original.updatedAt,id),1);
    assert.deepEqual((await base.get()).data(),beforeRoot.data());
    assert.deepEqual((await base.collection('chunkHeads').doc('current').get()).data(),beforeChunk.data());
    if(version==='v40')assert.deepEqual(await downloadChunkGeneration(who.db,who.uid,beforeChunk.data().generationId,()=>who.uid),original);
    const after=structuredClone(vault);after.entries[0].notes='changed after migration';
    const update=await planIncremental(id,after,migrated.snapshot);
    await sendSyncPlan(t,update,migrated.snapshot.root.revision,null,id);
    const restored=await restoreIncremental(id,update.snapshot.root,r=>t.fetch(r));
    const rollback=await encryptVault(restored.vault,wrap,s);
    assert.deepEqual(await decryptVault(parseEncryptedBackup(exportEncryptedBackup(rollback)),wrap),JSON.parse(JSON.stringify(restored.vault)));
    assert.deepEqual(validateImportedVault(await decryptVault(parseEncryptedBackup(exportEncryptedBackup(rollback)),wrap)).entries,after.entries);
  }
  // Two independent SDK clients for one synthetic account, including a stale
  // offline edit and an explicit password conflict decision.
  const a=await login('multi','multi-a'),b=await login('multi','multi-b');
  await adminDb.doc('incrementalAccess/'+a.uid).set({state:'enabled',revision:1});
  const shared={uid:a.uid,vaultId:crypto.randomUUID(),master:await createSyncKey()};
  await stageSyncKey(a.db,await wrapSyncKey(shared.master,wrapping,a.uid,shared.vaultId,'key1',salt),()=>a.uid);
  const ta=incrementalTransport(a.db,a.functions,a.uid,shared.vaultId,'device-a','key1',()=>a.uid,await device(a,'device-a'));
  const tb=incrementalTransport(b.db,b.functions,b.uid,shared.vaultId,'device-b','key1',()=>b.uid,await device(b,'device-b'));
  const start=await planIncremental(shared,vault);await sendSyncPlan(ta,start,null,null,shared);
  const va=structuredClone(vault),vb=structuredClone(vault);va.entries[0].password='device A';vb.entries[0].password='device B';
  const pa=await planIncremental(shared,va,start.snapshot),pb=await planIncremental(shared,vb,start.snapshot);
  await sendSyncPlan(ta,pa,start.snapshot.root.revision,null,shared);
  await assert.rejects(sendSyncPlan(tb,pb,start.snapshot.root.revision,null,shared));
  const conflict=await prepareSync(shared,tb,start.snapshot,vb);assert.equal(conflict.status,'conflict');
  const choices=Object.fromEntries(conflict.conflicts.flatMap(c=>c.details.map(d=>[`${c.kind}:${c.id}:${d.group}`,'local'])));
  const resolved=resolveVaultConflicts(conflict.preview,conflict.conflicts,choices);
  const merged=await planIncremental(shared,resolved,conflict.remote);
  await sendSyncPlan(tb,merged,conflict.remote.root.revision,null,shared);
  assert.equal((await restoreIncremental(shared,merged.snapshot.root,r=>ta.fetch(r))).vault.entries[0].password,'device B');
  assert.equal((await restoreIncremental(shared,pa.snapshot.root,r=>ta.fetch(r))).vault.entries[0].password,'device A');
  await httpsCallable(a.functions,'revokeIncrementalDevice')({deviceId:'device-b'});
  await assert.rejects(sendSyncPlan(tb,merged,conflict.remote.root.revision,null,shared));
  await assert.rejects(httpsCallable(b.functions,'registerIncrementalDevice')({deviceId:'device-b',consent:true,
    publicKey:(await adminDb.doc('vaults/'+a.uid+'/incrementalDevices/device-b').get()).data().publicKey}));
  const deleting=await login('delete-test');
  await adminDb.doc('incrementalQualificationAccounts/'+deleting.uid).set({approved:true,purpose:'synthetic-cloud-qualification'});
  await adminDb.doc('incrementalGcLocks/'+deleting.uid).set({token:'synthetic'});
  await adminDb.doc('vaults/'+deleting.uid+'/incrementalDevices/device').set({state:'enabled'});
  await httpsCallable(deleting.functions,'deleteOwnAccount')({confirm:'DELETE'});
  assert.equal((await adminDb.doc('incrementalQualificationAccounts/'+deleting.uid).get()).exists,false);
  assert.equal((await adminDb.doc('incrementalGcLocks/'+deleting.uid).get()).exists,false);
  assert.equal((await adminDb.doc('vaults/'+deleting.uid+'/incrementalDevices/device').get()).exists,false);
  assert.equal((await adminDb.doc('incrementalQualificationAccounts/'+owner.uid).get()).exists,true);
  await assert.rejects(authAdmin.getUser(deleting.uid));
  assert.deepEqual((await grant(operator,{...change,state:'frozen',expectedRevision:1})).data,{state:'frozen',revision:2});
  await assert.rejects(transport.activate(plan.snapshot.root,null,null));
  console.log('P017_AUTH_CALLABLE_EMULATOR_OK');
} finally {await vite.close();for(const app of apps)await deleteApp(app);await require('firebase-admin/app').deleteApp(admin);}
