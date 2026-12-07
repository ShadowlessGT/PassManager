import {useBackLayer} from './backNavigation';
import { useEffect, useRef, useState } from 'react';
import {
  nativePasswordSafeSupported, openEncryptedPasswordSafe, mapPasswordSafeDatabase,
  loadPasswordSafeImage, finishPasswordSafeImport
} from './passwordSafeDb';
import type { ChangeEvent } from 'react';
import { ArrowDownToLine, Check, FileSpreadsheet, ShieldCheck, X } from 'lucide-react';
import type { VaultEntry } from './types';
import { loadImportFile, skipDuplicates } from './importer';
import type { ImportPreview } from './importer';
import SmartImportPanel from './SmartImportPanel';

const SMART_SOURCE = 'Intelligenter Import (Text / PDF)';
const IMPORT_SOURCES = [
  [SMART_SOURCE, 'Text, OneNote und PDF lokal analysieren und Zugangsdaten einzeln bestätigen'],
  ['Google Passwortmanager', 'CSV-Export aus Chrome bzw. Google Passwortmanager'],
  ['Password Safe', 'Verschlüsselte .db-Datenbank mit bisherigem Master-Passwort direkt auf Android öffnen oder CSV importieren'],
  ['iCloud Schlüsselbund', 'CSV-Export aus Apple Passwörter / Safari'],
  ['Bitwarden', 'Unverschlüsselten CSV-Export wählen, nicht JSON mit Kryptografie'],
  ['KeePass', 'Als CSV exportieren – .kdbx ist hier nicht direkt entschlüsselbar'],
  ['1Password', 'CSV-Export verwenden – verschlüsselte .1pux nicht direkt importierbar'],
  ['Samsung Pass', 'Falls verfügbar als CSV exportieren'],
  ['Dashlane', 'CSV-Export verwenden'],
  ['Enpass', 'CSV-Export verwenden'],
  ['Keeper', 'CSV-Export verwenden'],
  ['LastPass', 'CSV-Export verwenden'],
  ['NordPass', 'CSV-Export verwenden'],
  ['Proton Pass', 'CSV-Export verwenden'],
  ['RoboForm', 'CSV-Export verwenden'],
  ['Andere App', 'Jede App, die eine CSV- oder XLSX-Datei exportieren kann']
] as const;

type Props = {
  existing: VaultEntry[];
  onClose: () => void;
  onImport: (newEntries: VaultEntry[], categoryColors?: Array<{ name: string; color: string }>) => Promise<void>;
};

