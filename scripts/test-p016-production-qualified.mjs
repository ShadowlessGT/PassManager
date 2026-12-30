// Explicitly scoped production qualification. Never accepts a user-supplied UID.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,terminate,doc,collection,setDoc,getDocFromServer,getDocsFromServer,serverTimestamp,
 setLogLevel,disableNetwork,enableNetwork} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {createServer,loadEnv} from 'vite';
import {identities,authAdmin} from './p016-production-test-identities.mjs';
import {PRODUCTION_ID} from './lib/p016-production-read-access.mjs';

if(process.argv[2]!=='--approved-production-qualification')throw Error('Explicit qualification flag required');
const env=loadEnv('p016-v40',process.cwd(),'VITE_');
const prodEnv=loadEnv('production',process.cwd(),'VITE_');
if((env.VITE_FIREBASE_PROJECT_ID||prodEnv.VITE_FIREBASE_PROJECT_ID)!==PRODUCTION_ID)throw Error('Wrong Firebase project');
const accounts=identities(),apps=[];
setLogLevel('silent');
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
async function login(role,label=role){
 const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY||prodEnv.VITE_FIREBASE_API_KEY,
  authDomain:env.VITE_FIREBASE_AUTH_DOMAIN||prodEnv.VITE_FIREBASE_AUTH_DOMAIN,projectId:PRODUCTION_ID,
  appId:env.VITE_FIREBASE_APP_ID||prodEnv.VITE_FIREBASE_APP_ID},'p016-production-'+label);
 const db=getFirestore(app);apps.push({app,db});
 const user=(await signInWithEmailAndPassword(getAuth(app),accounts[role].email,accounts[role].password)).user;
 assert.equal(user.uid,accounts[role].uid);
 const token=await user.getIdToken(),claims=(await user.getIdTokenResult()).claims;
 assert.equal(claims.aud,PRODUCTION_ID);
 const fn=getFunctions(app,'europe-west3');
 return {uid:user.uid,user,token,claims,db,call:async(name,data)=>(await httpsCallable(fn,name)(data)).data};
}
function rawCall(name,token,data){
 const url='https://europe-west3-'+PRODUCTION_ID+'.cloudfunctions.net/'+name;
 const lines=['url = '+JSON.stringify(url),'request = "POST"','header = "Content-Type: application/json"',
  ...(token?['header = '+JSON.stringify('Authorization: Bearer '+token)]:[]),
  'data-binary = '+JSON.stringify(JSON.stringify({data})),'silent','show-error','max-time = 45','write-out = "\\n%{http_code}"'];
 const p=spawnSync('curl.exe',['--config','-'],{input:lines.join('\n')+'\n',encoding:'utf8',maxBuffer:1024*1024,timeout:50000});
 if(p.status!==0)throw Error('Callable transport failed');
 return Number(p.stdout.slice(p.stdout.lastIndexOf('\n')+1));
}
const denied=async p=>assert.rejects(p,e=>e.code==='permission-denied'||e.code==='functions/permission-denied'||e.code==='functions/unauthenticated');
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function png(){
 const w=800,h=800,raw=Buffer.alloc((w*3+1)*h);
 for(let y=0;y<h;y++)randomBytes(w*3).copy(raw,y*(w*3+1)+1);
 const chunk=(type,data)=>{const t=Buffer.from(type),l=Buffer.alloc(4),c=Buffer.alloc(4);
  l.writeUInt32BE(data.length);c.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([l,t,data,c]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
 return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}
let operator,target,revision=0,enabled=false,stage='login',operatorRevoked=false;
try{
 operator=await login('operator');target=await login('target');
 assert.equal(operator.claims.parolaCloudMigrationAdmin,true);assert.notEqual(target.claims.parolaCloudMigrationAdmin,true);
 const second=await login('target','second-client');
 const change=(state,expectedRevision=revision)=>operator.call('setCloudFormatAccess',{uid:target.uid,state,expectedRevision});
 stage='callable authorization';
 for(const token of [null,'invalid-token'])assert.ok([401,403].includes(rawCall('setCloudFormatAccess',token,{uid:target.uid,state:'enabled',expectedRevision:0})));
 assert.ok([401,403].includes(rawCall('getCloudFormatAccess',target.token,{uid:target.uid})));
 await denied(target.call('setCloudFormatAccess',{uid:target.uid,state:'enabled',expectedRevision:0}));
 await denied(target.call('getCloudFormatAccess',{uid:operator.uid}));
 assert.deepEqual(await operator.call('getCloudFormatAccess',{uid:target.uid}),{state:'legacy',revision:0});
 await denied(setDoc(doc(target.db,'cloudFormatAccess',target.uid),{state:'enabled',revision:1}));
 await denied(getDocFromServer(doc(operator.db,'vaults',target.uid)));
 const {uploadChunked,downloadChunked,downloadChunkGeneration,listChunkMetadata}=await vite.ssrLoadModule('/src/chunkedCloud.ts');
 const {syncPendingCloud}=await vite.ssrLoadModule('/src/cloudSync.ts');
 const {deriveVaultKey,newSalt,encryptVault,decryptVault}=await vite.ssrLoadModule('/src/crypto.ts');
 const {newVault,blankEntry}=await vite.ssrLoadModule('/src/types.ts');
 stage='legacy baseline';
 const root=doc(target.db,'vaults',target.uid);
 assert.equal((await getDocFromServer(doc(target.db,'vaults',target.uid,'chunkHeads','current'))).exists(),false);
 const existing=await getDocFromServer(root);
 const salt=existing.exists()?existing.data().envelope.salt:newSalt(),key=await deriveVaultKey('synthetic qualification only',salt);
 const legacyData=existing.exists()?await decryptVault(existing.data().envelope,key):
  {...newVault(),entries:[{...blankEntry(),title:'Synthetic legacy',password:'synthetic'}]};
 assert.equal(legacyData.entries[0].title,'Synthetic legacy');
 const legacy=existing.exists()?existing.data().envelope:await encryptVault(legacyData,key,salt);
 if(!existing.exists())await setDoc(root,{envelope:legacy,updatedAt:serverTimestamp()});
 assert.deepEqual(await decryptVault((await getDocFromServer(root)).data().envelope,key),legacyData);
 const probe=await encryptVault(legacyData,key,salt);
 await denied(uploadChunked(target.db,target.uid,()=>target.uid,probe,legacy.nonce+':'+legacy.updatedAt,'legacy-probe'));
 stage='grant and concurrent revisions';
 const results=await Promise.allSettled([change('enabled',0),change('enabled',0)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 revision=1;enabled=true;
 assert.deepEqual(await operator.call('getCloudFormatAccess',{uid:target.uid}),{state:'enabled',revision:1});
 const category={id:'synthetic-category',name:'Synthetic',icon:'folder',color:'#123456'};
 const original={...newVault(),categories:[category],entries:[{...blankEntry(),title:'Synthetic large',
  password:'synthetic original',categories:[category.id],images:[png()],notes:'Synthetic attachment '+randomBytes(100000).toString('base64')}]};
 const token=e=>e?e.nonce+':'+e.updatedAt:null;
 const envelope=await encryptVault(original,key,salt);assert.ok(envelope.ciphertext.length>900000);
 stage='large upload and restore';
 await uploadChunked(target.db,target.uid,()=>target.uid,envelope,token(legacy),'device-a');
 assert.deepEqual(await decryptVault(await downloadChunked(second.db,target.uid,()=>target.uid),key),original);
 const archive=await getDocsFromServer(collection(target.db,'vaults',target.uid,'generations'));
 assert.ok(archive.docs.some(d=>d.data().envelope?.ciphertext===legacy.ciphertext));
 await denied(setDoc(root,{envelope:legacy,updatedAt:serverTimestamp()}));
 await denied(getDocFromServer(root));
 await denied(getDocFromServer(doc(operator.db,'vaults',target.uid,'chunkHeads','current')));
 console.log('PASS real authorization, legacy baseline, migration, large encrypted restore and UID isolation');
 stage='automatic encrypted changes';
 let current=original,currentEnvelope=envelope;const versions=[{data:original,envelope}];
 const edits=[
  v=>({...v,entries:[...v.entries,{...blankEntry(),title:'Synthetic addition',password:'synthetic add'}]}),
  v=>({...v,entries:v.entries.map((e,i)=>i===0?{...e,password:'synthetic edited'}:e)}),
  v=>({...v,entries:v.entries.slice(0,1)}),
  v=>({...v,categories:[{...category,name:'Synthetic renamed'}]}),
  v=>({...v,entries:v.entries.map(e=>({...e,images:[...e.images,png()]}))}),
  v=>({...v,entries:v.entries.map(e=>({...e,notes:e.notes+' '+randomBytes(1000).toString('base64')}))})
 ];
 let pendingQueue=[];
 for(let i=0;i<edits.length;i++){
  current=edits[i](current);const next=await encryptVault(current,key,salt);
  const pending={uid:target.uid,envelope:next,count:current.entries.length,sourceNonce:next.nonce,expectedRevision:token(currentEnvelope)};
  const local=next;let ack=false;
  const ports={allowed:()=>true,local:async()=>local,download:()=>downloadChunked(target.db,target.uid,()=>target.uid),
   upload:(e,r)=>uploadChunked(target.db,target.uid,()=>target.uid,e,r,'device-a'),
   verified:()=>{},acknowledge:async()=>{ack=true;}};
  if(i===2){await disableNetwork(target.db);try{await assert.rejects(syncPendingCloud(pending,ports),e=>e.code==='unavailable');assert.equal(ack,false);pendingQueue.push(pending);}finally{await enableNetwork(target.db);}}
  await syncPendingCloud(pendingQueue.pop()||pending,ports);assert.ok(ack);
  assert.deepEqual(await decryptVault(await downloadChunked(second.db,target.uid,()=>target.uid),key),current);
  currentEnvelope=next;versions.push({data:current,envelope:next});
 }
 stage='conflicts and incomplete upload';
 const conflict=await encryptVault({...current,entries:[...current.entries,{...blankEntry(),title:'Conflicting'}]},key,salt);
 await assert.rejects(uploadChunked(second.db,target.uid,()=>target.uid,conflict,token(envelope),'device-b'),/CLOUD_CONFLICT/);
 const partial=randomBytes(32).toString('hex');
 await setDoc(doc(target.db,'vaults',target.uid,'chunkStaging',partial),{state:'uploading',createdAt:serverTimestamp()});
 await setDoc(doc(target.db,'vaults',target.uid,'chunkGenerations',partial,'parts','0'),{data:'synthetic-corrupt-part'});
 await denied(setDoc(doc(target.db,'vaults',target.uid,'chunkGenerations',partial,'parts','0'),{data:'overwrite'}));
 const head=doc(target.db,'vaults',target.uid,'chunkHeads','current');
 const headBefore=(await getDocFromServer(head)).data();
 await assert.rejects(downloadChunkGeneration(target.db,target.uid,partial,()=>target.uid));
 assert.deepEqual((await getDocFromServer(head)).data(),headBefore);
 stage='historical restore';
 const history=await listChunkMetadata(second.db,target.uid,()=>target.uid);
 assert.ok(history.length>=versions.length);
 for(const v of [versions[0],versions[3],versions.at(-1)]){
  const id=history.find(h=>h.createdAt===v.envelope.updatedAt);
  // Timestamps can coincide, so compare nonce through candidate envelopes.
  let matched=false;
  for(const h of history.filter(h=>h.createdAt===v.envelope.updatedAt)){
   const restored=await downloadChunkGeneration(second.db,target.uid,h.id,()=>target.uid);
   if(restored.nonce===v.envelope.nonce){assert.deepEqual(await decryptVault(restored,key),v.data);matched=true;break;}
  }
  assert.ok(id&&matched);
 }
 stage='freeze rollback';
 assert.deepEqual(await change('frozen'),{state:'frozen',revision:2});revision=2;enabled=false;
 await denied(uploadChunked(target.db,target.uid,()=>target.uid,conflict,token(currentEnvelope),'device-a'));
 assert.deepEqual(await decryptVault(await downloadChunked(second.db,target.uid,()=>target.uid),key),current);
 await denied(setDoc(root,{envelope:legacy,updatedAt:serverTimestamp()}));
 console.log('PASS automatic sync core, offline retry, conflicts, incomplete staging, history and frozen rollback');
 stage='account deletion';
 // The full qualification can exceed the server's five-minute freshness window.
 await signInWithEmailAndPassword(getAuth(target.db.app),accounts.target.email,accounts.target.password);
 assert.ok([401,403].includes(rawCall('deleteOwnAccount',null,{confirm:'DELETE'})));
 await assert.rejects(target.call('deleteOwnAccount',{confirm:'NO'}),e=>e.code==='functions/invalid-argument');
 await assert.rejects(target.call('deleteOwnAccount',{uid:operator.uid}),e=>e.code==='functions/invalid-argument');
 // Destructive only for the explicitly authorized synthetic target, after restore and rollback checks.
 assert.deepEqual(await target.call('deleteOwnAccount',{confirm:'DELETE',uid:operator.uid}),{deleted:true});
 console.log('PASS synthetic target deletion with foreign UID ignored');
 stage='operator revocation';
 const oldToken=operator.token;
 await authAdmin('revoke','operator');operatorRevoked=true;
 assert.ok([401,403].includes(rawCall('getCloudFormatAccess',oldToken,{uid:target.uid})));
 console.log('PASS revoked operator rejected with previously issued token');
}catch(e){console.error('Qualification failed at',stage+':',e.code||e.name,String(e.stack||'').split('\n').slice(1,4).join(' '));process.exitCode=1;}
finally{
 if(enabled&&operator&&target)try{
  await operator.call('setCloudFormatAccess',{uid:target.uid,state:'frozen',expectedRevision:revision});
  console.log('PASS emergency freeze');
 }catch{console.error('Synthetic freeze not confirmed');process.exitCode=1;}
 if(operator&&!operatorRevoked)try{await authAdmin('revoke','operator');}catch{console.error('Operator revocation unconfirmed');process.exitCode=1;}
 for(const {app,db} of apps){await terminate(db);await deleteApp(app);}
 await vite.close();
}
