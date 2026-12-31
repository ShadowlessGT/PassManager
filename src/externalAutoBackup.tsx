import {useEffect,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {toBase64} from './crypto';
import {backupPlainFrames,encryptBackupFrames,decryptBackupFrames} from './streamBackup';
import type {VaultData} from './types';
import {currentLanguage} from './i18n';
import {cloudControlText} from './cloudStatusText';

type BackupStatus={enabled:boolean;revision:string;pendingRevision:string;pending:boolean;state:string;retention:number};
type Native={status():Promise<BackupStatus>;chooseFolder():Promise<void>;disable():Promise<void>;
  configure(o:{retention:number}):Promise<void>;begin(o:{revision:string}):Promise<{session:string}>;
  append(o:{session:string;data:string}):Promise<void>;finish(o:{session:string}):Promise<void>;abort(o:{session:string}):Promise<void>};
const native=registerPlugin<Native>('ParolaExternalBackup');
const available=()=>Capacitor.getPlatform()==='android' && Capacitor.isPluginAvailable('ParolaExternalBackup');
let serial:Promise<void>=Promise.resolve();
const equal=(a:Uint8Array,b:Uint8Array)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
async function revisionId(nonce:string,settings:VaultData['backupSettings']){
  const bytes=new TextEncoder().encode(JSON.stringify([nonce,settings??null]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
/** Verify the same bounded encrypted frames before committing the native staging file. */
async function stage(vault:VaultData,key:CryptoKey,salt:string,revision:string,cancelled:()=>boolean){
  const {session}=await native.begin({revision});
  try{
    const frames=encryptBackupFrames(vault,key,salt)[Symbol.asyncIterator]();
    let pending=new Uint8Array();
    const source={async read(max:number){
      if(cancelled())throw Error('BACKUP_CANCELLED');
      if(!pending.length){
        const next=await frames.next();if(next.done)return new Uint8Array();
        pending=next.value;
        await native.append({session,data:toBase64(pending)});
      }
      const chunk=pending.subarray(0,max);pending=pending.subarray(chunk.length);return chunk;
    }};
    const expected=backupPlainFrames(vault);
    for await(const plain of decryptBackupFrames(source,key)){
      const next=expected.next();if(next.done || !equal(plain,next.value))throw Error('BACKUP_VERIFY');
    }
    if(!expected.next().done || cancelled())throw Error('BACKUP_VERIFY');
    await native.finish({session});
  }catch(error){try{await native.abort({session});}catch{}throw error;}
}

export function useExternalAutoBackup(vault:VaultData|null,key:CryptoKey|null,salt:string,nonce:string){
  const [status,setStatus]=useState<BackupStatus|null>(null);
  const [error,setError]=useState(false),[preparing,setPreparing]=useState(false),[retry,setRetry]=useState(0);
  const refresh=async()=>{if(available())try{setStatus(await native.status());}catch{setError(true);}};
  useEffect(()=>{
    if(!available())return;
    void refresh();const timer=window.setInterval(()=>void refresh(),15000);
    return ()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!status?.enabled || !vault || !key || !salt || !nonce)return;
    let cancelled=false;
    let retryTimer=0;
    setPreparing(true);
    const timer=window.setTimeout(()=>{
      serial=serial.catch(()=>{}).then(async()=>{
        if(cancelled)return;
        const revision=await revisionId(nonce,vault.backupSettings),current=await native.status();
        if(cancelled || !current.enabled || current.revision===revision || current.pendingRevision===revision)return;
        await stage(vault,key,salt,revision,()=>cancelled);
        if(!cancelled){setError(false);await refresh();}
      }).catch(()=>{if(!cancelled){setError(true);retryTimer=window.setTimeout(()=>setRetry(n=>n+1),60000);}})
        .finally(()=>{if(!cancelled)setPreparing(false);});
    },800);
    return ()=>{cancelled=true;window.clearTimeout(timer);window.clearTimeout(retryTimer);setPreparing(false);};
    // The revision includes the durable vault nonce and portable settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[vault,key,salt,nonce,status?.enabled,retry]);
  const choose=async()=>{try{await native.chooseFolder();setError(false);setRetry(n=>n+1);await refresh();}catch{setError(true);}};
  const disable=async()=>{try{await native.disable();setError(false);await refresh();}catch{setError(true);}};
  const retention=async(n:number)=>{try{await native.configure({retention:n});await refresh();}catch{setError(true);}};
  return {available:available(),status,error,preparing,choose,disable,retention,retry:()=>{setError(false);setRetry(n=>n+1);}};
}
export function ExternalAutoBackupPanel({backup}:{backup:ReturnType<typeof useExternalAutoBackup>}){
  if(!backup.available)return null;
  return <section className="settings-card"><h2>{cloudControlText(currentLanguage()).external}</h2>
    <p>Verschlüsselte .parola-Dateien in einem freigegebenen Android-Ordner. Unterstützt lokale und verfügbare Dokumentanbieter.</p>
    <p role="status">{backup.error?'Sicherung konnte nicht vorbereitet werden. Tresor entsperren und erneut versuchen.':
      backup.preparing?'Verschlüsselte Sicherung wird vorbereitet.':
      backup.status?.state==='verified'?'Datei vom Speicheranbieter zurückgelesen und geprüft. Eine Cloud-Übertragung ist damit noch nicht bestätigt.':
      backup.status?.state==='retry'?'Speicheranbieter nicht erreichbar oder Schreibfehler. Erneuter Versuch vorgemerkt.':
      backup.status?.enabled?'Sicherung ausstehend.':'Deaktiviert.'}</p>
    <button type="button" className="secondary-btn" onClick={()=>void backup.choose()}>Sicherungsordner auswählen</button>
    {backup.status?.enabled&&<>
      <label>Aufbewahrte Sicherungen<select value={backup.status.retention} onChange={e=>void backup.retention(Number(e.target.value))}>
        {Array.from({length:19},(_,i)=>i+2).map(n=><option key={n} value={n}>{n}</option>)}
      </select></label>
      <button type="button" className="secondary-btn" onClick={backup.retry}>Erneut prüfen</button>
      <button type="button" className="secondary-btn" onClick={()=>void backup.disable()}>Automatik ausschalten</button>
    </>}
  </section>;
}
