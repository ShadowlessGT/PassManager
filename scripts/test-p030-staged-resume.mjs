import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {createServer} from 'vite';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST??''))
  throw Error('Local Firestore emulator required');
const env=await initializeTestEnvironment({projectId:'demo-parola-p030',firestore:{rules:readFileSync('firestore.rules','utf8')}});
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try{
  const {planIncremental,restoreIncremental}=await vite.ssrLoadModule('/src/incrementalVault.ts');
  const {sameValue}=await vite.ssrLoadModule('/src/incrementalMerge.ts');
  const {sendSyncPlan}=await vite.ssrLoadModule('/src/incrementalSync.ts');
  const {incrementalTransport,stageSyncKey}=await vite.ssrLoadModule('/src/incrementalTransport.ts');
  const {createSyncKey,wrapSyncKey}=await vite.ssrLoadModule('/src/incrementalKeyring.ts');
  const {deriveVaultKey,newSalt}=await vite.ssrLoadModule('/src/crypto.ts');
  const {blankEntry,newVault}=await vite.ssrLoadModule('/src/types.ts');
  const uid='synthetic-p030',vaultId=crypto.randomUUID(),keyId='test-key',db=env.authenticatedContext(uid).firestore();
  const salt=newSalt(),wrapping=await deriveVaultKey('synthetic test only',salt),master=await createSyncKey();
  const categories=Array.from({length:24},(_,i)=>({id:'cat-'+i,name:'Synthetic '+i,icon:'folder',color:'#123456'}));
  const vault={...newVault(),categories,entries:Array.from({length:323},(_,i)=>({...blankEntry(),id:'entry-'+i,
    title:'Synthetic '+i,categories:[categories[i%24].name]}))};
  const identity={uid,vaultId,master},transport=incrementalTransport(db,{},uid,vaultId,'device',keyId,()=>uid);
  await stageSyncKey(db,await wrapSyncKey(master,wrapping,uid,vaultId,keyId,salt),()=>uid);
  const plan=await planIncremental(identity,vault);
  const start=Date.now();
  // Simulate interruption after all immutable objects were staged, before activation.
  for(const object of plan.objects)await transport.stage(object);
  assert.equal(await transport.head(),null);
  const staged=Date.now();
  // Replaying the exact durable plan reuses existing immutable ciphertext.
  assert.equal(await sendSyncPlan(transport,plan,null,null,identity),1);
  const activated=Date.now();
  const head=await transport.head();
  const restored=await restoreIncremental(identity,head.root,r=>transport.fetch(r));
  assert.ok(sameValue(restored.vault,vault),'Synthetic restored content differs');
  console.log(JSON.stringify({synthetic:true,entries:323,categories:24,objects:plan.objects.length,
    stagedMs:staged-start,replayAndActivationMs:activated-staged,confirmedSequence:head.sequence,restoredExactly:true}));
}finally{await vite.close();await env.cleanup();}
