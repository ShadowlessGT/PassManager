import { doc, getDocFromServer, setDoc, type Firestore } from 'firebase/firestore';
import { httpsCallable, type Functions } from 'firebase/functions';
import type { SealedObject } from './incrementalCrypto';
import type { ObjectRef } from './incrementalVault';
import { sameValue } from './incrementalMerge';
import type {SyncKeyEnvelope} from './incrementalKeyring';
import {incrementalDeviceSigner,type DeviceSigner} from './incrementalDevice';

export type IncrementalHead={vaultId:string;keyId:string;root:ObjectRef;sequence:number;deviceId:string};
export type SyncProgress={phase:'upload'|'verify'|'activate'|'confirmed';done:number;total:number;
  entries:number;attachments:number;ciphertextChars:number};
export interface IncrementalTransport {
  report?:(progress:SyncProgress)=>void;
  head():Promise<IncrementalHead|null>;
  fetch(ref:ObjectRef):Promise<SealedObject>;
  fetchRevision(revision:string):Promise<SealedObject>;
  stage(object:SealedObject):Promise<void>;
  activate(root:ObjectRef,expected:string|null,baseline:string|null):Promise<number>;
}

/** No transport is constructed automatically. The owner must remain unchanged throughout. */
export function incrementalTransport(db:Firestore,functions:Functions,uid:string,vaultId:string,deviceId:string,keyId:string,
  currentUid:()=>string|null,signDevice:DeviceSigner=incrementalDeviceSigner(uid,deviceId)):IncrementalTransport {
  const guard=()=>{if(currentUid()!==uid)throw new Error('ACCOUNT_CHANGED');};
  const ref=(collection:string,id:string)=>doc(db,'vaults',uid,collection,id);
  let epoch:number|undefined;
  const captureEpoch=async()=>{
    if(epoch===undefined){const grant=await getDocFromServer(doc(db,'incrementalAccess',uid));guard();
      if(!grant.exists() || grant.data().state!=='enabled')throw new Error('SYNC_ACCESS_REQUIRED');
      epoch=grant.data().gcEpoch??0;if(typeof epoch!=='number' || !Number.isSafeInteger(epoch) || epoch<0){epoch=undefined;throw new Error('SYNC_EPOCH_INVALID');}}
    return epoch!;
  };
  return {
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
    async stage(o){guard();await captureEpoch();if(o.context.uid!==uid || o.context.vaultId!==vaultId)throw new Error('SYNC_CONTEXT_MISMATCH');
      const target=ref('incrementalObjects',o.context.revision),existing=await getDocFromServer(target);guard();
      if(existing.exists()){if(!sameValue(existing.data(),o))throw new Error('SYNC_OBJECT_COLLISION');}
      else {await setDoc(target,o);guard();}
      const checked=await getDocFromServer(target);guard();
      if(!checked.exists() || !sameValue(checked.data(),o))throw new Error('SYNC_CONFIRMATION_FAILED');},
    async activate(root,expected,baseline){guard();const gcEpoch=await captureEpoch();
      const call=httpsCallable<unknown,{sequence:number}>(functions,'activateIncrementalSync');
      const request={vaultId,deviceId,keyId,root,expected,baseline,gcEpoch};
      const deviceSignature=await signDevice('activate',request);guard();
      let result;try{result=await call({uid,...request,deviceSignature});}finally{epoch=undefined;}guard();
      if(!Number.isSafeInteger(result.data.sequence) || result.data.sequence<1)throw new Error('SYNC_CONFIRMATION_FAILED');
      const h=await this.head();
      if(!h || h.root.revision!==root.revision || h.sequence!==result.data.sequence)throw new Error('SYNC_CONFIRMATION_FAILED');
      return h.sequence;}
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
