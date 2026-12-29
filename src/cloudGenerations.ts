import {doc,collection,runTransaction,serverTimestamp,type Firestore} from 'firebase/firestore';
import type {EncryptedEnvelope} from './crypto';

async function generationId(envelope:EncryptedEnvelope):Promise<string> {
  const bytes=new TextEncoder().encode(JSON.stringify(envelope));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

export async function uploadEncryptedGeneration(db:Firestore,uid:string,getUid:()=>string|null,
  envelope:EncryptedEnvelope,expectedRevision:string|null):Promise<void> {
  if (envelope.ciphertext.length >= 900000) throw new Error('CLOUD_TOO_LARGE');
  const ref = doc(db, 'vaults', uid);
  const nextRef=doc(collection(ref,'generations'),await generationId(envelope));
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
    transaction.set(ref,{envelope,updatedAt:serverTimestamp()});
  });
}
