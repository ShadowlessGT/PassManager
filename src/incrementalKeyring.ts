import {fromBase64,toBase64} from './crypto';

export type SyncKeyEnvelope={format:1|2;uid:string;vaultId:string;keyId:string;wrappingSalt:string;nonce:string;ciphertext:string;
  previous?:{keyId:string;nonce:string;ciphertext:string}};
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
  if(![1,2].includes(envelope.format) || envelope.uid!==uid || envelope.vaultId!==vaultId || envelope.keyId!==keyId)throw new Error('SYNC_KEY_CONTEXT');
  const additionalData=aad(uid,vaultId,keyId,envelope.wrappingSalt),nonce=fromBase64(envelope.nonce);
  if(nonce.length!==12)throw new Error('SYNC_KEY_INVALID');
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce as BufferSource,additionalData:additionalData as BufferSource},wrappingKey,
    fromBase64(envelope.ciphertext) as BufferSource);
  try {
    if(raw.byteLength!==32)throw new Error('SYNC_KEY_INVALID');
    return await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},true,['encrypt','decrypt']);
  } finally {new Uint8Array(raw).fill(0);}
}

function chainAad(uid:string,vaultId:string,keyId:string,previousId:string):Uint8Array {
  if(![uid,vaultId,keyId,previousId].every(x=>/^[a-zA-Z0-9_-]{1,128}$/.test(x)) || keyId===previousId)throw Error('SYNC_KEY_CONTEXT');
  return enc.encode(JSON.stringify(['parola-sync-previous',1,uid,vaultId,keyId,previousId]));
}
/** Rotate the data key as well as the password wrapper. The new key can read
 * history, while the old key cannot decrypt future revisions. */
export async function wrapRotatedSyncKey(next:CryptoKey,wrapping:CryptoKey,previous:CryptoKey,uid:string,vaultId:string,
  keyId:string,previousId:string,salt:string):Promise<SyncKeyEnvelope> {
  const additionalData=chainAad(uid,vaultId,keyId,previousId),nonce=crypto.getRandomValues(new Uint8Array(12));
  const raw=await crypto.subtle.exportKey('raw',previous);
  try {
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce as BufferSource,additionalData:additionalData as BufferSource},next,raw);
    const base=await wrapSyncKey(next,wrapping,uid,vaultId,keyId,salt);
    return {...base,format:2,previous:{keyId:previousId,nonce:toBase64(nonce),ciphertext:toBase64(new Uint8Array(encrypted))}};
  } finally {new Uint8Array(raw).fill(0);}
}
/** Load the authenticated backward key chain without requiring old passwords. */
export async function unwrapSyncKeyChain(envelope:SyncKeyEnvelope,wrapping:CryptoKey,uid:string,vaultId:string,keyId:string,
  fetch:(id:string)=>Promise<SyncKeyEnvelope>):Promise<{master:CryptoKey;previousMasters:CryptoKey[]}> {
  const master=await unwrapSyncKey(envelope,wrapping,uid,vaultId,keyId),previousMasters:CryptoKey[]=[];
  const seen=new Set([keyId]);let current=master,item=envelope;
  while(item.format===2) {
    const p=item.previous;if(!p || seen.has(p.keyId) || seen.size>=32)throw Error('SYNC_KEY_CHAIN');
    const iv=fromBase64(p.nonce);if(iv.length!==12)throw Error('SYNC_KEY_CHAIN');
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:iv as BufferSource,
      additionalData:chainAad(uid,vaultId,item.keyId,p.keyId) as BufferSource},current,fromBase64(p.ciphertext) as BufferSource);
    try {if(raw.byteLength!==32)throw Error('SYNC_KEY_CHAIN');
      current=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},true,['encrypt','decrypt']);
    } finally {new Uint8Array(raw).fill(0);}
    previousMasters.push(current);seen.add(p.keyId);item=await fetch(p.keyId);
    if(item.uid!==uid || item.vaultId!==vaultId || item.keyId!==p.keyId || ![1,2].includes(item.format))throw Error('SYNC_KEY_CHAIN');
  }
  return {master,previousMasters};
}
