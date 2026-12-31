import {StorageStatus} from './StorageStatus';
import {readCloudState,writeCloudState,verifiedCloudState,setCloudConsent} from './backupStatus';
import {cloudNetworkAllowed,setWifiOnly,wifiOnlyEnabled} from './cloudNetwork';
import {chunkedCloudEnabled} from './chunkedCloud';
import {estimateCloudCost} from './cloudEstimate';
import {maintainLocalRetention} from './vaultRetention';
import {syncPendingCloud,sameEncryptedEnvelope} from './cloudSync';
import { inspectLocalVault } from './storage';
import { listReplicas, saveReplica } from './vaultReplica';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  ArrowDownToLine, ArrowLeft, ArrowUpToLine, Check, ChevronRight, Cloud,
  Copy, Edit3, ExternalLink, Eye, EyeOff, Fingerprint, Folder,
  ImagePlus, KeyRound, LockKeyhole, LogOut, Mail, Plus, Search,
  Settings2, ShieldCheck, Sparkles, Star, Trash2, UserRound, UsersRound,
  X, Globe2, CalendarClock, BarChart3, Camera as CameraIcon, SlidersHorizontal, Archive
} from 'lucide-react';
import { newVault, ENTRY_FIELD_PRESETS, FIELD_KINDS, makeField, validateEntryFields } from './types';
import type { VaultData, VaultEntry, EntryField, VaultCategory } from './types';
import ImportPanel from './ImportPanel';
import BackupPanel from './BackupPanel';
import SecurityOptions from './SecurityOptions';
import ChangeMasterPanel from './ChangeMasterPanel';
import { skipDuplicates } from './importer';
import { exportVaultCsv, newBackupFilename } from './vaultTransfer';
import { saveUserExport, saveUserBinaryExport } from './fileExport';
import {saveStreamBackup,saveLegacyBackup} from './streamBackup';
import {BackupProgressNotice,reportBackupProgress} from './BackupProgressNotice';
import { exportVaultXlsx } from './xlsxExport';
import { resetFailedUnlocks } from './securityAttempts';
import LicensePanel from './LicensePanel';
import { lookupLicense, cachedLicense, clearLicenseCache } from './license';
import type { LicenseStatus } from './license';
import { backupData, applyBackupSettings, preserveLocalImages, cloudFailure, portableSettings } from './backupSettings';
import {useExternalAutoBackup,ExternalAutoBackupPanel} from './externalAutoBackup';
import { checkPlayLicenseServer } from './playBilling';
import { freeEntryEditError } from './featureGate';
import InsightsPanel from './InsightsPanel';
import ArchivePanel from './ArchivePanel';
import AutofillCapturePanel from './AutofillCapturePanel';
import EntryAvatar from './EntryAvatar';
import { EntryIcon, ENTRY_ICON_CHOICES } from './entryIcons';
import './entryEditorUX.css';
import { shouldAutomaticallyPromptDeviceUnlock } from './automaticDeviceUnlock';
import { entriesAt, moveEntry, eraseTrashedEntry } from './vaultLifecycle';
import packageJson from '../package.json';
import type { LocalSnapshot } from './storage';
import { SNAPSHOT_INTERVALS } from './snapshotPolicy';
import { calculatePasswordSecurity } from './securityDashboard';
import { SORT_OPTIONS,sortVaultEntries } from './vaultSorting';
import { validateImportedVault } from './vaultTransfer';
import QuickAdd from './QuickAdd';
import NetworkPanel from './NetworkPanel';
import { isNetworkEntry, networkDraft } from './networkEntries';
import type { WifiSecurity } from './networkEntries';
import { currentWifi, supportsCurrentWifi } from './networkNative';
import { Wifi } from 'lucide-react';
import OcrCapture from './OcrCapture';
import { generateStrongPassword } from './passwordGenerator';
import { validateNewMasterPassword, masterPasswordStrength } from './masterPassword';
import { trackPasswordHistory } from './insights';
import PasswordHistory from './PasswordHistory';
import VaultModal from './VaultModal';
import RecoveryPanel from './RecoveryPanel';
import {backDestination,closeTopBackLayer,useBackLayer} from './backNavigation';
import RecommendApp from './RecommendApp';
import { RECOMMEND_TEXT } from './recommendI18n';
import { useActiveLanguage as useRecommendationLanguage } from './i18n';
import ImageViewer from './ImageViewer';
import { applyActivityBatch } from './activityBatch';
import type { PendingActivity } from './activityBatch';
import { App as NativeApp } from '@capacitor/app';
import CategoryPicker from './CategoryPicker';
import CategoryManager from './CategoryManager';
import { categoriesForVault, createCategoryForEntry, ensureEntryCategories, upsertCategory, removeCategory, categoryAndDescendants, categoryKey } from './categories';
import { loadPreferences, savePreferences, shouldLockAfterBackground, shouldLockAfterIdle, LOCK_OPTIONS, IDLE_OPTIONS } from './preferences';
import type { UserPreferences } from './preferences';
import { resolveAppearance, applyResolvedAppearance, APPEARANCE_CHOICES } from './theme';
import { SUPPORTED_LANGUAGES, applyLanguage, currentLanguage, resolveLanguage, useTranslate } from './i18n';
import { lockText } from './lockI18n';
import type { LockTextKey } from './lockI18n';
import type { ActivityKind } from './types';
import { Clipboard } from '@capacitor/clipboard';
import { decryptVault, deriveVaultKey, encryptVault, newSalt } from './crypto';
import type { EncryptedEnvelope } from './crypto';
import { verifyCloudVault, vaultRevision } from './cloudSafety';
import { createLocalVault, createSeparateImportVault, readLocalVault, writeLocalVault, readPreviousLocalVault, replaceVaultWithVerifiedCloudCopy, restorePreviousLocalVault, saveLocalSnapshot, readLocalSnapshot, listLocalSnapshots, replaceVaultAfterPasswordChange, readPendingCloud, queuePendingCloud, acknowledgePendingCloud, type PendingCloudBackup } from './storage';
import { biometricIsEnabled, deviceUnlockSupported, disableDeviceUnlock, enableDeviceUnlock, unlockWithDevice, setScreenshotProtection } from './device';
import { cloudConfigured, cloudDeleteAccount, cloudDownload, cloudGenerations, cloudChunkHistoryPage, loadCloudGeneration, cloudPrune, cloudEmail, cloudUid, cloudSignIn, cloudSignInWithGoogle, cloudHasGoogleProvider, cloudSignOut, cloudUpload, cloudNeedsChunkMigration, confirmChunkCloudCompatibility, checkCloudUploadCapacity, cloudAccountFormat, onCloudEmailChange } from './cloud';
import type {CloudFormatMode} from './cloudFormatPolicy';
import { googleSignInErrorText } from './googleAuthError';
import {incrementalLabEnabled,cloudIncrementalStatus} from './cloud';
import {incrementalLabOwns} from './incrementalLab';
import IncrementalLabPanel from './IncrementalLabPanel';
import {AccountMethods} from './AccountMethods';
import {DEFAULT_IMAGE_SYNC,type ImageSyncPolicy,type ImageQuality} from './imageSync';
import {FrozenCloudNotice} from './FrozenCloudNotice';
import {sameValue} from './incrementalMerge';
import {SETTINGS_PAGES,pageName,searchSettings,type SettingsPage,type SettingId} from './settingsCatalog';
import {SettingInfo} from './SettingInfo';
import {AboutParola} from './AboutParola';
import {Capacitor} from '@capacitor/core';

type Tab = 'vault' | 'favorites' | 'categories' | 'people' | 'insights' | 'settings' | 'account' | 'archive';
const NAV: { id: Tab; label: string; icon: typeof KeyRound }[] = [
  { id: 'vault', label: 'Tresor', icon: KeyRound },
  { id: 'favorites', label: 'Favoriten', icon: Star },
  { id: 'categories', label: 'Kategorien', icon: Folder },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'settings', label: 'Einstellungen', icon: Settings2 },
  { id: 'account', label: 'Konto', icon: UserRound }
];

const NAV_TEXT = { vault: 'nav.vault', favorites: 'nav.favorites', categories: 'nav.categories', people: 'vault.my', insights: 'nav.insights', settings: 'nav.settings', account: 'nav.account', archive: 'nav.settings' } as const;
const generatePassword = generateStrongPassword;

