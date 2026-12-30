'use strict';
const {createPublicKey,verify,createHash}=require('node:crypto');
const id=v=>typeof v==='string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const ref=r=>[r?.kind,r?.objectId,r?.revision,r?.parents];
function payload(action,uid,d) {
  return Buffer.from(JSON.stringify(action==='activate'
    ?['parola-device',1,action,uid,d.vaultId,d.deviceId,d.keyId,ref(d.root),d.expected,d.baseline,d.gcEpoch??0]
    :['parola-device',1,action,uid,d.vaultId,d.deviceId,d.keyId,d.expectedKeyId,d.expectedRoot,ref(d.root),d.gcEpoch]));
}
function publicKey(jwk) {
  if(!jwk || jwk.kty!=='EC' || jwk.crv!=='P-256' || !/^[A-Za-z0-9_-]{43}$/.test(jwk.x??'') ||
    !/^[A-Za-z0-9_-]{43}$/.test(jwk.y??'') || Object.keys(jwk).some(k=>!['kty','crv','x','y'].includes(k)))throw Error('DEVICE_KEY');
  const key=createPublicKey({key:jwk,format:'jwk'});
  if(key.asymmetricKeyType!=='ec' || key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('DEVICE_KEY');
  return key;
}
async function registerDevice(store,uid,data,stamp,authTime) {
  if(!id(uid) || !id(data?.deviceId) || data.consent!==true)throw Error('DEVICE_INVALID');
  publicKey(data.publicKey);
  const fingerprint=createHash('sha256').update(JSON.stringify([data.publicKey.x,data.publicKey.y])).digest('hex');
  const grant=store.doc('incrementalAccess/'+uid),device=store.doc('vaults/'+uid+'/incrementalDevices/'+data.deviceId);
  return store.runTransaction(async tx=>{
    const [g,d]=await Promise.all([tx.get(grant),tx.get(device)]);
    if(!g.exists || g.data().state!=='enabled')throw Error('FROZEN');
    if(d.exists){if(d.data().state!=='enabled' || d.data().fingerprint!==fingerprint)throw Error('DEVICE_CONFLICT');return {registered:true};}
    if(!Number.isSafeInteger(authTime) || Math.abs(Date.now()/1000-authTime)>600)throw Error('RECENT_LOGIN_REQUIRED');
    tx.create(device,{state:'enabled',publicKey:data.publicKey,fingerprint,createdAt:stamp()});return {registered:true};
  });
}
async function revokeDevice(store,uid,deviceId,stamp,authTime) {
  if(!id(uid) || !id(deviceId) || !Number.isSafeInteger(authTime) || Math.abs(Date.now()/1000-authTime)>600)throw Error('RECENT_LOGIN_REQUIRED');
  const device=store.doc('vaults/'+uid+'/incrementalDevices/'+deviceId);
  return store.runTransaction(async tx=>{const d=await tx.get(device);if(!d.exists)throw Error('DEVICE_MISSING');
    tx.update(device,{state:'revoked',revokedAt:stamp()});return {revoked:true};});
}
function verifyDevice(action,uid,data,device) {
  if(!device?.exists || device.data().state!=='enabled' || !id(data.deviceId) || typeof data.deviceSignature!=='string' ||
    !/^[A-Za-z0-9_-]{86}$/.test(data.deviceSignature))throw Error('DEVICE_REQUIRED');
  if(!verify('sha256',payload(action,uid,data),{key:publicKey(device.data().publicKey),dsaEncoding:'ieee-p1363'},Buffer.from(data.deviceSignature,'base64url')))throw Error('DEVICE_SIGNATURE');
}
module.exports={registerDevice,revokeDevice,verifyDevice,payload};
