import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {createServer} from 'vite';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST??''))
  throw Error('Local Firestore emulator required');
const env=await initializeTestEnvironment({projectId:'demo-parola-p031',firestore:{rules:readFileSync('firestore.rules','utf8')}});
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try{
  const load=p=>vite.ssrLoadModule('/src/'+p+'.ts');
  const {planIncremental,restoreIncremental}=await load('incrementalVault');
  const {sendSyncPlan}=await load('incrementalSync');
  const {incrementalTransport,stageSyncKey}=await load('incrementalTransport');
  const {sameValue}=await load('incrementalMerge');
  const {createSyncKey,wrapSyncKey}=await load('incrementalKeyring');
  const {deriveVaultKey,newSalt}=await load('crypto');
  const {blankEntry,newVault}=await load('types');
  const uid='synthetic-p031',vaultId=crypto.randomUUID(),keyId='test-key',db=env.authenticatedContext(uid).firestore();
  const salt=newSalt(),wrapping=await deriveVaultKey('synthetic test only',salt),master=await createSyncKey();
  const categories=Array.from({length:24},(_,i)=>({id:'cat-'+i,name:'Synthetic '+i,icon:'folder',color:'#123456'}));
  const vault={...newVault(),categories,entries:Array.from({length:323},(_,i)=>({...blankEntry(),id:'entry-'+i,
    title:'Synthetic '+i,categories:[categories[i%24].name]}))};
  const identity={uid,vaultId,master},base=incrementalTransport(db,{},uid,vaultId,'device',keyId,()=>uid);
  await stageSyncKey(db,await wrapSyncKey(master,wrapping,uid,vaultId,keyId,salt),()=>uid);
  const plan=await planIncremental(identity,vault);
  assert.equal(plan.objects.length,381);
  // Interrupted upload retains immutable staged objects. A failed attempt cannot activate.
  let n=0;
  const interrupted={...base,stageVerified:async o=>{
    if(++n===31)throw Error('unavailable');
    return base.stageVerified(o);
  }};
  await assert.rejects(sendSyncPlan(interrupted,plan,null,null,identity));
  assert.equal(await base.head(),null);
  // Measure the old sequential replay/verification/reconstruction read pattern.
  // Do not activate the old path. The same immutable objects are used for both.
  const oldStart=performance.now();
  for(const object of plan.objects) {
    const {kind,objectId,revision,parents}=object.context;
    await base.stage(object);
    await base.fetch({kind,objectId,revision,parents}); // old stage confirmation
    await base.fetch({kind,objectId,revision,parents});
  }
  const oldRestored=await restoreIncremental(identity,plan.snapshot.root,r=>base.fetch(r));
  assert.ok(sameValue(oldRestored.vault,vault));
  const sequentialReplayMs=Math.round(performance.now()-oldStart);
  let fallbackReads=0,verified=0;
  const measured={...base,stageVerified:async o=>{const checked=await base.stageVerified(o);verified++;return checked;},
    fetch:async r=>{fallbackReads++;return base.fetch(r);}};
  const start=performance.now();
  assert.equal(await sendSyncPlan(measured,plan,null,null,identity),1);
  const elapsedMs=Math.round(performance.now()-start);
  assert.equal(fallbackReads,0,'Initial reconstruction must reuse server-verified objects');
  assert.equal(verified,381);
  const head=await base.head(),restored=await restoreIncremental(identity,head.root,r=>base.fetch(r));
  assert.ok(sameValue(restored.vault,vault));
  // A lost confirmation can safely be retried against the same committed root.
  assert.equal(await base.activate(plan.snapshot.root,null,null),1);
  console.log(JSON.stringify({synthetic:true,objects:381,entries:323,verified,fallbackReads,elapsedMs,sequentialReplayMs,
    interruptedBeforeActivation:true,restoredExactly:true,idempotentActivation:true}));
}finally{await vite.close();await env.cleanup();}
