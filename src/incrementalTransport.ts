import { doc, getDocFromServer, setDoc, runTransaction,serverTimestamp,type Firestore } from 'firebase/firestore';
import type {Functions} from 'firebase/functions';
import type { SealedObject } from './incrementalCrypto';
import type { ObjectRef } from './incrementalVault';
import { sameValue } from './incrementalMerge';
import type {SyncKeyEnvelope} from './incrementalKeyring';
import type {DeviceSigner} from './incrementalDevice';

export type IncrementalHead={vaultId:string;keyId:string;root:ObjectRef;sequence:number;deviceId:string;
  updatedAt?:{toMillis():number}};
export type SyncProgress={phase:'upload'|'verify'|'activate'|'confirmed';done:number;total:number;
  entries:number;attachments:number;ciphertextChars:number};
export interface IncrementalTransport {
  report?:(progress:SyncProgress)=>void;
  head():Promise<IncrementalHead|null>;
  fetch(ref:ObjectRef):Promise<SealedObject>;
  fetchRevision(revision:string):Promise<SealedObject>;
  stage(object:SealedObject):Promise<void>;
  /** Returns the server-read object only after exact comparison with the staged value. */
  stageVerified?(object:SealedObject):Promise<SealedObject>;
  activate(root:ObjectRef,expected:string|null,baseline:string|null):Promise<number>;
  rotate?(root:ObjectRef,expected:string,nextKeyId:string):Promise<number>;
}

/** No transport is constructed automatically. The owner must remain unchanged throughout. */
export function incrementalTransport(db:Firestore,_functions:Functions,uid:string,vaultId:string,deviceId:string,keyId:string,
  currentUid:()=>string|null,_legacySigner?:DeviceSigner):IncrementalTransport {
  const guard=()=>{if(currentUid()!==uid)throw new Error('ACCOUNT_CHANGED');};
  const ref=(collection:string,id:string)=>doc(db,'vaults',uid,collection,id);
  const commit=async(root:ObjectRef,expected:string|null,baseline:string|null,nextKeyId:string):Promise<number>=>{
    guard();
    const sequence=await runTransaction(db,async tx=>{
      guard();
      const target=ref('incrementalHeads','current'),snap=await tx.get(target),old=snap.exists()?snap.data():null;
      if(old?.root?.revision===root.revision && old.keyId===nextKeyId)return old.sequence as number;
      if((old?.root?.revision??null)!==expected || (old && (old.vaultId!==vaultId || old.keyId!==keyId)))throw Error('SYNC_REMOTE_CHANGED');
      const next={vaultId,keyId:nextKeyId,root,sequence:(old?.sequence??0)+1,deviceId,protocol:2,
        baseline:old?(old.baseline??null):baseline};
      if(!old) {
        const chunk=await tx.get(ref('chunkHeads','current'));
        if(chunk.exists())tx.set(ref('incrementalLegacyArchives','root'),{chunkHead:chunk.data().generationId});
        else {
          const legacy=await tx.get(doc(db,'vaults',uid));
          if(legacy.exists())tx.set(ref('incrementalLegacyArchives','root'),{envelope:legacy.data().envelope});
        }
      }
      tx.set(ref('incrementalCommits',root.revision),{...next,createdAt:serverTimestamp()});
      tx.set(target,{...next,updatedAt:serverTimestamp()});
      return next.sequence as number;
    });
    guard();
    const confirmed=await getDocFromServer(ref('incrementalHeads','current'));guard();
    if(!confirmed.exists() || confirmed.data().root?.revision!==root.revision || confirmed.data().sequence!==sequence)
      throw Error('SYNC_CONFIRMATION_FAILED');
    return sequence;
  };
  const stageVerified=async(o:SealedObject):Promise<SealedObject>=>{
    guard();if(o.context.uid!==uid || o.context.vaultId!==vaultId)throw new Error('SYNC_CONTEXT_MISMATCH');
    const target=ref('incrementalObjects',o.context.revision),existing=await getDocFromServer(target);guard();
    if(existing.exists()){
      if(!sameValue(existing.data(),o))throw new Error('SYNC_OBJECT_COLLISION');
      return existing.data() as SealedObject;
    }
    await setDoc(target,o);guard();
    const checked=await getDocFromServer(target);guard();
    if(!checked.exists() || !sameValue(checked.data(),o))throw new Error('SYNC_CONFIRMATION_FAILED');
    return checked.data() as SealedObject;
  };
  return {
    stageVerified,
    async head(){guard();const s=await getDocFromServer(ref('incrementalHeads','current'));guard();
      if(!s.exists())return null;
      const h=s.data() as IncrementalHead;
      if(h.vaultId!==vaultId || h.keyId!==keyId || h.root?.kind!=='manifest' || h.root.objectId!=='root' || !Number.isSafeInteger(h.sequence) || h.sequence<1)throw new Error('SYNC_HEAD_INVALID');
      return h;},
    async fetch(r){guard();const s=await getDocFromServer(ref('incrementalObjects',r.revision));guard();
      if(!s.exists())throw new Error('SYNC_OBJECT_MISSING');
      const o=s.data() as SealedObject,c=o.context;
      if(c.uid!==uid || c.vaultId!==vaultId || !sameValue({kind:c.kind,objectId:c.objectId,revision:c.revision,parents:c.parents},r))throw new Error('SYNC_CONTEXT_MISMATCH');
      return o;},
    async fetchRevision(revision){guard();if(!/^[a-zA-Z0-9_-]{1,128}$/.test(revision))throw new Error('SYNC_REFERENCE_INVALID');
      const s=await getDocFromServer(ref('incrementalObjects',revision));guard();
      if(!s.exists() || s.data().context?.uid!==uid || s.data().context?.vaultId!==vaultId || s.data().context?.revision!==revision)throw new Error('SYNC_OBJECT_MISSING');
      return s.data() as SealedObject;},
    async stage(o){await stageVerified(o);},
    activate:(root,expected,baseline)=>commit(root,expected,baseline,keyId),
    rotate:(root,expected,nextKeyId)=>commit(root,expected,null,nextKeyId)
  };
}

export async function stageSyncKey(db:Firestore,envelope:SyncKeyEnvelope,currentUid:()=>string|null):Promise<void> {
  if(currentUid()!==envelope.uid)throw new Error('ACCOUNT_CHANGED');
  const target=doc(db,'vaults',envelope.uid,'incrementalKeys',envelope.keyId),old=await getDocFromServer(target);
  if(old.exists()){if(!sameValue(old.data(),envelope))throw new Error('SYNC_KEY_COLLISION');}
  else await setDoc(target,envelope);
  const confirmed=await getDocFromServer(target);
  if(currentUid()!==envelope.uid || !confirmed.exists() || !sameValue(confirmed.data(),envelope))throw new Error('SYNC_KEY_CONFIRMATION');
}
