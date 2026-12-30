import {useState} from 'react';
import {cloudAccountMethods,cloudLinkMethod,cloudUnlinkMethod,type AccountMethod} from './cloud';

const label=(m:AccountMethod)=>m==='password'?'E-Mail und Passwort':'Google';
export function AccountMethods() {
  const [methods,setMethods]=useState(cloudAccountMethods),[reauth,setReauth]=useState<AccountMethod>('password');
  const [password,setPassword]=useState(''),[newPassword,setNewPassword]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const current=methods.includes(reauth)?reauth:methods[0];
  async function act(method:AccountMethod,remove:boolean) {
    if(!current || busy)return;
    setBusy(true);setMessage('');
    try{
      if(remove)await cloudUnlinkMethod(method,methods.find(m=>m!==method)!,password);
      else await cloudLinkMethod(method,current,password,newPassword);
      setMethods(cloudAccountMethods());setMessage('Anmeldemethoden aktualisiert. Die Konto-UID bleibt erhalten.');
    }catch(error){
      const code=(error as {code?:string}).code;
      setMessage(code==='auth/credential-already-in-use'||code==='auth/email-already-in-use'
        ?'Diese Methode gehört bereits zu einem anderen Konto. Konten werden nicht zusammengeführt.'
        :'Änderung nicht bestätigt. Bitte Anmeldung und Verbindung prüfen.');
    }finally{setPassword('');setNewPassword('');setBusy(false);}
  }
  return <details className="settings-card"><summary>Verbundene Anmeldemethoden</summary>
    <p>Aktuell {methods.map(label).join(', ')||'unbekannt'}. Das Master-Passwort bleibt getrennt.</p>
    <label>Erneut bestätigen mit<select value={current??''} onChange={e=>setReauth(e.target.value as AccountMethod)}>
      {methods.map(m=><option key={m} value={m}>{label(m)}</option>)}</select></label>
    {current==='password'&&<label>Kontopasswort<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}
    {!methods.includes('password')&&<label>Neues Kontopasswort<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>}
    {(['password','google.com'] as const).map(m=><div key={m}>
      {methods.includes(m)?<button type="button" className="secondary-btn" disabled={busy||methods.length<2||current===m||(current==='password'&&!password)}
        onClick={()=>void act(m,true)}>Verknüpfung {label(m)} entfernen</button>:
        <button type="button" className="secondary-btn" disabled={busy||!current||(current==='password'&&!password)||(m==='password'&&newPassword.length<6)}
          onClick={()=>void act(m,false)}>Mit {label(m)} verknüpfen</button>}
    </div>)}
    {methods.length<2&&<p>Mindestens eine weitere Methode ist vor dem Entfernen erforderlich.</p>}
    {message&&<p role="status">{message}</p>}
  </details>;
}
