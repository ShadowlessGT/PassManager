import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {createServer} from 'vite';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST??''))throw Error('Local emulator required');
const env=await initializeTestEnvironment({projectId:'demo-parola-p032',firestore:{rules:readFileSync('firestore.rules','utf8')}});
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
try{
 const load=p=>vite.ssrLoadModule('/src/'+p+'.ts');
 const {runIncrementalSync}=await load('incrementalSync');
 const {incrementalTransport,stageSyncKey}=await load('incrementalTransport');
 const {createSyncKey,wrapSyncKey}=await load('incrementalKeyring');
 const {deriveVaultKey,newSalt}=await load('crypto');
 const {restoreIncremental}=await load('incrementalVault');
 const {sameValue}=await load('incrementalMerge');
 const {newVault,blankEntry}=await load('types');
 const uid='synthetic-p032',vaultId=crypto.randomUUID(),keyId='test-key',db=env.authenticatedContext(uid).firestore();
 const master=await createSyncKey(),salt=newSalt(),wrapping=await deriveVaultKey('synthetic only',salt);
 await stageSyncKey(db,await wrapSyncKey(master,wrapping,uid,vaultId,keyId,salt),()=>uid);
 const identity={uid,vaultId,master},base=incrementalTransport(db,{},uid,vaultId,'device',keyId,()=>uid);
 let local={...newVault(),entries:Array.from({length:323},(_,i)=>({...blankEntry(),id:'entry-'+i,title:'Synthetic '+i}))};
 local.entries[0].images=['data:image/png;base64,'+'A'.repeat(150000)];
 let state=null,revision=null,uploads=[],fail=false;
 const transport={...base,stageVerified:async o=>{
   if(fail){fail=false;throw Error('unavailable');}
   uploads.push(o.context.kind);return base.stageVerified(o);
 }};
 const persistence=()=>({async read(){return state?{state:structuredClone(state),revision}:null;},
   async write(next,expected){assert.equal(expected,revision);state=structuredClone(next);return revision=crypto.randomUUID();},
   async local(){return structuredClone(local);},async replaceLocal(_old,next){local=structuredClone(next);}});
 await runIncrementalSync(identity,transport,persistence(),{initial:{baseline:null,verified:true,externalBackupConfirmed:true}});
 const counts=[];
 const check=async()=>{const h=await base.head(),r=await restoreIncremental(identity,h.root,x=>base.fetch(x));
   assert.ok(sameValue(r.vault,local));};
 await check();
 uploads=[];local.entries.push({...blankEntry(),id:'new-entry',title:'Synthetic new'});
 await runIncrementalSync(identity,transport,persistence());counts.push(uploads.length);assert.ok(!uploads.includes('attachment'));await check();
 uploads=[];local.entries.at(-1).notes='Synthetic edit';fail=true;
 await assert.rejects(runIncrementalSync(identity,transport,persistence()),/unavailable/);
 assert.ok(state.pending);state=JSON.parse(JSON.stringify(state)); // persisted state after process restart
 await runIncrementalSync(identity,transport,persistence());counts.push(uploads.length);assert.ok(!uploads.includes('attachment'));await check();
 uploads=[];local.entries.pop();
 await runIncrementalSync(identity,transport,persistence(),{removals:{entries:['new-entry']}});counts.push(uploads.length);await check();
 assert.ok(counts.every(n=>n>0&&n<20));assert.ok(!uploads.includes('attachment'));
 console.log(JSON.stringify({synthetic:true,initialEntries:323,changedObjectsPerOperation:counts,
   offlineRestartResumed:true,exactRestoration:true,sequence:(await base.head()).sequence}));
}finally{await vite.close();await env.cleanup();}
