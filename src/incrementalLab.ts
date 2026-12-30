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
export function labDeviceId():string {
  if(!incrementalLabEnabled)throw new Error('SYNC_LAB_DISABLED');
  let id=localStorage.getItem('parola.p017.lab.device');
  if(!id){id=crypto.randomUUID();localStorage.setItem('parola.p017.lab.device',id);}
  return id;
}
