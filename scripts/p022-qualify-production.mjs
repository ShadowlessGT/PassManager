import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createCipheriv,createDecipheriv} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,renameSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {deflateSync,crc32} from 'node:zlib';
import {createServer,loadEnv} from 'vite';
import {initializeApp,deleteApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,setDoc,serverTimestamp,terminate,disableNetwork,enableNetwork} from 'firebase/firestore';
import {identities} from './p016-production-test-identities.mjs';
import {productionReadAccess,PRODUCTION_ID as project} from './lib/p016-production-read-access.mjs';
import {googleRest} from './lib/p016-google-rest.mjs';

if(process.argv[2]!=='--approved-p022-production')throw Error('Explicit production qualification approval required');
const accounts=identities(),env=loadEnv('p016-v40',process.cwd(),'VITE_');
if(env.VITE_FIREBASE_PROJECT_ID!==project)throw Error('Unexpected Firebase project');
const {headers}=await productionReadAccess();
const authBase='https://identitytoolkit.googleapis.com/v1/projects/'+project+'/accounts';
const docs='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents';
const resume=process.argv[3]==='--resume-empty-p022';
const reset=process.argv[3]==='--reset-own-test-vault-p022';
const created=[],clients=[],checks=[];
let stage='preflight',grant=false,vite,dir,passed=false;
const target=accounts.target,control=accounts.operator;
if(target.uid===control.uid || !target.uid.startsWith('p016-test-target-') || !control.uid.startsWith('p016-test-operator-'))throw Error('Unexpected synthetic identities');
async function request(url,method='GET',body){
  const r=await googleRest(url,{method,headers,body});
  if(r.status<200||r.status>=300)throw Object.assign(Error('Production API request failed'),{code:'HTTP_'+r.status});
  return r.result;
}
async function lookup(a){
  const r=await request(authBase+':lookup','POST',{localId:[a.uid]});
  const u=r.users?.[0];
  if(u && (u.localId!==a.uid||u.email!==a.email))throw Error('Synthetic identity mismatch');
  return u;
}
async function create(a,role){
  if(await lookup(a))throw Error('Synthetic identity already exists');
  const byEmail=await request(authBase+':lookup','POST',{email:[a.email]});
  if(byEmail.users?.length)throw Error('Synthetic email already exists');
  await request(authBase,'POST',{localId:a.uid,email:a.email,password:a.password,emailVerified:true,displayName:'Parola P022 synthetic '+role});
  created.push(a);
  const user=await lookup(a);
  if(!user||Object.keys(JSON.parse(user.customAttributes??'{}')).length)throw Error('Unexpected synthetic identity claims');
}
const entitlement=docs+'/accessEntitlements/'+target.uid;
async function revoke(){
  if(grant){await request(entitlement,'DELETE');grant=false;}
}
async function client(a,name){
  const app=initializeApp({apiKey:env.VITE_FIREBASE_API_KEY,authDomain:env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId:project,appId:env.VITE_FIREBASE_APP_ID},name);
  const auth=initializeAuth(app,{persistence:inMemoryPersistence}),db=getFirestore(app);
  clients.push({app,auth,db});
  const user=(await signInWithEmailAndPassword(auth,a.email,a.password)).user;
  if(user.uid!==a.uid)throw Error('Unexpected signed-in UID');
  return {auth,db,uid:()=>auth.currentUser?.uid??null};
}
// A valid synthetic PNG, large enough to cross multiple encrypted segments.
function png(){
  const w=384,h=384,pixels=randomBytes((w*3+1)*h);
  for(let y=0;y<h;y++)pixels[y*(w*3+1)]=0;
  const chunk=(type,data)=>{
    const t=Buffer.from(type),n=Buffer.alloc(4),c=Buffer.alloc(4);
    n.writeUInt32BE(data.length);c.writeUInt32BE(crc32(Buffer.concat([t,data]))>>>0);
    return Buffer.concat([n,t,data,c]);
  };
  const ih=Buffer.alloc(13);ih.writeUInt32BE(w);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ih),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
