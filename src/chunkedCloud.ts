import {doc, getDocFromServer, setDoc, runTransaction, serverTimestamp, type Firestore} from 'firebase/firestore';
import {decryptVault,type EncryptedEnvelope} from './crypto';
import {retentionPlan} from './vaultRetention';
import {CLOUD_PART_SIZE as PART_SIZE,CLOUD_MAX_PARTS as MAX_PARTS} from './vaultLimits';

// Candidate protocol. Enable only after the matching rules have been reviewed and deployed.
export const chunkedCloudEnabled = import.meta.env.VITE_P016_CHUNKED_CLOUD === 'true';
export const chunkedCloudReady = chunkedCloudEnabled && import.meta.env.VITE_DELETE_ACCOUNT_BACKEND === 'functions';
export const cloudCiphertextFits = (length:number) => chunkedCloudEnabled
  ? chunkedCloudReady && length<=PART_SIZE*MAX_PARTS : length<900_000;
export function checkCloudCapacity(length:number):void {
  if(chunkedCloudEnabled && !chunkedCloudReady)throw new Error('CLOUD_BACKEND_REQUIRED');
  if(!cloudCiphertextFits(length))throw new Error('CLOUD_TOO_LARGE');
}
type Manifest = {format:'parola-chunks-v1'; iterations:number; salt:string; nonce:string; updatedAt:number;
  parts:number; digest:string; vaultId:string; revision:number; previous:string|null; deviceId:string; pruned?:boolean};
type Head = {generationId:string; vaultId:string; revision:number; token:string};

const token = (e:EncryptedEnvelope) => `${e.nonce}:${e.updatedAt}`;
const envelopeText = (e:EncryptedEnvelope) => JSON.stringify({v:e.v,iterations:e.iterations,salt:e.salt,nonce:e.nonce,ciphertext:e.ciphertext,updatedAt:e.updatedAt});
const manifestText = (m:Manifest) => JSON.stringify({format:m.format,iterations:m.iterations,salt:m.salt,nonce:m.nonce,updatedAt:m.updatedAt,
  parts:m.parts,digest:m.digest,vaultId:m.vaultId,revision:m.revision,previous:m.previous,deviceId:m.deviceId});
