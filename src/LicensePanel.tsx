import { useEffect, useState } from 'react';
import { Gift, ShieldCheck } from 'lucide-react';
import PlayBillingPanel from './PlayBillingPanel';
import { cloudConfigured } from './cloud';
import { adminCreateCodes, isAdmin, redeemGiftCode } from './license';
import type { LicenseStatus } from './license';
import { cloudUid } from './cloud';

export default function LicensePanel({ compact = false, purchaseOnly = false, onAccount, accountUid, grant, checking=false }: { compact?: boolean; purchaseOnly?: boolean; onAccount?:()=>void; accountUid:string|null; grant?:LicenseStatus; checking?:boolean }) {
  const loggedIn=Boolean(accountUid);
  const licenseActive=grant?.active===true&&(grant.expiresAt===null||grant.expiresAt>Date.now());
  const info=licenseActive?(grant.cached?'Ultra aktiv · zuletzt bestätigt (offline)':grant.lifetime?'Ultra dauerhaft aktiv':'Ultra bis '+new Date(grant.expiresAt!).toLocaleDateString('de-DE')):checking?'Lizenz wird geprüft …':grant?'Keine aktive Ultra-Lizenz':'Lizenzstatus derzeit nicht verfügbar.';
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [count, setCount] = useState(1);
  const [days, setDays] = useState(0);
  const [generated, setGenerated] = useState<string[]>([]);

  useEffect(() => {
    let alive=true;
    setAdmin(false);setGenerated([]);setCode('');setStatus('');
    if(cloudConfigured&&accountUid&&!compact&&!purchaseOnly){
      void isAdmin().then(value=>{if(alive&&cloudUid()===accountUid)setAdmin(value);}).catch(()=>{});
    }
    return()=>{alive=false;};
  },[accountUid,compact,purchaseOnly]);

  async function redeem() {
    setBusy(true); setStatus('');
    try {
      const uid=accountUid;
      await redeemGiftCode(code.trim());
      if(cloudUid()!==uid)return;
      setCode(''); window.dispatchEvent(new Event('parola-license-changed'));
      setStatus('Freischaltcode erfolgreich eingelöst.');
    } catch { setStatus('Einlösen fehlgeschlagen. Code, Login und Firebase App Check prüfen.'); }
    finally { setBusy(false); }
  }

  async function create() {
    setBusy(true); setStatus('');
    try {
      const uid=accountUid;
      const codes=await adminCreateCodes(count, days);
      if(cloudUid()!==uid)return;
      setGenerated(codes);
      setStatus('Codes erstellt. Jetzt sicher aufbewahren – nur einmal sichtbar.');
    } catch { setStatus('Code-Erstellung fehlgeschlagen. Admin-Rolle und App Check prüfen.'); }
    finally { setBusy(false); }
  }

  if (!cloudConfigured) return compact ? null : <p className="settings-note">Freischaltungen sind vorbereitet, aber Firebase ist noch nicht konfiguriert.</p>;

  return <section className={compact ? 'license-compact' : purchaseOnly ? 'license-purchase-inline' : 'settings-card'}>
    <div className="settings-heading"><span className="settings-icon"><Gift size={21}/></span><div>
      <h2>{compact ? 'Freischaltcode vorhanden?' : purchaseOnly ? 'Bilder mit Parola Ultra freischalten' : 'Parola Ultra & Freischaltcodes'}</h2>
      <p>{purchaseOnly ? 'Einmalig über Google Play freischalten oder einen vorhandenen Geschenkcode einlösen.' :
        'Ultra kaufen, wiederherstellen oder Geschenkcode einlösen.'}</p>
    </div></div>
    {!compact && <PlayBillingPanel loggedIn={loggedIn} alreadyUltra={licenseActive}/>}
    {!loggedIn ? <div className="account-signin-hint">{purchaseOnly&&<p className="settings-note">Ein Parola-Konto gilt für Ultra, Geschenkcodes und Cloud-Sicherungen.</p>}{onAccount&&<button type="button" className="secondary-btn" onClick={onAccount}>{purchaseOnly?'Zum Konto':'Zur Anmeldung'}</button>}</div> : <>
      <p className="settings-note"><ShieldCheck size={15}/> {info || 'Lizenz wird geprüft'}</p>
      <div className="code-entry"><input aria-label="Freischaltcode" placeholder="PM-..." maxLength={48} autoComplete="off" value={code} onChange={e => setCode(e.target.value)}/><button className="primary-btn" type="button" disabled={busy || !code.trim()} onClick={() => void redeem()}>Einlösen</button></div>
      {admin && !compact && !purchaseOnly && <div className="admin-code-panel">
        <h3>Admin · kostenlose Freischaltcodes</h3>
        <p className="settings-note">Einmalcodes, für 30 Tage einlösbar. 0 Tage Laufzeit ergibt Lifetime.</p>
        <div className="admin-controls">
          <label>Anzahl<input type="number" min={1} max={25} value={count} onChange={e => setCount(Number(e.target.value))}/></label>
          <label>Laufzeit (Tage)<input type="number" min={0} max={365} value={days} onChange={e => setDays(Number(e.target.value))}/></label>
          <button className="secondary-btn" type="button" disabled={busy || count < 1 || count > 25 || days < 0 || days > 365} onClick={() => void create()}>Codes erstellen</button>
        </div>
        {generated.length > 0 && <textarea className="generated-codes" readOnly aria-label="Erstellte Codes – einmalig anzeigen" rows={Math.min(8,generated.length+1)} value={generated.join('\n')}/>}
      </div>}
    </>}
    {status && <p role="status" className="settings-note">{status}</p>}
    {!compact && !purchaseOnly && <p className="settings-note">Einmaliger Kauf über Google Play. Geschenkcodes können kostenlos eingelöst werden.</p>}
  </section>;
}
