import {useEffect,useRef,useState} from 'react';
import {configured,uid,observe,login,google,logout,download,generations,metadata} from './recoveryCloud';
import {verifyCloudVault} from './cloudSafety';
import type {EncryptedEnvelope} from './crypto';
import type {VaultData} from './types';

export default function BrowserRecovery(){
 const [owner,setOwner]=useState<string|null>(null),[email,setEmail]=useState(''),[account,setAccount]=useState('');
 const [master,setMaster]=useState(''),[data,setData]=useState<VaultData|null>(null),[status,setStatus]=useState('');
 const [busy,setBusy]=useState(false),[reveal,setReveal]=useState<number|null>(null);
 const [sources,setSources]=useState<{label:string;envelope:EncryptedEnvelope}[]>([]),[selected,setSelected]=useState(0);
 const [accountInfo,setAccountInfo]=useState<Awaited<ReturnType<typeof metadata>>|null>(null);
 const epoch=useRef(0),running=useRef(false);
 function lock(){epoch.current++;setData(null);setReveal(null);setMaster('');setAccount('');}
 useEffect(()=>{
   const off=observe(id=>{lock();setSources([]);setSelected(0);setAccountInfo(null);setOwner(id);});
   const hide=()=>{if(document.hidden)lock();};
   const timer=window.setInterval(lock,120000);
   document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',lock);
   return()=>{epoch.current++;off();clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',lock);};
 },[]);
 async function run(fn:()=>Promise<void>){
   if(running.current)return;
   running.current=true;setBusy(true);setStatus('');
   try{await fn();}catch{setStatus('Zugriff fehlgeschlagen. Sicherung und Zugangsdaten prüfen.');}
   finally{running.current=false;setBusy(false);setAccount('');setMaster('');}
 }
 async function scan(){
   if(!owner)return;
   const generation=epoch.current;
   const info=await metadata(owner);
   const current=await download(owner);
   const older=await generations(owner);
   if(generation!==epoch.current||uid()!==owner||document.hidden)return;
   const found=[...(current?[{label:'Aktuelle Cloud-Sicherung',envelope:current}]:[]),
     ...older.map(g=>({label:'Cloud-Sicherung '+new Date(g.createdAt).toLocaleString(),envelope:g.envelope}))];
   setAccountInfo(info);setSources(found);setSelected(0);setStatus(found.length+' Sicherungen gefunden.');
 }
 async function open(){
   if(!owner||!sources[selected])return;
   const generation=epoch.current;
   setData(null);setReveal(null);
   const clear=await verifyCloudVault(sources[selected].envelope,master);
   if(generation===epoch.current&&uid()===owner&&!document.hidden)setData(clear);
 }
 return <main className="lock-layout"><section className="lock-card gate-form">
   <h1>Parola Notfallzugriff</h1>
   <p>Nur lesender Cloud-Zugriff. Passwörter werden nur im Arbeitsspeicher entschlüsselt.</p>
   {!configured?<p>Firebase nicht konfiguriert.</p>:!owner?<>
     <label>Konto E-Mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
     <label>Konto Passwort<input type="password" value={account} onChange={e=>setAccount(e.target.value)}/></label>
     <button disabled={busy} onClick={()=>void run(()=>login(email,account))}>Anmelden</button>
     <button disabled={busy} onClick={()=>void run(google)}>Mit Google anmelden</button>
   </>:<>
     <button onClick={()=>{lock();void logout().catch(()=>setStatus('Abmeldung fehlgeschlagen.'));}}>Abmelden</button>
     <button disabled={busy} onClick={()=>void run(scan)}>Cloud-Sicherungen suchen</button>
     {accountInfo&&<p>Angemeldete UID {accountInfo.uid}. Aktuelle Sicherung {accountInfo.exists?
       (accountInfo.updatedAt?new Date(accountInfo.updatedAt).toLocaleString():'vorhanden'):'fehlt'}.
       {' '}Geladene ältere Generationen {accountInfo.generations} (maximal 30).</p>}
     {sources.length>0&&<>
       <label>Sicherung<select value={selected} disabled={busy} onChange={e=>{lock();setSelected(Number(e.target.value));}}>
         {sources.map((s,i)=><option key={i} value={i}>{s.label}</option>)}
       </select></label>
       <label>Master-Passwort<input type="password" value={master} onChange={e=>setMaster(e.target.value)}/></label>
       <button disabled={busy||!master} onClick={()=>void run(open)}>Sicherung öffnen</button>
     </>}
     <button onClick={lock}>Sperren</button>
   </>}
   {status&&<p role="status">{status}</p>}
   {data&&<><p>{data.entries.length} Einträge</p>{data.entries.map((e,i)=><details key={i}>
     <summary>{e.title}</summary><p>{e.username} {e.email}</p>
     <button onClick={()=>setReveal(reveal===i?null:i)}>Passwort anzeigen / verbergen</button>
     {reveal===i&&<><p>{e.password}</p>{e.fields?.map((f,j)=><p key={j}>{f.label}: {f.value}</p>)}</>}
   </details>)}</>}
 </section></main>;
}
