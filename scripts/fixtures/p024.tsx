import {useEffect,useState} from 'react';
import {registerPlugin} from '@capacitor/core';
import {createRoot} from 'react-dom/client';
import {ExternalBackupCheck} from '../../src/ExternalBackupCheck';
import {saveStreamBackup} from '../../src/streamBackup';
import {deriveVaultKey,newSalt} from '../../src/crypto';
import {blankEntry,newVault} from '../../src/types';
import {applyLanguage} from '../../src/i18n';
import {BackupProgressNotice,reportBackupProgress} from '../../src/BackupProgressNotice';
import '../../src/styles.css';
import '../../src/settingsPolish.css';
import '../../src/backupFlow.css';
const legacy=registerPlugin<{saveDocument(o:{filename:string;contents:string}):Promise<void>}>('P024LegacyExport');
applyLanguage('de');
document.documentElement.dataset.theme='dark';
const vault={...newVault(),entries:[{...blankEntry(),title:'Synthetic',images:['data:image/png;base64,'+'A'.repeat(31*1024*1024)]}]};
function Lab(){
 const [key,setKey]=useState<CryptoKey|null>(null),[verified,setVerified]=useState(false),[error,setError]=useState('');
 const [salt]=useState(newSalt),[light,setLight]=useState(false);
 useEffect(()=>{void deriveVaultKey('synthetic lab only',salt).then(setKey);},[salt]);
 return <main className="app-shell"><div className="app-content"><section className="settings-card">
 <h2>Cloud und Synchronisierung</h2>
 <button type="button" onClick={()=>{document.documentElement.dataset.theme=light?'dark':'light';setLight(!light);}}>Theme</button>
 <button type="button" onClick={()=>void legacy.saveDocument({filename:'synthetic.parola',contents:vault.entries[0].images[0]}).then(
   ()=>setError('Legacy unerwartet akzeptiert'),e=>setError(String(e.message)))}>Legacy-Grenze testen</button>
 <ExternalBackupCheck getLocal={async()=>vault} onVerified={v=>setVerified(!!v)}
 onExport={async()=>{if(!key)throw Error();try{return await saveStreamBackup('Parola-Synthetic.parola',vault,key,salt,reportBackupProgress);}
 catch{setError('Export fehlgeschlagen');throw Error();}finally{reportBackupProgress(null);}}}/>
 <div className="backup-step"><span className="backup-step-number">3</span><button className="primary-btn" disabled={!verified}>Cloud-Synchronisierung aktivieren</button></div>
 {error&&<p role="alert">{error}</p>}</section></div><BackupProgressNotice/></main>;
}
createRoot(document.getElementById('root')!).render(<Lab/>);
