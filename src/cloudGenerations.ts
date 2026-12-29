import {doc,collection,runTransaction,serverTimestamp,getDocsFromServer,query,orderBy,documentId,startAfter,limit,type Firestore} from 'firebase/firestore';
import {decryptVault,type EncryptedEnvelope} from './crypto';
import {retentionPlan,type RetentionItem} from './vaultRetention';

async function generationId(envelope:EncryptedEnvelope):Promise<string> {
  const bytes=new TextEncoder().encode(JSON.stringify(envelope));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

/** Prune only authenticated legacy generations. The active root and two distinct
 * verified generations are rechecked in the same transaction as deletion. */
export async function pruneEncryptedGenerations(db:Firestore,uid:string,getUid:()=>string|null,key:CryptoKey,salt:string):Promise<number> {
  const assertOwner=()=>{if(getUid()!==uid)throw new Error('ACCOUNT_CHANGED');};
  assertOwner();
  const refs=collection(db,'vaults',uid,'generations');
  const docs: {id:string; envelope:EncryptedEnvelope}[]=[];
  let bytes=0;
  let cursor:import('firebase/firestore').QueryDocumentSnapshot|undefined;
  do {
    assertOwner();
    const page=await getDocsFromServer(query(refs,orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(25)));
    for(const d of page.docs) {
      const envelope=d.data().envelope as EncryptedEnvelope;
      bytes+=envelope?.ciphertext?.length??0;
      if(bytes>32*1024*1024)return 0;
      docs.push({id:d.id,envelope});
    }
    cursor=page.docs.length===25?page.docs[page.docs.length-1]:undefined;
    if(docs.length>=500)return 0; // Larger histories need reviewed server-side maintenance.
  } while(cursor);
  if(docs.length<=20)return 0;
  const items:RetentionItem[]=[];
  for(const d of docs) {
    try {
      if(d.envelope.salt!==salt)throw new Error();
      const clear=await decryptVault(d.envelope,key);
      items.push({id:d.id,time:d.envelope.updatedAt,fingerprint:d.envelope.nonce,verified:Array.isArray(clear.entries)&&clear.entries.length>0});
    } catch {items.push({id:d.id,time:0,verified:false});}
  }
  const plan=retentionPlan(items,Date.now());
  if(plan.protectedIds.length!==2 || !plan.remove.length)return 0;
  const remove=plan.remove.slice(0,50);
  await runTransaction(db,async tx=>{
    assertOwner();
    const root=await tx.get(doc(db,'vaults',uid));
    if(!root.exists())throw new Error('CLOUD_CONFLICT');
    const current=root.data().envelope as EncryptedEnvelope;
    const check=[...plan.protectedIds,...remove];
    const snapshots=[];
    for(const id of check)snapshots.push(await tx.get(doc(refs,id)));
    for(let i=0;i<check.length;i++) {
      const expected=docs.find(d=>d.id===check[i])?.envelope;
      const actual=snapshots[i].data()?.envelope as EncryptedEnvelope|undefined;
      if(!expected || !actual || actual.nonce!==expected.nonce || actual.ciphertext!==expected.ciphertext || actual.salt!==salt)
        throw new Error('CLOUD_CONFLICT');
    }
    if(remove.some(id=>docs.find(d=>d.id===id)?.envelope.nonce===current.nonce))throw new Error('CLOUD_CONFLICT');
    assertOwner();
    for(const id of remove)tx.delete(doc(refs,id));
  });
  return remove.length;
}

export async function uploadEncryptedGeneration(db:Firestore,uid:string,getUid:()=>string|null,
  envelope:EncryptedEnvelope,expectedRevision:string|null,deviceId='legacy-device',preserveLegacyFormat=false):Promise<void> {
  if (envelope.ciphertext.length >= 900000) throw new Error('CLOUD_TOO_LARGE');
  const ref = doc(db, 'vaults', uid);
  const nextRef=doc(collection(ref,'generations'),await generationId(envelope));
  const newVaultId=crypto.randomUUID();
  await runTransaction(db, async transaction => {
    if(getUid()!==uid)throw new Error('ACCOUNT_CHANGED');
    const saved=await transaction.get(ref);
    const current=saved.exists()?saved.data().envelope as EncryptedEnvelope:null;
    const revision=current?current.nonce+':'+current.updatedAt:null;
    if(revision===envelope.nonce+':'+envelope.updatedAt)return;
    if(revision!==expectedRevision)throw new Error('CLOUD_CONFLICT');
    const priorRef=current?doc(collection(ref,'generations'),await generationId(current)):null;
    const nextGeneration=await transaction.get(nextRef);
    const priorGeneration=priorRef?await transaction.get(priorRef):null;
    if(getUid()!==uid)throw new Error('ACCOUNT_CHANGED');
    if(priorRef && current && !priorGeneration?.exists())
      transaction.set(priorRef,{envelope:current,updatedAt:serverTimestamp()});
    if(!nextGeneration.exists())transaction.set(nextRef,{envelope,updatedAt:serverTimestamp()});
    if(preserveLegacyFormat && !saved.data()?.vaultId) {
      transaction.set(ref,{envelope,updatedAt:serverTimestamp()});
    } else {
      transaction.set(ref,{envelope,updatedAt:serverTimestamp(),vaultId:saved.data()?.vaultId??newVaultId,
        revision:(saved.data()?.revision??0)+1,previousRevision:revision,deviceId});
    }
  });
}
