import {incrementalLabEnabled} from './cloud';
export function incrementalLabOwns(uid:string|null):boolean {
  return !!(incrementalLabEnabled && uid && localStorage.getItem('parola.p017.lab:'+uid));
}
export function labMarker(uid:string):{vaultId:string;keyId:string}|null {
  if(!incrementalLabEnabled)throw new Error('SYNC_LAB_DISABLED');
  const raw=localStorage.getItem('parola.p017.lab:'+uid);if(!raw)return null;
  const v=JSON.parse(raw) as {vaultId:string;keyId:string};
  if(![v.vaultId,v.keyId].every(x=>typeof x==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw new Error('SYNC_MARKER_INVALID');
  return v;
}
export function saveLabMarker(uid:string,value:{vaultId:string;keyId:string}):void {
  if(!incrementalLabEnabled)throw new Error('SYNC_LAB_DISABLED');
  localStorage.setItem('parola.p017.lab:'+uid,JSON.stringify(value));
}
// An interrupted first upload must retain its key context without claiming
// that the cloud has confirmed the vault.
export function pendingLabMarker(uid:string):{vaultId:string;keyId:string}|null {
  const raw=localStorage.getItem('parola.p017.pending:'+uid);if(!raw)return null;
  const v=JSON.parse(raw) as {vaultId:string;keyId:string};
  if(![v.vaultId,v.keyId].every(x=>typeof x==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x)))throw Error('SYNC_MARKER_INVALID');
  return v;
}
export function savePendingLabMarker(uid:string,value:{vaultId:string;keyId:string}):void {
  localStorage.setItem('parola.p017.pending:'+uid,JSON.stringify(value));
}
export function clearPendingLabMarker(uid:string):void {
  localStorage.removeItem('parola.p017.pending:'+uid);
}
export function labDeviceId():string {
  if(!incrementalLabEnabled)throw new Error('SYNC_LAB_DISABLED');
  let id=localStorage.getItem('parola.p017.lab.device');
  if(!id){id=crypto.randomUUID();localStorage.setItem('parola.p017.lab.device',id);}
  return id;
}
