import {useState} from 'react';
import {decryptVault,deriveVaultKey} from './crypto';
import {parseEncryptedBackup,validateImportedVault} from './vaultTransfer';
import {MAX_VAULT_CIPHERTEXT} from './vaultLimits';
import {sameValue} from './incrementalMerge';
import type {VaultData} from './types';
import type {EncryptedEnvelope} from './crypto';

// Read a user-selected external file without importing or modifying the vault.
export function backupMatches(backup:VaultData,local:VaultData):boolean {
  return !backup.backupWithoutImages && sameValue(backup.entries,local.entries) &&
    sameValue(backup.categories??[],local.categories??[]) &&
    sameValue(backup.backupSettings??null,local.backupSettings??null);
}
export function ExternalBackupCheck({getLocal,onVerified}:{getLocal:()=>Promise<VaultData>;onVerified:(v:VaultData|null)=>void}){
  const [file,setFile]=useState<EncryptedEnvelope|null>(null),[password,setPassword]=useState('');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function verify(){
    if(!file||!password)return;
    setBusy(true);onVerified(null);setMessage('');
    try{
      const vault=validateImportedVault(await decryptVault(file,await deriveVaultKey(password,file.salt)));
      const local=await getLocal();
      if(!vault.entries.length || !backupMatches(vault,local)){setMessage('Die Datei stimmt nicht vollständig mit dem lokalen Tresor überein.');return;}
      onVerified(vault);setMessage('Datei entschlüsselt. Einträge, Kategorien und übertragbare Einstellungen stimmen überein.');
    }catch{setMessage('Datei oder Master-Passwort konnte nicht geprüft werden.');}
    finally{setPassword('');setBusy(false);}
  }
  return <details className="external-backup-check"><summary>Externe Sicherungsdatei prüfen</summary>
    <p>Erstelle zuerst einen verschlüsselten Export. Geprüft werden Einträge einschließlich Bilder und Historie, Kategorien und übertragbare Einstellungen. Bewahre die Datei zusätzlich außerhalb der App auf.</p>
    <label>Verschlüsselte .parola-Datei<input type="file" accept=".parola,application/json" disabled={busy} onChange={async e=>{
      const selected=e.target.files?.[0];e.target.value='';setFile(null);setPassword('');onVerified(null);setMessage('');
      if(!selected)return;
      try{if(selected.size>MAX_VAULT_CIPHERTEXT+4096)throw Error();setFile(parseEncryptedBackup(await selected.text()));}
      catch{setMessage('Keine gültige verschlüsselte Parola-Datei.');}
    }}/></label>
    {file&&<><label>Master-Passwort der Sicherung<input type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button type="button" className="secondary-btn" disabled={busy||!password} onClick={()=>void verify()}>Datei lokal prüfen</button></>}
    {message&&<p role="status">{message}</p>}
  </details>;
}
