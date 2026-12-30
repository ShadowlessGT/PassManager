import {listReplicas,readReplica,replicaAvailable,openNativeForensic,saveReplica} from './vaultReplica';
import {useEffect,useRef,useState} from 'react';
import {readLocalVault,readPreviousLocalVault,listLocalSnapshots,readLocalSnapshot,listRecoveryCopies,readRecoveryCopy,listStoredGenerations,readStoredGeneration,createLocalVault,writeLocalVault} from './storage';
import {cloudConfigured,cloudGenerations,loadCloudGeneration,cloudUid,cloudSignIn,cloudSignInWithGoogle,cloudDownload,onCloudEmailChange} from './cloud';
import {deriveVaultKey,decryptVault,encryptVault,newSalt,type EncryptedEnvelope} from './crypto';
import {readBackupFile} from './streamBackup';
import type {VaultData} from './types';
import {readCloudState,writeCloudState} from './backupStatus';
export default function RecoveryPanel({onClose}:{onClose:()=>void}){
 const [sources,setSources]=useState<{label:string;env:EncryptedEnvelope|null;file?:File;uid?:string;chunkId?:string}[]>([]);
 const [openedEnvelope,setOpenedEnvelope]=useState<EncryptedEnvelope|null>(null);
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false),[password,setPassword]=useState(''),[email,setEmail]=useState(''),[accountPassword,setAccountPassword]=useState(''),[uid,setUid]=useState<string|null>(null),[clear,setClear]=useState<VaultData|null>(null),[selected,setSelected]=useState(0),[revealed,setRevealed]=useState<string|null>(null);
 const epoch=useRef(0); const active=useRef(false);
 useEffect(()=>{const off=onCloudEmailChange((_,id)=>{epoch.current++;setUid(id);setClear(null);setOpenedEnvelope(null);setPassword('');setSources(s=>s.filter(x=>!x.uid));setSelected(0);});const hide=()=>{if(document.hidden){epoch.current++;setClear(null);setOpenedEnvelope(null);setPassword('');setAccountPassword('');setRevealed(null);}};document.addEventListener('visibilitychange',hide);return()=>{epoch.current++;off();document.removeEventListener('visibilitychange',hide);};},[]);
 async function run(fn:()=>Promise<void>){if(active.current)return;active.current=true;setBusy(true);setStatus('');setClear(null);setOpenedEnvelope(null);setRevealed(null);try{await fn();}catch{setStatus('Zugriff fehlgeschlagen. Keine Tresordaten wurden verändert.');}finally{active.current=false;setBusy(false);}}
 async function scan(){const found:typeof sources=[];let errors=0;const add=async(label:string,read:()=>Promise<EncryptedEnvelope|null>)=>{try{const env=await read();if(env)found.push({label,env});}catch{errors++;}};await add('Aktueller Tresor',readLocalVault);await add('Vorheriger Tresor',readPreviousLocalVault);try{for(const s of await listLocalSnapshots())await add(new Date(s.createdAt).toLocaleString(),()=>readLocalSnapshot(s.id));}catch{errors++;}try{for(const id of await listRecoveryCopies())await add('Frühere Wiederherstellungskopie',()=>readRecoveryCopy(id));}catch{errors++;}
 try{for(const id of await listStoredGenerations())await add('Lokale Generation '+id.slice(11),()=>readStoredGeneration(id));}catch{errors++;}
 try{for(const id of await listReplicas())await add('Native Sicherung '+new Date(Number(id.slice(0,13))).toLocaleString(),()=>readReplica(id));}catch{errors++;}
 setSources(found);setSelected(0);setStatus(found.length+' lokale Quellen gefunden. '+(errors?'Einige Quellen konnten nicht gelesen werden.':''));}
 async function activate(){
  const source=sources[selected];
  const envelope=source?.env??openedEnvelope;
  if(!envelope || !clear?.entries.length || source.uid && source.uid!==cloudUid())throw Error();
  if(!window.confirm('Diesen geprüften Stand als aktiven Tresor übernehmen? Der bisherige Stand bleibt als lokale Sicherung erhalten. Automatische Cloud-Sicherung wird pausiert.'))return;
  const current=await readLocalVault();
  const uid=cloudUid();
  if(uid)writeCloudState(uid,{...readCloudState(uid),enabled:false,fullConsent:false});
  if(current)await saveReplica(current);
  await saveReplica(envelope);
  if(current)await writeLocalVault(envelope,current);
  else await createLocalVault(envelope);
  window.location.reload();
 }
 return <section className="gate-form"><h2>Notfallzugriff und Wiederherstellung</h2><p>Prüfe Sicherungen zunächst schreibgeschützt mit dem ursprünglichen Master-Passwort. Die Übernahme erfordert eine separate Bestätigung.</p>
 {replicaAvailable()&&<button disabled={busy} onClick={()=>void run(openNativeForensic)}>Nativen forensischen Zugriff öffnen</button>}
 <button disabled={busy} onClick={()=>void run(scan)}>Lokale Sicherungen suchen</button>
 {cloudConfigured&&<>{!uid?<><input aria-label="Konto E-Mail" value={email} onChange={e=>setEmail(e.target.value)}/><input aria-label="Konto Passwort" type="password" value={accountPassword} onChange={e=>setAccountPassword(e.target.value)}/><button disabled={busy} onClick={()=>void run(async()=>{try{await cloudSignIn(email,accountPassword,false);}finally{setAccountPassword('');}})}>Konto anmelden</button><button disabled={busy} onClick={()=>void run(cloudSignInWithGoogle)}>Mit Google anmelden</button></>:<button disabled={busy} onClick={()=>void run(async()=>{const env=await cloudDownload(uid);if(cloudUid()!==uid)return;if(env){setSources(s=>[...s.filter(x=>!x.uid),{label:'Cloud-Sicherung',env,uid}]);setSelected(0);setStatus('Cloud-Sicherung gefunden.');
 try{const generations=await cloudGenerations(uid);if(cloudUid()===uid)setSources(s=>[...s,...generations.map(g=>({label:'Cloud '+new Date(g.createdAt).toLocaleString(),env:g.envelope,uid,chunkId:g.envelope?undefined:g.id}))]);}catch{setStatus('Aktuelle Sicherung gefunden. Weitere Generationen nicht lesbar.');}}else setStatus('Keine Cloud-Sicherung gefunden.');})}>Cloud-Sicherung suchen</button>}</>}
 <label>Verschlüsselte Sicherungsdatei<input type="file" accept=".parola" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)void run(async()=>{setSources(s=>[...s,{label:'Sicherungsdatei',env:null,file}]);setSelected(sources.length);});}}/></label>
 {sources.length>0&&<><select disabled={busy} value={selected} onChange={e=>{setSelected(Number(e.target.value));setClear(null);setOpenedEnvelope(null);setRevealed(null);}}>{sources.map((s,i)=><option key={i} value={i}>{s.label}</option>)}</select><input type="password" aria-label="Ursprüngliches Master-Passwort" value={password} onChange={e=>setPassword(e.target.value)}/><button disabled={busy||!password} onClick={()=>void run(async()=>{const s=sources[selected],generation=epoch.current;if(!s||s.uid&&s.uid!==cloudUid())throw Error();try{const env=s.env??(s.uid&&s.chunkId?await loadCloudGeneration(s.uid,s.chunkId):null);let v:VaultData;let opened=env;if(s.file){v=await readBackupFile(s.file,password);const salt=newSalt();opened=await encryptVault(v,await deriveVaultKey(password,salt),salt);}else{if(!env)throw Error();v=await decryptVault(env,await deriveVaultKey(password,env.salt));}if(!document.hidden&&generation===epoch.current&&(!s.uid||s.uid===cloudUid())){setOpenedEnvelope(opened);setClear(v);}}finally{setPassword('');}})}>Schreibgeschützt öffnen</button></>}
 {status&&<p role="status">{status}</p>}
 {clear&&<><button disabled={busy||!clear.entries.length} onClick={()=>void run(activate)}>Geprueften Stand ausdruecklich uebernehmen</button><p>{clear.entries.length} Einträge gefunden</p>{clear.entries.map((e,i)=><details key={i}><summary>{e.title}</summary><p>{e.username} {e.email}</p><button onClick={()=>setRevealed(revealed===String(i)?null:String(i))}>Passwort anzeigen / verbergen</button>{revealed===String(i)&&<><p>{e.password}</p>{e.fields?.map((f,j)=><p key={j}>{f.label}: {f.value}</p>)}</>}</details>)}</>}
 <button disabled={busy} onClick={onClose}>Notfallzugriff schließen</button></section>;
}
