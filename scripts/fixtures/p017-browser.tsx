import React,{useRef,useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import IncrementalLabPanel from '../../src/IncrementalLabPanel';
import {cloudSignIn,cloudUid,incrementalLabConnection} from '../../src/cloud';
import {deriveVaultKey,newSalt,encryptVault} from '../../src/crypto';
import {createLocalVault,readLocalVault,writeLocalVault} from '../../src/storage';
import {blankEntry,newVault,type VaultData} from '../../src/types';
import {labMarker} from '../../src/incrementalLab';
import {unwrapSyncKey,type SyncKeyEnvelope} from '../../src/incrementalKeyring';
import {incrementalTransport} from '../../src/incrementalTransport';
import {restoreIncremental} from '../../src/incrementalVault';
import {doc,getDocFromServer} from 'firebase/firestore';
import {sameValue} from '../../src/incrementalMerge';

const password='synthetic callable master only';
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn:()=>boolean|Promise<boolean>){for(let n=0;n<300;n++){if(await fn())return;await pause(200);}throw Error('TIMEOUT');}
function click(label:string){const button=[...document.querySelectorAll('button')].find(b=>b.textContent===label);if(!button || button.disabled)throw Error('BUTTON');button.click();}
async function report(ok:boolean){await fetch('/p017-result',{method:'POST',body:JSON.stringify({ok})});}
function stage(name:string){if(location.pathname==='/p017-fixture')void fetch('/p017-progress?stage='+name);}
stage('fixture');
window.addEventListener('parola-p017-lab-error',event=>{
  const code=(event as CustomEvent<string>).detail;
  if(location.pathname==='/p017-fixture')void fetch('/p017-progress?stage=lab-error&code='+encodeURIComponent(code));
});
function Fixture(){
  const [vault,setVault]=useState<VaultData|null>(null),[uid,setUid]=useState<string|null>(null),[key,setKey]=useState<CryptoKey|null>(null),[salt,setSalt]=useState('');
  const current=useRef<VaultData|null>(null),envelope=useRef<Awaited<ReturnType<typeof encryptVault>>|null>(null);
  async function replace(expected:VaultData,next:VaultData,owner:string){
    if(cloudUid()!==owner || !key || !envelope.current || !sameValue(current.current,expected))throw Error('CONFLICT');
    const encrypted=await encryptVault(next,key,salt);await writeLocalVault(encrypted,envelope.current);
    envelope.current=encrypted;current.current=next;setVault(next);
  }
  useEffect(()=>{void (async()=>{
    stage('signin');
    await cloudSignIn('owner@example.test',password,false);const owner=cloudUid();if(!owner)throw Error();
    stage('local');
    const s=newSalt(),k=await deriveVaultKey(password,s),v={...newVault(),entries:[{...blankEntry(),title:'Synthetic',password:'initial',images:['data:image/png;base64,'+'A'.repeat(300000)]}]};
    const e=await encryptVault(v,k,s);await createLocalVault(e);envelope.current=e;current.current=v;
    setSalt(s);setKey(k);setVault(v);setUid(owner);
  })().catch(()=>void report(false));},[]);
  useEffect(()=>{if(!vault || !uid || !key)return;
    void (async()=>{
      stage('panel');
      await waitFor(()=>!!document.querySelector('input[type=password]'));
      const field=document.querySelector('input[type=password]') as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(field,password);
      field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
      (document.querySelector('input[type=checkbox]') as HTMLInputElement).click();
      await waitFor(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent==='Prüfen und verbinden');return !!b && !b.disabled;});
      click('Prüfen und verbinden');
      stage('connect');
      await waitFor(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Jetzt synchronisieren'));
      click('Synthetisch ändern');
      stage('change');
      const connection=await incrementalLabConnection(uid),marker=labMarker(uid)!;
      const wrapped=(await getDocFromServer(doc(connection.db,'vaults',uid,'incrementalKeys',marker.keyId))).data() as SyncKeyEnvelope;
      const master=await unwrapSyncKey(wrapped,key,uid,marker.vaultId,marker.keyId);
      const transport=incrementalTransport(connection.db,connection.functions,uid,marker.vaultId,'browser-test',marker.keyId,cloudUid);
      stage('restore');
      await waitFor(async()=>{const h=await transport.head();if(!h || h.sequence<2)return false;
        const restored=await restoreIncremental({uid,vaultId:marker.vaultId,master},h.root,r=>transport.fetch(r));
        return sameValue(restored.vault,current.current);});
      const old=await transport.fetchRevision((await transport.head())!.root.parents[0]);if(!old)throw Error();
      if(!await readLocalVault())throw Error();
      stage('done');await report(true);
    })().catch(()=>{stage('failed');void report(false);});
    // Start the browser scenario once after the fixture is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[uid,key]);
  return vault && key?<><IncrementalLabPanel visible uid={uid} vault={vault} autoAllowed wrappingKey={key} salt={salt}
    onNotice={()=>{}} onConflict={()=>{}} getLocal={async()=>current.current!} replaceLocal={replace}/>
    <button onClick={()=>{const next=structuredClone(current.current!);next.entries[0].password='changed';void replace(current.current!,next,uid!);}}>Synthetisch ändern</button></>:null;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
