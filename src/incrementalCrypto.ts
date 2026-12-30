import { fromBase64, toBase64 } from './crypto';

export type ObjectKind = 'entry' | 'category' | 'attachment' | 'settings' | 'manifest' | 'fragment';
export type ObjectContext = {
  uid: string; vaultId: string; kind: ObjectKind; objectId: string;
  revision: string; parents: string[];
};
export type SealedObject = { format: 1; context: ObjectContext; nonce: string; ciphertext: string };
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;

function contextBytes(c: ObjectContext): Uint8Array {
  if (!c || !['entry','category','attachment','settings','manifest','fragment'].includes(c.kind) ||
    ![c.uid,c.vaultId,c.objectId,c.revision].every(v=>typeof v==='string' && idPattern.test(v)) ||
    !Array.isArray(c.parents) || c.parents.length>2 || new Set(c.parents).size!==c.parents.length ||
    !c.parents.every(v=>typeof v==='string' && idPattern.test(v) && v!==c.revision)) throw new Error('SYNC_CONTEXT_INVALID');
  return enc.encode(JSON.stringify(['parola-incremental',1,c.uid,c.vaultId,c.kind,c.objectId,c.revision,c.parents]));
}

/** The existing master-derived AES key is exportable by design for device unlock.
 * Derive independent purpose keys without sending key material to the server. */
export async function deriveObjectKey(master: CryptoKey, uid: string, vaultId: string, kind: ObjectKind): Promise<CryptoKey> {
  if (!idPattern.test(uid) || !idPattern.test(vaultId)) throw new Error('SYNC_CONTEXT_INVALID');
  const raw = await crypto.subtle.exportKey('raw',master);
  try {
    const base = await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey']);
    return await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode(vaultId),
      info:enc.encode(JSON.stringify(['parola-incremental',1,uid,kind]))},base,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  } finally { new Uint8Array(raw).fill(0); }
}

export async function sealObject(value: unknown, key: CryptoKey, context: ObjectContext): Promise<SealedObject> {
  const aad=contextBytes(context), nonce=crypto.getRandomValues(new Uint8Array(12));
  const clear=enc.encode(JSON.stringify(value));
  try {
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce as BufferSource,additionalData:aad as BufferSource},key,clear);
    return {format:1,context:{...context,parents:[...context.parents]},nonce:toBase64(nonce),ciphertext:toBase64(new Uint8Array(data))};
  } finally { clear.fill(0); }
}

/** The caller supplies the expected location; never trust the envelope to select its own identity. */
export async function openObject<T>(sealed: SealedObject, key: CryptoKey, expected: ObjectContext): Promise<T> {
  const aad=contextBytes(expected);
  if (!sealed || sealed.format!==1 || !sealed.context ||
    toBase64(contextBytes(sealed.context))!==toBase64(aad)) throw new Error('SYNC_CONTEXT_MISMATCH');
  const nonce=fromBase64(sealed.nonce);
  if(nonce.length!==12)throw new Error('SYNC_NONCE_INVALID');
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce as BufferSource,additionalData:aad as BufferSource},key,
    fromBase64(sealed.ciphertext) as BufferSource);
  try { return JSON.parse(dec.decode(clear)) as T; }
  finally {new Uint8Array(clear).fill(0);}
}

/** Authenticate against the current key, then retained historical keys. */
export async function openSyncObject<T>(sealed:SealedObject,keys:CryptoKey[],expected:ObjectContext):Promise<T> {
  let failure:unknown;
  for(const key of keys)try{return await openObject<T>(sealed,key,expected);}catch(error){failure=error;}
  throw failure??Error('SYNC_KEY_REQUIRED');
}
export async function deriveReadKeys(identity:{uid:string;vaultId:string;master:CryptoKey;previousMasters?:CryptoKey[]},kind:ObjectKind):Promise<CryptoKey[]> {
  return Promise.all([identity.master,...(identity.previousMasters??[])].map(master=>deriveObjectKey(master,identity.uid,identity.vaultId,kind)));
}
