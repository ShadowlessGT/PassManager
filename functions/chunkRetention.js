'use strict';
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const idOk=id=>typeof id==='string' && /^[a-f0-9]{64}$/.test(id);
function manifestText(m) {
  return JSON.stringify({format:m.format,iterations:m.iterations,salt:m.salt,nonce:m.nonce,updatedAt:m.updatedAt,
    parts:m.parts,digest:m.digest,vaultId:m.vaultId,revision:m.revision,previous:m.previous,deviceId:m.deviceId});
}
function validate(m,id) {
  if(!m || m.format!=='parola-chunks-v1' || m.iterations!==600000 || typeof m.salt!=='string' || m.salt.length!==24 ||
    typeof m.nonce!=='string' || m.nonce.length!==16 || !Number.isSafeInteger(m.updatedAt) || m.updatedAt<=0 ||
    !Number.isInteger(m.parts) || m.parts<1 || m.parts>256 || !idOk(m.digest) ||
    !Number.isSafeInteger(m.revision) || m.revision<1 || !(m.previous===null || idOk(m.previous)) ||
    typeof m.vaultId!=='string' || typeof m.deviceId!=='string' || hash(manifestText(m))!==id)
    throw new Error('INVALID_MANIFEST');
}
async function verifyParts(ref,m) {
  if(m.pruned)throw new Error('PRUNED');
  const digest=createHash('sha256');
  // Match envelopeText in chunkedCloud.ts without retaining the full vault in memory.
  const prefix=JSON.stringify({v:1,iterations:m.iterations,salt:m.salt,nonce:m.nonce});
  digest.update(prefix.slice(0,-1)+',"ciphertext":"');
  for(let start=0;start<m.parts;start+=32) {
    const refs=Array.from({length:Math.min(32,m.parts-start)},(_,i)=>ref.collection('parts').doc(String(start+i)));
    const parts=await ref.firestore.getAll(...refs);
    for(const part of parts) {
      const data=part.data()?.data;
      if(typeof data!=='string' || !/^[A-Za-z0-9+/=]+$/.test(data) || data.length>300000)throw new Error('INVALID_PART');
      digest.update(data);
    }
  }
  digest.update('","updatedAt":'+m.updatedAt+'}');
  if(digest.digest('hex')!==m.digest)throw new Error('INVALID_DIGEST');
}
/** Admin-only operation. One generation per transaction, retaining immutable
 * manifests as links. The client must have authenticated both protected copies
 * and the target locally with the current master key. */
async function pruneChunkGeneration(db,uid,{head,target,protectedIds}={},nowMs=Date.now()) {
  if(typeof uid!=='string' || !uid || !idOk(head) || !idOk(target) || !Array.isArray(protectedIds) ||
    protectedIds.length!==2 || !protectedIds.every(idOk) || new Set([target,...protectedIds]).size!==3 || target===head)
    throw new Error('INVALID_REQUEST');
  const root=db.doc('vaults/'+uid), h=root.collection('chunkHeads').doc('current');
  const access=db.doc('cloudFormatAccess/'+uid);
  if((await access.get()).data()?.state!=='enabled')throw new Error('ACCESS_FROZEN');
  const current=await h.get();
  if(!current.exists || current.data().generationId!==head)throw new Error('HEAD_CHANGED');
  // Bound expensive server-side reads even when an authenticated client retries.
  const lease=root.collection('maintenance').doc('chunkRetention');
  await db.runTransaction(async tx=>{
    const old=await tx.get(lease);
    if(old.exists && nowMs-old.data().attemptAt<60000)throw new Error('RATE_LIMITED');
    tx.set(lease,{attemptAt:nowMs});
  });
  const ref=id=>root.collection('chunkGenerations').doc(id);
  const chain=new Set(),history=[];let id=head,depth=0,targetDepth=-1;
  while(id && depth<64) {
    if(chain.has(id))throw new Error('INVALID_CHAIN');
    const snap=await ref(id).get();const m=snap.data();validate(m,id);
    chain.add(id);history.push({id,m});if(id===target)targetDepth=depth;
    id=m.previous;depth++;
  }
  if(targetDepth<20 || !protectedIds.every(p=>chain.has(p)))throw new Error('NOT_RETAINED');
  const ids=[target,...protectedIds], snaps=await db.getAll(...ids.map(ref));
  const manifests=snaps.map((s,i)=>{const m=s.data();validate(m,ids[i]);return m;});
  if(manifests.some(m=>m.pruned) || new Set(manifests.map(m=>m.salt)).size!==1 ||
    new Set(manifests.slice(1).map(m=>m.nonce)).size!==2)throw new Error('INVALID_PROTECTION');
  // Independently retain recent, daily, weekly and monthly representatives.
  const now=Date.now(),salt=manifests[0].salt;
  const valid=history.filter(x=>!x.m.pruned && x.m.salt===salt && x.m.updatedAt>0 && x.m.updatedAt<=now)
    .sort((a,b)=>b.m.updatedAt-a.m.updatedAt || a.id.localeCompare(b.id));
  const newest=[];
  for(const x of valid)if(!newest.some(y=>y.m.nonce===x.m.nonce)) {
    newest.push(x);if(newest.length===2)break;
  }
  if(newest.length!==2 || newest.some(x=>!protectedIds.includes(x.id)))throw new Error('INVALID_PROTECTION');
  const keep=new Set(valid.slice(0,20).map(x=>x.id)),buckets=new Set();
  for(const x of valid) {
    const t=x.m.updatedAt,age=now-t,day=Math.floor(t/86400000),date=new Date(t),periods=[];
    if(age<30*86400000)periods.push('d:'+day);
    if(age<84*86400000)periods.push('w:'+Math.floor((day+3)/7));
    if(age<366*86400000)periods.push('m:'+date.getUTCFullYear()+'-'+date.getUTCMonth());
    for(const period of periods)if(!buckets.has(period)){buckets.add(period);keep.add(x.id);}
  }
  if(!valid.some(x=>x.id===target) || keep.has(target))throw new Error('RETENTION_PROTECTED');
  for(let i=0;i<ids.length;i++)await verifyParts(ref(ids[i]),manifests[i]);
  await db.runTransaction(async tx=>{
    const [latest,grant,...docs]=await tx.getAll(h,access,...ids.map(ref));
    if(grant.data()?.state!=='enabled')throw new Error('ACCESS_FROZEN');
    if(!latest.exists || latest.data().generationId!==head)throw new Error('HEAD_CHANGED');
    docs.forEach((s,i)=>{const m=s.data();validate(m,ids[i]);if(m.pruned)throw new Error('ALREADY_PRUNED');});
    tx.update(ref(target),{pruned:true});
    for(let i=0;i<manifests[0].parts;i++)tx.delete(ref(target).collection('parts').doc(String(i)));
  });
  return {pruned:true,parts:manifests[0].parts};
}
module.exports={pruneChunkGeneration};
