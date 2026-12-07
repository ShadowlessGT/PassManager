import { useState } from 'react';
import { Clipboard } from '@capacitor/clipboard';
import { ClipboardPaste, FileText, Trash2, Eye, EyeOff, Plus, ScanText } from 'lucide-react';
import { blankEntry, makeField, validateEntryFields } from './types';
import type { VaultEntry } from './types';
import { SMART_TEXT_LIMIT, suggestCredentials } from './smartImport';
import type { SmartSuggestion } from './smartImport';
import { skipDuplicates } from './importer';
import { readLocalPdf } from './localPdfText';

export default function SmartImportPanel({existing, onImport, onClose, onBusy}: {
  existing: VaultEntry[];
  onImport: (entries: VaultEntry[]) => Promise<void>;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const [raw,setRaw] = useState('');
  const [suggestions,setSuggestions] = useState<SmartSuggestion[]>([]);
  const [error,setError] = useState('');
  const [note,setNote] = useState('');
  const [busy,setBusy] = useState(false);
  const [revealed,setRevealed] = useState<string[]>([]);
  const [showRaw,setShowRaw] = useState(false);
  function working(value: boolean) { setBusy(value); onBusy(value); }
  function analyze(value: string, extra = '') {
    setError(''); setSuggestions([]); setRevealed([]); setNote('');
    try {
      const result = suggestCredentials(value);
      setSuggestions(result.suggestions);
      setNote([extra, result.ignored ? result.ignored + ' nicht eindeutig zuordenbare Zeilen wurden nicht übernommen.' : '', 'Bitte jeden Vorschlag prüfen und ausdrücklich auswählen.'].filter(Boolean).join(' '));
      if (!result.suggestions.length) setError('Keine eindeutig erkennbaren Zugangsdaten. Du kannst einen Eintrag manuell ergänzen.');
    } catch { setError('Text konnte nicht analysiert werden. Bitte in kleinere Abschnitte aufteilen.'); }
  }
  async function paste() {
    working(true); setError('');
    try {
      const result = await Clipboard.read();
      if (result.type !== 'text/plain') { setError('Die Zwischenablage enthält keinen Klartext. Bitte Text kopieren oder eine Datei auswählen.'); return; }
      if (result.value.length > SMART_TEXT_LIMIT) {setError('Der Text ist zu lang. Bitte in kleinere Abschnitte aufteilen.');return;}
      setRaw(result.value); setShowRaw(false); analyze(result.value);
    } catch { setError('Zwischenablage nicht lesbar. Bitte den Text direkt einfügen.'); }
    finally { working(false); }
  }
  async function read(file: File) {
    working(true); setError(''); setNote(''); setSuggestions([]); setRaw(''); setShowRaw(false); setRevealed([]);
    try {
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const result = await readLocalPdf(file);
        setRaw(result.text); analyze(result.text, result.emptyPages ? result.emptyPages + ' Seiten ohne erkennbaren Text wurden nicht ausgewertet.' : '');
      } else {
        if (!file.name.toLowerCase().endsWith('.txt') || file.size > 1_000_000) throw new Error('Bitte eine TXT-Datei bis 1 MB oder PDF auswählen.');
        const value = await file.text();
        if (value.length > SMART_TEXT_LIMIT) throw new Error('Text zu lang. Bitte aufteilen.');
        setRaw(value); analyze(value);
      }
    } catch (reason) { setError(reason instanceof Error && /^(PDF zu groß|PDF hat|PDF enthält|Kein durchsuchbarer|Bitte eine TXT|Text zu lang)/u.test(reason.message) ? reason.message : 'Datei konnte nicht lokal gelesen werden. Geschützte oder beschädigte PDFs bitte vorher lokal öffnen und als Text exportieren.'); }
    finally { working(false); }
  }
  function update(id: string, change: (item: SmartSuggestion) => SmartSuggestion) {
    setSuggestions(old => old.map(item => item.entry.id === id ? change(item) : item));
  }
  const picked = suggestions.filter(s => s.selected).map(s => s.entry);
  const invalid = picked.some(e => !e.title.trim() || !(e.username || e.email || e.password || e.website || e.fields?.some(f=>f.value)) || validateEntryFields(e.fields || []) !== null);
  const checked = skipDuplicates(existing, picked);
  const [skipExisting,setSkipExisting] = useState(true);
  const pending = skipExisting ? checked.fresh : picked;
  async function save() {
    if (busy || invalid || !pending.length) return;
    working(true); setError('');
    try {
      await onImport(pending.map(e => ({...e, title:e.title.trim(), passwordChangedAt:e.password ? Date.now() : undefined})));
      setRaw(''); setSuggestions([]); setRevealed([]); onClose();
    } catch {setError('Import fehlgeschlagen. Die Vorschläge wurden nicht verworfen.');}
    finally {working(false);}
  }
  return <div className="smart-import">
    <p className="settings-note">Text, OneNote-Kopien und durchsuchbare PDFs werden ausschließlich lokal analysiert. Keine Daten werden zur Erkennung hochgeladen.</p>
    <button className="secondary-btn" type="button" disabled={busy} onClick={()=>void paste()}><ClipboardPaste size={18}/> Zwischenablage analysieren</button>
    <label className="import-drop"><FileText size={18}/> Text- oder PDF-Datei auswählen
      <input aria-label="Text- oder PDF-Datei auswählen" type="file" accept=".txt,.pdf,text/plain,application/pdf" disabled={busy} onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void read(file);}}/>
      <small>TXT bis 1 MB, PDF bis 10 MB / 50 Seiten. Gescannte PDF-Seiten benötigen Bilderkennung.</small>
    </label>
    <button type="button" className="secondary-btn" disabled={busy} onClick={()=>setShowRaw(!showRaw)}>{showRaw?'Text verbergen':'Text eingeben / bearbeiten'}</button>
    {showRaw && <label>Text (enthält möglicherweise Passwörter)<textarea rows={7} maxLength={SMART_TEXT_LIMIT} autoComplete="off" autoCorrect="off" spellCheck={false} value={raw} disabled={busy} onChange={e=>{setRaw(e.target.value);setSuggestions([]);setNote('');setError('');}}/></label>}
    <button type="button" className="secondary-btn" disabled={busy || !raw.trim()} onClick={()=>{analyze(raw);setShowRaw(false);}}><ScanText size={18}/> Text analysieren</button>
    {busy && <p role="status">Lokale Verarbeitung läuft…</p>}
    {error && <p className="error-box" role="alert">{error}</p>}
    {note && <p className="settings-note" role="status">{note}</p>}
    {suggestions.length>0 && <strong>{suggestions.length} Eintragsvorschläge – {picked.length} ausgewählt</strong>}
    {suggestions.map(({entry,selected,uncertain},i)=><section className="smart-import-card" key={entry.id}>
      <div className="smart-import-heading">
        <label className="check-line"><input type="checkbox" checked={selected} disabled={busy} onChange={e=>update(entry.id,s=>({...s,selected:e.target.checked}))}/> Vorschlag {i+1} übernehmen</label>
        <button type="button" className="icon-btn" aria-label={'Vorschlag '+(i+1)+' löschen'} disabled={busy} onClick={()=>{setSuggestions(old=>old.filter(s=>s.entry.id!==entry.id));setRevealed(old=>old.filter(id=>id!==entry.id));}}><Trash2 size={18}/></button>
      </div>
      {uncertain && <p className="settings-note">Zuordnung unsicher – bitte besonders prüfen.</p>}
      {([{key:'title',label:'Name / Dienst'},{key:'username',label:'Benutzername'},{key:'email',label:'E-Mail'},{key:'website',label:'Website'},{key:'password',label:'Passwort'}] as const).map(f=><label key={f.key}>{f.label}
        <input type={f.key==='password'&&!revealed.includes(entry.id)?'password':'text'} autoComplete="off" autoCorrect="off" spellCheck={false} disabled={busy} value={entry[f.key]} onChange={e=>{const value=e.target.value;update(entry.id,s=>({...s,entry:{...s.entry,[f.key]:value}}));}}/>
      </label>)}
      <label>PIN<input type={revealed.includes(entry.id)?'text':'password'} inputMode="numeric" autoComplete="off" disabled={busy} value={entry.fields?.find(f=>f.kind==='pin')?.value || ''} onChange={e=>{const value=e.target.value;update(entry.id,s=>({...s,entry:{...s.entry,fields:value?[makeField('PIN','pin',value)]:[]}}));}}/></label>
      <button type="button" className="secondary-btn" disabled={busy} onClick={()=>setRevealed(old=>old.includes(entry.id)?old.filter(id=>id!==entry.id):[...old,entry.id])}>{revealed.includes(entry.id)?<EyeOff size={17}/>:<Eye size={17}/>} Geheimnisse {revealed.includes(entry.id)?'verbergen':'anzeigen'}</button>
    </section>)}
    <button type="button" className="secondary-btn" disabled={busy || suggestions.length>=200} onClick={()=>setSuggestions(old=>[...old,{entry:blankEntry(),selected:false,uncertain:true}])}><Plus size={18}/> Eintrag manuell ergänzen</button>
    <label className="check-line"><input type="checkbox" checked={skipExisting} disabled={busy} onChange={e=>setSkipExisting(e.target.checked)}/> Mögliche Dubletten überspringen ({checked.duplicates})</label>
    {invalid && <p className="error-box">Ausgewählte Einträge benötigen einen Namen und gültige Zugangsdaten. PIN nur mit Ziffern.</p>}
    <button className="primary-btn" type="button" disabled={busy || invalid || !pending.length} onClick={()=>void save()}>{pending.length} ausgewählte Einträge sicher importieren</button>
  </div>;
}

