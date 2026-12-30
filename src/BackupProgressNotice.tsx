import {useEffect,useState} from 'react';
import type {BackupProgress} from './streamBackup';
import {currentLanguage} from './i18n';
const eventName='parola-backup-progress';
export function reportBackupProgress(progress:BackupProgress|null){
  window.dispatchEvent(new CustomEvent(eventName,{detail:progress}));
}
export function BackupProgressNotice(){
  const [p,set]=useState<BackupProgress|null>(null);
  useEffect(()=>{const listener=(e:Event)=>set((e as CustomEvent<BackupProgress|null>).detail);
    window.addEventListener(eventName,listener);return ()=>window.removeEventListener(eventName,listener);},[]);
  if(!p)return null;
  const english=currentLanguage()!=='de';
  return <div className="backup-progress-notice" role="status" aria-live="polite">
    <strong>{p.phase==='encrypt'?(english?'Encrypting backup':'Sicherung wird verschlüsselt'):
      p.phase==='verify'?(english?'Verifying saved file':'Gespeicherte Datei wird geprüft'):(english?'Decrypting backup':'Sicherung wird entschlüsselt')}</strong>
    <span>{(p.bytes/1048576).toLocaleString(undefined,{maximumFractionDigits:1})} MiB
      {p.total? ' / '+(p.total/1048576).toLocaleString(undefined,{maximumFractionDigits:1})+' MiB':''}</span>
    {p.total?<progress value={p.bytes} max={p.total}/>:<progress/>}
  </div>;
}
