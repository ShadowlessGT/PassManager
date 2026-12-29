import {vaultRevision} from './cloudSafety';
import type {EncryptedEnvelope} from './crypto';

type CloudState={enabled:boolean; fullConsent?:boolean; revision:string|null; savedAt:number; count:number; error?:boolean};
const prefix='parola.backup-status-v1:';
export function readCloudState(uid:string):CloudState {
  try {
    const x=JSON.parse(localStorage.getItem(prefix+uid) || '{}');
    return {enabled:x.enabled===true && x.fullConsent===true && x.consentVersion===2,fullConsent:x.fullConsent===true && x.consentVersion===2,revision:typeof x.revision==='string'?x.revision:null,
      savedAt:typeof x.savedAt==='number'?x.savedAt:0,count:typeof x.count==='number'?x.count:0,error:x.error===true};
  } catch { return {enabled:false,revision:null,savedAt:0,count:0}; }
}
export function writeCloudState(uid:string,state:CloudState) {
  // Ordinary state updates cannot grant consent to a legacy installation.
  const previous=readCloudState(uid);
  localStorage.setItem(prefix+uid,JSON.stringify({...state,consentVersion:previous.enabled ? 2 : 0}));
}
export function setCloudConsent(uid:string,enabled:boolean) {
  const state=readCloudState(uid);
  localStorage.setItem(prefix+uid,JSON.stringify({...state,enabled,fullConsent:enabled,consentVersion:enabled?2:0}));
}
export function verifiedCloudState(envelope:EncryptedEnvelope,count:number,enabled:boolean):CloudState {
  return {enabled,fullConsent:enabled,revision:vaultRevision(envelope),savedAt:Date.now(),count};
}
