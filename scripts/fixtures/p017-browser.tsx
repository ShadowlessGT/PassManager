import React,{useRef,useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import IncrementalLabPanel from '../../src/IncrementalLabPanel';
import {cloudSignIn,cloudUid,incrementalLabConnection,cloudIncrementalStatus} from '../../src/cloud';
import {backupData} from '../../src/backupSettings';
import {DEFAULT_PREFERENCES} from '../../src/preferences';
import {FrozenCloudNotice} from '../../src/FrozenCloudNotice';
import {deriveVaultKey,newSalt,encryptVault,decryptVault} from '../../src/crypto';
import {createLocalVault,readLocalVault,writeLocalVault,replaceVaultAfterPasswordChange} from '../../src/storage';
import {blankEntry,newVault,type VaultData} from '../../src/types';
import {labMarker} from '../../src/incrementalLab';
import {unwrapSyncKey,unwrapSyncKeyChain,type SyncKeyEnvelope} from '../../src/incrementalKeyring';
import {incrementalTransport} from '../../src/incrementalTransport';
import {restoreIncremental} from '../../src/incrementalVault';
import {doc,getDocFromServer,disableNetwork} from 'firebase/firestore';
import {sameValue} from '../../src/incrementalMerge';
import {exportEncryptedBackup} from '../../src/vaultTransfer';

const password='synthetic callable master only';
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn:()=>boolean|Promise<boolean>){for(let n=0;n<300;n++){if(await fn())return;await pause(200);}throw Error('TIMEOUT');}
function click(label:string){const button=[...document.querySelectorAll('button')].find(b=>b.textContent===label);if(!button || button.disabled)throw Error('BUTTON');button.click();}
function fill(field:HTMLInputElement,value:string){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,value);
  field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));}
