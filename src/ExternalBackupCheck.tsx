import {useRef,useState} from 'react';
import {readBackupFile} from './streamBackup';
import type {VaultData} from './types';
import {currentLanguage} from './i18n';
import {backupText} from './backupText';
import {reportBackupProgress} from './BackupProgressNotice';

// Compare the in-memory models directly without serializing image payloads.
export function equalBackupValue(a:unknown,b:unknown):boolean {
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)||Array.isArray(b)){
    return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equalBackupValue(v,b[i]));
  }
  const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
  const keys=Object.keys(x).filter(k=>x[k]!==undefined);
  return keys.length===Object.keys(y).filter(k=>y[k]!==undefined).length&&
    keys.every(k=>Object.hasOwn(y,k)&&equalBackupValue(x[k],y[k]));
}
export function backupMatches(backup:VaultData,local:VaultData):boolean {
  // Automatic external backups may contain additional device preferences.
  // Verify every setting required by the current portable snapshot.
  const expected=local.backupSettings,actual=backup.backupSettings;
  const settingsMatch=expected && actual
    ?Object.keys(expected).every(k=>equalBackupValue((expected as Record<string,unknown>)[k],(actual as Record<string,unknown>)[k]))
    :equalBackupValue(expected??null,actual??null);
  return !backup.backupWithoutImages && equalBackupValue(backup.entries,local.entries) &&
    equalBackupValue(backup.categories??[],local.categories??[]) &&
    settingsMatch;
}
export function ExternalBackupCheck({getLocal,onVerified,onExport}:{
  getLocal:()=>Promise<VaultData>;onVerified:(v:VaultData|null)=>void;onExport?:()=>Promise<boolean|undefined>;
}){
  const [file,setFile]=useState<File|null>(null),[password,setPassword]=useState('');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const fileInput=useRef<HTMLInputElement>(null);
  const t=backupText(currentLanguage());
  async function exportFile(){
    if(!onExport||busy)return;
    setBusy(true);setMessage('');onVerified(null);
    try{
      const before=await getLocal(),verified=await onExport(),after=await getLocal();
      if(verified && backupMatches(before,after)){onVerified(after);setMessage(t.verified);}
      else{setMessage(t.reopen);}
    }catch{setMessage(t.failed);}
    finally{setBusy(false);}
  }
  async function verify(){
    if(!file||!password||busy)return;
    setBusy(true);onVerified(null);setMessage('');
    try{
      const vault=await readBackupFile(file,password,reportBackupProgress),local=await getLocal();
      if(!vault.entries.length || !backupMatches(vault,local)){setMessage(t.mismatch);return;}
      onVerified(vault);setFile(null);setMessage(t.verified);
    }catch{setMessage(t.failed);}
    finally{reportBackupProgress(null);setPassword('');setBusy(false);}
  }
  return <div className="external-backup-check backup-steps">
    <div className="backup-step"><span className="backup-step-number">1</span><div>
      <strong>{t.create}</strong>
      {onExport&&<button type="button" className="primary-btn" disabled={busy} onClick={()=>void exportFile()}>{t.export}</button>}
    </div></div>
    <div className="backup-step"><span className="backup-step-number">2</span><div>
      <strong>{t.check}</strong>
      <button type="button" className="secondary-btn" disabled={busy} onClick={()=>fileInput.current?.click()}>{t.choose}</button>
      <input ref={fileInput} className="backup-file-input" type="file" accept=".parola,application/octet-stream,application/json" disabled={busy}
        onChange={e=>{const f=e.target.files?.[0]??null;e.target.value='';setFile(f);setPassword('');onVerified(null);setMessage('');}}/>
      {file&&<div className="backup-file-field"><span>{file.name}</span><label>{t.password}<input type="password" autoComplete="off" value={password}
        onChange={e=>setPassword(e.target.value)}/></label>
        <button type="button" data-backup-verify className="secondary-btn" disabled={busy||!password} onClick={()=>void verify()}>{t.verify}</button></div>}
    </div></div>
    {message&&<p role="status">{message}</p>}
  </div>;
}
