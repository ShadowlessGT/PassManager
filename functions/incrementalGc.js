'use strict';
const {FieldPath}=require('firebase-admin/firestore');
const id=v=>typeof v==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const DAY=86400000,LEASE=30*60*1000;
const {randomUUID}=require('node:crypto');

// The client authenticates/decrypts the complete committed graph while this lease
// prevents new objects and head changes. Only old, unmarked objects are candidates.
async function beginGc(store,uid,now=Date.now()) {
  if(!id(uid))throw Error('INVALID');
  const grant=store.doc('incrementalAccess/'+uid),lock=store.doc('incrementalGcLocks/'+uid);
  const head=store.doc('vaults/'+uid+'/incrementalHeads/current');
  return store.runTransaction(async tx=>{
    const [g,l,h]=await Promise.all([grant,lock,head].map(r=>tx.get(r)));
    if(!g.exists || g.data().state!=='enabled' || !h.exists || (l.exists && l.data().expiresAtMs>now))throw Error('LOCKED');
    const committed=await tx.get(store.doc('vaults/'+uid+'/incrementalCommits/'+h.data().root.revision));
    if(!committed.exists)throw Error('HISTORY_MISSING');
    const epoch=(g.data().gcEpoch??0)+1,token=randomUUID(),expiresAtMs=now+LEASE;
    tx.update(grant,{gcEpoch:epoch});tx.set(lock,{token,epoch,expiresAtMs,committedAtMs:committed.createTime.toMillis(),root:h.data().root.revision,sequence:h.data().sequence});
    return {token,epoch,expiresAtMs,root:h.data().root.revision,sequence:h.data().sequence};
  });
}
async function checkedLock(tx,store,uid,token,now) {
  if(!id(uid) || !id(token))throw Error('INVALID');
  const base=store.doc('vaults/'+uid),lock=store.doc('incrementalGcLocks/'+uid);
  const [l,h,g]=await Promise.all([lock,base.collection('incrementalHeads').doc('current'),store.doc('incrementalAccess/'+uid)].map(r=>tx.get(r)));
  if(!l.exists || l.data().token!==token || l.data().expiresAtMs<=now || !h.exists || !g.exists || g.data().state!=='enabled' ||
    g.data().gcEpoch!==l.data().epoch || h.data().root.revision!==l.data().root || h.data().sequence!==l.data().sequence)throw Error('LOCK_LOST');
  return {base,lock,committedAtMs:l.data().committedAtMs};
}
async function scanGc(store,uid,token,after=null,now=Date.now()) {
  if(after!==null && !id(after))throw Error('INVALID');
  const {base,committedAtMs}=await store.runTransaction(tx=>checkedLock(tx,store,uid,token,now));
  let q=base.collection('incrementalObjects').orderBy(FieldPath.documentId()).limit(200);
  if(after)q=q.startAfter(after);
  const page=await q.get();
  return {ids:page.docs.filter(d=>d.createTime.toMillis()>committedAtMs && d.createTime.toMillis()<now-30*DAY).map(d=>d.id),next:page.size===200?page.docs[199].id:null};
}
async function deleteGc(store,uid,token,ids,now=Date.now()) {
  if(!Array.isArray(ids) || !ids.length || ids.length>25 || !ids.every(id) || new Set(ids).size!==ids.length)throw Error('INVALID');
  return store.runTransaction(async tx=>{
    const {base,committedAtMs}=await checkedLock(tx,store,uid,token,now);
    const refs=ids.map(x=>base.collection('incrementalObjects').doc(x));
    const [objects,commits]=await Promise.all([Promise.all(refs.map(r=>tx.get(r))),
      Promise.all(ids.map(x=>tx.get(base.collection('incrementalCommits').doc(x))))]);
    // Server timestamps prove these objects were created *after* the last commit.
    // Everything older may be referenced by an encrypted historical manifest.
    if(objects.some((d,i)=>!d.exists || commits[i].exists || d.createTime.toMillis()<=committedAtMs || d.createTime.toMillis()>=now-30*DAY))throw Error('PROTECTED');
    refs.forEach(r=>tx.delete(r));return {deleted:refs.length};
  });
}
async function endGc(store,uid,token) {
  if(!id(uid) || !id(token))throw Error('INVALID');
  const lock=store.doc('incrementalGcLocks/'+uid);
  await store.runTransaction(async tx=>{const l=await tx.get(lock);if(l.exists && l.data().token===token)tx.delete(lock);});
  return {released:true};
}
module.exports={beginGc,scanGc,deleteGc,endGc};