async function report(ok:boolean,reason=''){await fetch('/p017-result',{method:'POST',body:JSON.stringify({ok,reason})});}
function stage(name:string){if(location.pathname==='/p017-fixture')void fetch('/p017-progress?stage='+name);}
stage('fixture');
window.addEventListener('parola-p017-lab-error',event=>{
  const code=(event as CustomEvent<string>).detail;
  if(location.pathname==='/p017-fixture')void fetch('/p017-progress?stage=lab-error&code='+encodeURIComponent(code));
});
function Fixture(){
  const [vault,setVault]=useState<VaultData|null>(null),[uid,setUid]=useState<string|null>(null),[key,setKey]=useState<CryptoKey|null>(null),[salt,setSalt]=useState('');
  const [auto,setAuto]=useState(true);
  const [frozen,setFrozen]=useState(false);
  const current=useRef<VaultData|null>(null),envelope=useRef<Awaited<ReturnType<typeof encryptVault>>|null>(null);
  async function replace(expected:VaultData,next:VaultData,owner:string){
    if(cloudUid()!==owner || !key || !envelope.current || !sameValue(current.current,expected))throw Error('CONFLICT');
    const encrypted=await encryptVault(next,key,salt);await writeLocalVault(encrypted,envelope.current);
    envelope.current=encrypted;current.current=next;setVault(next);
  }
  async function rotateLocal(previous:string,next:string,newSaltValue:string){
    const old=await readLocalVault();if(!old || !envelope.current)throw Error('LOCAL_MISSING');
    const clear=await decryptVault(old,await deriveVaultKey(previous,old.salt));
    const nextKey=await deriveVaultKey(next,newSaltValue),encrypted=await encryptVault(clear,nextKey,newSaltValue);
    await replaceVaultAfterPasswordChange(encrypted,old);envelope.current=encrypted;setSalt(newSaltValue);setKey(nextKey);
  }
  useEffect(()=>{void (async()=>{
    stage('signin');
    await cloudSignIn('owner@example.test',password,false);const owner=cloudUid();if(!owner)throw Error();
    stage('local');
    const existing=await readLocalVault(),s=existing?.salt??newSalt();
    const localPassword=localStorage.getItem('p017-scenario')==='rotation-check'?'synthetic rotated master only':password;
    const k=await deriveVaultKey(localPassword,s);
    const v=existing?await decryptVault(existing,k):{...newVault(),entries:[{...blankEntry(),title:'Synthetic',password:'initial',images:['data:image/png;base64,'+'A'.repeat(300000)]}]};
    const e=existing??await encryptVault(v,k,s);if(!existing)await createLocalVault(e);envelope.current=e;current.current=v;
    setSalt(s);setKey(k);setVault(v);setUid(owner);
  })().catch(()=>void report(false,'INITIALIZE'));},[]);
  useEffect(()=>{if(!vault || !uid || !key)return;
    let step='SCENARIO_ERROR';
    void (async()=>{
      stage('panel');
      if(localStorage.getItem('p017-scenario')==='offline-reload') {
        stage('rotate');
        step='OFFLINE_RESTORE';
        const connection=await incrementalLabConnection(uid),marker=labMarker(uid)!;
        const wrapped=(await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',marker.keyId))).data() as SyncKeyEnvelope;
        const master=await unwrapSyncKey(wrapped,key,uid,marker.vaultId,marker.keyId);
        const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,'browser-test',marker.keyId,cloudUid);
        await waitFor(async()=>{const h=await transport.head();if(!h || h.sequence<3)return false;
          return sameValue((await restoreIncremental({uid,vaultId:marker.vaultId,master},h.root,r=>transport.fetch(r))).vault,current.current);});
        step='ROTATION_UI';
        await waitFor(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Lokale Wiederaufnahme anzeigen'));
        const fields=[...document.querySelectorAll<HTMLInputElement>('details input[type=password]')];
        if(fields.length!==3)throw Error('ROTATION_FIELDS');
        fill(fields[0],password);fill(fields[1],'synthetic rotated master only');fill(fields[2],'synthetic rotated master only');
        await waitFor(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Schlüsselwechsel bestätigen' && !b.disabled));
        localStorage.setItem('p017-scenario','rotation-check');click('Schlüsselwechsel bestätigen');return;
      }
      if(localStorage.getItem('p017-scenario')==='rotation-check') {
        stage('rotation-check');
        step='ROTATION_CONNECT';
        const connection=await incrementalLabConnection(uid),marker=labMarker(uid)!;
        const fetchKey=async(id:string)=>(await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',id))).data() as SyncKeyEnvelope;
        step='ROTATION_UNWRAP';
        const keys=await unwrapSyncKeyChain(await fetchKey(marker.keyId),key,uid,marker.vaultId,marker.keyId,fetchKey);
        const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,'browser-test',marker.keyId,cloudUid);
        step='ROTATION_HEAD';
        const head=await transport.head();if(!head || head.sequence<4 || keys.previousMasters.length!==1)throw Error('ROTATION_HEAD');
        step='ROTATION_RESTORE';
        if(!sameValue((await restoreIncremental({uid,vaultId:marker.vaultId,...keys},head.root,r=>transport.fetch(r))).vault,current.current))throw Error('ROTATION_CONTENT');
        step='ROTATION_PARENT';
        const {kind,objectId,revision,parents}=(await transport.fetchRevision(head.root.parents[0])).context;
        if(!sameValue((await restoreIncremental({uid,vaultId:marker.vaultId,...keys},{kind,objectId,revision,parents},r=>transport.fetch(r))).vault,current.current))throw Error('ROTATION_HISTORY');
        step='SINGLE_SYNC';
        await waitFor(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Jetzt synchronisieren' && !b.disabled));
        setAuto(false);await pause(100);
        const next=structuredClone(current.current!);next.entries[0].notes='selected change';
        next.entries.push({...blankEntry(),title:'Unrelated synthetic entry',password:'local only'});
        await replace(current.current!,next,uid);await pause(100);
        window.dispatchEvent(new CustomEvent('parola-p017-single',{detail:next.entries[0].id}));
        await waitFor(async()=>{const h=await transport.head();if(!h || h.sequence<5)return false;
          const remote=(await restoreIncremental({uid,vaultId:marker.vaultId,...keys},h.root,r=>transport.fetch(r))).vault;
          if(remote.entries.length!==1 || remote.entries[0].notes!=='selected change')throw Error('SINGLE_SCOPE');return true;});
        step='AUTO_REMAINDER';setAuto(true);
        await waitFor(async()=>{const h=await transport.head();if(!h || h.sequence<6)return false;
          return sameValue((await restoreIncremental({uid,vaultId:marker.vaultId,...keys},h.root,r=>transport.fetch(r))).vault,current.current);});
        localStorage.removeItem('p017-scenario');stage('done');await report(true);return;
      }
      const connection=await incrementalLabConnection(uid);
      if(!connection.head){
        step='BACKUP_FILE';
        await waitFor(()=>!!document.querySelector('.external-backup-check input[type=file]'));
        const encrypted=await encryptVault(backupData(current.current!,DEFAULT_PREFERENCES,true),key,salt);
        const transfer=new DataTransfer();
        transfer.items.add(new File([exportEncryptedBackup(encrypted)],'synthetic.parola',{type:'application/json'}));
        const input=document.querySelector('.external-backup-check input[type=file]') as HTMLInputElement;
        input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
        await waitFor(()=>!!document.querySelector('.external-backup-check input[type=password]'));
        fill(document.querySelector('.external-backup-check input[type=password]') as HTMLInputElement,password);
        await waitFor(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Datei lokal prüfen'&&!b.disabled));
        click('Datei lokal prüfen');
        await waitFor(()=>!!document.querySelector('.external-backup-check [role=status]')?.textContent?.includes('stimmen überein'));
      }
      step='CONNECT_UI';
      await waitFor(()=>!![...document.querySelectorAll('label')].find(l=>l.textContent?.includes('Master-Passwort lokal')));
      const field=[...document.querySelectorAll('label')].find(l=>l.textContent?.includes('Master-Passwort lokal'))!.querySelector('input')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,password);
      field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
      const checks=[...document.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];checks[checks.length-1].click();
      await waitFor(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent==='Prüfen und verbinden');return !!b && !b.disabled;});
      click('Prüfen und verbinden');
      stage('connect');
      step='CONNECT_SYNC';
      await waitFor(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Jetzt synchronisieren'));
      click('Synthetisch ändern');
      stage('change');
      step='SYNC_RESTORE';
      const marker=labMarker(uid)!;
      const wrapped=(await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',marker.keyId))).data() as SyncKeyEnvelope;
      const master=await unwrapSyncKey(wrapped,key,uid,marker.vaultId,marker.keyId);
      const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,'browser-test',marker.keyId,cloudUid);
      stage('restore');
      await waitFor(async()=>{const h=await transport.head();if(!h || h.sequence<2)return false;
        const restored=await restoreIncremental({uid,vaultId:marker.vaultId,master},h.root,r=>transport.fetch(r));
        return sameValue(restored.vault,current.current);});
      const old=await transport.fetchRevision((await transport.head())!.root.parents[0]);if(!old)throw Error();
      step='FROZEN_STATUS';
      const pauseResponse=await fetch('/p020-fixture-freeze',{method:'POST'});
      if(!pauseResponse.ok || await cloudIncrementalStatus(uid)!=='frozen')throw Error('FROZEN_STATUS');
      setFrozen(true);
      await waitFor(()=>!!document.querySelector('[data-frozen-test]')?.textContent?.includes('eingefroren'));
      let rejected=false;try{await incrementalLabConnection(uid);}catch{rejected=true;}
      if(!rejected)throw Error('FROZEN_STATUS');
      const resumeResponse=await fetch('/p020-fixture-resume',{method:'POST'});
      if(!resumeResponse.ok || await cloudIncrementalStatus(uid)!=='active')throw Error('FROZEN_STATUS');
      setFrozen(false);
      if(!await readLocalVault())throw Error();
      await disableNetwork(connection.db);click('Synthetisch ändern');
      await waitFor(()=>current.current?.entries[0].password==='offline changed');
      const saved=await readLocalVault();if(!saved || !sameValue(await decryptVault(saved,key),current.current))throw Error('OFFLINE_NOT_DURABLE');
      localStorage.setItem('p017-scenario','offline-reload');location.reload();
    })().catch(error=>{stage('failed');const known=['ROTATION_FIELDS','ROTATION_HEAD','ROTATION_CONTENT','ROTATION_HISTORY','TIMEOUT','OFFLINE_NOT_DURABLE'];
      void report(false,error?.message==='TIMEOUT'?step:known.includes(error?.message)?error.message:step);});
    // Start the browser scenario once after the fixture is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[uid,key]);
  return vault && key?<>{frozen&&<p data-frozen-test role="status"><FrozenCloudNotice/></p>}<IncrementalLabPanel visible uid={uid} vault={vault} autoAllowed={auto} wrappingKey={key} salt={salt} imagePolicy={{enabled:true,quality:'original'}}
    onNotice={()=>{}} onConflict={()=>{}} getLocal={async()=>current.current!} getBackupLocal={async()=>backupData(current.current!,DEFAULT_PREFERENCES,true)} replaceLocal={replace} rotateLocalPassword={rotateLocal}/>
    <button onClick={()=>{const next=structuredClone(current.current!);next.entries[0].password=next.entries[0].password==='initial'?'changed':'offline changed';void replace(current.current!,next,uid!);}}>Synthetisch ändern</button></>:null;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
