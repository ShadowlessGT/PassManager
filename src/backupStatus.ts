import {vaultRevision} from './cloudSafety';
import type {EncryptedEnvelope} from './crypto';

type CloudState={enabled:boolean; fullConsent?:boolean; revision:string|null; savedAt:number; count:number; error?:boolean};
const prefix='parola.backup-status-v1:';
export function readCloudState(uid:string):CloudState {
  try {
    const x=JSON.parse(localStorage.getItem(prefix+uid) || '{}');
    return {enabled:x.enabled===true && x.fullConsent===true,fullConsent:x.fullConsent===true,revision:typeof x.revision==='string'?x.revision:null,
      savedAt:typeof x.savedAt==='number'?x.savedAt:0,count:typeof x.count==='number'?x.count:0,error:x.error===true};
  } catch { return {enabled:false,revision:null,savedAt:0,count:0}; }
}
export function writeCloudState(uid:string,state:CloudState) {
  localStorage.setItem(prefix+uid,JSON.stringify(state));
}
export function verifiedCloudState(envelope:EncryptedEnvelope,count:number,enabled:boolean):CloudState {
  return {enabled,fullConsent:enabled,revision:vaultRevision(envelope),savedAt:Date.now(),count};
}
