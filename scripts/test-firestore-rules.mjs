import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc, serverTimestamp,writeBatch } from 'firebase/firestore';
import {createRequire} from 'node:module';
const env = await initializeTestEnvironment({ projectId: 'demo-parola-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const envelope = () => ({v:1,iterations:600000,salt:'A'.repeat(24),nonce:'B'.repeat(16),ciphertext:'C'.repeat(128),updatedAt:Date.now()});
const owner = env.authenticatedContext('owner').firestore();
const stranger = env.authenticatedContext('stranger').firestore();
const anon = env.unauthenticatedContext().firestore();
const vaultOwner = doc(owner,'vaults','owner');
const generation = doc(owner,'vaults','owner','generations','test');
async function grant(uid,state='enabled') {
  await env.withSecurityRulesDisabled(async context=>{
    await setDoc(doc(context.firestore(),'cloudFormatAccess',uid),{state,revision:1});
  });
}
try {
  await assertFails(setDoc(doc(owner,'cloudFormatAccess','owner'),{state:'enabled'}));
  await assertFails(getDoc(doc(stranger,'cloudFormatAccess','owner')));
  for(const uid of ['chunks-owner','legacy-owner','encrypted-owner','chunk-retention-owner','interrupted-owner'])await grant(uid);
const {createServer}=await import('vite');
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try {
  const {uploadEncryptedGeneration,pruneEncryptedGenerations}=await vite.ssrLoadModule('/src/cloudGenerations.ts');
  const backupDb=env.authenticatedContext('backup-owner').firestore();
  const first=envelope(),second={...envelope(),nonce:'D'.repeat(16)};
  const rev=e=>e.nonce+':'+e.updatedAt;
  await uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',first,null);
  await uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',first,null);
  await uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',second,rev(first));
  await assertFails(setDoc(doc(backupDb,'vaults','backup-owner'),{envelope:first,updatedAt:serverTimestamp()}));
  const rootVersion=(await getDoc(doc(backupDb,'vaults','backup-owner'))).data();
  await assertFails(setDoc(doc(backupDb,'vaults','backup-owner'),{...rootVersion,envelope:first,
    revision:rootVersion.revision+1,previousRevision:rev(first),updatedAt:serverTimestamp()}));
  await import('node:assert/strict').then(({default:a})=>a.rejects(
    uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'backup-owner',envelope(),rev(first)),/CLOUD_CONFLICT/));
  await import('node:assert/strict').then(({default:a})=>a.rejects(
    uploadEncryptedGeneration(backupDb,'backup-owner',()=> 'other-owner',envelope(),rev(second)),/ACCOUNT_CHANGED/));
  const {collection,getDocs}=await import('firebase/firestore');
  const generations=await getDocs(collection(backupDb,'vaults','backup-owner','generations'));
  if(generations.size!==2)throw Error('Unexpected generation count');
  const {uploadChunked,downloadChunked,listChunked,needsChunkMigration}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
  const assert=(await import('node:assert/strict')).default;
  const chunksDb=env.authenticatedContext('chunks-owner').firestore();
  const big={...envelope(),ciphertext:'C'.repeat(1_200_000)};
  const ungranted=env.authenticatedContext('no-grant').firestore(),legacyOnly=envelope();
  await uploadEncryptedGeneration(ungranted,'no-grant',()=> 'no-grant',legacyOnly,null,'device-a',true);
  const legacyNext={...legacyOnly,nonce:'J'.repeat(16)};
  await uploadEncryptedGeneration(ungranted,'no-grant',()=> 'no-grant',legacyNext,rev(legacyOnly),'device-a',true);
  const legacyRoot=(await getDoc(doc(ungranted,'vaults','no-grant'))).data();
  assert.equal(legacyRoot.vaultId,undefined);
  await assertSucceeds(setDoc(doc(ungranted,'vaults','no-grant'),{envelope:legacyNext,updatedAt:serverTimestamp()}));
  await assert.rejects(uploadChunked(ungranted,'no-grant',()=> 'no-grant',big,rev(legacyOnly),'device-a'));
  await assertSucceeds(getDoc(doc(ungranted,'vaults','no-grant')));
  await assertFails(setDoc(doc(ungranted,'cloudFormatAccess','no-grant'),{state:'enabled'}));
  await assertFails(setDoc(doc(owner,'vaults','owner','chunkStaging','a'.repeat(64)),
    {state:'uploading',createdAt:serverTimestamp()}));
  const next={...big,nonce:'E'.repeat(16)};
  await uploadChunked(chunksDb,'chunks-owner',()=> 'chunks-owner',big,null,'device-a');
  assert.deepEqual(await downloadChunked(chunksDb,'chunks-owner',()=> 'chunks-owner'),big);
  await uploadChunked(chunksDb,'chunks-owner',()=> 'chunks-owner',big,null,'device-a');
  await uploadChunked(chunksDb,'chunks-owner',()=> 'chunks-owner',next,rev(big),'device-b');
  await assert.rejects(uploadChunked(chunksDb,'chunks-owner',()=> 'chunks-owner',envelope(),rev(big),'device-a'),/CLOUD_CONFLICT/);
  await assert.rejects(downloadChunked(chunksDb,'chunks-owner',()=> 'other'),/ACCOUNT_CHANGED/);
  assert.equal((await listChunked(chunksDb,'chunks-owner',()=> 'chunks-owner')).length,2);
  const head=(await getDoc(doc(chunksDb,'vaults','chunks-owner','chunkHeads','current'))).data();
  await grant('archive-guard');
  const guard=env.authenticatedContext('archive-guard').firestore(),guardRoot=doc(guard,'vaults','archive-guard');
  const original=envelope(),fakeId='b'.repeat(64);
  await setDoc(guardRoot,{envelope:original,updatedAt:serverTimestamp()});
  const stageRef=doc(guard,'vaults','archive-guard','chunkStaging',fakeId);
  await setDoc(stageRef,{state:'uploading',createdAt:serverTimestamp()});
  await setDoc(doc(guard,'vaults','archive-guard','chunkGenerations',fakeId,'parts','0'),{data:'AAAA'});
  const fakeManifest={...((await getDoc(doc(chunksDb,'vaults','chunks-owner','chunkGenerations',head.generationId))).data()),
    parts:1,revision:1,previous:null};
  await setDoc(doc(guard,'vaults','archive-guard','chunkGenerations',fakeId),fakeManifest);
  const batch=writeBatch(guard);
  batch.update(stageRef,{state:'committed'});
  batch.set(doc(guard,'vaults','archive-guard','chunkHeads','current'),{generationId:fakeId,
    vaultId:fakeManifest.vaultId,revision:1,token:fakeManifest.nonce+':'+fakeManifest.updatedAt,updatedAt:serverTimestamp()});
  await assertFails(batch.commit()); // A legacy root cannot be locked away without its exact archive.
  const incomplete='a'.repeat(64), base=doc(chunksDb,'vaults','chunks-owner','chunkStaging',incomplete);
  await assertSucceeds(setDoc(base,{state:'uploading',createdAt:serverTimestamp()}));
  await assertFails(setDoc(doc(chunksDb,'vaults','chunks-owner','chunkGenerations',incomplete,'parts','1'),{data:'AAAA'}));
  await assertFails(setDoc(doc(chunksDb,'vaults','chunks-owner','chunkGenerations',incomplete,'parts','00'),{data:'AAAA'}));
  const exampleManifest=(await getDoc(doc(chunksDb,'vaults','chunks-owner','chunkGenerations',head.generationId))).data();
  await assertFails(setDoc(doc(chunksDb,'vaults','chunks-owner','chunkGenerations',incomplete),exampleManifest));
  await assertFails(setDoc(doc(chunksDb,'vaults','chunks-owner'),{envelope:envelope(),updatedAt:serverTimestamp()}));
  await assertFails(setDoc(doc(chunksDb,'vaults','chunks-owner','chunkGenerations',head.generationId,'parts','0'),{data:'X'}));
  await assertFails(getDoc(doc(stranger,'vaults','chunks-owner','chunkHeads','current')));
  await assertFails(deleteDoc(doc(chunksDb,'vaults','chunks-owner','chunkHeads','current')));
  const migratedDb=env.authenticatedContext('legacy-owner').firestore();
  const legacy=envelope(), upgrade={...envelope(),nonce:'F'.repeat(16)};
  await setDoc(doc(migratedDb,'vaults','legacy-owner'),{envelope:legacy,updatedAt:serverTimestamp()});
  await assertSucceeds(setDoc(doc(migratedDb,'vaults','legacy-owner'),{envelope:legacy,updatedAt:serverTimestamp()}));
  assert.equal(await needsChunkMigration(migratedDb,'legacy-owner',()=> 'legacy-owner'),true);
  await uploadChunked(migratedDb,'legacy-owner',()=> 'legacy-owner',upgrade,rev(legacy),'device-a');
  assert.equal(await needsChunkMigration(migratedDb,'legacy-owner',()=> 'legacy-owner'),false);
  await assertFails(setDoc(doc(migratedDb,'vaults','legacy-owner'),{envelope:legacy,updatedAt:serverTimestamp()}));
  assert.deepEqual(await downloadChunked(migratedDb,'legacy-owner',()=> 'legacy-owner'),upgrade);
  await grant('legacy-owner','frozen');
  assert.deepEqual(await downloadChunked(migratedDb,'legacy-owner',()=> 'legacy-owner'),upgrade);
  await env.withSecurityRulesDisabled(async context=>{
    const saved=await getDoc(doc(context.firestore(),'vaults','legacy-owner'));
    assert.deepEqual(saved.data().envelope,legacy);
  });
  await assert.rejects(uploadChunked(migratedDb,'legacy-owner',()=> 'legacy-owner',envelope(),rev(upgrade),'device-a'));
  await assertFails(setDoc(doc(migratedDb,'vaults','legacy-owner'),{envelope:legacy,updatedAt:serverTimestamp()}));
  await grant('legacy-owner');
  await assertFails(getDoc(doc(migratedDb,'vaults','legacy-owner')));
  // The original root is archived before legacy reads are blocked.
  const archived=await import('firebase/firestore').then(({collection,getDocs})=>getDocs(collection(migratedDb,'vaults','legacy-owner','generations')));
  assert.ok(archived.docs.some(d=>JSON.stringify(d.data().envelope)===JSON.stringify(legacy) ||
    Object.keys(legacy).every(k=>d.data().envelope[k]===legacy[k])));
  await assertFails(deleteDoc(doc(migratedDb,'vaults','legacy-owner')));
  const competing=[{...envelope(),nonce:'G'.repeat(16)},{...envelope(),nonce:'H'.repeat(16)}];
  const outcomes=await Promise.allSettled(competing.map((e,i)=>uploadChunked(migratedDb,'legacy-owner',()=> 'legacy-owner',e,rev(upgrade),'device-'+i)));
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await listChunked(migratedDb,'legacy-owner',()=> 'legacy-owner')).length,2);
  const {deriveVaultKey,newSalt,encryptVault,decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
  const {newVault,blankEntry}=await vite.ssrLoadModule('/src/types.ts');
  const salt=newSalt(), key=await deriveVaultKey('synthetic cloud test password',salt);
  // Valid synthetic 24-bit BMP, large enough to exercise multiple Firestore parts.
  const width=800,height=800,pixels=width*height*3,bitmap=Buffer.alloc(54+pixels);
  bitmap.write('BM');bitmap.writeUInt32LE(bitmap.length,2);bitmap.writeUInt32LE(54,10);
  bitmap.writeUInt32LE(40,14);bitmap.writeInt32LE(width,18);bitmap.writeInt32LE(height,22);
  bitmap.writeUInt16LE(1,26);bitmap.writeUInt16LE(24,28);bitmap.writeUInt32LE(pixels,34);
  for(let i=54;i<bitmap.length;i++)bitmap[i]=(i*31)%256;
  const data={...newVault(),entries:[{...blankEntry(),title:'Synthetic large vault',
    description:'X'.repeat(1_000_000),images:['data:image/bmp;base64,'+bitmap.toString('base64')]}]};
  const {backupData}=await vite.ssrLoadModule('/src/backupSettings.ts');
  const {DEFAULT_PREFERENCES}=await vite.ssrLoadModule('/src/preferences.ts');
  const complete=backupData(data,DEFAULT_PREFERENCES,true);
  assert.deepEqual(complete.entries[0].images,data.entries[0].images);
  const encrypted=await encryptVault(complete,key,salt);
  const encryptedDb=env.authenticatedContext('encrypted-owner').firestore();
  await uploadChunked(encryptedDb,'encrypted-owner',()=> 'encrypted-owner',encrypted,null,'device-c');
  assert.deepEqual(await decryptVault(await downloadChunked(encryptedDb,'encrypted-owner',()=> 'encrypted-owner'),key),complete);
  // Exercise actual chunk retention and historical recovery with an isolated Admin SDK.
  const {planChunkPrune,listChunkMetadata,listChunkMetadataPage,downloadChunkGeneration}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
  const pruneRequire=createRequire(new URL('../functions/package.json',import.meta.url));
  const {pruneChunkGeneration}=pruneRequire('./chunkRetention');
  const {initializeApp:adminInit,deleteApp:adminDelete}=pruneRequire('firebase-admin/app');
  const {getFirestore:adminFirestore}=pruneRequire('firebase-admin/firestore');
  const retentionApp=adminInit({projectId:'demo-parola-rules'},'p016-chunk-retention');
  try {
    const chunkDb=env.authenticatedContext('chunk-retention-owner').firestore();
    let previous=null;
    const baseTime=Date.now()-30000;
    for(let i=0;i<22;i++) {
      const e=await encryptVault(i===0?data:{...newVault(),entries:[{...blankEntry(),title:'Chunk '+i}]},key,salt);
      e.updatedAt=baseTime+i*1000;
      await uploadChunked(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner',e,previous,'device-retention');
      previous=rev(e);
    }
    const plan=await planChunkPrune(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner',key,salt);
    assert.ok(plan);
    const admin=adminFirestore(retentionApp);
    const {cleanupOwnChunkStaging}=pruneRequire('./chunkStagingCleanup');
    const orphan='a'.repeat(64),owner='chunk-retention-owner';
    const stage=doc(chunkDb,'vaults',owner,'chunkStaging',orphan);
    await setDoc(stage,{state:'uploading',createdAt:serverTimestamp()});
    await setDoc(doc(chunkDb,'vaults',owner,'chunkGenerations',orphan,'parts','0'),{data:'synthetic'});
    await admin.doc('vaults/'+owner+'/chunkStaging/'+orphan).update({
      createdAt:pruneRequire('firebase-admin/firestore').Timestamp.fromMillis(Date.now()-49*3600000)
    });
    assert.equal((await cleanupOwnChunkStaging(admin,owner)).cleaned,1);
    assert.equal((await admin.doc('vaults/'+owner+'/chunkStaging/'+orphan).get()).exists,false);
    assert.equal((await admin.doc('vaults/'+owner+'/chunkGenerations/'+orphan).collection('parts').get()).size,0);
    await assert.rejects(cleanupOwnChunkStaging(admin,owner),/RATE_LIMITED/);
    const activeStage=await admin.doc('vaults/'+owner+'/chunkStaging/'+plan.head).get();
    assert.equal(activeStage.data().state,'committed');
    await assert.rejects(pruneChunkGeneration(admin,'chunk-retention-owner',{...plan,target:plan.head}));
    await assert.rejects(pruneChunkGeneration(admin,'other-owner',plan));
    const result=await pruneChunkGeneration(admin,'chunk-retention-owner',plan);
    assert.equal(result.pruned,true);
    const tombstone=await admin.doc('vaults/chunk-retention-owner/chunkGenerations/'+plan.target).get();
    assert.equal(tombstone.data().pruned,true);
    assert.equal((await tombstone.ref.collection('parts').get()).size,0);
    const history=await listChunked(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner');
    assert.equal(history.length,21);
    const metadata=await listChunkMetadata(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner');
    assert.equal(metadata.length,21);assert.equal('envelope' in metadata[0],false);
    assert.deepEqual(await decryptVault(await downloadChunkGeneration(chunkDb,'chunk-retention-owner',
      metadata[20].id,()=> 'chunk-retention-owner'),key),data);
    assert.equal((await decryptVault(history[0].envelope,key)).entries[0].title,'Chunk 21');
    assert.deepEqual(await decryptVault(history[20].envelope,key),data);
    const largePlan=await planChunkPrune(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner',key,salt);
    assert.ok(largePlan);
    await assert.rejects(pruneChunkGeneration(admin,'chunk-retention-owner',largePlan),/RATE_LIMITED/);
    const part=admin.doc('vaults/chunk-retention-owner/chunkGenerations/'+largePlan.target+'/parts/0');
    const savedPart=(await part.get()).data();
    await part.set({data:'AAAA'});
    await assert.rejects(pruneChunkGeneration(admin,'chunk-retention-owner',largePlan,Date.now()+61000),/INVALID_DIGEST/);
    assert.equal((await admin.doc('vaults/chunk-retention-owner/chunkGenerations/'+largePlan.target).get()).data().pruned,undefined);
    await part.set(savedPart);
    const largeResult=await pruneChunkGeneration(admin,'chunk-retention-owner',largePlan,Date.now()+122000);
    assert.ok(largeResult.parts>1);
    assert.equal((await listChunked(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner')).length,20);
    for(let i=22;i<34;i++) {
      const e=await encryptVault({...newVault(),entries:[{...blankEntry(),title:'Chunk '+i}]},key,salt);
      await uploadChunked(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner',e,previous,'device-retention');
      previous=rev(e);
    }
    const page=await listChunkMetadataPage(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner');
    assert.equal(page.entries.length,30);assert.ok(page.next);
    const older=await listChunkMetadataPage(chunkDb,'chunk-retention-owner',()=> 'chunk-retention-owner',page.next);
    assert.equal(older.entries.length,2);assert.equal(older.next,null);
    assert.equal((await decryptVault(await downloadChunkGeneration(chunkDb,'chunk-retention-owner',older.entries[1].id,
      ()=> 'chunk-retention-owner'),key)).entries[0].title,'Chunk 2');
  } finally {await adminDelete(retentionApp);}
  const interruptedDb=env.authenticatedContext('interrupted-owner').firestore();
  let checks=0;
  await assert.rejects(uploadChunked(interruptedDb,'interrupted-owner',()=>++checks<4?'interrupted-owner':null,big,null,'device-d'),/ACCOUNT_CHANGED/);
  assert.equal((await getDoc(doc(interruptedDb,'vaults','interrupted-owner','chunkHeads','current'))).exists(),false);
  const retentionDb=env.authenticatedContext('retention-owner').firestore();
  let previous=null;
  for(let i=0;i<25;i++) {
    const e=await encryptVault({...data,entries:[{...blankEntry(),title:'Synthetic generation '+i}]},key,salt);
    await uploadEncryptedGeneration(retentionDb,'retention-owner',()=> 'retention-owner',e,previous);
    previous=rev(e);
  }
  const removed=await pruneEncryptedGenerations(retentionDb,'retention-owner',()=> 'retention-owner',key,salt);
  assert.ok(removed>0);
  const remaining=await getDocs(collection(retentionDb,'vaults','retention-owner','generations'));
  assert.ok(remaining.size>=20);
  const historical=remaining.docs.find(d=>d.data().envelope.nonce+':'+d.data().envelope.updatedAt!==previous);
  assert.ok(historical);
  const restored=await decryptVault(historical.data().envelope,key);
  assert.equal(restored.entries.length,1);
  await assert.rejects(pruneEncryptedGenerations(retentionDb,'retention-owner',()=> 'other',key,salt),/ACCOUNT_CHANGED/);
  const {syncPendingCloud}=await vite.ssrLoadModule('/src/cloudSync.ts');
  const syncDb=env.authenticatedContext('sync-owner').firestore();
  const {getDocFromServer}=await import('firebase/firestore');
  const download=async()=>{const s=await getDocFromServer(doc(syncDb,'vaults','sync-owner'));return s.exists()?s.data().envelope:null;};
  const versions=[];
  let acknowledged=0,online=false,account='sync-owner';
  for(let i=0;i<3;i++) {
    const local=await encryptVault({...data,entries:[{...blankEntry(),title:'Automatic '+i}]},key,salt);
    const payload=await encryptVault(await decryptVault(local,key),key,salt);
    const pending={uid:'sync-owner',envelope:payload,sourceNonce:local.nonce,count:1,expectedRevision:i?rev(versions[i-1]):null};
    const ports={allowed:()=>account==='sync-owner',local:async()=>local,download,
      upload:async(e,r)=>{if(!online)throw Error('offline');await uploadEncryptedGeneration(syncDb,'sync-owner',()=>account,e,r);},
      verified:()=>{},acknowledge:async()=>{acknowledged++;}};
    if(i===0){await assert.rejects(syncPendingCloud(pending,ports),/offline/);assert.equal(acknowledged,0);online=true;}
    await syncPendingCloud(pending,ports);versions.push(payload);
  }
  assert.equal(acknowledged,3);
  const history=await getDocs(collection(syncDb,'vaults','sync-owner','generations'));
  const old=history.docs.find(d=>d.data().envelope.nonce===versions[0].nonce);
  assert.ok(old);assert.equal((await decryptVault(old.data().envelope,key)).entries[0].title,'Automatic 0');
  if(!/^(127\.0\.0\.1|localhost):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
  const requireFunctions=createRequire(new URL('../functions/package.json',import.meta.url));
  const {initializeApp,deleteApp}=requireFunctions('firebase-admin/app');
  const {getFirestore}=requireFunctions('firebase-admin/firestore');
  const {removeOwnAccount}=requireFunctions('./accountDeletion');
  const adminApp=initializeApp({projectId:'demo-parola-rules'},'p016-qa');
  try {
    const admin=getFirestore(adminApp),root=admin.doc('vaults/admin-qa');
    const {requireMigrationAdmin,changeCloudFormatAccess}=requireFunctions('./cloudFormatAccess');
    assert.throws(()=>requireMigrationAdmin({auth:{uid:'ordinary',token:{passmanagerAdmin:true}}}),/ADMIN_REQUIRED/);
    assert.equal(requireMigrationAdmin({auth:{uid:'operator',token:{parolaCloudMigrationAdmin:true}}}),'operator');
    const change=(state,expectedRevision)=>changeCloudFormatAccess(admin,'operator',
      {uid:'policy-test',state,expectedRevision},()=>new Date());
    assert.deepEqual(await change('enabled',0),{state:'enabled',revision:1});
    await assert.rejects(change('frozen',0),/ACCESS_CONFLICT/);
    assert.deepEqual(await change('frozen',1),{state:'frozen',revision:2});
    assert.equal((await admin.doc('cloudFormatAccess/policy-test').collection('events').get()).size,2);
    await root.set({synthetic:true});
    await root.collection('chunkGenerations').doc('generation').collection('parts').doc('0').set({data:'synthetic'});
    let authDeleted=false;
    await removeOwnAccount('admin-qa',admin,{deleteUser:async uid=>{assert.equal(uid,'admin-qa');authDeleted=true;}});
    assert.ok(authDeleted);assert.equal((await root.get()).exists,false);
    assert.equal((await root.collection('chunkGenerations').doc('generation').collection('parts').doc('0').get()).exists,false);
  } finally {await deleteApp(adminApp);}
} finally {await vite.close();}

await assertFails(getDoc(doc(anon,'vaults','owner')));
await assertSucceeds(setDoc(vaultOwner,{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertSucceeds(getDoc(vaultOwner));
await assertFails(getDoc(doc(stranger,'vaults','owner')));
await assertFails(setDoc(doc(stranger,'vaults','owner'),{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertFails(deleteDoc(doc(stranger,'vaults','owner')));
await assertFails(setDoc(vaultOwner,{envelope:envelope(),updatedAt:serverTimestamp(),password:'cleartext'}));
await assertFails(setDoc(vaultOwner,{envelope:{...envelope(),ciphertext:9},updatedAt:serverTimestamp()}));
await assertFails(setDoc(vaultOwner,{envelope:{...envelope(),ciphertext:'X'.repeat(900001)},updatedAt:serverTimestamp()}));
await assertFails(setDoc(doc(owner,'accessEntitlements','owner'),{tier:'pro'}));
await assertFails(getDoc(doc(owner,'redeemCodes','test')));
await assertFails(getDoc(doc(owner,'redemptionAttempts','owner')));
await assertFails(setDoc(vaultOwner,{envelope:{...envelope(),nonce:'short'},updatedAt:serverTimestamp()}));
await assertFails(setDoc(vaultOwner,{envelope:envelope(),updatedAt:new Date(0)}));
await assertSucceeds(setDoc(generation,{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertSucceeds(getDoc(generation));
await assertFails(getDoc(doc(stranger,'vaults','owner','generations','test')));
await assertFails(setDoc(generation,{envelope:envelope(),updatedAt:serverTimestamp()}));
await assertFails(deleteDoc(doc(stranger,'vaults','owner','generations','test')));
await assertSucceeds(deleteDoc(generation));
await assertFails(deleteDoc(doc(stranger, 'redemptionAttempts', 'owner')));
await assertFails(deleteDoc(doc(owner, 'redemptionAttempts', 'owner')));
await assertFails(getDoc(doc(owner, 'playPurchases', 'fakehash')));
await assertFails(setDoc(doc(owner, 'playPurchases', 'fakehash'), { uid: 'owner' }));
await assertFails(getDoc(doc(owner, 'playTokensByUser', 'owner')));
await assertFails(setDoc(doc(owner, 'playTokensByUser', 'owner'), { purchaseToken: 'forged' }));
await assertSucceeds(deleteDoc(vaultOwner));
console.log('PASS: 21 Firestore security rule assertions');
} finally { await env.cleanup(); }