function convert(input,codec,args=[]){
  const p=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','image2pipe','-i','pipe:0','-c:v',codec,...args,'-f','image2pipe','pipe:1'],
    {input,maxBuffer:16*1024*1024,windowsHide:true,timeout:30000});
  if(p.status!==0||!p.stdout.length)throw Error('Synthetic image conversion failed');
  return p.stdout;
}
function persistent(name,initial,key){
  const file=join(dir,name+'.enc');
  let state={local:structuredClone(initial),sync:null};
  const save=()=>{
    const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
    const body=Buffer.concat([cipher.update(JSON.stringify(state),'utf8'),cipher.final()]);
    const tmp=file+'.tmp';writeFileSync(tmp,Buffer.concat([nonce,cipher.getAuthTag(),body]));renameSync(tmp,file);
  };
  const reload=()=>{
    const data=readFileSync(file),dec=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
    dec.setAuthTag(data.subarray(12,28));state=JSON.parse(Buffer.concat([dec.update(data.subarray(28)),dec.final()]).toString('utf8'));
  };
  const p={read:async()=>structuredClone(state.sync),write:async(s,expected)=>{
    if((state.sync?.revision??null)!==expected)throw Error('Local revision changed');
    const revision=randomUUID();state.sync={state:structuredClone(s),revision};save();return revision;
  },local:async()=>structuredClone(state.local),replaceLocal:async(expected,next)=>{
    assert.deepEqual(JSON.parse(JSON.stringify(state.local)),JSON.parse(JSON.stringify(expected)));state.local=structuredClone(next);save();
  }};
  save();return {p,reload,edit:fn=>{fn(state.local);save();}};
}
async function deleteTree(uid){
  if(!created.some(a=>a.uid===uid))throw Error('Cleanup outside created identities');
  const prefix='projects/'+project+'/databases/(default)/documents/';
  const names=[];
  async function walk(path){
    const base=docs+'/'+path;let token='';
    do{
      const r=await request(base+':listCollectionIds','POST',{pageSize:100,...(token?{pageToken:token}:{})});
      for(const col of r.collectionIds??[]){
        if(!/^[a-zA-Z0-9_-]+$/.test(col))throw Error('Unsafe collection');
        let page='';
        do{
          const listing=await request(base+'/'+col+'?pageSize=100&showMissing=true'+(page?'&pageToken='+encodeURIComponent(page):''));
          for(const d of listing.documents??[]){
            if(!d.name.startsWith(prefix+'vaults/'+uid+'/') || d.name.includes('..'))throw Error('Unsafe cleanup path');
            const child=d.name.slice(prefix.length);await walk(child);names.push(d.name);
          }
          page=listing.nextPageToken??'';
        }while(page);
      }
      token=r.nextPageToken??'';
    }while(token);
  }
  await walk('vaults/'+uid);names.push(prefix+'vaults/'+uid);
  for(let n=0;n<names.length;n+=200)await request(docs+':commit','POST',{writes:names.slice(n,n+200).map(name=>({delete:name}))});
}
try{
  // No pre-existing account, entitlement or vault is ever reused or overwritten.
  if(reset){
    for(const [a,role] of [[target,'target'],[control,'control']]){
      const u=await lookup(a);
      if(!u||u.displayName!=='Parola P022 synthetic '+role||Object.keys(JSON.parse(u.customAttributes??'{}')).length)
        throw Error('Unverified synthetic identity');
      created.push(a);
    }
    const name='projects/'+project+'/databases/(default)/documents/vaults/'+target.uid+'/incrementalHeads/current';
    const head=await request(docs+'/vaults/'+target.uid+'/incrementalHeads/current');
    if(head.name!==name||head.fields?.protocol?.integerValue!=='2')throw Error('Unexpected test head');
    await revoke(); // The previous run already removed the temporary grant.
    await request(docs+'/accessEntitlements/'+target.uid,'DELETE');
    await deleteTree(target.uid);
    console.log('Scoped synthetic test vault reset confirmed');
  }
  if(resume||reset){
    for(const [a,role] of [[target,'target'],[control,'control']]){
      const u=await lookup(a);
      if(!u||u.displayName!=='Parola P022 synthetic '+role||Object.keys(JSON.parse(u.customAttributes??'{}')).length)
        throw Error('Unverified synthetic identity');
      const root=await request(docs+'/vaults/'+a.uid+':listCollectionIds','POST',{pageSize:100});
      const ent=await request(docs+':batchGet','POST',{documents:['projects/'+project+'/databases/(default)/documents/accessEntitlements/'+a.uid]});
      if(root.collectionIds?.length || !Array.isArray(ent) || ent.some(e=>e.found))throw Error('Synthetic account is not empty');
      created.push(a);
    }
  }else{
    for(const a of [target,control])if(await lookup(a))throw Error('Existing synthetic identity requires review');
    stage='create-identities';await create(target,'target');await create(control,'control');
  }
  stage='temporary-ultra';
  const priorGrant=await googleRest(entitlement,{headers});
  if(priorGrant.status!==404)throw Error('Unexpected existing entitlement');
  grant=true; // Also revoke on an ambiguous network failure after the PATCH.
  await request(entitlement+'?currentDocument.exists=false','PATCH',{fields:{tier:{stringValue:'pro'},source:{stringValue:'admin_gift'},
    expiresAt:{timestampValue:new Date(Date.now()+30*60*1000).toISOString()}}});
  stage='sign-in';const a=await client(target,'p022-a'),b=await client(target,'p022-b'),c=await client(control,'p022-control');
  const license=await getDocFromServer(doc(a.db,'accessEntitlements',target.uid));
  assert.equal(license.data()?.tier,'pro');assert.ok(license.data().expiresAt.toMillis()>Date.now());
  assert.equal((await getDocFromServer(doc(c.db,'accessEntitlements',control.uid))).exists(),false);
  checks.push('temporary-ultra');
  vite=await createServer({configFile:false,envDir:false,server:{middlewareMode:true,watch:null},appType:'custom',logLevel:'silent'});
  const load=p=>vite.ssrLoadModule('/src/'+p+'.ts');
  const [{incrementalTransport,stageSyncKey},{createSyncKey,wrapSyncKey,unwrapSyncKey},{runIncrementalSync},
    {restoreIncremental},{deriveVaultKey,newSalt,encryptVault},{blankEntry,newVault},{projectSyncImages,mergeSyncImages}]=await Promise.all(
      ['incrementalTransport','incrementalKeyring','incrementalSync','incrementalVault','crypto','types','imageSync'].map(load));
  const image=png(),jpeg=convert(image,'mjpeg',['-q:v','2']),webp=convert(jpeg,'libwebp',['-quality','90']);
  assert.ok(webp.length<jpeg.length);
  const original='data:image/jpeg;base64,'+jpeg.toString('base64');
  const local={...newVault(),entries:[{...blankEntry(),title:'Synthetic A',password:'synthetic initial',
    images:['data:image/png;base64,'+image.toString('base64'),original]},{...blankEntry(),title:'Synthetic B',password:'synthetic B'}]};
  const raw=structuredClone(local);
  const projected=await projectSyncImages(local,null,{enabled:true,quality:'high'},async source=>source===original?'data:image/webp;base64,'+webp.toString('base64'):source);
  assert.deepEqual(local,raw);assert.ok(projected.entries[0].images[1].startsWith('data:image/webp;'));
  assert.deepEqual((await mergeSyncImages(local,projected,projected,{enabled:true,quality:'high'})).entries[0].images,raw.entries[0].images);
  checks.push('synthetic-image-conversion-original-preserved');
  const salt=newSalt(),wrapping=await deriveVaultKey(randomBytes(32).toString('base64'),salt);
  const seed=structuredClone(projected);seed.entries[0].images=[];
  const legacy=await encryptVault(seed,wrapping,salt);
  stage='legacy-seed';await setDoc(doc(a.db,'vaults',target.uid),{envelope:legacy,updatedAt:serverTimestamp()});
  const vaultId=randomUUID(),keyId=randomUUID(),master=await createSyncKey();
  await stageSyncKey(a.db,await wrapSyncKey(master,wrapping,target.uid,vaultId,keyId,salt),a.uid);
  const identity={uid:target.uid,vaultId,master},ta=incrementalTransport(a.db,{},target.uid,vaultId,'test-a',keyId,a.uid);
  dir=mkdtempSync(join(tmpdir(),'parola-p022-'));const diskKey=randomBytes(32);
  const pa=persistent('a',seed,diskKey);
  stage='initial-sync';const first=await runIncrementalSync(identity,ta,pa.p,{initial:{baseline:legacy.nonce+':'+legacy.updatedAt,verified:true,externalBackupConfirmed:true}});
  assert.equal(first.sequence,1);
  const archived=await getDocFromServer(doc(a.db,'vaults',target.uid,'incrementalLegacyArchives','root'));
  assert.deepEqual(archived.data().envelope,legacy);
  await assert.rejects(setDoc(doc(a.db,'vaults',target.uid),{envelope:legacy,updatedAt:serverTimestamp()}),e=>e.code==='permission-denied');
  await assert.rejects(getDocFromServer(doc(c.db,'vaults',target.uid,'incrementalHeads','current')),e=>e.code==='permission-denied');
  checks.push('full-sync-legacy-archive-cross-account-denial');
  stage='second-installation';
  const keySnap=await getDocFromServer(doc(b.db,'vaults',target.uid,'incrementalKeys',keyId));
  const masterB=await unwrapSyncKey(keySnap.data(),wrapping,target.uid,vaultId,keyId);
  const idB={uid:target.uid,vaultId,master:masterB},tb=incrementalTransport(b.db,{},target.uid,vaultId,'test-b',keyId,b.uid);
  const head=await tb.head(),restored=await restoreIncremental(idB,head.root,r=>tb.fetch(r));
  assert.deepEqual(JSON.parse(JSON.stringify(restored.vault)),JSON.parse(JSON.stringify(seed)));
  const pb=persistent('b',restored.vault,diskKey);
  await pb.p.write({base:restored,sequence:head.sequence,pending:null,expected:null,baseline:null,before:null},null);
  checks.push('second-client-exact-restore');
  stage='segmented-images';pa.edit(v=>{v.entries[0].images=structuredClone(projected.entries[0].images);});
  assert.equal((await runIncrementalSync(identity,ta,pa.p)).sequence,2);
  const imageHead=await ta.head(),imageRestore=await restoreIncremental(identity,imageHead.root,r=>ta.fetch(r));
  assert.deepEqual(imageRestore.vault.entries[0].images,projected.entries[0].images);
  checks.push('segmented-image-upload-and-restore');
  stage='incremental';pa.edit(v=>{v.entries[0].password='synthetic changed';});
  const second=await runIncrementalSync(identity,ta,pa.p);assert.equal(second.sequence,3);
  const before=await pa.p.read();assert.ok(before.state.base);
  const third=await runIncrementalSync(idB,tb,pb.p);assert.equal(third.sequence,3);
  assert.equal((await pb.p.local()).entries[0].password,'synthetic changed');
  checks.push('incremental-password-change');
  stage='offline-resume';pa.edit(v=>{v.entries[1].notes='synthetic offline';});
  await disableNetwork(a.db);
  try{
    await assert.rejects(runIncrementalSync(identity,ta,pa.p));
    pa.reload();assert.equal((await pa.p.local()).entries[1].notes,'synthetic offline');
  }finally{await enableNetwork(a.db);}
  await runIncrementalSync(identity,ta,pa.p);
  checks.push('encrypted-local-restart-and-reconnect');
  stage='conflict';await runIncrementalSync(idB,tb,pb.p);
  pa.edit(v=>{v.entries[0].password='synthetic A conflict';});
  pb.edit(v=>{v.entries[0].password='synthetic B conflict';});
  await runIncrementalSync(identity,ta,pa.p);
  const conflict=await runIncrementalSync(idB,tb,pb.p);assert.equal(conflict.status,'conflict');
  assert.equal((await pb.p.local()).entries[0].password,'synthetic B conflict');
  checks.push('conflict-preserves-local');
  stage='history';const historic=await restoreIncremental(idB,head.root,r=>tb.fetch(r));
  assert.deepEqual(JSON.parse(JSON.stringify(historic.vault)),JSON.parse(JSON.stringify(seed)));assert.deepEqual(local,raw);
  checks.push('historical-restore-and-original-preservation');
  passed=true;
  console.log(JSON.stringify({result:'cloud-tests-passed',checks}));
}catch(error){
  console.error(JSON.stringify({stage,result:'failed',code:typeof error?.code==='string'&&/^[A-Za-z0-9_/-]{1,80}$/.test(error.code)?error.code:'TEST_FAILED',checks}));
  process.exitCode=1;
}finally{
  try{await revoke();}catch{console.error('Temporary entitlement removal unconfirmed');process.exitCode=1;passed=false;}
  for(const c of clients){try{await signOut(c.auth);await terminate(c.db);await deleteApp(c.app);}catch{process.exitCode=1;}}
  if(vite)await vite.close();
  if(passed){
    try{
      for(const a of created){
        if(!await lookup(a))throw Error('Identity missing before cleanup');
        await deleteTree(a.uid);
        await request(docs+'/accessEntitlements/'+a.uid,'DELETE');
        await request(authBase+':delete','POST',{localId:a.uid});
        let remains=true;
        for(let attempt=0;attempt<4 && remains;attempt++){
          remains=!!await lookup(a);
          if(remains)await new Promise(r=>setTimeout(r,1000*(attempt+1)));
        }
        if(remains)throw Error('Identity cleanup unconfirmed');
      }
      if(dir&&existsSync(dir))rmSync(dir,{recursive:true,force:true});
      console.log(JSON.stringify({result:'passed',checks,syntheticCleanup:'confirmed'}));
    }catch{console.error('Synthetic cleanup incomplete; inspect scoped test identities');process.exitCode=1;}
  }else{
    console.error('Synthetic test data retained for investigation; temporary entitlement revocation attempted.');
  }
}