async function hash(text:string):Promise<string> {
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
function validateEnvelope(e:EncryptedEnvelope) {
  if(!e || e.v!==1 || e.iterations!==600000 || typeof e.salt!=='string' || e.salt.length!==24 ||
    typeof e.nonce!=='string' || e.nonce.length!==16 || typeof e.ciphertext!=='string' || e.ciphertext.length<=20 ||
    e.ciphertext.length>PART_SIZE*MAX_PARTS || !Number.isFinite(e.updatedAt) || e.updatedAt<=0) throw new Error('CLOUD_INVALID_ENVELOPE');
}
function headRef(db:Firestore,uid:string) {return doc(db,'vaults',uid,'chunkHeads','current');}
function generationRef(db:Firestore,uid:string,id:string) {return doc(db,'vaults',uid,'chunkGenerations',id);}
function partRef(db:Firestore,uid:string,id:string,index:number) {return doc(generationRef(db,uid,id),'parts',String(index));}
function checkUid(uid:string,getUid:()=>string|null) {if(getUid()!==uid)throw new Error('ACCOUNT_CHANGED');}

export async function needsChunkMigration(db:Firestore,uid:string,getUid:()=>string|null):Promise<boolean> {
  checkUid(uid,getUid);
  const head=await getDocFromServer(headRef(db,uid));
  const legacy=head.exists()?null:await getDocFromServer(doc(db,'vaults',uid));
  checkUid(uid,getUid);
  return !head.exists() && !!legacy?.exists();
}

async function readGeneration(db:Firestore,uid:string,id:string,getUid:()=>string|null):Promise<{envelope:EncryptedEnvelope; manifest:Manifest}> {
  if(!/^[a-f0-9]{64}$/.test(id))throw new Error('CLOUD_INVALID_GENERATION');
  checkUid(uid,getUid);
  const snap=await getDocFromServer(generationRef(db,uid,id));
  if(!snap.exists())throw new Error('CLOUD_INCOMPLETE');
  const m=snap.data() as Manifest;
  if(m.pruned)throw new Error('CLOUD_PRUNED');
  if(m.format!=='parola-chunks-v1' || !Number.isInteger(m.parts) || m.parts<1 || m.parts>MAX_PARTS ||
    await hash(manifestText(m))!==id)throw new Error('CLOUD_INVALID_GENERATION');
  const pieces:string[]=[];
  for(let i=0;i<m.parts;i++) {
    checkUid(uid,getUid);
    const p=await getDocFromServer(partRef(db,uid,id,i));
    if(!p.exists() || typeof p.data().data!=='string' || p.data().data.length>PART_SIZE)throw new Error('CLOUD_INCOMPLETE');
    pieces.push(p.data().data);
  }
  const envelope:EncryptedEnvelope={v:1,iterations:m.iterations,salt:m.salt,nonce:m.nonce,ciphertext:pieces.join(''),updatedAt:m.updatedAt};
  validateEnvelope(envelope);
  if(await hash(envelopeText(envelope))!==m.digest)throw new Error('CLOUD_INTEGRITY');
  checkUid(uid,getUid);
  return {envelope,manifest:m};
}

/** Stage immutable parts, verify them from the server, then atomically advance the head. */
export async function uploadChunked(db:Firestore,uid:string,getUid:()=>string|null,envelope:EncryptedEnvelope,
  expected:string|null,deviceId:string):Promise<void> {
  validateEnvelope(envelope); checkUid(uid,getUid);
  const h=await getDocFromServer(headRef(db,uid));
  const head=h.exists()?h.data() as Head:null;
  const legacy=head?null:await getDocFromServer(doc(db,'vaults',uid));
  const current=head?head.token:legacy?.exists()?token(legacy.data().envelope as EncryptedEnvelope):null;
  const digest=await hash(envelopeText(envelope));
  if(current===token(envelope)) {
    const existing=head?(await readGeneration(db,uid,head.generationId,getUid)).envelope:legacy!.data()!.envelope as EncryptedEnvelope;
    if(await hash(envelopeText(existing))!==digest)throw new Error('CLOUD_CONFLICT');
    return;
  }
  if(current!==expected)throw new Error('CLOUD_CONFLICT');
  const manifest:Manifest={format:'parola-chunks-v1',iterations:envelope.iterations,salt:envelope.salt,nonce:envelope.nonce,
    updatedAt:envelope.updatedAt,parts:Math.ceil(envelope.ciphertext.length/PART_SIZE),digest,
    vaultId:head?.vaultId ?? crypto.randomUUID(),revision:(head?.revision ?? 0)+1,previous:head?.generationId ?? null,deviceId};
  const id=await hash(manifestText(manifest));
  const staging=doc(db,'vaults',uid,'chunkStaging',id);
  const lease=await getDocFromServer(staging);
  if(!lease.exists())await setDoc(staging,{state:'uploading',createdAt:serverTimestamp()});
  else if(lease.data().state!=='uploading')throw new Error('CLOUD_CONFLICT');
  // A unique manifest ID also namespaces the parts. Retries reuse only identical immutable parts.
  for(let i=0;i<manifest.parts;i++) {
    checkUid(uid,getUid);
    const ref=partRef(db,uid,id,i), data=envelope.ciphertext.slice(i*PART_SIZE,(i+1)*PART_SIZE);
    const existing=await getDocFromServer(ref);
    if(existing.exists()) {if(existing.data().data!==data)throw new Error('CLOUD_INTEGRITY');}
    else await setDoc(ref,{data});
  }
  const ref=generationRef(db,uid,id), existing=await getDocFromServer(ref);
  if(!existing.exists())await setDoc(ref,manifest);
  const verified=await readGeneration(db,uid,id,getUid);
  if(await hash(envelopeText(verified.envelope))!==digest)throw new Error('CLOUD_INTEGRITY');
  await runTransaction(db,async tx=>{
    checkUid(uid,getUid);
    const latest=await tx.get(headRef(db,uid));
    const old=latest.exists()?null:await tx.get(doc(db,'vaults',uid));
    const staged=await tx.get(ref);
    const lease=await tx.get(staging);
    const latestHead=latest.exists()?latest.data() as Head:null;
    const latestToken=latestHead?latestHead.token:old?.exists()?token(old.data().envelope as EncryptedEnvelope):null;
    if(latestHead?.generationId===id && latestToken===token(envelope))return;
    if(latestToken!==expected || (latestHead?.generationId ?? null)!==(head?.generationId ?? null))throw new Error('CLOUD_CONFLICT');
    if(!staged.exists() || !lease.exists() || lease.data().state!=='uploading')throw new Error('CLOUD_INCOMPLETE');
    // Preserve a pre-history legacy root before blocking legacy access to stale roots.
    const legacyEnvelope=old?.exists()?old.data().envelope as EncryptedEnvelope:null;
    const archive=legacyEnvelope?doc(db,'vaults',uid,'generations',await hash(JSON.stringify(legacyEnvelope))):null;
    const archived=archive?await tx.get(archive):null;
    checkUid(uid,getUid);
    if(archive && legacyEnvelope && !archived?.exists())tx.set(archive,{envelope:legacyEnvelope,updatedAt:serverTimestamp()});
    tx.update(staging,{state:'committed'});
    tx.set(headRef(db,uid),{generationId:id,vaultId:manifest.vaultId,revision:manifest.revision,token:token(envelope),
      updatedAt:serverTimestamp(),...(archive?{legacyArchiveId:archive.id}:{})});
  });
}

export async function downloadChunked(db:Firestore,uid:string,getUid:()=>string|null):Promise<EncryptedEnvelope|null> {
  checkUid(uid,getUid);
  const h=await getDocFromServer(headRef(db,uid));
  if(h.exists()) {
    const head=h.data() as Head;
    const result=await readGeneration(db,uid,head.generationId,getUid);
    if(result.manifest.vaultId!==head.vaultId || result.manifest.revision!==head.revision || token(result.envelope)!==head.token)throw new Error('CLOUD_INTEGRITY');
    return result.envelope;
  }
  const legacy=await getDocFromServer(doc(db,'vaults',uid));
  checkUid(uid,getUid);
  return legacy.exists()?legacy.data().envelope as EncryptedEnvelope:null;
}

/** List manifests without loading every large ciphertext into memory. */
export async function listChunkMetadataPage(db:Firestore,uid:string,getUid:()=>string|null,cursor?:string):
  Promise<{entries:{id:string;createdAt:number}[];next:string|null}> {
  checkUid(uid,getUid);
  const h=cursor?null:await getDocFromServer(headRef(db,uid));
  let id:string|null=cursor??(h?.exists()?(h.data() as Head).generationId:null);
  const entries:{id:string;createdAt:number}[]=[],seen=new Set<string>();
  while(id && entries.length<30 && seen.size<256) {
    checkUid(uid,getUid);
    if(!/^[a-f0-9]{64}$/.test(id) || seen.has(id))throw new Error('CLOUD_INTEGRITY');
    seen.add(id);
    const s=await getDocFromServer(generationRef(db,uid,id));
    if(!s.exists())throw new Error('CLOUD_INCOMPLETE');
    const m=s.data() as Manifest;
    if(await hash(manifestText(m))!==id)throw new Error('CLOUD_INTEGRITY');
    if(!m.pruned)entries.push({id,createdAt:m.updatedAt});
    id=m.previous;
  }
  checkUid(uid,getUid);
  return {entries,next:id};
}
export async function listChunkMetadata(db:Firestore,uid:string,getUid:()=>string|null) {
  return (await listChunkMetadataPage(db,uid,getUid)).entries;
}
export async function downloadChunkGeneration(db:Firestore,uid:string,id:string,getUid:()=>string|null) {
  return (await readGeneration(db,uid,id,getUid)).envelope;
}

export async function listChunked(db:Firestore,uid:string,getUid:()=>string|null):Promise<{id:string;envelope:EncryptedEnvelope;createdAt:number}[]> {
  checkUid(uid,getUid);
  const h=await getDocFromServer(headRef(db,uid));
  let id:string|null=h.exists()?(h.data() as Head).generationId:null;
  const entries:{id:string;envelope:EncryptedEnvelope;createdAt:number}[]=[];
  const seen=new Set<string>();
  while(id && entries.length<30 && seen.size<256) {
    if(seen.has(id))throw new Error('CLOUD_INTEGRITY');
    seen.add(id);
    checkUid(uid,getUid);
    const snap=await getDocFromServer(generationRef(db,uid,id));
    if(!snap.exists())throw new Error('CLOUD_INCOMPLETE');
    const manifest=snap.data() as Manifest;
    if(await hash(manifestText(manifest))!==id)throw new Error('CLOUD_INTEGRITY');
    if(!manifest.pruned) {
      const {envelope}=await readGeneration(db,uid,id,getUid);
      entries.push({id,envelope,createdAt:envelope.updatedAt});
    }
    id=manifest.previous;
  }
  return entries;
}

/** Authenticate candidates locally before requesting bounded server-side pruning.
 * The server independently checks reachability, protected manifests and ciphertext. */
export async function planChunkPrune(db:Firestore,uid:string,getUid:()=>string|null,key:CryptoKey,salt:string):
  Promise<{head:string;target:string;protectedIds:string[]}|null> {
  checkUid(uid,getUid);
  const h=await getDocFromServer(headRef(db,uid));
  if(!h.exists())return null;
  const head=(h.data() as Head).generationId;
  const chain:{id:string;m:Manifest}[]=[];
  const seen=new Set<string>();
  let id:string|null=head;
  while(id && chain.length<64) {
    checkUid(uid,getUid);
    if(!/^[a-f0-9]{64}$/.test(id) || seen.has(id))throw new Error('CLOUD_INTEGRITY');
    seen.add(id);
    const snap=await getDocFromServer(generationRef(db,uid,id));
    if(!snap.exists())throw new Error('CLOUD_INCOMPLETE');
    const m=snap.data() as Manifest;
    if(await hash(manifestText(m))!==id)throw new Error('CLOUD_INTEGRITY');
    chain.push({id,m});id=m.previous;
  }
  const eligible=chain.filter(x=>!x.m.pruned && x.m.salt===salt);
  const plan=retentionPlan(eligible.map(x=>({id:x.id,time:x.m.updatedAt,verified:true,fingerprint:x.m.nonce})),Date.now());
  const target=plan.remove.find(x=>chain.findIndex(y=>y.id===x)>=20);
  if(!target || plan.protectedIds.length!==2)return null;
  for(const candidate of [...plan.protectedIds,target]) {
    const {envelope}=await readGeneration(db,uid,candidate,getUid);
    const clear=await decryptVault(envelope,key);
    if(!Array.isArray(clear.entries) || !clear.entries.length)throw new Error('CLOUD_INTEGRITY');
  }
  checkUid(uid,getUid);
  return {head,target,protectedIds:plan.protectedIds};
}