function safeUrl(value: string): string | null {
  if (!value.trim()) return null;
  try {
    const url = new URL(value.includes('://') ? value : 'https://' + value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(currentLanguage(), { year: 'numeric', month: 'short', day: 'numeric' });
}

async function fileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}

function getInitials(title: string): string {
  return title.trim().slice(0, 2).toUpperCase() || 'PW';
}

type EditorProps = {
  entry: VaultEntry;
  categories: VaultCategory[];
  people: string[];
  simple: boolean;
  ultra: boolean;
  onClose: () => void;
  onSave: (entry: VaultEntry) => Promise<void>;
  onCreateCategory: (name: string) => Promise<string>;
  onAccount: () => void;
  accountUid: string|null;
  licenseGrant?: LicenseStatus;
  licenseChecking: boolean;
};

function EntryEditor({ entry, categories, people, simple, ultra, onClose, onSave, onCreateCategory, onAccount, accountUid, licenseGrant, licenseChecking }: EditorProps) {
  const t = useTranslate();
  const [draft, setDraft] = useState<VaultEntry>({ ...entry, images: [...entry.images], categories: [...entry.categories], fields: (entry.fields ?? []).map(field => ({...field})) });
  const [tagsText,setTagsText] = useState((entry.tags??[]).join(', '));
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showImageUpgrade, setShowImageUpgrade] = useState(false);
  const topImageInput = useRef<HTMLInputElement>(null);
  const [advancedExpanded,setAdvancedExpanded]=useState(!simple);
  useBackLayer(()=>{if(!saving&&(JSON.stringify(draft)===JSON.stringify({...entry,fields:entry.fields??[]})&&tagsText===(entry.tags??[]).join(', ')||window.confirm('Nicht gespeicherte Änderungen verwerfen?')))onClose();});
  useBackLayer(()=>setShowImageUpgrade(false),!ultra&&showImageUpgrade,40);

  function update<K extends keyof VaultEntry>(key: K, value: VaultEntry[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  function updateField(id: string, patch: Partial<EntryField>) {
    setDraft(previous => ({
      ...previous,
      fields: (previous.fields ?? []).map(field => field.id === id ? { ...field, ...patch, updatedAt: Date.now() } : field)
    }));
  }

  function addField(label: string, kind: EntryField['kind']) {
    setDraft(previous => ({
      ...previous,
      fields: [...(previous.fields ?? []), makeField(label, kind)]
    }));
  }

  async function addImages(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!selected.length) return;
    if (selected.length + draft.images.length > 12) {
      setError('Maximal 12 Bilder pro Eintrag.');
      return;
    }
    if (selected.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5_000_000)) {
      setError('Nur JPG, PNG oder WebP bis 5 MB pro Bild erlaubt.');
      return;
    }
    try {
      const images = await Promise.all(selected.map(fileAsDataUrl));
      setDraft(previous => ({ ...previous, images: [...previous.images, ...images] }));
      setError('');
    } catch (reason) {
      setError((reason as Error).message);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) { setError('Bitte einen Namen eingeben.'); return; }
    const fields = draft.fields ?? [];
    const fieldError = validateEntryFields(fields);
    if (fieldError) { setError(fieldError); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({
        ...draft,
        title: draft.title.trim(),
        categories: draft.categories,
        tags: [...new Set(tagsText.split(',').map(tag=>tag.trim()).filter(Boolean))].slice(0,20),
        person: draft.person.trim(),
        updatedAt: Date.now(),
        passwordChangedAt: draft.passwordChangedAt !== entry.passwordChangedAt
          ? draft.passwordChangedAt
          : (draft.password !== entry.password
            ? (draft.password ? Date.now() : undefined)
            : draft.passwordChangedAt)
      });
      onClose();
    } catch (reason) {
      setError((reason as Error).message || 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Passwort bearbeiten">
        <header className="sheet-header">
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Schließen"><ArrowLeft size={20}/></button>
          <h2>{entry.title ? 'Eintrag bearbeiten' : t('vault.new')}</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Schließen"><X size={20}/></button>
        </header>
        <form className="editor-form" onSubmit={submit}>
          <section className="entry-photo-first" aria-label="Bilder dieses Eintrags">
            <div className="entry-photo-first-heading">
              <strong><ImagePlus size={19} aria-hidden="true"/> Bilder</strong>
              <small>{draft.images.length} / 12</small>
            </div>
            <div className="entry-photo-first-tiles">
              {draft.images.map((image, index) => <div className="entry-photo-first-thumbnail" key={index}>
                <img src={image} alt={'Gespeichertes Bild ' + (index + 1)}/>
                <button type="button" aria-label={'Bild ' + (index + 1) + ' entfernen'}
                  onClick={() => update('images', draft.images.filter((_,i) => i !== index))}><X size={16}/></button>
              </div>)}
              {draft.images.length < 12 && <button type="button"
                className={'entry-photo-first-add' + (!ultra ? ' locked' : '')}
                aria-label={ultra ? 'Bild hinzufügen' : 'Bilder mit Parola Ultra freischalten'}
                disabled={saving}
                onClick={() => ultra ? topImageInput.current?.click() : setShowImageUpgrade(previous => !previous)}>
                {ultra ? <Plus size={27} aria-hidden="true"/> : <LockKeyhole size={24} aria-hidden="true"/>}
                <span>{ultra ? 'Bild hinzufügen' : 'Bilder · Ultra'}</span>
              </button>}
            </div>
            <input ref={topImageInput} type="file" hidden multiple accept="image/jpeg,image/png,image/webp"
              aria-label="Bilder für den Eintrag auswählen" onChange={addImages}/>
          </section>
          <div className="form-section-title">Grundinformationen</div>
          <label>Name <span className="required">*</span><input autoFocus value={draft.title} onChange={e => update('title', e.target.value)} placeholder="z. B. Netflix, Gmail, WLAN..." maxLength={120}/></label>
          {simple&&ultra&&<button type="button" className="quick-optional-action" aria-expanded={advancedExpanded} onClick={()=>setAdvancedExpanded(v=>!v)}>{advancedExpanded?'Weitere Angaben ausblenden':'Weitere Angaben und eigene Felder'}</button>}
          {advancedExpanded && ultra && <label>Beschreibung<input value={draft.description} onChange={e => update('description', e.target.value)} placeholder="Wofür wird dieser Zugang verwendet?"/></label>}
          <div className="form-section-title">Zugangsdaten</div>
          <label>Benutzername<input autoComplete="off" value={draft.username} onChange={e => update('username', e.target.value)} placeholder="Benutzername"/></label>
          {<label>E-Mail-Adresse<input autoComplete="off" inputMode="email" value={draft.email} onChange={e => update('email', e.target.value)} placeholder="name@beispiel.de"/></label>}
          <label>Passwort
            <div className="field-with-actions">
              <input autoComplete="new-password" type={showPassword ? 'text' : 'password'} value={draft.password} onChange={e => update('password', e.target.value)} placeholder="Passwort"/>
              <button className="field-action" type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Passwort anzeigen">{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
              <button className="field-action" type="button" title="Sicheres Passwort generieren" onClick={() => { update('password', generatePassword()); setShowPassword(true); }}><Sparkles size={19}/></button>
            </div>
          </label>
          <label>Homepage / URL<input value={draft.website} onChange={e => update('website', e.target.value)} placeholder="https://beispiel.de"/></label>
          {advancedExpanded && ultra && <>
          <label className="check-line"><input type="checkbox" checked={Boolean(draft.keepPasswordHistory)}
            onChange={e => update('keepPasswordHistory', e.target.checked)}/>
            <span>Frühere Passwörter verschlüsselt aufbewahren (max. 10, optional)</span>
          </label>
          <label>Passwort vergeben / zuletzt geändert am
            <input type="date" value={draft.passwordChangedAt ? new Date(draft.passwordChangedAt).toISOString().slice(0, 10) : ''} max={new Date().toISOString().slice(0, 10)}
              onChange={e => update('passwordChangedAt', e.target.value ? new Date(e.target.value + 'T12:00:00').getTime() : undefined)} />
          </label>
          <div className="form-section-title">Weitere Felder</div>
          <p className="input-help">Zusätzliche Felder kannst du frei benennen und als Text, PIN, Passwort, Adresse, E-Mail oder Link behandeln lassen.</p>
          {(draft.fields ?? []).map(field => <div className="custom-field-row" key={field.id}>
            <div className="custom-field-toolbar">
              <input aria-label="Feldname" value={field.label} placeholder="Feldname" maxLength={100} onChange={e => updateField(field.id, {label: e.target.value})} />
              <select aria-label={'Feldtyp für ' + field.label} value={field.kind} onChange={e => updateField(field.id, {kind: e.target.value as EntryField['kind']})}>{FIELD_KINDS.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select>
              <button type="button" className="field-remove" onClick={() => update('fields', (draft.fields ?? []).filter(item => item.id !== field.id))} aria-label="Feld entfernen"><Trash2 size={16}/></button>
            </div>
            {field.kind === 'multiline'
              ? <textarea value={field.value} rows={3} placeholder="Mehrzeiliger Wert" onChange={e => updateField(field.id, {value: e.target.value})}/>
              : <div className="field-with-actions">
                  <input
                    aria-label={field.label}
                    value={field.value}
                    type={field.kind === 'secret' || field.kind === 'pin' ? (showPassword ? 'text' : 'password') : field.kind === 'email' ? 'email' : field.kind === 'url' ? 'url' : 'text'}
                    inputMode={field.kind === 'pin' || field.kind === 'number' ? 'numeric' : undefined}
                    autoComplete="off"
                    placeholder={field.kind === 'pin' ? 'Nur Ziffern' : field.kind === 'secret' ? 'Verdeckter Wert' : 'Wert eingeben'}
                    onChange={e => updateField(field.id, { value: field.kind === 'pin' ? e.target.value.replace(/[^0-9]/g, '') : e.target.value })}
                  />
                  {(field.kind === 'secret' || field.kind === 'pin') && <button type="button" className="field-action" onClick={() => setShowPassword(!showPassword)} aria-label="Geheime Felder anzeigen">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button>}
                </div>}
          </div>)}
          {(draft.fields ?? []).length < 50 && <div className="field-buttons">
            <select aria-label="Vordefiniertes Feld hinzufügen" defaultValue="" onChange={e => {
              const preset = ENTRY_FIELD_PRESETS.find(item => item.label === e.target.value);
              if (preset) addField(preset.label, preset.kind);
              e.target.value = '';
            }}><option value="">+ Vordefiniertes Feld...</option>{ENTRY_FIELD_PRESETS.map(preset => <option key={preset.label} value={preset.label}>{preset.label}</option>)}</select>
            <button type="button" className="secondary-btn" onClick={() => addField('Neues Feld', 'text')}><Plus size={17}/> Eigenes Feld</button>
          </div>}
          <div className="form-section-title">Organisieren</div>
          <label>Person / Besitzer<input list="people-list" value={draft.person} onChange={e => update('person', e.target.value)} placeholder="z. B. Familie"/><datalist id="people-list">{people.map(person => <option key={person} value={person}/>)}</datalist></label>
          </>}
                     <label>Tags (mit Komma trennen)
             <input maxLength={500} value={tagsText}
               onChange={event=>setTagsText(event.target.value)}
               placeholder="z. B. Arbeit, Banking, Wichtig"/>
           </label>
           <CategoryPicker available={categories} selected={draft.categories} onCreate={onCreateCategory}
              onChange={names => update('categories',names)} compact={simple}/>
          <div className="entry-icon-selector">
            <strong className="field-label">Symbol für diesen Eintrag</strong>
            <div className="entry-icon-choices" role="group" aria-label="Eintragssymbol auswählen">
              <button type="button" className={!draft.icon ? 'selected' : ''} aria-pressed={!draft.icon}
                onClick={() => update('icon',undefined)} title="Standard-Symbol">
                <KeyRound size={24} aria-hidden="true"/><span>Standard</span>
              </button>
              {ENTRY_ICON_CHOICES.map(choice => <button type="button" key={choice.id}
                className={draft.icon===choice.id ? 'selected' : ''} aria-pressed={draft.icon===choice.id}
                onClick={() => update('icon',choice.id)} title={choice.label}>
                <EntryIcon id={choice.id} size={24}/><span>{choice.label}</span>
              </button>)}
              {draft.icon && !ENTRY_ICON_CHOICES.some(choice => choice.id === draft.icon) &&
                <button type="button" className="selected" aria-pressed="true"
                  title={'Importiertes Quell-Symbol ' + draft.icon}>
                  <EntryIcon id={draft.icon} size={24}/><span>Importiertes Symbol</span>
                </button>}
            </div>
          </div>
          {advancedExpanded && ultra && <label>Kommentare und Notizen<textarea value={draft.notes} onChange={e => update('notes', e.target.value)} rows={4} placeholder="Sicherheitsfragen, Hinweise, freie Notizen..."/></label>}
          <>
          <div className="form-section-title">Bilder und Anhänge</div>
          <p className="input-help">Bilder werden mit dem Tresor verschlüsselt. Maximal 12 Bilder bis 5 MB pro Bild; große Bilder vergrößern Sicherungen.</p>
          <div className="image-gallery">
            {draft.images.map((src, index) => <div className="image-tile" key={index}><img src={src} alt={'Anhang ' + (index + 1)}/><button type="button" aria-label="Bild entfernen" onClick={() => update('images', draft.images.filter((_, i) => i !== index))}><X size={14}/></button></div>)}
            {ultra && draft.images.length < 12 && <label className="image-picker"><ImagePlus size={25}/><span>Bild hinzufügen</span><input type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={addImages}/></label>}
          </div>
          {!ultra && <p className="input-help">Bilder und Anhänge hinzufügen gibt es in Parola Ultra. Bereits importierte Bilder bleiben sichtbar und können entfernt werden.</p>}
          </>
          <label className="check-line"><input type="checkbox" checked={draft.favorite} onChange={e => update('favorite', e.target.checked)}/><span>Zu Favoriten hinzufügen</span></label>
          {error && <p className="error-box" role="alert">{error}</p>}
          <div className="sheet-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>{t('common.cancel')}</button>
            <button type="submit" className="primary-btn" disabled={saving}>{saving ? 'Wird verschlüsselt...' : 'Sicher speichern'} <Check size={17}/></button>
          </div>
        </form>
        {!ultra && showImageUpgrade && <div className="entry-photo-upgrade-overlay" role="presentation"
          onMouseDown={event => { if(event.target===event.currentTarget) setShowImageUpgrade(false); }}>
          <section className="entry-photo-upgrade-modal" role="dialog" aria-modal="true" aria-label="Parola Ultra freischalten">
            <div className="entry-photo-upgrade-heading">
              <strong>Bilder hinzufügen mit Parola Ultra</strong>
              <button type="button" autoFocus className="icon-btn compact" aria-label="Ultra-Angebot schließen"
                onClick={() => setShowImageUpgrade(false)}><X size={18}/></button>
            </div>
            <p>Mit Parola Ultra kannst du Bilder direkt zu diesem Eintrag hinzufügen. Bereits vorhandene Bilder bleiben erhalten.</p>
            <LicensePanel purchaseOnly onAccount={()=>{if(window.confirm('Zum Konto wechseln? Nicht gespeicherte Änderungen gehen verloren.'))onAccount();}} accountUid={accountUid} grant={licenseGrant} checking={licenseChecking}/>
          </section>
        </div>}
      </section>
    </div>
  );
}

export default function App() {
  const t = useTranslate();
  const l = (key: LockTextKey) => lockText(key, currentLanguage());
  const [loading, setLoading] = useState(true);
  const [hasVault, setHasVault] = useState(false);
  const [storageFailed,setStorageFailed]=useState(false);
  const [separateImport,setSeparateImport]=useState(false);
  const [recoveryOpen,setRecoveryOpen]=useState(false);
  const [data, setData] = useState<VaultData | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [salt, setSalt] = useState('');
  const [master, setMaster] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showMaster, setShowMaster] = useState(false);
  const [gateError, setGateError] = useState('');
  const [working, setWorking] = useState(false);
  const [deviceSupported, setDeviceSupported] = useState(false);
  const [deviceEnabled, setDeviceEnabled] = useState(false);
  const [tab, setTab] = useState<Tab>('vault');
  const [nativeVersion,setNativeVersion]=useState({name:import.meta.env.VITE_PAROLA_BUILD_VERSION||packageJson.version,code:import.meta.env.VITE_PAROLA_BUILD_CODE||'Web'});
  useEffect(()=>{if(Capacitor.isNativePlatform())void NativeApp.getInfo().then(info=>setNativeVersion({name:info.version,code:info.build})).catch(()=>{});},[]);
  const [settingsPage,setSettingsPage]=useState<SettingsPage|null>(null);
  const [settingsSearch,setSettingsSearch]=useState('');
  const [settingTarget,setSettingTarget]=useState<SettingId|null>(null);
  const settingsLang=currentLanguage(),infoEnglish=settingsLang!=='de';
  const openSettings=(page:SettingsPage|null,target:SettingId|null=null)=>{
    if(page==='account'){setTab('account');setSettingsPage(null);}
    else {setTab('settings');setSettingsPage(page);}
    setSettingsSearch('');setSettingTarget(target);
  };
  useBackLayer(()=>openSettings(null),tab==='settings'&&settingsPage!==null,2);
  useEffect(()=>{
    if(!settingTarget)return;
    const timer=window.setTimeout(()=>{
      const node=document.getElementById('setting-'+settingTarget);
      if(node){node.scrollIntoView({block:'center',behavior:'smooth'});node.focus({preventScroll:true});}
      setSettingTarget(null);
    },100);
    return ()=>window.clearTimeout(timer);
  },[settingTarget,settingsPage,tab]);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [personFilter, setPersonFilter] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRecommend, setShowRecommend] = useState(false);
  const recommendLabel = RECOMMEND_TEXT[useRecommendationLanguage()][0];
  const [previewImage, setPreviewImage] = useState<number | null>(null);
  const [editing, setEditing] = useState<VaultEntry | null>(null);
  const [reveal, setReveal] = useState<string[]>([]);
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const [notice, setNotice] = useState('');
  const [cloudUser, setCloudUser] = useState<string | null>(cloudEmail());
  const [cloudAccountUid,setCloudAccountUid] = useState<string|null>(cloudUid());
  const [confirmedSyncUid,setConfirmedSyncUid]=useState<string|null>(null);
  const [cloudAuthReady,setCloudAuthReady] = useState(!cloudConfigured);
  const [cloudFormat,setCloudFormat]=useState<{uid:string;mode:CloudFormatMode}|null>(null);
  const [syncFormat,setSyncFormat]=useState<{uid:string;state:'active'|'available'|'not-authorized'|'frozen'|'unknown'}|null>(null);
  const [formatCheckVersion,setFormatCheckVersion]=useState(0);
  const [licenseState,setLicenseState] = useState<{uid:string;grant:LicenseStatus}|null>(null);
  const [licenseChecking,setLicenseChecking] = useState(true);
  const [backupTarget,setBackupTarget] = useState<'cloud'|'local'|'drive'|'onedrive'>('cloud');
  const [backupFormat,setBackupFormat] = useState<'encrypted'|'csv'|'xlsx'>('encrypted');
  const [restoreSettings,setRestoreSettings] = useState(true);
  const [cloudLoginEmail, setCloudLoginEmail] = useState('');
  const [cloudLoginPassword, setCloudLoginPassword] = useState('');
  const [cloudDeletePassword, setCloudDeletePassword] = useState('');
  const ultra=!!cloudAccountUid&&licenseState?.uid===cloudAccountUid&&licenseState.grant.active===true&&(licenseState.grant.expiresAt===null||licenseState.grant.expiresAt>Date.now());
  const [imageSettings,setImageSettings]=useState<{uid:string;policy:ImageSyncPolicy}|null>(null);
  useEffect(()=>{
    if(!cloudAccountUid){setImageSettings(null);return;}
    let policy=DEFAULT_IMAGE_SYNC;
    try {
      const saved=JSON.parse(localStorage.getItem('parola.image-sync:'+cloudAccountUid)??'null');
      if(saved && typeof saved.enabled==='boolean' && ['compact','high','original'].includes(saved.quality))policy=saved;
    }catch{/* Keep image synchronization disabled by default. */}
    setImageSettings({uid:cloudAccountUid,policy});
  },[cloudAccountUid]);
  const imagePolicy=ultra&&imageSettings?.uid===cloudAccountUid?imageSettings.policy:DEFAULT_IMAGE_SYNC;
  function changeImagePolicy(policy:ImageSyncPolicy) {
    if(!cloudAccountUid || !ultra)return;
    try{localStorage.setItem('parola.image-sync:'+cloudAccountUid,JSON.stringify(policy));setImageSettings({uid:cloudAccountUid,policy});}
    catch{setNotice('Bildeinstellung konnte nicht gespeichert werden.');}
  }
  const [cloudBusy, setCloudBusy] = useState(false);
  const [backupStatusVersion,setBackupStatusVersion]=useState(0);
  const cloudWorkerBusy=useRef(false);
  const cloudRetryAfter=useRef(0);
  const cloudRetryFailures=useRef(0);
  const cloudBlockedRevision=useRef<string|null>(null);
  const [cloudPending,setCloudPending]=useState(false);
  const [wifiOnly,setWifiOnlyState]=useState(wifiOnlyEnabled);
  const [cloudWait,setCloudWait]=useState('');
  const [cloudError, setCloudError] = useState('');
  const [cloudErrorSection,setCloudErrorSection] = useState<'account'|'backup'|'delete'>('account');
  const restoreOwner=useRef<string|null>(null);
  const [restoreCandidate, setRestoreCandidate] = useState<EncryptedEnvelope | null>(null);
  const [cloudHistory,setCloudHistory]=useState<{uid:string;id:string;envelope:EncryptedEnvelope|null;createdAt:number}[]>([]);
  const [cloudHistoryCursor,setCloudHistoryCursor]=useState<{uid:string;id:string}|null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [previousBackupAvailable, setPreviousBackupAvailable] = useState(false);
  const [showAdvancedSecurity, setShowAdvancedSecurity] = useState(false);
  const [showImporter, setShowImporter] = useState(false);
  const [showBackupPanel, setShowBackupPanel] = useState(false);
  const [showMasterChange, setShowMasterChange] = useState(false);
  const [showLocalSnapshots,setShowLocalSnapshots] = useState(false);
  const [localSnapshots,setLocalSnapshots] = useState<LocalSnapshot[]>([]);
  const [snapshotBusy,setSnapshotBusy] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [networkPanel, setNetworkPanel] = useState<VaultEntry | true | null>(null);
  const [wifiCandidate,setWifiCandidate] = useState<{ssid:string;security:WifiSecurity}|null>(null);
  const [wifiPrefill,setWifiPrefill] = useState<{ssid:string;security:WifiSecurity}|null>(null);
  const ignoredWifi=useRef<string|null>(null);
  const [showOCR, setShowOCR] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);
  const preferencesRef=useRef(preferences);preferencesRef.current=preferences;
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(()=>{
    setCloudFormat(null);
    setSyncFormat(null);
    if(!cloudAccountUid || !(tab==='account'||(tab==='settings'&&settingsPage==='cloud')))return;
    let active=true;
    void cloudAccountFormat(cloudAccountUid).then(mode=>{
      if(active)setCloudFormat({uid:cloudAccountUid,mode});
    }).catch(()=>{/* Unknown status must never imply permission to migrate. */});
    if(incrementalLabEnabled)void cloudIncrementalStatus(cloudAccountUid).then(state=>{
      if(active)setSyncFormat({uid:cloudAccountUid,state});
    }).catch(()=>{if(active)setSyncFormat({uid:cloudAccountUid,state:'unknown'});});
    return ()=>{active=false;};
  },[cloudAccountUid,tab,settingsPage,formatCheckVersion]);
  const dataRef = useRef<VaultData | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const persistedEnvelope = useRef<EncryptedEnvelope|null>(null);
  // Preserve all preference values in the encrypted external file. Import still
  // applies only the explicitly portable allowlist, keeping device security local.
  const externalVault=useMemo(()=>data?{...backupData(data,preferences,true),backupSettings:{...preferences}}:null,[data,preferences]);
  const externalBackup=useExternalAutoBackup(externalVault,key,salt,persistedEnvelope.current?.nonce??'');
  const lastActivity = useRef(Date.now());
  const hiddenSince = useRef<number | null>(null);
  const autoUnlockAttempted = useRef(false);
  const pendingClipboard = useRef<{ value: string; expiresAt: number; timer: number } | null>(null);
  // Browsing a record must never synchronously re-encrypt the entire vault.
  // Activity metadata is optional and can be persisted as one idle batch.
  const pendingActivities = useRef<PendingActivity[]>([]);
  const activityFlushTimer = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  useEffect(() => { savePreferences(preferences); }, [preferences]);
  useEffect(()=>{window.scrollTo(0,0);},[tab]);
  const vaultUnlocked=Boolean(data);
  useEffect(()=>{
    if(!vaultUnlocked||!preferences.wifiSuggestionsEnabled||!supportsCurrentWifi()){
      setWifiCandidate(null);return;
    }
    let active=true;
    async function checkWifi(){
      if(document.hidden)return;
      const info=await currentWifi(false);
      if(!active||document.hidden||!dataRef.current)return;
      setWifiCandidate(info.status==='ok'&&info.ssid&&info.ssid!==ignoredWifi.current?{ssid:info.ssid,security:info.security??'unknown'}:null);
    }
    void checkWifi();
    document.addEventListener('visibilitychange',checkWifi);
    return ()=>{active=false;document.removeEventListener('visibilitychange',checkWifi);};
  },[vaultUnlocked,preferences.wifiSuggestionsEnabled]);
  useEffect(() => {
    document.documentElement.dataset.parolaAccent = preferences.accentColor;
    document.documentElement.dataset.highContrast = preferences.highContrast?'true':'false';
  },[preferences.accentColor,preferences.highContrast]);
  useEffect(() => {
    let active = true;
    void setScreenshotProtection(preferences.screenshotsAllowed).catch(() => {
      if (active) {
        document.documentElement.classList.add('privacy-guard-failed');
        setNotice('Android-Bildschirmschutz konnte nicht angewendet werden.');
      }
    });
    return () => { active = false; };
  }, [preferences.screenshotsAllowed]);

  useEffect(() => {
    const screenOff = () => { if (preferences.screenOffLock) lockVault(); };
    window.addEventListener('parola-screen-off', screenOff);
    return () => window.removeEventListener('parola-screen-off', screenOff);
  }, [preferences.screenOffLock]);

  async function clearCopiedValueWhenDue() {
    const pending = pendingClipboard.current;
    if (!pending || Date.now() < pending.expiresAt) return;
    pendingClipboard.current = null;
    window.clearTimeout(pending.timer);
    try {
      const content = await Clipboard.read();
      if (content.value === pending.value) await Clipboard.write({ string: '' });
    } catch { /* Device may block background clipboard reads. */ }
  }
  useEffect(() => {
    if (!preferences.clipboardClearMs) {
      const pending = pendingClipboard.current;
      if (pending) window.clearTimeout(pending.timer);
      pendingClipboard.current = null;
    }
    const onForeground = () => { if (!document.hidden) void clearCopiedValueWhenDue(); };
    document.addEventListener('visibilitychange', onForeground);
    return () => document.removeEventListener('visibilitychange', onForeground);
  }, [preferences.clipboardClearMs]);
  useEffect(() => {
    const synchronize = () => applyLanguage(preferences.language);
    synchronize();
    // Android / browser system-language changes should update "Automatic" mode.
    window.addEventListener('languagechange', synchronize);
    return () => window.removeEventListener('languagechange', synchronize);
  }, [preferences.language]);
  useEffect(() => {
    let active=true;
    let sequence=0;
    const uid=cloudAccountUid;
    if(!uid){setLicenseState(null);setLicenseChecking(!cloudAuthReady);return;}
    setLicenseChecking(true);
    const refresh=async()=>{
      const current=++sequence;
      const accept=()=>active&&current===sequence&&cloudUid()===uid;
      const cached=await cachedLicense(uid);
      if(accept()&&cached)setLicenseState({uid,grant:cached});
      try{
        const grant=await lookupLicense();
        if(accept())setLicenseState({uid,grant});
      }catch{
        if(accept())setLicenseState(null);
      }finally{if(accept())setLicenseChecking(false);}
    };
    void refresh();
    const foreground=()=>{if(!document.hidden)void refresh();};
    window.addEventListener('parola-license-changed',refresh);
    window.addEventListener('online',refresh);
    document.addEventListener('visibilitychange',foreground);
    const timer=window.setInterval(refresh,60000);
    return()=>{active=false;window.clearInterval(timer);window.removeEventListener('parola-license-changed',refresh);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',foreground);};
  }, [cloudAccountUid,cloudAuthReady]);
  // Revalidate server-linked Play grants when the Firebase account changes.
  // Network outages never create an Ultra grant or erase a previously saved grant.
  useEffect(() => {
    if (!cloudAccountUid) return;
    let active = true;
    void lookupLicense().then(async license => {
      if (active && cloudUid()===cloudAccountUid && !license.cached && license.source === 'google_play') {
        await checkPlayLicenseServer();
      }
    }).catch(() => { /* offline: retain the last server-saved state */ });
    return () => { active = false; };
  }, [cloudAccountUid]);

  useEffect(() => {
    // Follow Android's theme dynamically while no manual override is selected.
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const synchronize = () => setSystemDark(media.matches);
    synchronize();
    media.addEventListener('change', synchronize);
    return () => media.removeEventListener('change', synchronize);
  }, []);
  useEffect(() => {
    applyResolvedAppearance(resolveAppearance(preferences.appearance, systemDark));
  }, [preferences.appearance, systemDark]);


  useEffect(() => {
    void readPreviousLocalVault().then(saved => setPreviousBackupAvailable(Boolean(saved))).catch(() => {});
    void Promise.all([inspectLocalVault(), listReplicas()]).then(([state, replicas]) => {
      setHasVault(state !== 'fresh' || replicas.length > 0);
      if (state === 'corrupt' || state === 'recovery' || (state === 'fresh' && replicas.length > 0)) {
        setStorageFailed(true);
        setGateError('Tresordaten sind vorhanden oder beschädigt. Bitte den Notfallzugriff verwenden.');
      }
    }).catch(() => {setStorageFailed(true);setGateError('Lokaler Speicher konnte nicht geöffnet werden.');})
      .finally(() => setLoading(false));
    void deviceUnlockSupported().then(setDeviceSupported).catch(() => setDeviceSupported(false));
    void biometricIsEnabled().then(setDeviceEnabled).catch(() => setDeviceEnabled(false));
    return onCloudEmailChange((email,uid)=>{setCloudHistory([]);if(restoreOwner.current&&restoreOwner.current!==uid){restoreOwner.current=null;setRestoreCandidate(null);setRestorePassword('');}setCloudUser(email);setCloudAccountUid(uid);setConfirmedSyncUid(current=>current===uid?current:null);setCloudAuthReady(true);});
  }, []);

  useEffect(() => {
    if (!shouldAutomaticallyPromptDeviceUnlock({
      loading, hasVault, deviceSupported, deviceEnabled, working,
      unlocked: data !== null, attempted: autoUnlockAttempted.current
    })) return;
    // Mark before opening Android's biometric prompt to prevent duplicate
    // prompts from React re-renders or StrictMode effect replay.
    autoUnlockAttempted.current = true;
    void deviceUnlock();
  }, [loading, hasVault, deviceSupported, deviceEnabled, working, data]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function lockVault() {
    // Activity counters are best effort. Never keep identifiers around once
    // the vault is locked, and never delay an automatic security lock for stats.
    if (activityFlushTimer.current !== null) window.clearTimeout(activityFlushTimer.current);
    activityFlushTimer.current = null;
    pendingActivities.current = [];
    selectedIdRef.current = null;
    // A deliberate lock must not immediately trigger another automatic prompt.
    autoUnlockAttempted.current = true;
    dataRef.current = null;
    hiddenSince.current = null;
    setKey(null); setData(null); setSalt(''); setMaster(''); setConfirm('');
    setShowRecommend(false); setShowOCR(false); setShowQuickAdd(false); setNetworkPanel(null); setWifiCandidate(null); setWifiPrefill(null); ignoredWifi.current=null;
    setShowImporter(false); setShowBackupPanel(false); setShowMasterChange(false); setShowLocalSnapshots(false); setCloudLoginPassword(''); setCloudDeletePassword(''); setCloudHistory([]); setRestoreCandidate(null); setRestorePassword(''); restoreOwner.current=null;
    setPreviewImage(null); setSelectedId(null); setEditing(null); setReveal([]); setShowExtraDetails(false); setTab('vault');
    setCategoryFilter(null); setPersonFilter(null); setQuery('');
  }

  useBackLayer(()=>{if(!cloudBusy){setRestoreCandidate(null);setRestorePassword('');setCloudError('');restoreOwner.current=null;}},Boolean(restoreCandidate),20);
  const backAction=useRef<()=>void>(()=>{});
  backAction.current=()=>{
    if(closeTopBackLayer())return;
    switch(backDestination({unlocked:Boolean(dataRef.current),working:working||loading,tab,query,categoryFilter,personFilter})){
      case 'clear-query':setQuery('');break;
      case 'clear-filter':setCategoryFilter(null);setPersonFilter(null);break;
      case 'vault':setTab('vault');setQuery('');break;
      case 'lock':lockVault();break;
      case 'minimize':void NativeApp.minimizeApp().catch(()=>{});break;
    }
  };
  useEffect(()=>{
    let disposed=false;let handle:{remove:()=>Promise<void>}|undefined;
    void NativeApp.addListener('backButton',()=>{backAction.current();}).then(h=>{if(disposed)void h.remove();else handle=h;}).catch(()=>{});
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.defaultPrevented&&closeTopBackLayer()){event.preventDefault();}};
    window.addEventListener('keydown',escape);
    return()=>{disposed=true;window.removeEventListener('keydown',escape);if(handle)void handle.remove();};
  },[]);

  useEffect(() => {
    if (!data) return;
    const noteActivity = () => { if (hiddenSince.current === null) lastActivity.current = Date.now(); };
    const background = () => {
      if (hiddenSince.current === null) hiddenSince.current = Date.now();
      if (preferences.backgroundLockMs === 0) lockVault();
    };
    const foreground = () => {
      const away = hiddenSince.current;
      if (shouldLockAfterBackground(away, Date.now(), preferences.backgroundLockMs)) {
        hiddenSince.current = null;
        lockVault();
      } else {
        hiddenSince.current = null;
        lastActivity.current = Date.now();
      }
    };
    const onVisibility = () => { if (document.hidden) background(); else foreground(); };
    const idleTimer = window.setInterval(() => {
      // Background protection has its own separate timeout. Switching apps
      // must never be mistaken for foreground inactivity.
      if (hiddenSince.current === null && shouldLockAfterIdle(lastActivity.current, Date.now(), preferences.idleLockMs))
        lockVault();
    }, 3000);
    window.addEventListener('pointerdown', noteActivity);
    window.addEventListener('keydown', noteActivity);
    document.addEventListener('visibilitychange', onVisibility);
    let disposed = false;
    let nativeHandle: {remove:()=>Promise<void>} | undefined;
    void NativeApp.addListener('appStateChange', state => {
      if (disposed) return;
      if (state.isActive) foreground(); else background();
    }).then(handle => { if (disposed) void handle.remove(); else nativeHandle = handle; })
      .catch(() => { /* Browser also supports document visibility. */ });
    return () => {
      disposed = true;
      void nativeHandle?.remove();
      window.clearInterval(idleTimer);
      window.removeEventListener('pointerdown', noteActivity);
      window.removeEventListener('keydown', noteActivity);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [data !== null, preferences.backgroundLockMs, preferences.idleLockMs]);


  useEffect(()=>{
    if (!preferences.autoSnapshotEnabled || !key) return;
    let active=true;
    void writes.current.then(async()=>{
      if(!active || !dataRef.current) return;
      const encrypted = await readLocalVault();
      if(encrypted) await saveLocalSnapshot(encrypted,preferences.autoSnapshotRetention,preferences.autoSnapshotIntervalMs);
    }).catch(()=>setNotice('Lokale Sicherung konnte nicht erstellt werden.'));
    return ()=>{active=false;};
  },[preferences.autoSnapshotEnabled,preferences.autoSnapshotIntervalMs,preferences.autoSnapshotRetention,key]);

  useEffect(()=>{
    let stopped=false;
    setCloudPending(false);
    setCloudWait('');
    cloudRetryAfter.current=0; cloudRetryFailures.current=0; cloudBlockedRevision.current=null;
    const flush=async()=>{
      const uid=cloudUid();
      if(stopped || !uid || incrementalLabEnabled || incrementalLabOwns(uid) || cloudWorkerBusy.current || Date.now()<cloudRetryAfter.current || !readCloudState(uid).enabled) return;
      cloudWorkerBusy.current=true;
      let revision:string|null=null;
      try {
        const pending=await readPendingCloud(uid);
        if(!stopped)setCloudPending(!!pending);
        if(!pending || cloudUid()!==uid || !readCloudState(uid).enabled) return;
        revision=vaultRevision(pending.envelope);
        if(revision && cloudBlockedRevision.current===revision) return;
        if(cloudBlockedRevision.current!==revision) cloudBlockedRevision.current=null;
        if(!await cloudNetworkAllowed(wifiOnly)) {
          if(!stopped)setCloudWait(wifiOnly?'Wartet auf eine WLAN-Verbindung.':'Wartet auf eine Internetverbindung.');
          return;
        }
        if(!stopped)setCloudWait('');
        await syncPendingCloud(pending,{
          allowed:()=>cloudUid()===uid && !incrementalLabEnabled && !incrementalLabOwns(uid) && readCloudState(uid).enabled,
          local:readLocalVault,download:()=>cloudDownload(uid),
          upload:(env,expected)=>cloudUpload(env,expected,uid,()=>readCloudState(uid).enabled),
          verified:(remote,count)=>writeCloudState(uid,verifiedCloudState(remote,count,true)),
          acknowledge:acknowledgePendingCloud
        });
        if(key && salt && readCloudState(uid).enabled)void cloudPrune(uid,key,salt,()=>readCloudState(uid).enabled);
        cloudRetryFailures.current=0; cloudRetryAfter.current=0; cloudBlockedRevision.current=null;
          if(!stopped){setCloudPending(!!await readPendingCloud(uid));setBackupStatusVersion(v=>v+1);setFormatCheckVersion(v=>v+1);
            window.setTimeout(()=>void flush(),0);}
      } catch (error) {
        if(cloudUid()!==uid || !readCloudState(uid).enabled)return;
        if(revision && error instanceof Error && ['CLOUD_CONFLICT','CLOUD_TOO_LARGE','CLOUD_EMPTY','CLOUD_FORMAT_FROZEN','CLOUD_CHUNK_CONSENT'].includes(error.message)) {
          cloudBlockedRevision.current=revision;
          if(!stopped)setCloudWait(['CLOUD_EMPTY','CLOUD_TOO_LARGE','CLOUD_FORMAT_FROZEN','CLOUD_CHUNK_CONSENT'].includes(error.message)
            ?cloudFailure(error,'upload'):'Cloud-Konflikt. Bitte Sicherungsstände prüfen.');
        } else if(!stopped)setCloudWait('Upload fehlgeschlagen. Ein neuer Versuch folgt automatisch.');
        cloudRetryFailures.current=Math.min(cloudRetryFailures.current+1,6);
        cloudRetryAfter.current=Date.now()+Math.min(1800000,30000*2**(cloudRetryFailures.current-1));
        try {writeCloudState(uid,{...readCloudState(uid),error:true});} catch { /* Keep outbox. */ }
        if(!stopped)setBackupStatusVersion(v=>v+1);
      } finally {cloudWorkerBusy.current=false;}
    };
    void flush();
    const timer=window.setInterval(()=>void flush(),30000);
    const online=()=>{cloudRetryAfter.current=0;void flush();};
    window.addEventListener('online',online);
    window.addEventListener('parola-cloud-queue',online);
    let listener:Awaited<ReturnType<typeof NativeApp.addListener>>|undefined;
    void NativeApp.addListener('appStateChange',state=>{if(state.isActive)online();}).then(h=>{if(stopped)void h.remove();else listener=h;}).catch(()=>{});
    return()=>{stopped=true;window.clearInterval(timer);window.removeEventListener('online',online);window.removeEventListener('parola-cloud-queue',online);if(listener)void listener.remove();};
  },[cloudAccountUid,wifiOnly,key,salt]);

  async function gateSubmit(event: FormEvent) {
    event.preventDefault();
    setGateError('');
    if(separateImport){
      const error=validateNewMasterPassword(master,confirm);
      if(error){setGateError(error);return;}
      if(!window.confirm('Einen neuen Import-Tresor aktivieren? Der bisherige verschlüsselte Stand bleibt als Wiederherstellungskopie erhalten.'))return;
      setWorking(true);
      try {
        const previous=await readLocalVault();
        const uid=cloudUid(); if(uid)setCloudConsent(uid,false);
        const nextSalt=newSalt(), derived=await deriveVaultKey(master,nextSalt);
        const opened=await encryptVault(newVault(),derived,nextSalt);
        await createSeparateImportVault(opened,previous);
        persistedEnvelope.current=opened; dataRef.current=newVault();
        setKey(derived);setSalt(nextSalt);setData(dataRef.current);setHasVault(true);setStorageFailed(false);
        setMaster('');setConfirm('');setSeparateImport(false);setShowImporter(true);
      } catch {setGateError('Import-Tresor konnte nicht sicher angelegt werden.');}
      finally{setWorking(false);}
      return;
    }
    if(storageFailed){setGateError('Speicherfehler. Bitte Notfallzugriff verwenden.');return;}
    if (!master) { setGateError('Master-Passwort eingeben.'); return; }
    if (!hasVault) {
      const setupError = validateNewMasterPassword(master, confirm);
      if (setupError) { setGateError(setupError); return; }
    }
    setWorking(true);
    try {
      const stored = await readLocalVault();
      if (hasVault && !stored) throw new Error('Tresordatei wurde nicht gefunden.');
      const vaultSalt = stored?.salt ?? newSalt();
      const derived = await deriveVaultKey(master, vaultSalt);
      let clear: VaultData;
      if (stored) {
        try {
          clear = await decryptVault(stored, derived);
        } catch (reason) {
          // Authentication failure can also indicate damaged ciphertext.
          // Never delete data on an unlock failure.
          resetFailedUnlocks();
          throw reason;
        }
        if(clear.entries.length && (await listReplicas()).length===0) {
          try { await saveReplica(stored); }
          catch { setNotice('Native Sicherung fehlgeschlagen. Speicher pruefen.'); }
        }
      } else clear = newVault();
      if (!stored) {
        if ((await listReplicas()).length) throw new Error('Recovery copies exist.');
        if (cloudConfigured && !cloudAuthReady) throw new Error('Cloud account status unavailable.');
        const uid=cloudUid();
        if (uid && await cloudDownload(uid)) throw new Error('Cloud vault exists. Use recovery.');
      }
      const opened = stored ?? await encryptVault(clear, derived, vaultSalt);
      if (!stored) await createLocalVault(opened);
      persistedEnvelope.current=opened;
      resetFailedUnlocks();
      hiddenSince.current = null;
      dataRef.current = clear;
      setKey(derived); setSalt(vaultSalt); setData(clear); setHasVault(true);
      setMaster(''); setConfirm(''); lastActivity.current = Date.now();
    } catch {
      setGateError('Entsperren fehlgeschlagen. Bitte Master-Passwort und Tresordaten prüfen.');
    } finally { setWorking(false); }
  }

  async function deviceUnlock() {
    setWorking(true); setGateError('');
    try {
      const stored = await readLocalVault();
      if (!stored) throw new Error('Kein Tresor vorhanden.');
      const derived = await unlockWithDevice();
      const clear = await decryptVault(stored, derived);
      persistedEnvelope.current=stored;
      resetFailedUnlocks();
      hiddenSince.current = null;
      dataRef.current = clear;
      setKey(derived); setSalt(stored.salt); setData(clear); lastActivity.current = Date.now();
    } catch {
      setGateError('Geräteentsperrung fehlgeschlagen. Bitte Master-Passwort verwenden.');
    } finally { setWorking(false); }
  }


  async function mutateVault(transform: (current: VaultData) => VaultData,removed?:{entries?:string[];categories?:string[]},owner?:string): Promise<void> {
    const activeKey = key, activeSalt = salt;
    const task = writes.current.catch(() => {}).then(async () => {
      const current = dataRef.current;
      if(owner && cloudUid()!==owner)throw new Error('ACCOUNT_CHANGED');
      if (!current || !activeKey || !activeSalt) throw new Error('Tresor ist gesperrt.');
      const next = transform(current);
      const encrypted = await encryptVault(next, activeKey, activeSalt);
      if(!persistedEnvelope.current) throw new Error('Tresorstatus fehlt. Bitte erneut öffnen.');
      const checked=await decryptVault(encrypted,activeKey);
      if(JSON.stringify(checked)!==JSON.stringify(next)) throw new Error('Tresorprüfung fehlgeschlagen.');
      if(owner && cloudUid()!==owner)throw new Error('ACCOUNT_CHANGED');
      // Persist and verify the independent Android copy before acknowledging the edit.
      await saveReplica(encrypted);
      const uid=cloudUid();
      const cloudState=uid ? readCloudState(uid) : null;
      const pending:PendingCloudBackup|undefined=uid && cloudState?.enabled && !incrementalLabEnabled && !incrementalLabOwns(uid)
        ? {uid,envelope:await encryptVault(backupData(next,preferences,true),activeKey,activeSalt),
          expectedRevision:cloudState.revision,count:next.entries.length,sourceNonce:encrypted.nonce} : undefined;
      const removal=uid && incrementalLabOwns(uid)?{uid,entries:removed?.entries??[],categories:removed?.categories??[],
        presentEntries:next.entries.map(e=>e.id),presentCategories:(next.categories??[]).map(c=>c.id)}:undefined;
      if(owner && cloudUid()!==owner)throw new Error('ACCOUNT_CHANGED');
      await writeLocalVault(encrypted,persistedEnvelope.current,pending,removal);
      persistedEnvelope.current=encrypted;
      void maintainLocalRetention(activeKey,activeSalt).catch(()=>{/* Retention failure must preserve the saved vault. */});
      if (preferences.autoSnapshotEnabled) {
        // Snapshot errors must never undo a successfully encrypted credential edit.
        try { await saveLocalSnapshot(encrypted,preferences.autoSnapshotRetention,preferences.autoSnapshotIntervalMs); }
        catch { setNotice('Eintrag gespeichert, aber lokale Zusatzsicherung fehlgeschlagen.'); }
      }
        if(pending) {setBackupStatusVersion(v=>v+1);window.setTimeout(()=>window.dispatchEvent(new Event('parola-cloud-queue')),0);}
      // Locking the UI must not be undone by a pending write.
      if (dataRef.current !== null) { dataRef.current = next; setData(next); }
    });
    writes.current = task.catch(() => {});
    await task;
  }

  async function saveEntry(entry: VaultEntry) {
    let existed = false;
    await mutateVault(current => {
      const previous = current.entries.find(value => value.id === entry.id);
      existed = Boolean(previous);
      if (!ultra) {
        const accessError = freeEntryEditError(previous, entry);
        if (accessError) throw new Error(accessError);
      }
      const replacement = trackPasswordHistory(previous, { ...entry, activity: previous?.activity ?? entry.activity });
      const withEntry = { ...current, entries: previous
        ? current.entries.map(value => value.id === entry.id ? replacement : value)
        : [replacement, ...current.entries] };
      return ensureEntryCategories(withEntry, replacement);
    });
    setNotice(existed ? 'Eintrag aktualisiert' : 'Eintrag verschlüsselt gespeichert');
  }

  async function saveCategory(category: VaultCategory, oldId?: string) {
    await mutateVault(current => upsertCategory(current, category, oldId));
    setNotice(oldId ? 'Kategorie aktualisiert' : 'Kategorie erstellt');
  }
  async function createCategoryFromEntry(name: string): Promise<string> {
    let savedName = name.trim();
    await mutateVault(current => {
      const result = createCategoryForEntry(current, savedName);
      savedName = result.name;
      return result.vault;
    });
    setNotice('Kategorie "' + savedName + '" erstellt');
    return savedName;
  }
  async function deleteCategory(id: string) {
    await mutateVault(current => removeCategory(current, id),{categories:[id]});
    setNotice('Kategorie entfernt; Einträge bleiben erhalten');
  }

  async function setEntryLocation(id: string, location: 'active'|'archived'|'trashed') {
    await mutateVault(current => moveEntry(current, id, location));
    setSelectedId(null);
    setNotice(location==='active'?'Eintrag wiederhergestellt':location==='archived'?'Eintrag archiviert':'Eintrag in Papierkorb verschoben');
  }
  async function deleteEntry(entry: VaultEntry) {
    if (!window.confirm('Eintrag "' + entry.title + '" in den Papierkorb verschieben? Er kann später wiederhergestellt werden.')) return;
    try { await setEntryLocation(entry.id,'trashed'); }
    catch { setNotice('Verschieben fehlgeschlagen'); }
  }
  async function eraseTrashed(id: string) {
    await mutateVault(current => eraseTrashedEntry(current,id),{entries:[id]});
    setNotice('Eintrag endgültig entfernt');
  }

  async function toggleFavorite(entry: VaultEntry) {
    try { await mutateVault(current=>({...current,entries:current.entries.map(value=>value.id===entry.id?{...value,favorite:!value.favorite,updatedAt:Date.now()}:value)})); }
    catch { setNotice('Änderung fehlgeschlagen'); }
  }

  function scheduleActivityFlush() {
    if (activityFlushTimer.current !== null) window.clearTimeout(activityFlushTimer.current);
    activityFlushTimer.current = window.setTimeout(() => {
      activityFlushTimer.current = null;
      // Never interrupt an open detail sheet; merge lightweight activity once
      // the user has returned to the vault and stopped interacting.
      if (selectedIdRef.current !== null || dataRef.current === null) return;
      if (document.hidden || Date.now() - lastActivity.current < 4000) {
        scheduleActivityFlush();
        return;
      }
      const batch = pendingActivities.current.splice(0);
      if (!batch.length) return;
      void mutateVault(current => applyActivityBatch(current, batch))
        .catch(() => { /* Activity stats must never block credentials. */ });
    }, 4000);
  }

  useEffect(() => {
    if (selectedId === null && pendingActivities.current.length > 0) scheduleActivityFlush();
    return () => {
      if (activityFlushTimer.current !== null) window.clearTimeout(activityFlushTimer.current);
      activityFlushTimer.current = null;
    };
  }, [selectedId]);

  function recordActivity(entryId: string, kind: ActivityKind, fieldType?: string) {
    if (!dataRef.current) return;
    pendingActivities.current.push({ entryId, kind, fieldType, at: Date.now() });
    if (selectedIdRef.current === null) scheduleActivityFlush();
  }

  function openEntry(id: string) {
    selectedIdRef.current = id;
    if (activityFlushTimer.current !== null) window.clearTimeout(activityFlushTimer.current);
    activityFlushTimer.current = null;
    setPreviewImage(null); setSelectedId(id); setReveal([]); setShowExtraDetails(false);
    recordActivity(id, 'open');
  }

  function toggleReveal(fieldId: string, entryId: string) {
    const wasShown = reveal.includes(fieldId);
    setReveal(current => current.includes(fieldId) ? current.filter(id => id !== fieldId) : [...current, fieldId]);
    if (!wasShown) recordActivity(entryId, 'reveal');
  }

  async function copyValue(value: string, label: string, entryId?: string, fieldType?: string) {
    try {
      await Clipboard.write({ string: value });
      const previous = pendingClipboard.current;
      if (previous) window.clearTimeout(previous.timer);
      pendingClipboard.current = null;
      if (preferences.clipboardClearMs > 0) {
        const expiresAt = Date.now() + preferences.clipboardClearMs;
        const timer = window.setTimeout(() => void clearCopiedValueWhenDue(), preferences.clipboardClearMs);
        pendingClipboard.current = { value, expiresAt, timer };
      }
      setNotice(label + ' kopiert');
      if (entryId) recordActivity(entryId, 'copy', fieldType ?? label);
    } catch { setNotice('Kopieren nicht möglich - Clipboard-Berechtigung prüfen'); }
  }  async function clearHistory(entryId: string) {
    try {
      await mutateVault(current => ({ ...current, entries: current.entries.map(entry =>
        entry.id === entryId ? { ...entry, passwordHistory: [] } : entry
      ) }));
      setNotice('Passwort-Historie gelöscht');
    } catch { setNotice('Historie konnte nicht gelöscht werden'); }
  }

  async function exportVault(format: 'encrypted' | 'csv' | 'xlsx') {
    if (!key || !dataRef.current) throw new Error('Bitte zuerst den Tresor entsperren.');
    if (format !== 'encrypted' && !window.confirm(
      'ACHTUNG: CSV/XLSX enthalten Passwörter, PINs und weitere vertrauliche Angaben als Klartext. Die ausgewählte Datei ist NICHT verschlüsselt. Wirklich exportieren?'
    )) return;
    await writes.current;
    const latest = dataRef.current;
    if (!latest) throw new Error('Der Tresor wurde inzwischen gesperrt.');
    if (format === 'encrypted') {
      const snapshot=backupData(latest,preferencesRef.current,true);
      let verified:boolean;
      try {verified=await saveStreamBackup(newBackupFilename('parola'),snapshot,key,salt,reportBackupProgress);}
      finally {reportBackupProgress(null);}
      setNotice('Verschlüsseltes Parola-Backup exportiert');
      return verified;
    } else if (format === 'xlsx') {
      const bytes=exportVaultXlsx({...latest,entries:entriesAt(latest,'active')});
      await saveUserBinaryExport('Parola-'+new Date().toISOString().slice(0,10)+'.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',bytes);
      setNotice('XLSX-Klartextdatei erstellt - bitte geschützt aufbewahren');
    } else {
      await saveUserExport(newBackupFilename('csv'), 'text/csv', exportVaultCsv({...latest,entries:entriesAt(latest,'active')}));
      setNotice('CSV-Klartextdatei erstellt – bitte geschützt aufbewahren');
    }
  }

  async function reloadSnapshots(){
    setLocalSnapshots(await listLocalSnapshots());
  }
  async function createLocalSnapshot(){
    if(snapshotBusy || !key) return;
    setSnapshotBusy(true);
    try{
      await writes.current;
      const current=await readLocalVault();
      if(!current) throw new Error('Kein Tresor vorhanden.');
      await saveLocalSnapshot(current,preferences.autoSnapshotRetention,0);
      await reloadSnapshots();
      setNotice('Lokale verschlüsselte Sicherung erstellt.');
    }catch(error){setNotice(error instanceof Error?error.message:'Sicherung fehlgeschlagen.');}
    finally{setSnapshotBusy(false);}
  }
  async function exportLocalSnapshot(id:string){
    if(snapshotBusy || !key)return;
    setSnapshotBusy(true);
    try{
      const encrypted=await readLocalSnapshot(id);
      if(!encrypted)throw new Error('Sicherung nicht mehr vorhanden.');
      await saveLegacyBackup('Parola-Sicherung-'+id.slice(9)+'.parola',encrypted);
      setNotice('Verschlüsseltes Backup exportiert.');
    }catch(error){setNotice(error instanceof Error?error.message:'Export fehlgeschlagen.');}
    finally{setSnapshotBusy(false);}
  }
  async function restoreLocalSnapshot(id:string){
    if(snapshotBusy || !key)return;
    setSnapshotBusy(true);
    try{
      await writes.current;
      const encrypted=await readLocalSnapshot(id);
      if(!encrypted || encrypted.salt!==salt)throw new Error('Sicherung nicht vorhanden oder nicht mit aktuellem Master-Passwort verwendbar.');
      validateImportedVault(await decryptVault(encrypted,key));
      if(!window.confirm('Den aktuellen Tresor durch diese geprüfte, ältere lokale Sicherung ersetzen? Der bisherige Tresor bleibt als verschlüsselte Rückfallkopie erhalten.'))return;
      const uid=cloudUid(); if(uid)setCloudConsent(uid,false);
      await disableDeviceUnlock();
      setDeviceEnabled(false);
      await replaceVaultWithVerifiedCloudCopy(encrypted,persistedEnvelope.current);
      lockVault();
      setHasVault(true);
      window.alert('Lokale Sicherung wiederhergestellt. Bitte mit dem Master-Passwort erneut entsperren.');
    }catch(error){setNotice(error instanceof Error?error.message:'Wiederherstellung fehlgeschlagen.');}
    finally{setSnapshotBusy(false);}
  }
  async function importEncryptedVault(incoming: VaultData,restorePrefs=false) {
    const uid=cloudUid();
    if(uid) setCloudConsent(uid,false);
    let imported = 0;
    await mutateVault(current => {
      const { fresh } = skipDuplicates(current.entries, incoming.entries);
      imported = fresh.length;
      const cloned = fresh.map(entry => ({
        ...entry,
        id: crypto.randomUUID(),
        fields: (entry.fields ?? []).map(field => ({ ...field, id: crypto.randomUUID() })),
        categories: [...entry.categories],
        images: [...entry.images]
      }));
      const knownCategories = categoriesForVault(current);
      const names = new Set(knownCategories.map(category => category.name.toLocaleLowerCase('de')));
      const incomingIds = new Map<string,string>();
      for (const category of incoming.categories ?? []) {
        if (!category || typeof category.name !== 'string') continue;
        const name = category.name.trim();
        if (!name || name.length > 70) continue;
        const existing = knownCategories.find(item => item.name.toLocaleLowerCase('de') === name.toLocaleLowerCase('de'));
        if (existing) { incomingIds.set(category.id, existing.id); continue; }
        const newId=crypto.randomUUID();
        knownCategories.push({ ...category, id:newId, parentId:undefined });
        incomingIds.set(category.id,newId);
        names.add(name.toLocaleLowerCase('de'));
      }
      for (const category of incoming.categories ?? []) {
        const mapped = knownCategories.find(item=>item.id===incomingIds.get(category.id));
        if (mapped && category.parentId && incomingIds.has(category.parentId) && incomingIds.get(category.id)!==incomingIds.get(category.parentId)) {
          if (!current.categories?.some(item=>item.id===mapped.id)) mapped.parentId=incomingIds.get(category.parentId);
        }
      }
      let merged: VaultData = {
        ...current,
        entries: [...cloned, ...current.entries],
        categories: knownCategories
      };
      for (const entry of cloned) merged = ensureEntryCategories(merged, entry);
      return merged;
    });
    if(restorePrefs&&incoming.backupSettings)setPreferences(p=>applyBackupSettings(p,incoming.backupSettings));
    setNotice(imported + ' Einträge aus verschlüsseltem Backup importiert'+(restorePrefs&&incoming.backupSettings?' · Einstellungen übernommen':''));
  }

  async function changeMasterPassword(previous: string, next: string,rotation?:{salt:string}) {
    if(incrementalLabOwns(cloudUid()) && !rotation)throw new Error('Bitte den Schlüsselwechsel unter Verschlüsselte Synchronisierung verwenden.');
    if (!key || !dataRef.current) throw new Error('Tresor gesperrt.');
    await writes.current;
    const encrypted = await readLocalVault();
    if (!encrypted) throw new Error('Kein Tresor vorhanden.');
    const previousKey = await deriveVaultKey(previous, encrypted.salt);
    // Only the correct current master password may rotate the key.
    const clear = await decryptVault(encrypted, previousKey);
    const newVaultSalt = rotation?.salt??newSalt();
    const nextKey = await deriveVaultKey(next, newVaultSalt);
    const replacement = await encryptVault(clear, nextKey, newVaultSalt);
    const uid=cloudUid(), cloudState=uid?readCloudState(uid):null;
    const pending:PendingCloudBackup|undefined=uid && cloudState?.enabled && !rotation
      ? {uid,envelope:await encryptVault(backupData(clear,preferences,true),nextKey,newVaultSalt),
        expectedRevision:cloudState.revision,count:clear.entries.length,sourceNonce:replacement.nonce} : undefined;
    await saveReplica(replacement);
    await replaceVaultAfterPasswordChange(replacement,encrypted,pending);
    if(pending){setBackupStatusVersion(v=>v+1);window.setTimeout(()=>window.dispatchEvent(new Event('parola-cloud-queue')),0);}
    persistedEnvelope.current=replacement;
    // Current UI is now bound to the new key, even if removing an obsolete
    // biometric key fails afterward.
    dataRef.current = clear;
    setKey(nextKey);
    setSalt(newVaultSalt);
    setPreviousBackupAvailable(true);
    try { await disableDeviceUnlock(); }
    catch { /* Old biometric key cannot unlock the new encrypted envelope. */ }
    setDeviceEnabled(false);
    resetFailedUnlocks();
    setNotice('Master-Passwort geändert. Ältere Sicherungen benötigen gegebenenfalls das frühere Passwort.');
  }

  async function toggleDevice() {
    if (!key) return;
    try {
      if (deviceEnabled) { await disableDeviceUnlock(); setDeviceEnabled(false); setNotice('Geräteentsperrung deaktiviert'); }
      else { await enableDeviceUnlock(key); setDeviceEnabled(true); setNotice('Geräteentsperrung aktiviert'); }
    } catch { setNotice('Geräteauthentifizierung abgebrochen oder nicht verfügbar'); }
  }

  async function signIntoCloud(create: boolean) {
    if(cloudBusy)return; setCloudErrorSection('account'); setCloudBusy(true); setCloudError('');
    try {
      await cloudSignIn(cloudLoginEmail.trim(), cloudLoginPassword, create);
      setCloudLoginPassword(''); setCloudUser(cloudEmail());
      setNotice('Parola-Konto verbunden');
    } catch { setCloudError('Anmeldung fehlgeschlagen. E-Mail und Passwort prüfen.'); }
    finally { setCloudBusy(false); }
  }

  async function signIntoCloudGoogle() {
    if(cloudBusy)return; setCloudErrorSection('account'); setCloudBusy(true); setCloudError('');
    try {
      await cloudSignInWithGoogle();
      setCloudLoginPassword('');
      setCloudUser(cloudEmail());
      setNotice('Google-Konto verbunden. Dein lokaler Tresor bleibt verschlüsselt.');
    } catch (error) {
      setCloudError(googleSignInErrorText(error));
    } finally {
      setCloudBusy(false);
    }
  }

  async function deleteFirebaseAccount() {
    if (!cloudUser || cloudBusy || (!cloudDeletePassword && !cloudHasGoogleProvider())) return;
    if (window.prompt('Zur endgültigen Löschung deines Firebase-Kontos und aller Cloud-Daten LÖSCHEN eingeben:') !== 'LÖSCHEN') return;
    setCloudErrorSection('delete'); setCloudBusy(true); setCloudError('');
    try {
      await cloudDeleteAccount(cloudDeletePassword);
      await clearLicenseCache();
      setCloudUser(null);
      setCloudDeletePassword('');
      setNotice('Firebase-Konto und Cloud-Daten gelöscht. Dein lokaler Tresor bleibt erhalten.');
    } catch {
      setCloudError('Kontolöschung fehlgeschlagen. Prüfe Anmeldung und Serververbindung. Lokale Daten bleiben erhalten.');
    } finally {
      setCloudDeletePassword('');
      setCloudBusy(false);
    }
  }

  async function enableAutomaticCloud() {
    if(cloudBusy)return;
    const uid=cloudUid(); if(!uid)return;
    if(incrementalLabEnabled && confirmedSyncUid!==uid){
      setNotice('Bitte zuerst die verschlüsselte Synchronisierung serverseitig bestätigen.');return;
    }
    if(incrementalLabOwns(uid)){
      try{setCloudConsent(uid,true);setBackupStatusVersion(v=>v+1);setNotice('Automatische Synchronisierung aktiviert.');}
      catch{setNotice('Einstellung konnte nicht gespeichert werden.');}
      return;
    }
    if(incrementalLabEnabled){setNotice('Bitte zuerst die verschlüsselte Synchronisierung unter Cloud aktivieren.');return;}
    setCloudBusy(true);setCloudErrorSection('backup');setCloudError('');
    try {
      await writes.current;
      const latest=dataRef.current, local=await readLocalVault();
      if(!latest?.entries.length || !local || !key)throw new Error('Bitte zuerst einen nicht leeren Tresor öffnen.');
      const payload=backupData(latest,preferences,true);
      const envelope=await encryptVault(payload,key,salt);
      await checkCloudUploadCapacity(uid,envelope.ciphertext.length);
      const remote=await cloudDownload(uid);
      if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
      if(remote) {
        let matches=false;
        try {matches=JSON.stringify(await decryptVault(remote,key))===JSON.stringify(payload);}catch{/* Require review. */}
        if(!matches)throw new Error('Vorhandene Cloud-Sicherung zuerst prüfen.');
        if(!await confirmChunkCloudCompatibility(uid))return;
        writeCloudState(uid,verifiedCloudState(remote,latest.entries.length,false));
        if(await cloudNeedsChunkMigration(uid)) {
          await queuePendingCloud({uid,envelope,expectedRevision:vaultRevision(remote),count:latest.entries.length,sourceNonce:local.nonce});
        }
      } else {
        if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
        if(!await confirmChunkCloudCompatibility(uid))return;
        await queuePendingCloud({uid,envelope,expectedRevision:null,count:latest.entries.length,sourceNonce:local.nonce});
      }
      if(cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
      setCloudConsent(uid,true);setBackupStatusVersion(v=>v+1);
      window.dispatchEvent(new Event('parola-cloud-queue'));
      setNotice('Automatische verschlüsselte Cloud-Sicherung aktiviert.');
    } catch(error) {
      setCloudError(error instanceof Error && ['Bitte zuerst einen nicht leeren Tresor öffnen.','Vorhandene Cloud-Sicherung zuerst prüfen.'].includes(error.message)
        ? error.message : cloudFailure(error,'upload'));
    } finally {setCloudBusy(false);}
  }

  async function uploadCloud() {
    if(incrementalLabEnabled){setNotice('Bitte die verschlüsselte Synchronisierung unter Cloud verwenden.');return;}
    if(cloudBusy)return; setCloudErrorSection('backup'); setCloudBusy(true); setCloudError('');
    try {
      await writes.current;
      const latest=dataRef.current, uid=cloudUid();
      if(!latest||!key||!uid)throw new Error('Kein lokaler Tresor oder Konto.');
      if(!latest.entries.length) throw new Error('Leere Tresore werden nicht in die Cloud gesichert.');
      const payload=backupData(latest,preferences,true);
      const stored=await encryptVault(payload,key,salt);
      await checkCloudUploadCapacity(uid,stored.ciphertext.length);
      const previous=await cloudDownload(uid);
      if(previous){
        let same=false;
        try {
          const old=await decryptVault(previous,key);
          same=JSON.stringify(old)===JSON.stringify(payload);
          if(same && !await cloudNeedsChunkMigration(uid)){
            if(!await confirmChunkCloudCompatibility(uid))return;
            writeCloudState(uid,verifiedCloudState(previous,latest.entries.length,readCloudState(uid).enabled));
            setBackupStatusVersion(v=>v+1);
            setNotice('Die Cloud-Sicherung ist bereits aktuell.');return;
          }
        }catch{/* Different master password or earlier backup; never silently overwrite. */}
        if(!same && !window.confirm('Vorhandene Cloud-Sicherung durch diesen vollständigen Tresor einschließlich Bildern ersetzen? Änderungen anderer Geräte werden nicht zusammengeführt. Die vorherige Cloud-Generation bleibt erhalten.'))return;
      }
      if(!dataRef.current||cloudUid()!==uid)throw new Error('ACCOUNT_CHANGED');
      if(!await confirmChunkCloudCompatibility(uid))return;
      await cloudUpload(stored,vaultRevision(previous),uid);
      const verified=await cloudDownload(uid);
      if(!verified || !sameEncryptedEnvelope(verified,stored)) throw new Error('Cloud verification failed');
      writeCloudState(uid,verifiedCloudState(verified,latest.entries.length,readCloudState(uid).enabled));
      setFormatCheckVersion(v=>v+1);
      setBackupStatusVersion(v=>v+1);
      setNotice('Deine verschlüsselte Sicherung wurde gespeichert.');
    } catch (error) {
      setCloudError(cloudFailure(error,'upload'));
    } finally { setCloudBusy(false); }
  }

  async function downloadCloud() {
    if(cloudBusy)return; setCloudErrorSection('backup'); setCloudBusy(true); setCloudError('');
    try {
      const uid=cloudUid();if(!uid)throw new Error('ACCOUNT_CHANGED');
      const remote = await cloudDownload(uid);
      if (!remote) { setCloudError('Für dein Konto gibt es noch keine Cloud-Sicherung.'); return; }
      if(!dataRef.current||cloudUid()!==uid)return;
      restoreOwner.current=uid;setRestorePassword(''); setRestoreSettings(true);
      setRestoreCandidate(remote);
    } catch(error) {
      setCloudError(cloudFailure(error,'download'));
    } finally { setCloudBusy(false); }
  }

  async function loadCloudHistory() {
    const uid=cloudUid(); if(!uid||cloudBusy)return;
    setCloudErrorSection('backup');setCloudBusy(true);setCloudError('');
    try {
      const history=await cloudGenerations(uid);
      if(cloudUid()!==uid || !dataRef.current)return;
      setCloudHistory(history.map(item=>({...item,uid})));
      const cursor=history.find(item=>item.nextCursor)?.nextCursor;
      setCloudHistoryCursor(cursor?{uid,id:cursor}:null);
      if(!history.length)setNotice('Keine historischen Cloud-Sicherungen gefunden.');
    } catch(error) {setCloudError(cloudFailure(error,'download'));}
    finally {setCloudBusy(false);}
  }

  async function loadMoreCloudHistory() {
    const cursor=cloudHistoryCursor;
    if(!cursor || cursor.uid!==cloudUid() || cloudBusy)return;
    setCloudBusy(true);setCloudError('');
    try {
      const page=await cloudChunkHistoryPage(cursor.uid,cursor.id);
      if(cloudUid()!==cursor.uid)return;
      setCloudHistory(old=>[...old,...page.entries.filter(e=>!old.some(x=>x.id===e.id)).map(e=>({...e,uid:cursor.uid}))]);
      setCloudHistoryCursor(page.next?{uid:cursor.uid,id:page.next}:null);
    }catch(error){setCloudError(cloudFailure(error,'download'));}
    finally{setCloudBusy(false);}
  }

  async function selectCloudHistory(id:string) {
    const item=cloudHistory.find(x=>x.id===id&&x.uid===cloudUid());
    if(!item)return;
    setCloudBusy(true);setCloudError('');
    try {
      const envelope=item.envelope??await loadCloudGeneration(item.uid,item.id);
      if(cloudUid()!==item.uid)return;
      restoreOwner.current=item.uid;setRestorePassword('');setRestoreSettings(true);setRestoreCandidate(envelope);
    }catch(error){setCloudError(cloudFailure(error,'download'));}
    finally{setCloudBusy(false);}
  }

  async function confirmCloudRestore(event: FormEvent) {
    event.preventDefault();
    if (!restoreCandidate || cloudBusy) return;
    setCloudBusy(true); setCloudError('');
    try {
      const uid=cloudUid();
      if(!uid||restoreOwner.current!==uid)throw new Error('Konto wurde gewechselt. Bitte Sicherung erneut laden.');
      const verified=validateImportedVault(await verifyCloudVault(restoreCandidate,restorePassword));
      await writes.current;
      const latest=dataRef.current;
      if(!latest||!uid||cloudUid()!==uid)throw new Error('Tresor oder Konto wurde gewechselt.');
      const merged=preserveLocalImages(verified,latest);
      const remoteKey=await deriveVaultKey(restorePassword,restoreCandidate.salt);
      const replacement=await encryptVault(merged,remoteKey,restoreCandidate.salt);
      if(!dataRef.current||cloudUid()!==uid)throw new Error('Tresor oder Konto wurde gewechselt.');
      setCloudConsent(uid,false);
      await disableDeviceUnlock();
      setDeviceEnabled(false);
      if(!dataRef.current||cloudUid()!==uid)throw new Error('Tresor oder Konto wurde gewechselt.');
      if(verified.entries.length) await saveReplica(replacement);
      await replaceVaultWithVerifiedCloudCopy(replacement,persistedEnvelope.current);
      if(restoreSettings&&verified.backupSettings)setPreferences(p=>applyBackupSettings(p,verified.backupSettings));
      setPreviousBackupAvailable(true);
      setRestoreCandidate(null); setRestorePassword('');
      lockVault(); setHasVault(true);
      setNotice('Cloud-Sicherung wiederhergestellt. Bitte mit dem Sicherungspasswort öffnen.');
    } catch (error) {
      setCloudError(error instanceof Error ? error.message : 'Wiederherstellung fehlgeschlagen. Deine lokale Version bleibt erhalten.');
    } finally { setCloudBusy(false); }
  }

  async function undoCloudRestore() {
    setCloudErrorSection('backup');
    if (!window.confirm('Den vorherigen lokalen Tresor zurückholen? Der aktuelle Stand bleibt verschlüsselt als Rückfallkopie erhalten.')) return;
    setCloudBusy(true); setCloudError('');
    try {
      await writes.current;
      const uid=cloudUid(); if(uid)setCloudConsent(uid,false);
      await disableDeviceUnlock();
      setDeviceEnabled(false);
      if (!await restorePreviousLocalVault(persistedEnvelope.current)) throw new Error('Keine vorherige lokale Sicherung gefunden.');
      setRestoreCandidate(null); setRestorePassword('');
      lockVault(); setHasVault(true);
      setNotice('Vorherigen Tresor wiederhergestellt. Bitte erneut entsperren.');
    } catch (error) {
      setCloudError(error instanceof Error ? error.message : 'Lokale Wiederherstellung fehlgeschlagen.');
    } finally { setCloudBusy(false); }
  }

  const entries = data ? entriesAt(data,'active') : [];
  const categories = useMemo(() => data ? categoriesForVault(data) : [], [data]);
  const securitySummary=useMemo(()=>data?calculatePasswordSecurity(data):null,[data]);
  const cloudEstimate=useMemo(()=>{
    if(!data || !chunkedCloudEnabled || tab!=='account' || backupTarget!=='cloud' ||
      cloudFormat?.uid!==cloudAccountUid || cloudFormat?.mode!=='chunked')return null;
    try{return estimateCloudCost(new TextEncoder().encode(JSON.stringify(backupData(data,preferences,true))).length);}
    catch{return null;}
  },[data,preferences,tab,backupTarget,cloudFormat,cloudAccountUid]);
  const simple = preferences.mode === 'simple';
  const selectedAppearance = resolveAppearance(preferences.appearance, systemDark);
  const people = useMemo(() => [...new Set(entries.map(item => item.person).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')), [data]);
  const filtered = useMemo(() => { const matches=entries.filter(item => {
    if (tab === 'favorites' && !item.favorite) return false;
    if (categoryFilter && !item.categories.some(name=>categoryAndDescendants(categories,categoryFilter).has(categoryKey(name)))) return false;
    if (personFilter && item.person !== personFilter) return false;
    const needle = query.toLocaleLowerCase('de');
    return [item.title, item.description, item.username, item.email, item.website, item.person, ...item.categories, ...(item.tags??[]), ...(item.fields ?? []).map(field => field.label)]
      .some(value => value.toLocaleLowerCase('de').includes(needle));
  }); return sortVaultEntries(matches,preferences.vaultSort);
  }, [data, tab, categoryFilter, personFilter, query, preferences.vaultSort]);
  const selected = entries.find(item => item.id === selectedId) ?? null;

  if (loading) return <main className="lock-layout"><div className="loader"/><p>Verschlüsselter Tresor wird vorbereitet...</p></main>;

  if (!data) return (
    <main className="lock-layout">
      <div className="lock-glow"/>
      <section className="lock-card">
        <label className="gate-language-picker"><Globe2 size={17}/>
          <span className="sr-only">{t('ui.language')}</span>
          <select aria-label={t('ui.language')} value={preferences.language}
            onChange={event => setPreferences(previous => ({...previous, language: event.target.value as UserPreferences['language']}))}>
            <option value="system">{t('ui.auto')}</option>
            {SUPPORTED_LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
          </select>
        </label>
        <button type="button" className="recommend-gate-brand" onClick={() => setShowRecommend(true)} aria-label={recommendLabel}><span className="brand-icon large"><img src="/parola-icon.png" alt="" /></span><span className="eyebrow parola-gate-title">PASSWORT MANAGER: PAROLA</span></button>
        <h1>{hasVault ? <>{l('vaultHero')}<br/><span>{l('protectedHero')}</span></> : <>{l('passwordHero')}<br/><span>{l('simpleHero')}</span></>}</h1>
        <p className="lock-intro">{hasVault
          ? l('openIntro')
          : l('createIntro')}</p>
        <div className="lock-pill"><LockKeyhole size={15}/> {l('encryptedNotice')}</div>
        <button type="button" className="secondary-btn" onClick={()=>setRecoveryOpen(v=>!v)}>Notfallzugriff / Sicherungen</button>
        {hasVault&&!recoveryOpen&&<button type="button" className="secondary-btn" onClick={()=>{setSeparateImport(v=>!v);setMaster('');setConfirm('');setGateError('');}}>{separateImport?'Import-Vorbereitung abbrechen':'Separaten PasswordSafe-Import vorbereiten'}</button>}
        {recoveryOpen&&<RecoveryPanel onClose={()=>setRecoveryOpen(false)}/>}
        {!recoveryOpen&&<form className="gate-form" onSubmit={gateSubmit}>
          {separateImport&&<p>Ein neuer Import-Tresor wird aktiv. Vorhandene verschlüsselte Stände bleiben erhalten.</p>}
          <label>{hasVault&&!separateImport ? l('existingPassword') : l('newPassword')}
            <span className="master-password-control">
              <input type={showMaster ? 'text' : 'password'} autoComplete={hasVault&&!separateImport ? 'current-password' : 'new-password'}
                value={master} onChange={e => setMaster(e.target.value)}
                placeholder={hasVault ? l('passwordPlaceholder') : l('minimumSix')} />
              <button type="button" className="master-visibility" onClick={() => setShowMaster(value => !value)}
                aria-label={showMaster ? 'Passwort verbergen' : 'Passwort anzeigen'}>{showMaster ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
            </span>
          </label>
          {(!hasVault||separateImport) && <>
            <p className="master-advice"><ShieldCheck size={18}/> <span><strong>Empfohlen: 12 Zeichen oder mehr.</strong> Mindestens 6 Zeichen sind erlaubt. Ein kurzes Passwort ist leichter zu erraten.</span></p>
            {master && masterPasswordStrength(master) === 'below-recommendation' && <p className="master-warning" role="status">Das Passwort ist zulässig, aber weniger sicher. Für den Schutz aller Zugänge lieber ein längeres wählen.</p>}
            <label>Passwort zur Kontrolle wiederholen
              <input type={showMaster ? 'text' : 'password'} autoComplete="new-password" value={confirm}
                onChange={e => setConfirm(e.target.value)} placeholder="Dasselbe Passwort erneut eingeben"/>
            </label>
          </>}
          {gateError && <p className="error-box" role="alert">{gateError}</p>}
          <button className="primary-btn full" type="submit" disabled={working||(storageFailed&&!separateImport)}>{working ? 'Bitte prüfen...' : separateImport ? 'Import-Tresor anlegen' : hasVault ? t('auth.unlock') : t('auth.create')} <ArrowLeft className="arrow-right" size={18}/></button>
        </form>}
        {storageFailed&&<p role="alert">Lokaler Speicher nicht lesbar. Keine Neuerstellung möglich.</p>}
        {hasVault && deviceSupported && deviceEnabled && <button className="biometric-btn" disabled={working} onClick={() => void deviceUnlock()}><Fingerprint size={21}/> {l('biometricOpen')}</button>}

        <p className="lock-footnote">{hasVault ? l('existingFootnote') : l('newFootnote')}</p>
      </section>
      <footer className="lock-footer">Passwort Manager: Parola · by Shadowless Studios</footer>
      {showRecommend && <RecommendApp onClose={() => setShowRecommend(false)}/>}
    </main>
  );

  const sectionTitle = tab === 'archive' ? 'Archiv und Papierkorb' : tab === 'vault' ? t('vault.my') : t(NAV_TEXT[tab]);
  const showEntries = tab === 'vault' || tab === 'favorites' || (tab === 'categories' && categoryFilter) || (tab === 'people' && personFilter);

  return (
    <div className={(simple ? 'app-shell simple-ui text-' + preferences.textSize : 'app-shell expert-ui')+
      (tab==='vault'?' vault-landing':'')}>
      <div className="app-content">
        <header className="topbar">
          <button type="button" className="brand-line recommend-brand" aria-label={recommendLabel} title={recommendLabel} onClick={() => setShowRecommend(true)}><span className="brand-icon"><img src="/parola-icon.png" alt="" /></span><span><strong>Passwort Manager: <span>Parola</span></strong><small>SHADOWLESS STUDIOS</small></span></button>
          <div className="top-actions">
            <span className="security-indicator"><span className="status-dot"/> {t('vault.encrypted')}</span>
            {!simple && <button type="button" className="mode-switch compact-switch" title="Bedienmodus wechseln"
              aria-label={'Zu ' + (simple ? 'Experten-Modus' : 'Einfach-Modus') + ' wechseln'}
              onClick={() => setPreferences(old => ({...old, mode: old.mode === 'simple' ? 'expert' : 'simple'}))}>
              <SlidersHorizontal size={15}/> {simple ? t('ui.simple') : t('ui.expert')}
            </button>}
            <button type="button" className="icon-btn" onClick={lockVault} title={t('vault.lock')} aria-label={t('vault.lock')}><LockKeyhole size={20}/></button>
          </div>
        </header>

        <main>
          {simple&&['favorites','insights','people','archive'].includes(tab)&&<button type="button" className="back-filter simple-return" onClick={()=>{setTab('vault');setQuery('');setCategoryFilter(null);setPersonFilter(null);}}><ArrowLeft size={18}/> Zurück zum Tresor</button>}
          <div className="section-head">
            <div><p className="eyebrow">{simple ? 'MEINE PASSWÖRTER' : 'ÜBERSICHT'}</p><h1>{categoryFilter || personFilter || sectionTitle}</h1>
              <p className="section-subtitle">{tab === 'account' ? 'Anmeldung, Ultra und Sicherungen an einem Ort.' : tab === 'settings' ? (simple ? 'So funktioniert dein Tresor' : 'Sicherheit und Darstellung verwalten') : simple
                ? (tab === 'categories' ? 'Finde deine Zugänge in übersichtlichen Ordnern.' : entries.length + ' ' + (entries.length === 1 ? 'gespeicherter Zugang' : 'gespeicherte Zugänge'))
                : entries.length + ' ' + (entries.length === 1 ? 'Eintrag' : 'Einträge') + ' sicher verwahrt'}</p>
            </div>
            {tab !== 'settings' && tab !== 'insights' && (tab === 'vault' || categoryFilter || tab === 'favorites') && <button className="add-btn" type="button" onClick={() => setShowQuickAdd(true)} aria-label="Neuen Eintrag hinzufügen"><Plus size={22}/><span>Neu</span></button>}
          </div>

          {tab !== 'settings' && tab !== 'insights' && (tab === 'vault' || categoryFilter || tab === 'favorites' || tab === 'people') && <div className="searchbox"><Search size={20}/><input aria-label="Einträge durchsuchen" placeholder={simple ? 'Nach einem Zugang suchen …' : 'Passwörter, Namen, E-Mails suchen...'} value={query} onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-btn compact" onClick={() => setQuery('')} aria-label="Suche löschen"><X size={17}/></button>}</div>}

          {tab === 'vault' && simple && <div className="simple-destinations" aria-label="Schnellzugriff"><button type="button" className="secondary-btn" onClick={()=>{setTab('favorites');setQuery('');setPersonFilter(null);setCategoryFilter(null);}}><Star size={21}/><span><strong>Favoriten</strong><small>{entries.filter(e=>e.favorite).length} markierte Zugänge</small></span><ChevronRight size={17}/></button><button type="button" className="secondary-btn" onClick={()=>{setTab('insights');setQuery('');setPersonFilter(null);setCategoryFilter(null);}}><BarChart3 size={21}/><span><strong>Statistik &amp; Sicherheit</strong><small>Passwörter prüfen</small></span><ChevronRight size={17}/></button></div>}
          {tab === 'vault' && <div className="vault-toolbar">
            {securitySummary && <button className="vault-security-link" type="button"
              onClick={()=>setTab('insights')} aria-label="Sicherheitscenter öffnen">
              <ShieldCheck size={17}/> <span>Sicherheit <strong>{securitySummary.score??'–'}/100</strong></span>
              <ChevronRight size={15}/>
            </button>}
            <button className="vault-more-toggle" type="button"
              aria-expanded={preferences.vaultExtrasExpanded}
              onClick={()=>setPreferences(previous=>({...previous,vaultExtrasExpanded:!previous.vaultExtrasExpanded}))}>
              <SlidersHorizontal size={17}/> {preferences.vaultExtrasExpanded?'Aktionen ausblenden':'Weitere Aktionen'}
            </button>
          </div>}
          {tab === 'vault' && preferences.vaultExtrasExpanded && <div className="vault-actions-panel">
            <div className="quick-action-strip">
              <button type="button" className="quick-primary" onClick={()=>setShowQuickAdd(true)}>
                <Plus size={17}/> Schnell speichern</button>
              <button type="button" className="quick-secondary" onClick={()=>setTab('archive')}>
                <Archive size={17}/> Archiv / Papierkorb</button>
              <button type="button" className="quick-secondary" onClick={()=>setShowOCR(true)}>
                <CameraIcon size={17}/> Aus Bild erkennen</button>
              {simple&&people.length>0&&<button type="button" className="quick-secondary" onClick={()=>{setTab('people');setQuery('');setPersonFilter(null);}}><UsersRound size={17}/> Personen</button>}
            </div>
            <p className="vault-actions-note"><LockKeyhole size={15}/>
              Deine Einträge sind lokal verschlüsselt. Weitere Prüfungen findest du im Sicherheitscenter.</p>
          </div>}
          {(tab === 'vault' || tab === 'categories') && <button className="secondary-btn network-vault-link" type="button" onClick={()=>setNetworkPanel(true)}><Wifi size={19}/> WLAN &amp; Netzwerk <ChevronRight size={17}/></button>}
          {tab==='vault'&&wifiCandidate&&!entries.some(e=>isNetworkEntry(e)&&networkDraft(e).kind==='wifi'&&networkDraft(e).ssid===wifiCandidate.ssid)&&<div className="info-panel network-suggestion"><Wifi size={20}/><div><strong>Neues WLAN erkannt</strong><p>{wifiCandidate.ssid}</p><button className="secondary-btn" type="button" onClick={()=>{setWifiPrefill(wifiCandidate);setNetworkPanel(true);}}>Eintrag vorbereiten</button><button className="text-btn" type="button" onClick={()=>{ignoredWifi.current=wifiCandidate.ssid;setWifiCandidate(null);}}>Ignorieren</button></div></div>}
          {tab === 'vault' && <AutofillCapturePanel vault={data} onSave={saveEntry} compact/>}

          {tab === 'vault' && !simple && people.length > 0 && <div className="person-filter">
            <label>Personenfilter <select value={personFilter ?? ''} onChange={e => setPersonFilter(e.target.value || null)}>
              <option value="">Alle Personen</option>{people.map(p => <option key={p} value={p}>{p}</option>)}
            </select></label>
            <button type="button" className="text-btn" onClick={() => setTab('people')}>Personen anzeigen</button>
          </div>}
          {tab === 'insights' && <InsightsPanel data={data} simple={simple} onOpen={openEntry} onDeleteHistory={clearHistory}/>}
                     {tab === 'archive' && <ArchivePanel vault={data}
             onRestore={id=>setEntryLocation(id,'active')}
             onTrash={id=>setEntryLocation(id,'trashed')}
             onErase={eraseTrashed}/>}
           {tab === 'categories' && !categoryFilter && <CategoryManager simple={simple}
            categories={categories} entries={entries} sort={preferences.categorySort} columns={preferences.categoryColumns}
             onSortChange={sort=>setPreferences(previous=>({...previous,categorySort:sort}))}
             onColumnsChange={columns=>setPreferences(previous=>({...previous,categoryColumns:columns}))}
            onOpen={name => { setCategoryFilter(name); setQuery(''); }}
            onSave={saveCategory} onDelete={deleteCategory}/>}

          {tab === 'people' && !personFilter && <div className="collection-grid">
            {people.length === 0 ? <div className="empty-state"><UsersRound size={32}/><h3>Noch keine Personen</h3><p>Ordne beim Anlegen eines Eintrags eine Person oder ein Profil zu.</p></div> : people.filter(person => person.toLocaleLowerCase('de').includes(query.toLocaleLowerCase('de'))).map(person => (
              <button className="collection-card" type="button" key={person} onClick={() => { setPersonFilter(person); setQuery(''); }}>
                <span className="collection-icon person"><UserRound size={23}/></span><strong>{person}</strong><small>{entries.filter(item => item.person === person).length} Einträge</small><ChevronRight size={17}/>
              </button>
            ))}
          </div>}

          {showEntries && <>
            {(categoryFilter || personFilter) && <button className="back-filter" type="button" onClick={() => { setCategoryFilter(null); setPersonFilter(null); }}><ArrowLeft size={16}/> Alle {categoryFilter ? 'Kategorien' : 'Personen'}</button>}
            <div className="list-title vault-list-title">
              <h2>{tab === 'favorites' ? 'Markierte Einträge' : categoryFilter || personFilter ? 'Einträge in diesem Ordner' : simple ? 'Gespeicherte Zugänge' : 'Deine Einträge'}</h2>
              <span>{filtered.length}</span>
              <label className="vault-sort-control"><span className="sr-only">Einträge sortieren</span>
                <select aria-label="Einträge sortieren" value={preferences.vaultSort}
                  onChange={e=>setPreferences(previous=>({...previous,vaultSort:e.target.value as UserPreferences['vaultSort']}))}>
                  {SORT_OPTIONS.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
            <div className="entries-list">
              {filtered.map(item => (
                <article className="entry-card" key={item.id}>
                  <button className="entry-open" onClick={() => openEntry(item.id)} aria-label={item.title + ' öffnen'}>
                    <EntryAvatar item={item} allowRemote={preferences.websiteIconsEnabled}/>
                    <span className="entry-text"><strong className="entry-name-with-icon">{item.icon &&
                        <span className="entry-name-icon" aria-hidden="true"><EntryIcon id={item.icon} size={18}/></span>}
                      <span className="entry-name-label">{item.title}</span></strong><small>{item.email || item.username || item.description || (simple ? 'Zum Öffnen antippen' : 'Sicherer Eintrag')}</small>
                      <span className="mini-tags">{item.person && <em>{item.person}</em>}{item.categories.slice(0, 2).map(category => <em key={category}>{category}</em>)}{(item.tags??[]).slice(0,2).map(tag=><em key={tag}>#{tag}</em>)}</span></span>
                  </button>
                  <div className="entry-actions">
                    {!preferences.copyButtonsVisible ? null : simple ? <button className="simple-copy-btn" type="button" aria-label={'Passwort für '+item.title+' kopieren'}
                      onClick={() => void copyValue(item.password, 'Passwort', item.id, 'Passwort')} disabled={!item.password}>
                      <Copy size={19}/> Kopieren
                    </button> :
                    <button className="icon-btn compact" type="button" title="Passwort kopieren" aria-label="Passwort kopieren"
                      onClick={() => void copyValue(item.password, 'Passwort', item.id, 'Passwort')} disabled={!item.password}><Copy size={19}/></button>}
                    <button className={'icon-btn compact favorite-toggle ' + (item.favorite ? 'is-favorite' : '')} type="button" title={item.favorite?'Aus Favoriten entfernen':'Als Favorit markieren'} aria-label={item.favorite?'Aus Favoriten entfernen':'Als Favorit markieren'} aria-pressed={item.favorite} onClick={() => void toggleFavorite(item)}><Star size={19} fill={item.favorite ? 'currentColor' : 'none'}/></button>
                    <button className="icon-btn compact chevron" type="button" aria-label="Details" onClick={() => openEntry(item.id)}><ChevronRight size={19}/></button>
                  </div>
                </article>
              ))}
              {filtered.length === 0 && <div className="empty-state"><KeyRound size={34}/><h3>{query ? t('vault.noResults') : 'Hier ist noch alles frei'}</h3><p>{query ? 'Versuche einen anderen Suchbegriff.' : 'Tippe auf „Neues Passwort speichern“, um deinen ersten Zugang anzulegen.'}</p>{!query && <button className="secondary-btn" type="button" onClick={() => setShowQuickAdd(true)}><Plus size={17}/> Passwort speichern</button>}</div>}
            </div>
          </>}

          {(tab === 'account'||(tab==='settings'&&settingsPage==='cloud')) && <div className="settings-layout account-layout" data-settings-detail={tab==='settings'?'cloud':undefined}>{tab==='account'&&<>
            <section id="setting-account" tabIndex={-1} className="settings-card account-identity">
              <div className="settings-heading"><span className="settings-icon"><UserRound size={23}/></span><div><h2>Mein Parola-Konto</h2><p>Ein Konto für Ultra, Geschenkcodes und Cloud-Sicherungen.</p></div></div>
              {!cloudConfigured ? <p className="settings-note">Kontofunktionen sind in dieser Version nicht verfügbar.</p> : !cloudAuthReady ? <p className="settings-note" role="status">Gespeicherte Anmeldung wird wiederhergestellt …</p> : cloudAccountUid ? <>
                <div className="account-profile"><div className="account-profile-avatar"><UserRound size={25}/></div><div><strong>{cloudUser||'Angemeldet'}</strong><small>{ultra?'Parola Ultra aktiv':licenseChecking?'Lizenz wird geprüft …':licenseState?.uid===cloudAccountUid?'Parola Free':'Lizenzstatus derzeit nicht verfügbar'}</small>{licenseState?.grant.cached&&ultra&&<small>Zuletzt bestätigte Lizenz · offline</small>}</div></div>
                <p className="settings-note">Du bleibst angemeldet, auch wenn dein Tresor gesperrt wird. Die Anmeldung und das Master-Passwort sind getrennt.</p>
                <AccountMethods key={cloudAccountUid}/>
                <button type="button" className="secondary-btn" disabled={cloudBusy} onClick={async()=>{setCloudErrorSection('account');setCloudBusy(true);setCloudError('');try{await cloudSignOut();await clearLicenseCache();setCloudLoginPassword('');setCloudDeletePassword('');setRestoreCandidate(null);setRestorePassword('');}catch{setCloudError('Abmelden fehlgeschlagen.');}finally{setCloudBusy(false);}}}><LogOut size={17}/> Abmelden</button>
              </> : <div className="cloud-login">
                <button type="button" className="primary-btn account-google" disabled={cloudBusy} onClick={()=>void signIntoCloudGoogle()}>Mit Google anmelden</button>
                <div className="account-divider">oder mit E-Mail</div>
                <label>E-Mail<input type="email" autoComplete="username" value={cloudLoginEmail} onChange={e=>setCloudLoginEmail(e.target.value)} placeholder="name@beispiel.de"/></label>
                <label>Kontopasswort<input type="password" autoComplete="current-password" value={cloudLoginPassword} onChange={e=>setCloudLoginPassword(e.target.value)} placeholder="Passwort deines Parola-Kontos"/></label>
                <div className="cloud-buttons"><button className="primary-btn" disabled={cloudBusy||!cloudLoginEmail.trim()||!cloudLoginPassword} onClick={()=>void signIntoCloud(false)}>Anmelden</button><button className="secondary-btn" disabled={cloudBusy||!cloudLoginEmail.trim()||cloudLoginPassword.length<6} onClick={()=>void signIntoCloud(true)}>Konto erstellen</button></div>
                <p className="settings-note">Mit Google ist kein separates Kontopasswort nötig. Dein lokaler Tresor bleibt unverändert.</p>
              </div>}
              {cloudError&&cloudErrorSection==='account'&&<p className="error-box" role="alert">{cloudError}</p>}
            </section>
            <div id="setting-ultra" tabIndex={-1}><LicensePanel key={cloudAccountUid??'signed-out'} accountUid={cloudAccountUid} grant={licenseState?.uid===cloudAccountUid?licenseState?.grant:undefined} checking={licenseChecking} onAccount={()=>window.scrollTo({top:0,behavior:'smooth'})}/><SettingInfo name="ultra" english={infoEnglish}/></div>
            <section className="settings-card"><button type="button" className="secondary-btn" onClick={()=>openSettings('cloud')}><Cloud size={18}/> {pageName('cloud',settingsLang)} <ChevronRight size={17}/></button></section>
            </>}
            {tab==='settings'&&<><button type="button" className="back-filter" onClick={()=>openSettings(null)}><ArrowLeft size={18}/> {infoEnglish?'All settings':'Alle Einstellungen'}</button>
              <h2 className="settings-page-title">{pageName('cloud',settingsLang)}</h2><section id="setting-cloud" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><span className="settings-icon cloud"><Cloud size={22}/></span><div><h2>Sicherungen &amp; Gerätewechsel <SettingInfo name="cloud" english={infoEnglish}/></h2><p>Wähle, wo und in welchem Format du sichern möchtest.</p></div></div>
              {cloudAccountUid&&<div className="info-panel" data-status-version={backupStatusVersion}>
                <div>
                  {!(incrementalLabEnabled && (syncFormat?.state==='active'||confirmedSyncUid===cloudAccountUid)) && <><p>Letzte verifizierte Cloud-Sicherung: {readCloudState(cloudAccountUid).savedAt
                    ? new Date(readCloudState(cloudAccountUid).savedAt).toLocaleString() : 'Keine auf diesem Geraet bestaetigt'}</p>
                  <p>Gesicherte Eintraege: {readCloudState(cloudAccountUid).count}</p></>}
                  {!incrementalLabEnabled && cloudPending&&<p role="status">Eine verschlüsselte Cloud-Sicherung wartet auf Bestätigung.</p>}
                  {!incrementalLabEnabled && cloudPending&&cloudWait&&<p role="status">{cloudWait}</p>}
                  {!incrementalLabEnabled && readCloudState(cloudAccountUid).error&&<p role="alert">Die letzte automatische Sicherung ist fehlgeschlagen. Konto und Cloud-Stand prüfen.</p>}
                  <label className="check-line"><input type="checkbox" checked={readCloudState(cloudAccountUid).enabled && (!incrementalLabEnabled || confirmedSyncUid===cloudAccountUid)}
                    disabled={cloudBusy||(incrementalLabEnabled && confirmedSyncUid!==cloudAccountUid)||(syncFormat?.state==='active'&&!incrementalLabOwns(cloudAccountUid))}
                    onChange={e=>{if(e.target.checked){void enableAutomaticCloud();return;}try{setCloudConsent(cloudAccountUid,false);setBackupStatusVersion(v=>v+1);}
                    catch{setNotice('Einstellung konnte nicht gespeichert werden.');}}}/>
                    {incrementalLabEnabled?'Automatische verschlüsselte Synchronisierung':'Automatische Cloud-Sicherung aktivieren'}</label>
                  {incrementalLabEnabled && confirmedSyncUid!==cloudAccountUid && readCloudState(cloudAccountUid).enabled &&
                    <button type="button" className="secondary-btn" onClick={()=>{try{setCloudConsent(cloudAccountUid,false);setBackupStatusVersion(v=>v+1);}
                      catch{setNotice('Einstellung konnte nicht gespeichert werden.');}}}>Gespeicherte Automatik ausschalten</button>}
                  <label className="check-line"><input type="checkbox" checked={wifiOnly} onChange={e=>{try{setWifiOnly(e.target.checked);setWifiOnlyState(e.target.checked);}catch{setNotice('WLAN-Einstellung konnte nicht gespeichert werden.');}}}/> Automatische Sicherung nur über WLAN</label>
                  <label className="check-line"><input type="checkbox" checked={imagePolicy.enabled} disabled={!ultra}
                    onChange={e=>changeImagePolicy({...imagePolicy,enabled:e.target.checked})}/> Bilder synchronisieren · Ultra</label>
                  <label>Bildqualität<select value={imagePolicy.quality} disabled={!ultra||!imagePolicy.enabled}
                    onChange={e=>changeImagePolicy({...imagePolicy,quality:e.target.value as ImageQuality})}>
                    <option value="compact">Kompakt</option><option value="high">Hohe Qualität</option><option value="original">Originalqualität</option>
                  </select></label>
                  <p className="settings-note">Originale bleiben lokal. Die Bildoption gilt für dieses Gerät und Konto. Vollständige verschlüsselte Dateiexporte enthalten weiterhin alle lokalen Bilder.</p>
                  {!readCloudState(cloudAccountUid).enabled && syncFormat?.state!=='active'&&<p>Nach der Anmeldung kannst du die verschlüsselte Synchronisierung aktivieren. Vorhandene abweichende Cloud-Stände müssen zuerst geprüft werden.</p>}
                </div>
              </div>}
              <div className="cloud-login">
                <label>Speicherziel<select value={backupTarget} disabled={cloudBusy} onChange={e=>setBackupTarget(e.target.value as typeof backupTarget)}>
                  <option value="cloud">Parola-Cloud</option><option value="local">Dieses Gerät / Dateien</option><option value="drive">Google Drive</option><option value="onedrive">Microsoft OneDrive</option>
                </select></label>
                {backupTarget==='cloud'?<>
                  {!(incrementalLabEnabled && syncFormat?.uid===cloudAccountUid && syncFormat?.state==='active') && <div className="info-panel account-backup-info"><ShieldCheck size={20}/><div><strong>Vollständig verschlüsselt</strong> <SettingInfo name="encryption" english={infoEnglish}/> <SettingInfo name="limit" english={infoEnglish}/><p>Passwörter, Bilder, Anhänge und übertragbare Einstellungen werden verschlüsselt gespeichert.</p>
                    <p role="status">{syncFormat?.uid===cloudAccountUid&&syncFormat?.state==='frozen'?<FrozenCloudNotice/>:
                      syncFormat?.uid===cloudAccountUid&&syncFormat?.state==='active'?'Aktiv: inkrementelle Synchronisierung. Es gilt kein einzelnes 900.000-Zeichen-Dokumentlimit.':
                      incrementalLabEnabled?'Neue Synchronisierung verfügbar. Vorhandene Sicherungen bleiben bis zur bestätigten Migration unverändert.':
                      syncFormat?.uid===cloudAccountUid&&syncFormat?.state==='unknown'?'Cloud-Freigabe derzeit nicht bestätigt. Bitte Status erneut prüfen.':
                      cloudFormat?.uid!==cloudAccountUid?'Cloud-Format noch nicht bestätigt.':
                      cloudFormat.mode==='chunked'?'Segmentiertes Format: bis zu 76.800.000 Base64-Zeichen pro vollständiger Sicherung.':
                      cloudFormat.mode==='read-only'?'Cloud-Format pausiert. Vorhandene Stände bleiben lesbar.':
                      'Bisheriges Cloud-Format: weniger als 900.000 Base64-Zeichen pro Sicherung.'}</p>
                    {syncFormat?.state==='available'&&<p>Neue Synchronisierung verfügbar. Vor der Aktivierung eine externe Sicherung prüfen und die Migration bestätigen.</p>}
                    {syncFormat?.state==='not-authorized'&&<p>Neue Synchronisierung für dieses Konto noch nicht freigegeben.</p>}
                    <p>Biometrie, Geräteberechtigungen und lokale Sicherheitsregeln bleiben gerätespezifisch.</p></div></div>}
                  <p className="settings-note">Auf einem anderen Gerät anmelden und mit dem Master-Passwort wiederherstellen. Automatische Sicherung kann separat aktiviert werden.</p>
                  {cloudAccountUid&&chunkedCloudEnabled&&!incrementalLabEnabled&&<p className="settings-note"><button type="button" className="secondary-btn" onClick={()=>{
                    if(incrementalLabEnabled){openSettings('cloud','incremental');window.dispatchEvent(new Event('parola-p028-sync'));}
                    else {setFormatCheckVersion(v=>v+1);cloudBlockedRevision.current=null;window.dispatchEvent(new Event('parola-cloud-queue'));}
                  }}>Jetzt synchronisieren</button></p>}
                  {cloudEstimate&&syncFormat?.state!=='active'&&<p className="settings-note">Geschätzte verschlüsselte Größe {(cloudEstimate.ciphertextChars/1_000_000).toLocaleString('de-DE',{maximumFractionDigits:2})} MB Base64 ({cloudEstimate.parts} Teile).
                    {!cloudEstimate.fits?' Die Cloud-Grenze ist überschritten.':` Geschätzte Infrastrukturkosten in Frankfurt etwa ${cloudEstimate.monthlyUsd.toLocaleString('de-DE',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:4})} pro Monat bei 30 Änderungen und 50 gespeicherten Generationen.`}
                    {' '}Modell ohne Freikontingente, Steuern oder Rabatte. Tatsächliche Kosten können abweichen.</p>}
                  {syncFormat?.state!=='active'&&<div className="cloud-buttons">{!incrementalLabEnabled&&<><button className="primary-btn" disabled={cloudBusy||!cloudAccountUid||!cloudAuthReady||syncFormat?.state==='unknown'||syncFormat?.state==='frozen'} onClick={()=>void uploadCloud()}><ArrowUpToLine size={18}/> Jetzt sichern</button><SettingInfo name="full" english={infoEnglish}/></>}<button className="secondary-btn" disabled={cloudBusy||!cloudAccountUid||!cloudAuthReady} onClick={()=>void downloadCloud()}><ArrowDownToLine size={18}/> Sicherung laden</button></div>}
                  {cloudAccountUid&&!incrementalLabEnabled&&<><button type="button" className="secondary-btn" disabled={cloudBusy} onClick={()=>void loadCloudHistory()}>Cloud-Sicherungshistorie laden</button>
                    {cloudHistory.length>0&&<label>Historischer Sicherungsstand<select value="" onChange={e=>selectCloudHistory(e.target.value)}>
                      <option value="">Stand auswählen</option>{cloudHistory.filter(x=>x.uid===cloudAccountUid).map(x=><option key={x.id} value={x.id}>{x.createdAt?new Date(x.createdAt).toLocaleString():'Datum unbekannt'} · {x.id.slice(0,8)}</option>)}
                    </select></label>}
                    {cloudHistoryCursor?.uid===cloudAccountUid&&<button type="button" className="secondary-btn" disabled={cloudBusy} onClick={()=>void loadMoreCloudHistory()}>Ältere Cloud-Sicherungen laden</button>}</>}
                  {!cloudAccountUid&&<p className="settings-note">Für die Parola-Cloud zuerst oben anmelden.</p>}
                </>:<>
                  <label>Dateiformat<select value={backupFormat} disabled={cloudBusy} onChange={e=>setBackupFormat(e.target.value as typeof backupFormat)}>
                    <option value="encrypted">.parola – vollständig und verschlüsselt</option><option value="csv">.csv – Klartext-Export</option><option value="xlsx">.xlsx – Excel-Klartext</option>
                  </select></label>
                  {backupFormat==='encrypted'?<p className="settings-note">Enthält auch Bilder, Kategorien und übertragbare Einstellungen. Nur mit dem Master-Passwort entschlüsselbar.</p>:<p className="master-warning">CSV und XLSX enthalten unverschlüsselte Zugangsdaten, keine vollständigen Einstellungen oder Bilder. Nur für gezielte Migration verwenden, nicht als Cloud-Backup.</p>}
                  <p className="settings-note">{backupTarget==='drive'?'Im folgenden System-Dateidialog Google Drive auswählen, sofern als Speicheranbieter verfügbar.':backupTarget==='onedrive'?'Im folgenden System-Dateidialog OneDrive auswählen, sofern verfügbar. Andernfalls lokal speichern und die verschlüsselte Datei über OneDrive hochladen.':'Im System-Dateidialog einen lokalen Ordner auswählen.'} Parola verbindet sich nicht direkt mit externen Cloud-Konten.</p>
                  <div className="cloud-buttons"><button className="primary-btn" disabled={cloudBusy} onClick={async()=>{setCloudErrorSection('backup');setCloudBusy(true);setCloudError('');try{await exportVault(backupFormat);}catch(e){setCloudError(e instanceof Error?e.message:'Dateiexport fehlgeschlagen.');}finally{setCloudBusy(false);}}}><ArrowUpToLine size={18}/> Speicherort auswählen</button><button className="secondary-btn" disabled={cloudBusy} onClick={()=>setShowBackupPanel(true)}><ArrowDownToLine size={18}/> Datei importieren</button></div>
                </>}
              </div>
              {previousBackupAvailable&&<button type="button" className="outline-btn" disabled={cloudBusy} onClick={()=>void undoCloudRestore()}>Vorherigen lokalen Tresor zurückholen</button>}
              <ExternalAutoBackupPanel backup={externalBackup}/>
              {cloudError&&cloudErrorSection==='backup'&&!restoreCandidate&&<p className="error-box" role="alert">{cloudError}</p>}
            </section></>}
            {tab==='account'&&cloudAccountUid&&<section className="settings-card"><details className="account-danger"><summary>Konto verwalten / löschen</summary>
              <p className="settings-note">Löscht das Parola-Konto und die gespeicherten Cloud-Daten endgültig. Dein lokaler Tresor bleibt erhalten. Erneute Authentifizierung erforderlich.</p>
              {cloudHasGoogleProvider()?<p className="settings-note">Bestätigung über Google. Kein zusätzliches Kontopasswort erforderlich.</p>:<div className="cloud-login"><label>Kontopasswort<input type="password" autoComplete="current-password" value={cloudDeletePassword} onChange={e=>setCloudDeletePassword(e.target.value)}/></label></div>}
              <button type="button" className="danger-btn" disabled={cloudBusy||(!cloudDeletePassword&&!cloudHasGoogleProvider())} onClick={()=>void deleteFirebaseAccount()}>Konto und Cloud-Daten löschen</button>
              {cloudError&&cloudErrorSection==='delete'&&<p className="error-box" role="alert">{cloudError}</p>}
            </details></section>}
          </div>}

          {tab==='settings'&&settingsPage===null&&<div className="settings-home">
            <label className="searchbox settings-search"><Search size={20}/><input type="search" aria-label={infoEnglish?'Search settings':'Einstellungen suchen'} placeholder={infoEnglish?'Search settings …':'Einstellungen suchen …'} value={settingsSearch} onChange={e=>setSettingsSearch(e.target.value)}/></label>
            {settingsSearch.trim()?<div className="settings-links">{searchSettings(settingsSearch,settingsLang).map(item=><button key={item.id} type="button" onClick={()=>openSettings(item.page,item.id)}><span><strong>{infoEnglish?item.en:item.de}</strong><small>{pageName(item.page,settingsLang)}</small></span><ChevronRight size={18}/></button>)}
              {!searchSettings(settingsSearch,settingsLang).length&&<p role="status">{infoEnglish?'No settings found.':'Keine Einstellungen gefunden.'}</p>}</div>:
              <div className="settings-links">{SETTINGS_PAGES.map(page=><button type="button" key={page} data-settings-page={page} onClick={()=>openSettings(page)}><strong>{pageName(page,settingsLang)}</strong><ChevronRight size={18}/></button>)}</div>}
            <small className="settings-version">Version {nativeVersion.name} ({nativeVersion.code})</small>
          </div>}
          {tab==='settings'&&settingsPage!==null&&settingsPage!=='cloud'&&<div className="settings-layout settings-detail" data-settings-detail={settingsPage}>
            <button type="button" className="back-filter" onClick={()=>openSettings(null)}><ArrowLeft size={18}/> {infoEnglish?'All settings':'Alle Einstellungen'}</button>
            <h2 className="settings-page-title">{pageName(settingsPage,settingsLang)}</h2>
            {settingsPage==='security'&&<div id="setting-autofill" tabIndex={-1}><AutofillCapturePanel vault={data} onSave={saveEntry}/></div>}
            {settingsPage==='display'&&<>
            <section id="setting-language" tabIndex={-1} className="settings-card language-card">
              <div className="settings-heading">
                <span className="settings-icon"><Globe2 size={22}/></span>
                <div><h2>{t('ui.language')}</h2><p>{t('ui.languageHint')}</p></div>
              </div>
              <label className="language-select-label" htmlFor="parola-language">{t('ui.language')}</label>
              <select id="parola-language" className="language-select"
                value={preferences.language}
                onChange={event => setPreferences(previous => ({
                  ...previous, language: event.target.value as UserPreferences['language']
                }))}>
                <option value="system">{t('ui.auto')} · {SUPPORTED_LANGUAGES.find(item => item.code === resolveLanguage('system'))?.nativeName ?? 'English'}</option>
                {SUPPORTED_LANGUAGES.map(item => <option key={item.code} value={item.code} lang={item.code} dir="auto">
                  {item.nativeName} · {item.name}
                </option>)}
              </select>
              <p className="settings-note" role="note">
                {currentLanguage() === 'de'
                  ? 'Die Übersetzung der gesamten App wird schrittweise ergänzt. Noch nicht übersetzte Bereiche erscheinen vorerst auf Deutsch.'
                  : 'Translations across the entire app are being completed. Some screens may still appear in German.'}
              </p>
            </section>
            <section id="setting-display" tabIndex={-1} className="settings-card mode-card">
              <div className="settings-heading"><span className="settings-icon"><SlidersHorizontal size={22}/></span>
                <div><h2>{t('ui.mode')}</h2><p>{t('ui.modeHint')}</p></div>
              </div>
              <div className="mode-choice" role="group" aria-label="Bedienmodus">
                <button className={simple ? 'active' : ''} type="button" aria-pressed={simple}
                  onClick={() => setPreferences(old => ({...old,mode:'simple'}))}>
                  <strong>{t('ui.simple')}</strong><small>Große Bedienelemente und geführte Schritte</small>
                </button>
                <button className={!simple ? 'active' : ''} type="button" aria-pressed={!simple}
                  onClick={() => setPreferences(old => ({...old,mode:'expert'}))}>
                  <strong>{t('ui.expert')}</strong><small>Kompakte Business-Ansicht und direkte Detailsteuerung</small>
                </button>
              </div>
              <p className="settings-note">Beide Modi bieten dieselben Funktionen entsprechend deinem Tarif. Im Einfachmodus werden Details bei Bedarf aufgeklappt. Deine gespeicherten Daten bleiben erhalten.</p>
              <div className="accessibility-options">
                <div className="field-label">{t('ui.appearance')}</div>
                <div className="appearance-choice theme-choice" role="group" aria-label="Hell oder Dunkel wählen">
                  {APPEARANCE_CHOICES.map(([value,label])=><button key={value} type="button"
                    className={selectedAppearance === value ? 'active' : ''}
                    aria-pressed={selectedAppearance === value}
                    onClick={()=>setPreferences(previous=>({...previous,appearance:value}))}>{label}</button>)}
                </div>
                <p className="settings-note">{preferences.appearance === 'system'
                  ? 'Die App übernimmt automatisch das Design deines Handys. Mit Hell oder Dunkel legst du eine eigene Auswahl fest.'
                  : 'Deine Auswahl bleibt gespeichert, auch wenn du die App schließt.'}</p>
                <div className="field-label">{t('ui.fontSize')}</div>
                <div className="appearance-choice" role="group" aria-label="Schriftgröße wählen">
                  {([
                    ['normal','Normal'],['large','Groß'],['extra-large','Sehr groß']
                  ] as const).map(([value,label])=><button key={value} type="button"
                    className={preferences.textSize === value ? 'active' : ''}
                    aria-pressed={preferences.textSize === value}
                    onClick={()=>setPreferences(previous=>({...previous,textSize:value}))}>{label}</button>)}
                </div>
              </div>
            </section>
            </>}
            {settingsPage==='import'&&<>
            {!simple && <>
            <section id="setting-import" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><span className="settings-icon"><ArrowDownToLine size={22}/></span><div><h2>Passwörter importieren</h2><p>CSV und Excel (.xlsx) von anderen Passwort-Managern und Tabellen.</p></div></div>
              <p className="settings-note">Import ausschließlich auf diesem Gerät, keine Uploads. Vor dem Speichern werden Dubletten geprüft. Bitte unverschlüsselte Quelldatei nach dem Import sicher entfernen.</p>
              <button className="secondary-btn" type="button" onClick={() => setShowImporter(true)}><ArrowDownToLine size={17}/> Import-Assistent öffnen</button>
            </section>
            </>}
            {simple && <section id="setting-import" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><span className="settings-icon"><ArrowDownToLine size={22}/></span>
                <div><h2>Passwörter aus anderer App importieren</h2>
                  <p>Google Passwortmanager, Password Safe, Bitwarden, KeePass, 1Password und viele weitere per CSV / Excel.</p></div></div>
              <button className="secondary-btn" type="button" onClick={() => setShowImporter(true)}>
                <ArrowDownToLine size={17}/> Import-Assistent öffnen
              </button>
            </section>}
            <section id="setting-export" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><span className="settings-icon"><ShieldCheck size={22}/></span>
                <div><h2>Import, Export und Wiederherstellung <SettingInfo name="transfer" english={infoEnglish}/></h2>
                  <p>Ein vollständiges verschlüsseltes .parola-Backup erstellen, importieren oder eine CSV für andere Apps exportieren.</p></div></div>
              <button className="primary-btn" type="button" onClick={() => setShowBackupPanel(true)}>
                <ArrowUpToLine size={17}/> Backup und Export öffnen
              </button>
            </section>
            </>}
            {settingsPage==='security'&&<>
            <section id="setting-unlock" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><span className="settings-icon"><Fingerprint size={22}/></span><div><h2>Entsperrung <SettingInfo name="biometric" english={infoEnglish}/> <SettingInfo name="lock" english={infoEnglish}/></h2><p>Schütze deinen Tresor mit deinem Gerät.</p></div></div>
              <div className="settings-row"><div><strong>Biometrie und Gerätesperre</strong><small>Fingerabdruck, Gesichtserkennung, PIN oder Muster - beim App-Start automatisch</small></div><button type="button" disabled={!deviceSupported} className={deviceEnabled ? 'toggle active' : 'toggle'} aria-label="Geräteentsperrung umschalten" aria-pressed={deviceEnabled} onClick={() => void toggleDevice()}><span/></button></div>
              {!deviceSupported && <p className="settings-note">Diese Funktion ist in der installierten Android-App mit eingerichteter Gerätesperre verfügbar.</p>}
              {simple && <button type="button" className="quick-optional-action" aria-expanded={showAdvancedSecurity} onClick={() => setShowAdvancedSecurity(v => !v)}>{showAdvancedSecurity ? 'Weitere Sicherheitseinstellungen schließen' : 'Weitere Sicherheitseinstellungen'}</button>}
              {(!simple || showAdvancedSecurity) && <div className="setting-timeouts">
                <label>Wenn die App im Hintergrund ist
                  <select aria-label="Sperrzeit im Hintergrund" value={preferences.backgroundLockMs}
                    onChange={event => setPreferences(old => ({...old,backgroundLockMs:Number(event.target.value)}))}>
                    {LOCK_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <label>Wenn die App geöffnet, aber unbenutzt ist
                  <select aria-label="Sperrzeit bei Inaktivität" value={preferences.idleLockMs}
                    onChange={event => setPreferences(old => ({...old,idleLockMs:Number(event.target.value)}))}>
                    {IDLE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <p className="settings-note">Kurzes Wechseln zu einer anderen App erfordert nicht sofort eine neue Anmeldung. Nach einem vollständigen Neustart oder wenn Android den Prozess beendet, ist weiterhin eine sichere Entsperrung nötig.</p>
              </div>}
              <button className="outline-btn" type="button" onClick={lockVault}><LogOut size={17}/> Tresor jetzt sperren</button>
            </section>

            <div id="setting-privacy" tabIndex={-1}><span id="setting-master" tabIndex={-1}/>
            <SecurityOptions preferences={preferences} onChange={next => {
              setPreferences(next);
            }}
              onChangeMaster={() => setShowMasterChange(true)}
              onBackup={() => setShowBackupPanel(true)}/></div>



            {!simple && <>
            <section className="settings-card">
              <div className="settings-heading"><span className="settings-icon"><UsersRound size={22}/></span><div><h2>Passwörter sicher teilen</h2><p>Geplant: Ende-zu-Ende-verschlüsselte Freigaben.</p></div></div>
              <div className="info-panel"><ShieldCheck size={21}/><p>Freigaben werden erst aktiviert, wenn Empfängerschlüssel, Einladungen, Widerruf und Verschlüsselung vollständig umgesetzt und überprüft sind. Es werden keine Klartext-Passwörter über Links oder Firebase geteilt.</p></div>
            </section>

            </>}
            </>}
            {settingsPage==='backup'&&<>
            <div id="setting-storage" tabIndex={-1}><StorageStatus revision={data} entryCount={entries.length}/></div>
            <section id="setting-backup" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><div><h2>Automatische verschlüsselte Sicherungen <SettingInfo name="local" english={infoEnglish}/></h2>
                <p>Zusätzliche Wiederherstellungspunkte auf diesem Gerät.</p></div></div>
              <div className="settings-row"><div><strong>Automatisch sichern</strong>
                <small>Nur bei Änderungen oder Entsperrung der App. Standardmäßig deaktiviert.</small></div>
                <button type="button" className={preferences.autoSnapshotEnabled?'toggle active':'toggle'}
                  aria-pressed={preferences.autoSnapshotEnabled} aria-label="Automatische lokale Backups" onClick={()=>
                    setPreferences(old=>({...old,autoSnapshotEnabled:!old.autoSnapshotEnabled}))}><span/></button>
              </div>
              <div className="setting-timeouts">
                <label>Intervall <select value={preferences.autoSnapshotIntervalMs}
                  onChange={e=>setPreferences(old=>({...old,autoSnapshotIntervalMs:Number(e.target.value)}))}>
                  {SNAPSHOT_INTERVALS.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                </select></label>
                <label>Maximale Sicherungsanzahl <select value={preferences.autoSnapshotRetention}
                  onChange={e=>setPreferences(old=>({...old,autoSnapshotRetention:Number(e.target.value)}))}>
                  {[3,5,10,20,30].map(count=><option key={count} value={count}>{count}</option>)}
                </select></label>
              </div>
              <p className="master-warning"><strong>Speicherziel: lokal im App-Speicher (verschlüsselt).</strong>
                Diese Kopien überstehen eine Deinstallation oder einen Geräteverlust nicht.
                Für echte externe Backups bitte regelmäßig eine .parola-Datei exportieren.</p>
              <div className="cloud-buttons">
                <button className="secondary-btn" type="button" disabled={snapshotBusy}
                  onClick={()=>void createLocalSnapshot()}>Jetzt verschlüsselt sichern</button>
                <button className="outline-btn" type="button" onClick={()=>{
                  if(!showLocalSnapshots){void reloadSnapshots().catch(()=>setNotice('Sicherungen nicht lesbar.'));}
                  setShowLocalSnapshots(!showLocalSnapshots);
                }}>{showLocalSnapshots?'Sicherungsliste schließen':'Gespeicherte Sicherungen anzeigen'}</button>
              </div>
              {showLocalSnapshots && <div className="archive-rows">{localSnapshots.length===0?
                <p className="settings-note">Noch keine lokalen Wiederherstellungspunkte.</p>:
                localSnapshots.map(snapshot=><div className="archive-row" key={snapshot.id}>
                  <strong>{new Date(snapshot.createdAt).toLocaleString('de-DE')}</strong>
                  <div className="archive-actions">
                    <button type="button" className="secondary-btn" disabled={snapshotBusy} onClick={()=>void exportLocalSnapshot(snapshot.id)}>Exportieren</button>
                    <button type="button" className="outline-btn" disabled={snapshotBusy} onClick={()=>void restoreLocalSnapshot(snapshot.id)}>Wiederherstellen</button>
                  </div>
                </div>)}</div>}
            </section>
            </>}
            {settingsPage==='display'&&<section className="settings-card">
              <div className="settings-heading"><div><h2>Darstellung und Symbole</h2>
                <p>Persönliche Einstellungen ohne Änderungen an verschlüsselten Zugangsdaten.</p></div></div>
              <div className="setting-timeouts">
                <label>Akzentfarbe
                  <select value={preferences.accentColor} onChange={e=>setPreferences(old=>({...old,accentColor:e.target.value as UserPreferences['accentColor']}))}>
                    <option value="blue">Parola-Blau</option><option value="teal">Türkis</option><option value="violet">Violett</option>
                  </select>
                </label>
              </div>
              <div className="settings-row"><div><strong>Hoher Kontrast</strong><small>Lesbare Konturen, deutlichere Hervorhebungen.</small></div>
                <button type="button" aria-label="Hoher Kontrast" aria-pressed={preferences.highContrast}
                  className={preferences.highContrast?'toggle active':'toggle'} onClick={()=>setPreferences(old=>({...old,highContrast:!old.highContrast}))}><span/></button>
              </div>
              <div className="settings-row"><div><strong>Kopierbuttons in der Liste anzeigen</strong>
                <small>Die Detailansicht bleibt unabhängig davon nutzbar.</small></div>
                <button type="button" aria-label="Kopierbuttons anzeigen" aria-pressed={preferences.copyButtonsVisible}
                  className={preferences.copyButtonsVisible?'toggle active':'toggle'} onClick={()=>setPreferences(old=>({...old,copyButtonsVisible:!old.copyButtonsVisible}))}><span/></button>
              </div>
              <div className="settings-row"><div><strong>Passwortlänge beim Maskieren anzeigen</strong>
                <small>Wenn aus, immer acht Punkte. Wenn an, bis zu 32 Punkte nach Länge.</small></div>
                <button type="button" aria-label="Passwortlänge maskiert anzeigen" aria-pressed={preferences.maskLength}
                  className={preferences.maskLength?'toggle active':'toggle'} onClick={()=>setPreferences(old=>({...old,maskLength:!old.maskLength}))}><span/></button>
              </div>
              <div className="settings-row"><div><strong>Website-Symbole direkt laden</strong>
                <small>Optional: favicons von gespeicherten HTTPS-Websites laden. Domains werden beim Laden dem jeweiligen Betreiber bekannt; nicht über einen externen Icon-Dienst.</small></div>
                <button type="button" aria-label="Website-Favicons laden" aria-pressed={preferences.websiteIconsEnabled}
                  className={preferences.websiteIconsEnabled?'toggle active':'toggle'} onClick={()=>{
                    if(!preferences.websiteIconsEnabled && !window.confirm('Externe Website-Icons werden bei den angegebenen HTTPS-Websites abgerufen. Die Website sieht dabei deine IP-Adresse. Aktivieren?'))return;
                    setPreferences(old=>({...old,websiteIconsEnabled:!old.websiteIconsEnabled}));
                  }}><span/></button>
              </div>
            </section>}
            {settingsPage==='backup'&&<section id="setting-archive" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><div><h2>Archiv und Papierkorb</h2><p>Einträge wiederherstellen oder gezielt dauerhaft löschen.</p></div></div>
              <button type="button" className="secondary-btn" onClick={()=>setTab('archive')}><Archive size={17}/> Archiv / Papierkorb öffnen</button>
            </section>}
            {settingsPage==='about'&&<section id="setting-about" tabIndex={-1} className="settings-card">
              <div className="settings-heading"><div><h2>Über Parola</h2><p>Versionsinformation und Änderungsübersicht</p></div></div>
              <AboutParola version={nativeVersion}/>
            </section>}
          </div>}
      {incrementalLabEnabled && key && <IncrementalLabPanel visible={tab==='settings'&&settingsPage==='cloud'} uid={cloudAccountUid} vault={data} wrappingKey={key} salt={salt}
        imagePolicy={imagePolicy} syncPreferencesVersion={preferences}
        cloudFrozen={syncFormat?.uid===cloudAccountUid&&syncFormat?.state==='frozen'}
        cloudActive={syncFormat?.uid===cloudAccountUid&&syncFormat?.state==='active'}
        rotateLocalPassword={(previous,next,rotationSalt)=>changeMasterPassword(previous,next,{salt:rotationSalt})}
        autoAllowed={!!cloudAccountUid && confirmedSyncUid===cloudAccountUid && readCloudState(cloudAccountUid).enabled}
        onDisconnected={()=>setConfirmedSyncUid(null)}
        onConnected={()=>{setConfirmedSyncUid(cloudAccountUid);setFormatCheckVersion(v=>v+1);setBackupStatusVersion(v=>v+1);}}
        onExportBackup={()=>exportVault('encrypted')}
        onNotice={message=>setNotice(message)} onConflict={()=>{setSelectedId(null);openSettings('cloud','incremental');}}
        getLocal={async()=>{await writes.current;if(!dataRef.current)throw new Error('Tresor gesperrt.');return {...dataRef.current,backupSettings:portableSettings(preferencesRef.current)};}}
        getBackupLocal={async()=>{await writes.current;if(!dataRef.current)throw new Error('Tresor gesperrt.');return {...dataRef.current,backupSettings:portableSettings(preferences)};}}
        replaceLocal={async(expected,next,uid)=>{
          await mutateVault(current=>{if(!sameValue({...current,backupSettings:portableSettings(preferencesRef.current)},expected))throw new Error('Tresor geändert.');return next;},undefined,uid);
          if(next.backupSettings)setPreferences(p=>applyBackupSettings(p,next.backupSettings));
        }}/>}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Hauptnavigation">{NAV.filter(item => !simple || ['vault','categories','settings','account'].includes(item.id)).map(item => { const Icon = item.icon; return <button key={item.id} type="button" className={tab === item.id || (simple&&item.id==='vault'&&['favorites','insights','people','archive'].includes(tab)) ? 'nav-item selected' : 'nav-item'} aria-label={t(NAV_TEXT[item.id])} aria-current={tab===item.id?'page':undefined} onClick={() => { if(item.id==='settings'){setSettingsPage(null);setSettingsSearch('');setSettingTarget(null);} setTab(item.id); setCategoryFilter(null); setPersonFilter(null); setQuery(''); }}><Icon size={21} strokeWidth={tab === item.id ? 2.5 : 1.8}/><span>{t(NAV_TEXT[item.id])}</span></button>; })}</nav>

      {selected && <VaultModal key={selected.id} className="overlay detail-overlay" label="Eintrag anzeigen" freezePage
        onClose={() => { setPreviewImage(null); setSelectedId(null); setReveal([]); setShowExtraDetails(false); }}>
        <section className="sheet details-sheet" aria-label={selected.title}>
          <header className="sheet-header"><button className="icon-btn" onClick={() => { setPreviewImage(null); setSelectedId(null); setReveal([]); setShowExtraDetails(false); }} aria-label="Zurück"><ArrowLeft size={20}/></button><h2>Eintrag anzeigen</h2><button className="icon-btn" onClick={() => { setReveal([]); setPreviewImage(null); if(isNetworkEntry(selected)) setNetworkPanel(selected); else setEditing(selected); setSelectedId(null); }} aria-label="Bearbeiten"><Edit3 size={19}/></button></header>
          <div className="detail-top"><div className="detail-avatar">{selected.images[0] ? <button className="detail-avatar-image" type="button" aria-label="Eintragsbild vergrößern" onClick={() => setPreviewImage(0)}><img src={selected.images[0]} alt=""/></button> :
              selected.icon ? <EntryIcon id={selected.icon} size={34}/> : getInitials(selected.title)}</div><h2 className="detail-entry-name">{selected.icon && <EntryIcon id={selected.icon} size={22}/>}<span>{selected.title}</span></h2>{selected.description && <p>{selected.description}</p>}<div className="tag-row">{selected.person && <span>{selected.person}</span>}{selected.categories.map(tag => <span key={tag}>{tag}</span>)}{(selected.tags??[]).map(tag=><span key={tag}>#{tag}</span>)}</div></div>
          <div className="detail-fields">
            {incrementalLabOwns(cloudAccountUid) && <button type="button" className="secondary-btn" onClick={()=>
              window.dispatchEvent(new CustomEvent('parola-p017-single',{detail:selected.id}))}>Diesen Eintrag synchronisieren</button>}
            <button type="button" className="secondary-btn detail-favorite" aria-pressed={selected.favorite} onClick={()=>void toggleFavorite(selected)}><Star size={18} fill={selected.favorite?'currentColor':'none'}/>{selected.favorite?'Favorit entfernen':'Als Favorit markieren'}</button>
            {selected.username && <div className="detail-field"><span><UserRound size={16}/> Benutzername</span><div><strong>{selected.username}</strong><button className="icon-btn compact" onClick={() => void copyValue(selected.username, 'Benutzername', selected.id, 'Benutzername')} aria-label="Benutzername kopieren"><Copy size={18}/></button></div></div>}
            {selected.email && <div className="detail-field"><span><Mail size={16}/> E-Mail</span><div><strong>{selected.email}</strong><button className="icon-btn compact" onClick={() => void copyValue(selected.email, 'E-Mail', selected.id, 'E-Mail')} aria-label="E-Mail kopieren"><Copy size={18}/></button></div></div>}
            {selected.password && <div className="detail-field"><span><KeyRound size={16}/> Aktuelles Passwort</span><div><strong className={!reveal.includes(selected.id) ? 'masked' : 'secret-text'}>{reveal.includes(selected.id) ? selected.password : preferences.maskLength ? '\u2022'.repeat(Math.min(32,[...selected.password].length)) : '\u2022'.repeat(8)}</strong><button className="icon-btn compact" onClick={() => toggleReveal(selected.id, selected.id)} aria-label="Passwort anzeigen oder verbergen">{reveal.includes(selected.id) ? <EyeOff size={18}/> : <Eye size={18}/>}</button><button className="icon-btn compact" onClick={() => void copyValue(selected.password, 'Passwort', selected.id, 'Passwort')} aria-label="Passwort kopieren"><Copy size={18}/></button></div></div>}
            {isNetworkEntry(selected) && <button type="button" className="secondary-btn" onClick={()=>{setNetworkPanel(selected);setSelectedId(null);}}><Wifi size={18}/> Netzwerk bearbeiten / QR-Code</button>}
            <PasswordHistory key={selected.id} entry={selected} formatDate={formatDate}
              onReveal={() => recordActivity(selected.id, 'reveal')}
              onCopy={value => void copyValue(value, 'Altes Passwort', selected.id, 'Historie')}
              onClear={() => { if (window.confirm('Alle vorherigen Passwörter dieses Eintrags unwiderruflich löschen?')) void clearHistory(selected.id); }}/>
            {simple && <button type="button" className="secondary-btn show-more-entry" onClick={() => setShowExtraDetails(value => !value)}>
              {showExtraDetails ? 'Weniger anzeigen' : 'Weitere Informationen anzeigen'}
            </button>}
            {(!simple || showExtraDetails) && <>
            {selected.password && selected.passwordChangedAt && <div className="detail-field"><span><CalendarClock size={16}/> Passwort vergeben / geändert</span><strong>{formatDate(selected.passwordChangedAt)}</strong></div>}
            {(selected.fields ?? []).filter(field => field.value).map(field => <div className="detail-field" key={field.id}>
              <span><KeyRound size={16}/>{field.label}</span>
              <div>
                <strong className={field.kind === 'secret' || field.kind === 'pin' ? (reveal.includes(field.id) ? 'secret-text' : 'masked') : ''}>
                  {field.kind === 'secret' || field.kind === 'pin' ? (reveal.includes(field.id) ? field.value : '••••••••') : field.value}
                </strong>
                {(field.kind === 'secret' || field.kind === 'pin') && <button className="icon-btn compact" type="button" onClick={() => toggleReveal(field.id, selected.id)} aria-label="Wert anzeigen">{reveal.includes(field.id) ? <EyeOff size={18}/> : <Eye size={18}/>}</button>}
                {field.kind === 'url' && safeUrl(field.value) && <a href={safeUrl(field.value)!} target="_blank" rel="noopener noreferrer" aria-label="Link öffnen"><ExternalLink size={18}/></a>}
                <button className="icon-btn compact" type="button" onClick={() => void copyValue(field.value, field.label, selected.id, field.kind)} aria-label={field.label + ' kopieren'}><Copy size={18}/></button>
              </div>
            </div>)}
            {selected.website && <div className="detail-field"><span><Globe2 size={16}/> Website</span><div><strong>{selected.website}</strong>{safeUrl(selected.website) && <a href={safeUrl(selected.website)!} target="_blank" rel="noopener noreferrer" aria-label="Website öffnen"><ExternalLink size={18}/></a>}</div></div>}
            {selected.notes && <div className="detail-field note-field"><span><Edit3 size={16}/> Kommentare / Notizen</span><p>{selected.notes}</p></div>}
            </>}
            {selected.images.length > 0 && <div className="detail-field note-field"><span><ImagePlus size={16}/> Bilder · zum Vergrößern antippen</span><div className="detail-images">{selected.images.map((image, index) => <button className="detail-image-button" type="button" key={index} aria-label={'Bild ' + (index+1) + ' vergrößern'} onClick={() => setPreviewImage(index)}><img src={image} loading="lazy" decoding="async" alt={'Anhang ' + (index + 1)}/></button>)}</div></div>}
          </div>
          <div className="detail-footer"><span>Aktualisiert am {formatDate(selected.updatedAt)}</span>
            <button className="secondary-btn" type="button" onClick={() => void setEntryLocation(selected.id,'archived')}><Archive size={16}/> Archivieren</button>
            <button className="danger-btn"  type="button" onClick={() => void deleteEntry(selected)}><Trash2 size={16}/> Papierkorb</button></div>
        </section>
        {previewImage !== null && selected.images[previewImage] && <ImageViewer images={selected.images} initialIndex={previewImage} onClose={() => setPreviewImage(null)}/>}
      </VaultModal>}

      {showImporter && <ImportPanel existing={entries} onClose={() => setShowImporter(false)} onImport={async (incoming, sourceColors = []) => {
        const uid=cloudUid();
        if(uid) setCloudConsent(uid,false);
        await mutateVault(current => {
          const existingNames = new Set(categoriesForVault(current).map(category => category.name.toLocaleLowerCase('de')));
          let merged: VaultData = { ...current, entries: [...incoming, ...current.entries] };
          for (const entry of incoming) merged = ensureEntryCategories(merged, entry);
          if (sourceColors.length && merged.categories) {
            const imported = new Map(sourceColors.map(category => [category.name.toLocaleLowerCase('de'), category.color]));
            merged = { ...merged, categories: merged.categories.map(category => {
              const name = category.name.toLocaleLowerCase('de');
              const color = imported.get(name);
              return !existingNames.has(name) && color && /^#[0-9a-f]{6}$/i.test(color)
                ? { ...category, color } : category;
            }) };
          }
          return merged;
        });
        setNotice(incoming.length + ' Einträge mit zugehörigen Bildern verschlüsselt importiert');
      }}/>}
      <BackupProgressNotice/>
      {showBackupPanel && <BackupPanel existing={entries} onClose={() => setShowBackupPanel(false)}
        onExport={exportVault} onImportVault={importEncryptedVault}/>}
      {showMasterChange && <ChangeMasterPanel onClose={() => setShowMasterChange(false)} onChange={changeMasterPassword}/>}
      {restoreCandidate && <div className="overlay" role="presentation">
        <section className="sheet cloud-restore-sheet" role="dialog" aria-modal="true" aria-label="Cloud-Sicherung prüfen">
          <header className="sheet-header"><ShieldCheck size={21}/><h2>Sicherung sicher wiederherstellen</h2>
            <button type="button" className="icon-btn" disabled={cloudBusy} aria-label="Abbrechen"
              onClick={() => {setRestoreCandidate(null);setRestorePassword('');setCloudError('');}}><X size={20}/></button></header>
          <form className="editor-form" onSubmit={e => void confirmCloudRestore(e)}>
            <p className="input-help">Wir prüfen zuerst das Passwort deiner gesicherten Passwörter. Erst danach wird die Wiederherstellung durchgeführt.</p>
            <label>Passwort des gesicherten Tresors
              <input autoFocus type="password" autoComplete="off" required value={restorePassword}
                onChange={e => setRestorePassword(e.target.value)} placeholder="Passwort der Cloud-Sicherung"/>
            </label>
            <label className="check-line"><input type="checkbox" checked={restoreSettings} onChange={e=>setRestoreSettings(e.target.checked)}/> Übertragbare Einstellungen übernehmen</label>
            <p className="master-warning">Die Einträge werden ersetzt. Bei bildlosen Sicherungen bleiben Bilder übereinstimmender Einträge auf diesem Gerät erhalten. Eine verschlüsselte Rückfallkopie enthält den bisherigen vollständigen Tresor.</p>
            {cloudError && <p className="error-box" role="alert">{cloudError}</p>}
            <div className="sheet-actions">
              <button type="button" className="secondary-btn" disabled={cloudBusy}
                onClick={() => {setRestoreCandidate(null);setRestorePassword('');setCloudError('');}}>Abbrechen</button>
              <button type="submit" className="primary-btn" disabled={cloudBusy || !restorePassword}>Prüfen und wiederherstellen</button>
            </div>
          </form>
        </section>
      </div>}
      {networkPanel && <NetworkPanel entries={entries} initial={networkPanel===true?undefined:networkPanel} prefill={wifiPrefill??undefined} autoDetect={preferences.wifiSuggestionsEnabled} onAutoDetectChange={enabled=>setPreferences(p=>({...p,wifiSuggestionsEnabled:enabled}))} onClose={()=>{setNetworkPanel(null);setWifiPrefill(null);}} onSave={saveEntry}/>}
      {showQuickAdd && <QuickAdd key={categoryFilter ?? 'all'} categories={categories} simple={simple} initialCategories={categoryFilter ? [categoryFilter] : []} onClose={() => setShowQuickAdd(false)} onSave={saveEntry}
        onCreateCategory={createCategoryFromEntry} onAdvanced={setEditing}/>}
      {showOCR && <OcrCapture onClose={() => setShowOCR(false)} onReview={setEditing}/>}
      {editing && <EntryEditor key={editing.id} entry={editing} categories={categories} people={people} simple={simple} ultra={ultra} onClose={() => setEditing(null)} onSave={saveEntry}
        onCreateCategory={createCategoryFromEntry} accountUid={cloudAccountUid} licenseGrant={licenseState?.uid===cloudAccountUid?licenseState?.grant:undefined} licenseChecking={licenseChecking} onAccount={()=>{setEditing(null);setTab('account');setCategoryFilter(null);setPersonFilter(null);setQuery('');}}/>}
      {showRecommend && <RecommendApp onClose={() => setShowRecommend(false)}/>}
      {notice && <div className="toast" role="status"><Check size={18}/>{notice}</div>}
    </div>
  );
}
