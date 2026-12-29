// Bundled only by the isolated emulator test server. Never included in the app.
import {verifyOtaManifest} from '../src/otaManifest';
import {prepareUpdateRecovery} from '../src/updateSafety';
import {inspectLocalVault,readLocalVault} from '../src/storage';
import {saveReplica,readReplica} from '../src/vaultReplica';
import {deriveVaultKey,decryptVault} from '../src/crypto';
import {Capacitor} from '@capacitor/core';
import {stageVerifiedOta} from '../src/otaInstall';
declare global {
  interface Window {
    ParolaSignedQa:{report:(event:string)=>void};
    parolaQaBundle?:string;
    parolaSignedRun:(config:any)=>Promise<void>;
    parolaSignedCheck:()=>Promise<boolean>;
  }
}
const report=(event:string)=>window.ParolaSignedQa.report(event);
window.parolaSignedCheck=async()=>{
  const kind=window.parolaQaBundle || (document.getElementById('root')?'builtin':'');
  if(!kind)return false;
  try {
    const env=await readLocalVault();
    if(!env){report('check-missing');return false;}
    const key=await deriveVaultKey('synthetic original password',env.salt);
    let clear;
    try {clear=await decryptVault(env,key);}catch{report('check-decrypt');return false;}
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(clear)))),
      b=>b.toString(16).padStart(2,'0')).join('');
    const before=localStorage.getItem('p016-qa-clear-hash');
    if(!before)localStorage.setItem('p016-qa-clear-hash',hash);
    if(clear.entries.length!==1){report('check-count');return false;}
    if(before && before!==hash){report('check-content');return false;}
    report(kind+'-ok');
    return true;
  }catch{report('check-storage');report(kind+'-failed');return false;}
};
window.parolaSignedRun=async(config)=>{
  try {
    if(!await window.parolaSignedCheck())throw Error();
    const release=await verifyOtaManifest(config.manifest,config.publicKey);
    const tampered=structuredClone(config.manifest);tampered.release.notes+=' modified';
    if(!release || await verifyOtaManifest(tampered,config.publicKey))throw Error();
    report('signature-ok');
    // Only the isolated test transport is mapped to loopback. The verified
    // manifest still uses the production URL format and signed checksum.
    await stageVerifiedOta(release,{
      download:async r=>{
        report('download-started');
        return await Capacitor.nativePromise('CapacitorUpdater','download',{
          url:config.localUrl,checksum:r.sha256,version:r.version
        }) as {id:string;version:string};
      },
      preserve:async()=>{
        await prepareUpdateRecovery({inspect:inspectLocalVault,read:readLocalVault,save:saveReplica,readReplica});
        report('preservation-ok');
      },
      activate:id=>Capacitor.nativePromise('CapacitorUpdater','set',{id})
    });
  }catch{report('install-failed');}
};