export default function ImportPanel({ existing, onClose, onImport }: Props) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [skipExisting, setSkipExisting] = useState(true);
  const [selectedSource, setSelectedSource] = useState<string>('Password Safe');
  const [sourceMaster, setSourceMaster] = useState('');
  const [sourceWarnings, setSourceWarnings] = useState<string[]>([]);
  const [allowPartial, setAllowPartial] = useState(false);
  const [imageRefs, setImageRefs] = useState<Record<string, string[]>>({});
  const [imageCount, setImageCount] = useState(0);
  const [categoryCount, setCategoryCount] = useState(0);
  const [historyCount, setHistoryCount] = useState(0);
  const [categoryColors, setCategoryColors] = useState<Array<{ name: string; color: string }>>([]);
  const [imageProgress, setImageProgress] = useState('');
  const sourceSession = useRef<string | null>(null);

  useEffect(() => () => {
    if (sourceSession.current) void finishPasswordSafeImport().catch(() => {});
    sourceSession.current = null;
  }, []);

  useBackLayer(closeImport);
  function closeImport() {
    if (busy) return;
    if (sourceSession.current) void finishPasswordSafeImport().catch(() => {});
    sourceSession.current = null;
    onClose();
  }

  async function changeSource(name: string) {
    if (busy || name === selectedSource) return;
    if (sourceSession.current) {
      setBusy(true);
      try {
        await finishPasswordSafeImport();
        sourceSession.current = null;
      } catch {
        setError('Die vorherige Import-Sitzung konnte nicht geschlossen werden. Bitte versuche es erneut.');
        return;
      } finally { setBusy(false); }
    }
    setSelectedSource(name);
    setSourceMaster('');
    setPreview(null);
    setError('');
    setSourceWarnings([]);
    setAllowPartial(false);
    setImageRefs({});
    setImageCount(0);
    setCategoryCount(0);
    setHistoryCount(0);
    setCategoryColors([]);
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = '';
    setPreview(null);
    setSourceWarnings([]);
    setAllowPartial(false);
    setError('');
    setImageRefs({});
    setImageCount(0);
    setCategoryCount(0);
    setHistoryCount(0);
    setCategoryColors([]);
    if (sourceSession.current) await finishPasswordSafeImport().catch(() => {});
    sourceSession.current = null;
    if (!selected) return;
    setBusy(true);
    try { setPreview(await loadImportFile(selected)); }
    catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  async function importEncryptedPasswordSafe() {
    if (!nativePasswordSafeSupported()) return;
    const password = sourceMaster;
    setSourceMaster('');
    setPreview(null);
    setError('');
    setSourceWarnings([]);
    setAllowPartial(false);
    setImageRefs({});
    setImageCount(0);
    setCategoryCount(0);
    setHistoryCount(0);
    setCategoryColors([]);
    setBusy(true);
    try {
      if (sourceSession.current) await finishPasswordSafeImport().catch(() => {});
      sourceSession.current = null;
      const decrypted = await openEncryptedPasswordSafe(password);
      const mapped = mapPasswordSafeDatabase(decrypted);
      sourceSession.current = mapped.sourceSession ?? null;
      setImageRefs(mapped.imageRefsByEntryId ?? {});
      setImageCount(mapped.imageCount ?? 0);
      setCategoryCount(mapped.sourceCategoryCount ?? 0);
      setHistoryCount(mapped.sourceHistoryCount ?? 0);
      setCategoryColors(mapped.sourceCategories ?? []);
      setPreview({
        entries: mapped.entries,
        skipped: mapped.skippedRows,
        headers: mapped.schema.flatMap(table => table.columns),
        source: `Password Safe (.db / ${decrypted.format})`
      });
      setSourceWarnings(mapped.warnings);
    } catch (reason) {
      await finishPasswordSafeImport().catch(() => {});
      sourceSession.current = null;
      setError(reason instanceof Error ? reason.message : 'Entschlüsselung fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  }

  const checked = preview ? skipDuplicates(existing, preview.entries) : null;
  const toImport = preview ? (skipExisting ? checked!.fresh : preview.entries) : [];

  async function importNow() {
    if (!preview || toImport.length === 0 || (sourceWarnings.length > 0 && !allowPartial)) return;
    setBusy(true); setError('');
    try {
      const pending = toImport.map(entry => ({ ...entry, images: [...entry.images] }));
      const numberOfImages = pending.reduce((sum, entry) => sum + (imageRefs[entry.id]?.length ?? 0), 0);
      let loaded = 0;
      for (const entry of pending) {
        const refs = imageRefs[entry.id] ?? [];
        if (refs.length && !sourceSession.current) {
          throw new Error('Die verschlüsselte Import-Sitzung ist nicht mehr vorhanden. Bitte Datei erneut öffnen.');
        }
        for (const imageId of refs) {
          setImageProgress('Originalbilder werden übernommen: ' + (loaded + 1) + ' / ' + numberOfImages);
          entry.images.push(await loadPasswordSafeImage(sourceSession.current!, imageId));
          loaded++;
        }
      }
      // Only persist after every requested image has been successfully fetched.
      // A failed or expired image never causes silent partial import.
      setImageProgress('Daten und Bilder werden gemeinsam verschlüsselt gespeichert...');
      await onImport(pending, categoryColors);
      await finishPasswordSafeImport().catch(() => {});
      sourceSession.current = null;
      setPreview(null);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Import fehlgeschlagen.');
    } finally { setImageProgress(''); setBusy(false); }
  }

  return <div className="overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeImport(); }}>
    <section className="sheet import-sheet" role="dialog" aria-modal="true" aria-label="Passwörter importieren">
      <header className="sheet-header"><FileSpreadsheet size={22}/><h2>Passwörter importieren</h2><button className="icon-btn" onClick={closeImport} disabled={busy} aria-label="Schließen"><X size={20}/></button></header>
      <div className="editor-form">
        <label className="import-source-picker">
          Passwortmanager / Importquelle auswählen
          <select value={selectedSource} disabled={busy}
            onChange={event => void changeSource(event.target.value)}>
            {IMPORT_SOURCES.map(([name]) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        {selectedSource === SMART_SOURCE ? <SmartImportPanel existing={existing} onImport={onImport} onClose={onClose} onBusy={setBusy}/> : <>
        <p className="settings-note"><strong>{selectedSource}:</strong> {IMPORT_SOURCES.find(([name]) => name === selectedSource)?.[1]}</p>
        <div className="info-panel"><ShieldCheck size={22}/><p>Die Datei wird ausschließlich lokal eingelesen. Klartextdateien werden nicht an Firebase oder einen Server übertragen. Bestätigte Einträge werden mit deinem Master-Schlüssel verschlüsselt gespeichert.</p></div>
        {selectedSource === 'Password Safe' && <div className="legacy-db-import">
          <strong>Verschlüsselte Password-Safe-Datenbank (.db)</strong>
          {nativePasswordSafeSupported() ? <>
            <p className="settings-note">Die Datenbank wird ausschließlich lokal mit SQLCipher geöffnet. Gib hier das bisherige Password-Safe-Master-Passwort ein (nicht dein Parola-Passwort). Das Passwort wird nicht gespeichert oder hochgeladen.</p>
            <label>Master-Passwort der alten Datenbank
              <input type="password" autoComplete="off" value={sourceMaster}
                onChange={event => setSourceMaster(event.target.value)}
                placeholder="Passwort aus Password Safe" disabled={busy}/>
            </label>
            <button type="button" className="secondary-btn" disabled={busy || !sourceMaster}
              onClick={() => void importEncryptedPasswordSafe()}>
              <ArrowDownToLine size={17}/> Verschlüsselte .db-Datei auswählen und entsperren
            </button>
          </> : <p className="settings-note">
            Direkter verschlüsselter DB-Import ist zunächst nur in der Android-App verfügbar.
            Auf diesem Gerät kannst du weiter CSV oder XLSX importieren.
          </p>}
        </div>}
        <label className="import-drop">Exportdatei von {selectedSource} auswählen
          <input aria-label="Datei auswählen" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => void readFile(e)} disabled={busy}/>
          <small>CSV / XLSX: maximal 2 MB und 1000 Einträge. Verschlüsselte Fremdformate benötigen vorher einen Export in der Quell-App.</small>
        </label>
        {busy && <p className="settings-note" aria-live="polite">{imageProgress || 'Datei wird geprüft...'}</p>}
        {error && <p className="error-box" role="alert">{error}</p>}
        {preview && <>
          <div className="import-stats"><h3>Vorschau: {preview.source}</h3><span>{preview.entries.length} erkannte Einträge</span></div>
          {sourceSession.current && <p className="settings-note">
            {imageCount} Originalbilder, {categoryCount} Kategorien und {historyCount} historische Passwortwerte erkannt.
            Bilder werden erst beim sicheren Import einzeln und in Originalqualität übernommen.
          </p>}
          <p className="settings-note">{preview.skipped} unvollständige Zeilen übersprungen. {checked!.duplicates} mögliche Dubletten (gleicher Name, Login und Website).</p>
          <label className="check-line"><input type="checkbox" checked={skipExisting} onChange={e => setSkipExisting(e.target.checked)}/> <span>Mögliche Dubletten überspringen</span></label>
          <div className="import-preview">
            {preview.entries.slice(0, 8).map(item => <div className="import-preview-row" key={item.id}>
              <strong>{item.title}</strong>
              <small>{item.username || item.email || 'Ohne Benutzername'}</small>
              <span>Passwörter verborgen</span>
            </div>)}
            {preview.entries.length > 8 && <p className="settings-note">… und {preview.entries.length - 8} weitere Einträge</p>}
          </div>
          <p className="settings-note">Bitte prüfe nach dem Import stichprobenartig Felder und Zuordnungen. Nicht erkannte Spalten werden als individuelle Felder übernommen.</p>
          {sourceWarnings.length > 0 && <div className="master-warning" role="alert">
            <strong>Der DB-Import ist möglicherweise unvollständig:</strong>
            {sourceWarnings.map((warning, i) => <p key={i}>{warning}</p>)}
            <label className="check-line">
              <input type="checkbox" checked={allowPartial} onChange={e => setAllowPartial(e.target.checked)}/>
              <span>Ich habe die Einschränkungen verstanden und möchte nur die erkannten Daten importieren.</span>
            </label>
          </div>}
        </>}
        <div className="sheet-actions"><button className="secondary-btn" onClick={closeImport} disabled={busy}>Abbrechen</button>
          <button className="primary-btn" onClick={() => void importNow()} disabled={busy || toImport.length === 0 || (sourceWarnings.length > 0 && !allowPartial)}><ArrowDownToLine size={16}/> {toImport.length} sicher importieren <Check size={16}/></button>
        </div>
        </>}
      </div>
    </section>
  </div>;
}
