import {useEffect,useRef,useState} from 'react';
import {Check,Eye,EyeOff,Network,Plus,QrCode,ScanLine,Wifi,X} from 'lucide-react';
import type {VaultEntry} from './types';
import {emptyNetwork,isNetworkEntry,makeNetworkEntry,networkDraft,parseWifiQr,validateNetwork,wifiQrPayload} from './networkEntries';
import type {NetworkDraft,NetworkKind,WifiSecurity} from './networkEntries';
import {currentWifi,supportsCurrentWifi} from './networkNative';
import VaultModal from './VaultModal';

export default function NetworkPanel({entries,initial,prefill,autoDetect,onAutoDetectChange,onSave,onClose}:{
 entries:VaultEntry[];initial?:VaultEntry;prefill?:{ssid:string;security:WifiSecurity};autoDetect:boolean;onAutoDetectChange:(enabled:boolean)=>void;onSave:(e:VaultEntry)=>Promise<void>;onClose:()=>void;
}){
 const [selected,setSelected]=useState<VaultEntry|undefined>(initial);
 const [draft,setDraft]=useState<NetworkDraft>(initial?networkDraft(initial):prefill?{...emptyNetwork(),name:prefill.ssid,ssid:prefill.ssid,security:prefill.security}:emptyNetwork());
 const [editing,setEditing]=useState(Boolean(initial||prefill));
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState('');
 const [visible,setVisible]=useState(false),[qr,setQr]=useState(''),[qrText,setQrText]=useState('');
 const [candidate,setCandidate]=useState<{ssid:string;security:WifiSecurity}|null>(null);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true; if(!initial&&!prefill&&autoDetect&&supportsCurrentWifi())void currentWifi(false).then(info=>{
   if(mounted.current&&info.status==='ok'&&info.ssid&&!entries.some(e=>isNetworkEntry(e)&&networkDraft(e).ssid===info.ssid))setCandidate({ssid:info.ssid,security:info.security??'unknown'});
 });return()=>{mounted.current=false;};},[]);
 function update<K extends keyof NetworkDraft>(key:K,value:NetworkDraft[K]){setDraft(d=>({...d,[key]:value}));setQr('');setError('');}
 function open(entry?:VaultEntry,kind:NetworkKind='wifi'){setSelected(entry);setDraft(entry?networkDraft(entry):emptyNetwork(kind));setEditing(true);setVisible(false);setQr('');setQrText('');setError('');setNote('');}
 function takeWifi(ssid:string,security:WifiSecurity){
   const existing=entries.find(e=>isNetworkEntry(e)&&networkDraft(e).kind==='wifi'&&networkDraft(e).ssid===ssid);
   if(existing){open(existing);setNote('Dieses WLAN ist bereits gespeichert.');}
   else{open();setDraft({...emptyNetwork(),ssid,name:ssid,security});setNote('SSID erkannt. Passwort manuell ergänzen oder QR-Code importieren.');}
   setCandidate(null);
 }
 async function detect(){
   setBusy(true);setError('');setNote('');
   try{
     const info=await currentWifi(true);if(!mounted.current)return;
     if(info.status==='ok'&&info.ssid)takeWifi(info.ssid,info.security??'unknown');
     else setError(info.status==='permission'?'Für die SSID benötigt Android eine Standortberechtigung. Alternativ WLAN manuell oder per QR-Code hinzufügen.':info.status==='disconnected'?'Kein WLAN verbunden.':'WLAN-Name nicht verfügbar. Prüfe Standortfreigabe und WLAN oder verwende den QR-Code.');
   }finally{if(mounted.current)setBusy(false);}
 }
 function acceptQr(text:string){
   try{
     const parsed=parseWifiQr(text.trim());
     const existing=entries.find(e=>isNetworkEntry(e)&&networkDraft(e).kind==='wifi'&&networkDraft(e).ssid===parsed.ssid);
     open(existing);setDraft(existing?{...networkDraft(existing),...parsed,name:existing.title,router:networkDraft(existing).router,username:existing.username}:parsed);
     setNote('WLAN-QR-Code erkannt. Bitte Angaben prüfen und ausdrücklich speichern.');
   }catch{setError('Kein gültiger unterstützter WLAN-QR-Code erkannt.');}
 }
 async function scan(file:File){
   setBusy(true);setError('');setQr('');
   let bitmap:ImageBitmap|undefined;
   try{
     if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10_000_000)throw Error();
     bitmap=await createImageBitmap(file);
     if(bitmap.width*bitmap.height>40_000_000)throw Error();
     const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
     const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
     const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error();
     ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
     const data=ctx.getImageData(0,0,canvas.width,canvas.height);
     const {default:jsQR}=await import('jsqr');
     const found=jsQR(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'});
     ctx.clearRect(0,0,canvas.width,canvas.height);
     if(!found)throw Error();
     if(mounted.current)acceptQr(found.data);
   }catch{if(mounted.current)setError('Kein WLAN-QR-Code im Bild erkannt. Nutze ein scharfes PNG-, JPG- oder WebP-Bild bis 10 MB.');}
   finally{bitmap?.close();if(mounted.current)setBusy(false);}
 }
 async function showQr(){
   if(qr){setQr('');return;}
   setBusy(true);setError('');
   try{const payload=wifiQrPayload(draft);const {default:QRCode}=await import('qrcode');const image=await QRCode.toDataURL(payload,{width:320,margin:4,errorCorrectionLevel:'M'});if(mounted.current)setQr(image);}
   catch{if(mounted.current)setError('QR-Code nicht verfügbar. Bitte Sicherheit und Passwort prüfen.');}
   finally{if(mounted.current)setBusy(false);}
 }
 async function save(){
   if(busy)return;const invalid=validateNetwork(draft);if(invalid){setError(invalid);return;}
   if(!selected&&entries.some(e=>isNetworkEntry(e)&&networkDraft(e).kind==='wifi'&&draft.kind==='wifi'&&networkDraft(e).ssid===draft.ssid)){setError('SSID ist bereits gespeichert. Öffne den vorhandenen Eintrag.');return;}
   setBusy(true);setError('');
   try{await onSave(makeNetworkEntry(draft,selected));if(mounted.current)onClose();}
   catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Speichern fehlgeschlagen.');}
   finally{if(mounted.current)setBusy(false);}
 }
 const networks=entries.filter(isNetworkEntry);
 return <VaultModal className="overlay network-overlay" label="WLAN und Netzwerk" freezePage onClose={()=>{if(!busy)onClose();}}>
  <section className="sheet import-sheet network-sheet">
   <header className="sheet-header"><Wifi size={22}/><h2>WLAN &amp; Netzwerk</h2><button className="icon-btn" type="button" disabled={busy} onClick={onClose} aria-label="Schließen"><X size={20}/></button></header>
   <div className="editor-form network-form">
    {!editing&&<>
     <p className="settings-note">Netzwerkzugänge separat und verschlüsselt verwalten. Android gibt gespeicherte WLAN-Passwörter nicht an Parola weiter.</p>
     {candidate&&<div className="info-panel"><Wifi size={20}/><div><strong>Neues WLAN erkannt</strong><p>{candidate.ssid}</p><button className="secondary-btn" onClick={()=>takeWifi(candidate.ssid,candidate.security)}>Eintrag vorbereiten</button><button className="text-btn" onClick={()=>setCandidate(null)}>Ignorieren</button></div></div>}
     {supportsCurrentWifi()&&<label className="check-line"><input type="checkbox" checked={autoDetect} disabled={busy} onChange={e=>onAutoDetectChange(e.target.checked)}/> Neues WLAN beim Öffnen des entsperrten Tresors vorschlagen (nach Berechtigung)</label>}
     <div className="network-list">{networks.map(e=><button type="button" className="secondary-btn network-row" key={e.id} onClick={()=>open(e)}>{e.icon==='wifi'?<Wifi size={20}/>:<Network size={20}/>}<span>{e.title}<small>{e.icon==='wifi'?'WLAN':'LAN / Netzwerk'}</small></span></button>)}</div>
     <button className="primary-btn" type="button" onClick={()=>open()}><Plus size={18}/> WLAN hinzufügen</button>
     <button className="secondary-btn" type="button" onClick={()=>open(undefined,'lan')}><Network size={18}/> LAN / Netzwerk hinzufügen</button>
    </>}
    {supportsCurrentWifi()&&(!editing||draft.kind==='wifi')&&<><p className="settings-note">Nur auf Wunsch: Android verlangt für den WLAN-Namen ggf. die genaue Standortberechtigung. Parola erfasst keine Standortkoordinaten.</p><button type="button" className="secondary-btn" disabled={busy} onClick={()=>void detect()}><Wifi size={18}/> Aktuelles WLAN übernehmen</button></>}
    {(!editing||draft.kind==='wifi')&&<>
     <label className="import-drop"><ScanLine size={18}/> WLAN-QR-Code aus Bild importieren<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} aria-label="WLAN-QR-Bild auswählen" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void scan(file);}}/><small>WLAN in Android-Einstellungen teilen, QR-Code als Screenshot oder Bild auswählen.</small></label>
     <label>WLAN-QR-Text (optional)<input type="password" autoComplete="off" spellCheck={false} value={qrText} disabled={busy} placeholder="WIFI:..." onChange={e=>setQrText(e.target.value)}/></label>
     <button type="button" className="secondary-btn" disabled={busy||!qrText} onClick={()=>acceptQr(qrText)}>QR-Text analysieren</button>
    </>}
    {editing&&<>
     <div className="form-section-title">{draft.kind==='wifi'?'WLAN-Daten':'LAN / Netzwerk-Daten'}</div>
     <label>Name<input value={draft.name} disabled={busy} maxLength={120} onChange={e=>update('name',e.target.value)}/></label>
     {draft.kind==='wifi'&&<>
      <label>SSID (WLAN-Name)<input value={draft.ssid} disabled={busy} autoComplete="off" spellCheck={false} onChange={e=>{const value=e.target.value;setDraft(d=>({...d,ssid:value,name:d.name===d.ssid||!d.name?value:d.name}));setQr('');}}/></label>
      <label>Sicherheit<select value={draft.security} disabled={busy} onChange={e=>{const security=e.target.value as WifiSecurity;setDraft(d=>({...d,security,password:security==='nopass'?'':d.password}));setQr('');}}><option value="unknown">Unbekannt</option><option value="WPA">WPA / WPA2 / WPA3-Übergang</option><option value="SAE">WPA3 (SAE)</option><option value="WEP">WEP (unsicher)</option><option value="nopass">Offen (ohne Passwort)</option></select></label>
      <label className="check-line"><input type="checkbox" checked={draft.hidden} disabled={busy} onChange={e=>update('hidden',e.target.checked)}/> Verborgenes WLAN</label>
     </>}
     {draft.kind==='lan'&&<label>Benutzername<input value={draft.username} disabled={busy} autoComplete="off" onChange={e=>update('username',e.target.value)}/></label>}
     {(draft.kind==='lan'||draft.security!=='nopass')&&<label>{draft.kind==='wifi'?'WLAN-Passwort':'Passwort'}<div className="field-with-actions"><input type={visible?'text':'password'} autoComplete="new-password" spellCheck={false} value={draft.password} disabled={busy} onChange={e=>update('password',e.target.value)}/><button type="button" className="field-action" aria-label="Passwort anzeigen oder verbergen" onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></div></label>}
     <label>Router / IP / Netzwerkadresse (optional)<input value={draft.router} disabled={busy} placeholder="192.168.178.1" onChange={e=>update('router',e.target.value)}/></label>
     {draft.kind==='wifi'&&<><button type="button" className="secondary-btn" disabled={busy} onClick={()=>void showQr()}><QrCode size={18}/> {qr?'QR-Code verbergen':'WLAN-QR-Code anzeigen'}</button>{qr&&<div className="network-qr"><p>Dieser Code enthält dein WLAN-Passwort. Nur vertrauenswürdigen Personen zeigen.</p><img src={qr} alt="WLAN-Zugangs-QR-Code" width={320} height={320}/></div>}</>}
     <div className="sheet-actions"><button type="button" className="secondary-btn" disabled={busy} onClick={()=>{setEditing(false);setSelected(undefined);setDraft(emptyNetwork());setQr('');setQrText('');setError('');setNote('');}}>Zur Übersicht</button><button type="button" className="primary-btn" disabled={busy} onClick={()=>void save()}><Check size={18}/> Sicher speichern</button></div>
    </>}
    {busy&&<p role="status">Lokale Verarbeitung…</p>}{error&&<p className="error-box" role="alert">{error}</p>}{note&&<p className="settings-note" role="status">{note}</p>}
   </div>
  </section>
 </VaultModal>;
}
