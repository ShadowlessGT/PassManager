'use strict';
const {verifyDevice}=require('./incrementalDevice');
const id=v=>typeof v==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const kinds=['entry','category','attachment','settings','manifest','fragment'];
function validRef(r) {
  return !!r && Object.keys(r).every(k=>['kind','objectId','revision','parents'].includes(k)) && kinds.includes(r.kind)
    && id(r.objectId) && id(r.revision) && Array.isArray(r.parents) && r.parents.length<=2
    && r.parents.every(p=>id(p) && p!==r.revision) && new Set(r.parents).size===r.parents.length;
}
function validateCommit(data) {
  if(!data || !id(data.uid) || !id(data.vaultId) || !id(data.deviceId) || !id(data.keyId) || !validRef(data.root)
    || data.root.kind!=='manifest' || data.root.objectId!=='root'
    || !(data.expected===null || id(data.expected)) || !(data.baseline===null || typeof data.baseline==='string' && data.baseline.length<=128)
    || !(data.gcEpoch===undefined || Number.isSafeInteger(data.gcEpoch) && data.gcEpoch>=0))throw Error('INVALID');
}
/** Admin transaction is the only activation path. Ciphertext semantics remain a client responsibility. */
async function activateIncremental(store,uid,data,stamp) {
  validateCommit(data);
  if(uid!==data.uid)throw Error('OWNER');
  const access=store.doc('incrementalAccess/'+uid),base=store.doc('vaults/'+uid);
  const head=base.collection('incrementalHeads').doc('current');
  const root=base.collection('incrementalObjects').doc(data.root.revision);
  const commit=base.collection('incrementalCommits').doc(data.root.revision);
  return store.runTransaction(async tx=>{
    const key=base.collection('incrementalKeys').doc(data.keyId);
    const [grant,h,r,c,chunk,legacy,k,lock,device]=await Promise.all([access,head,root,commit,base.collection('chunkHeads').doc('current'),base,key,store.doc('incrementalGcLocks/'+uid),base.collection('incrementalDevices').doc(data.deviceId)].map(x=>tx.get(x)));
    if(!grant.exists || grant.data().state!=='enabled')throw Error('FROZEN');
    verifyDevice('activate',uid,data,device);
    if((grant.data().gcEpoch??0)!==(data.gcEpoch??0) || (lock.exists && lock.data().expiresAtMs>Date.now()))throw Error('GC_EPOCH_CHANGED');
    const current=h.exists?h.data():null;
    if(current?.root.revision===data.root.revision && c.exists)return {sequence:current.sequence};
    if((current?.root.revision??null)!==data.expected || (current && (current.vaultId!==data.vaultId || current.keyId!==data.keyId)))throw Error('CONFLICT');
    if(!k.exists || k.data().uid!==uid || k.data().vaultId!==data.vaultId || k.data().keyId!==data.keyId)throw Error('KEY_REQUIRED');
    const baseline=chunk.exists?chunk.data().token:legacy.exists?legacy.data().envelope.nonce+':'+legacy.data().envelope.updatedAt:null;
    if(!current && baseline!==data.baseline)throw Error('BASELINE_CHANGED');
    if(!r.exists || c.exists)throw Error('INCOMPLETE');
    const ctx=r.data().context;
    if(ctx.uid!==uid || ctx.vaultId!==data.vaultId || !validRef({kind:ctx.kind,objectId:ctx.objectId,revision:ctx.revision,parents:ctx.parents})
      || JSON.stringify([ctx.kind,ctx.objectId,ctx.revision,ctx.parents])!==JSON.stringify([data.root.kind,data.root.objectId,data.root.revision,data.root.parents])
      || (current ? !ctx.parents.includes(current.root.revision) : ctx.parents.length!==0))throw Error('INVALID_ROOT');
    const next={vaultId:data.vaultId,keyId:data.keyId,root:data.root,sequence:(current?.sequence??0)+1,deviceId:data.deviceId};
    tx.create(commit,{...next,createdAt:stamp()});
    tx.set(head,{...next,updatedAt:stamp()});
    return {sequence:next.sequence};
  });
}
async function rotateWrappingKey(store,uid,data,stamp) {
  const requireDataRotation=true;
  if(!data || ![uid,data.vaultId,data.expectedKeyId,data.keyId,data.expectedRoot,data.deviceId].every(id) || data.keyId===data.expectedKeyId)throw Error('INVALID');
  if(requireDataRotation && (!validRef(data.root) || data.root.kind!=='manifest' || data.root.objectId!=='root' ||
    !Number.isSafeInteger(data.gcEpoch) || data.gcEpoch<0))throw Error('INVALID');
  const base=store.doc('vaults/'+uid),head=base.collection('incrementalHeads').doc('current');
  return store.runTransaction(async tx=>{
    const refs=[store.doc('incrementalAccess/'+uid),head,base.collection('incrementalKeys').doc(data.keyId),store.doc('incrementalGcLocks/'+uid)];
    if(requireDataRotation)refs.push(base.collection('incrementalObjects').doc(data.root.revision),base.collection('incrementalCommits').doc(data.root.revision));
    refs.push(base.collection('incrementalDevices').doc(data.deviceId));
    const [grant,h,k,lock,root,commit,device]=await Promise.all(refs.map(x=>tx.get(x)));
    if(lock.exists && lock.data().expiresAtMs>Date.now())throw Error('GC_LOCKED');
    if(!grant.exists || grant.data().state!=='enabled' || !h.exists || !k.exists)throw Error('FROZEN');
    verifyDevice('rotate',uid,data,device);
    const old=h.data(),key=k.data();
    if(old.vaultId!==data.vaultId || old.keyId!==data.expectedKeyId || old.root.revision!==data.expectedRoot ||
      key.uid!==uid || key.vaultId!==data.vaultId || key.keyId!==data.keyId)throw Error('CONFLICT');
    if(requireDataRotation && (key.format!==2 || key.previous?.keyId!==data.expectedKeyId))throw Error('KEY_CHAIN_REQUIRED');
    if(requireDataRotation) {
      const c=root?.data()?.context;
      if((grant.data().gcEpoch??0)!==data.gcEpoch || !root?.exists || commit?.exists || !c || c.uid!==uid || c.vaultId!==data.vaultId ||
        JSON.stringify([c.kind,c.objectId,c.revision,c.parents])!==JSON.stringify([data.root.kind,data.root.objectId,data.root.revision,data.root.parents]) ||
        !c.parents.includes(old.root.revision))throw Error('INVALID_ROOT');
      const next={vaultId:data.vaultId,keyId:data.keyId,root:data.root,sequence:old.sequence+1,deviceId:data.deviceId};
      tx.create(base.collection('incrementalCommits').doc(data.root.revision),{...next,createdAt:stamp()});
      tx.set(head,{...next,updatedAt:stamp()});return {keyId:data.keyId,sequence:next.sequence};
    }
    tx.update(head,{keyId:data.keyId,updatedAt:stamp()});return {keyId:data.keyId};
  });
}
module.exports={validRef,validateCommit,activateIncremental,rotateWrappingKey};
