import {fromBase64,toBase64} from './crypto';

export type SyncKeyEnvelope={format:1;uid:string;vaultId:string;keyId:string;wrappingSalt:string;nonce:string;ciphertext:string};
const enc=new TextEncoder();
function aad(uid:string,vaultId:string,keyId:string,salt:string):Uint8Array {
  if(![uid,vaultId,keyId].every(x=>/^[a-zA-Z0-9_-]{1,128}$/.test(x)) || fromBase64(salt).length!==16)throw new Error('SYNC_KEY_CONTEXT');
  return enc.encode(JSON.stringify(['parola-sync-key',1,uid,vaultId,keyId,salt]));
}
/** Random vault data key, separate from the master-password-derived wrapping key. */
export function createSyncKey():Promise<CryptoKey> {
  return crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
}
export async function wrapSyncKey(dataKey:CryptoKey,wrappingKey:CryptoKey,uid:string,vaultId:string,keyId:string,wrappingSalt:string):Promise<SyncKeyEnvelope> {
  const additionalData=aad(uid,vaultId,keyId,wrappingSalt),nonce=crypto.getRandomValues(new Uint8Array(12));
  const raw=await crypto.subtle.exportKey('raw',dataKey);
  try {
    if(raw.byteLength!==32)throw new Error('SYNC_KEY_INVALID');
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce as BufferSource,additionalData:additionalData as BufferSource},wrappingKey,raw);
    return {format:1,uid,vaultId,keyId,wrappingSalt,nonce:toBase64(nonce),ciphertext:toBase64(new Uint8Array(cipher))};
  } finally {new Uint8Array(raw).fill(0);}
}
export async function unwrapSyncKey(envelope:SyncKeyEnvelope,wrappingKey:CryptoKey,uid:string,vaultId:string,keyId:string):Promise<CryptoKey> {
  if(envelope.format!==1 || envelope.uid!==uid || envelope.vaultId!==vaultId || envelope.keyId!==keyId)throw new Error('SYNC_KEY_CONTEXT');
  const additionalData=aad(uid,vaultId,keyId,envelope.wrappingSalt),nonce=fromBase64(envelope.nonce);
  if(nonce.length!==12)throw new Error('SYNC_KEY_INVALID');
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce as BufferSource,additionalData:additionalData as BufferSource},wrappingKey,
    fromBase64(envelope.ciphertext) as BufferSource);
  try {
    if(raw.byteLength!==32)throw new Error('SYNC_KEY_INVALID');
    return await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},true,['encrypt','decrypt']);
  } finally {new Uint8Array(raw).fill(0);}
}
