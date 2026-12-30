import {httpsCallable,type Functions} from 'firebase/functions';
import {toBase64} from './crypto';
import {getOrCreateIncrementalDeviceKey} from './storage';
import type {ObjectRef} from './incrementalVault';

export type DeviceAction='activate'|'rotate';
export type DeviceRequest={vaultId:string;deviceId:string;keyId:string;root:ObjectRef;expected?:string|null;baseline?:string|null;
  gcEpoch:number;expectedKeyId?:string;expectedRoot?:string};
export type DeviceSigner=(action:DeviceAction,data:DeviceRequest)=>Promise<string>;
const ref=(r:ObjectRef)=>[r.kind,r.objectId,r.revision,r.parents];
export function devicePayload(action:DeviceAction,uid:string,d:DeviceRequest):Uint8Array {
  return new TextEncoder().encode(JSON.stringify(action==='activate'
    ?['parola-device',1,action,uid,d.vaultId,d.deviceId,d.keyId,ref(d.root),d.expected,d.baseline,d.gcEpoch]
    :['parola-device',1,action,uid,d.vaultId,d.deviceId,d.keyId,d.expectedKeyId,d.expectedRoot,ref(d.root),d.gcEpoch]));
}
export async function enrollIncrementalDevice(functions:Functions,uid:string,deviceId:string):Promise<void> {
  const pair=await getOrCreateIncrementalDeviceKey(uid,deviceId),jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
  const result=await httpsCallable(functions,'registerIncrementalDevice')({deviceId,consent:true,
    publicKey:{kty:jwk.kty,crv:jwk.crv,x:jwk.x,y:jwk.y}});
  if((result.data as {registered?:boolean})?.registered!==true)throw Error('DEVICE_REQUIRED');
}
export function incrementalDeviceSigner(uid:string,deviceId:string):DeviceSigner {
  return async(action,data)=>{
    if(data.deviceId!==deviceId)throw Error('DEVICE_CONTEXT');
    const pair=await getOrCreateIncrementalDeviceKey(uid,deviceId);
    const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,devicePayload(action,uid,data) as BufferSource);
    return toBase64(new Uint8Array(sig)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  };
}
