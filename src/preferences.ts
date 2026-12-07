import type { LanguagePreference } from './i18n';
import { normalizeLanguagePreference } from './i18n';
import { SNAPSHOT_INTERVALS } from './snapshotPolicy';
import { isSortMode } from './vaultSorting';
import type { SortMode } from './vaultSorting';

export type UiMode = 'simple' | 'expert';
export type Appearance = 'system' | 'light' | 'dark';
export type TextSize = 'normal' | 'large' | 'extra-large';
export type UserPreferences = {
  mode: UiMode;
  appearance: Appearance;
  language: LanguagePreference;
  textSize: TextSize;
  backgroundLockMs: number;
  idleLockMs: number;
  clipboardClearMs: number;
  screenOffLock: boolean;
  screenshotsAllowed: boolean;
  selfDestructEnabled: boolean;
  selfDestructMaxAttempts: number;
  showRemainingAttempts: boolean;
  autoSnapshotEnabled: boolean;
  autoSnapshotIntervalMs: number;
  autoSnapshotRetention: number;
  accentColor: 'blue'|'teal'|'violet';
  highContrast: boolean;
  websiteIconsEnabled: boolean;
  copyButtonsVisible: boolean;
  maskLength: boolean;
  vaultSort: SortMode;
  categorySort: SortMode;
  categoryColumns: 1|2|3;
  vaultExtrasExpanded: boolean;
  wifiSuggestionsEnabled: boolean;
};

export const LOCK_OPTIONS = [
  { value: 0, label: 'Sofort' },
  { value: 60_000, label: '1 Minute' },
  { value: 2 * 60_000, label: '2 Minuten' },
  { value: 5 * 60_000, label: '5 Minuten' },
  { value: 10 * 60_000, label: '10 Minuten' },
  { value: 15 * 60_000, label: '15 Minuten' },
  { value: 30 * 60_000, label: '30 Minuten' },
  { value: 60 * 60_000, label: '1 Stunde' }
] as const;
export const IDLE_OPTIONS = LOCK_OPTIONS.filter(option => option.value !== 0);
export const CLIPBOARD_OPTIONS = [
  { value: 0, label: 'Nicht automatisch' },
  { value: 30_000, label: '30 Sekunden' },
  { value: 60_000, label: '1 Minute' },
  { value: 2 * 60_000, label: '2 Minuten' },
  { value: 5 * 60_000, label: '5 Minuten' }
] as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  mode: 'simple',
  appearance: 'system',
  language: 'system',
  textSize: 'large',
  backgroundLockMs: 2 * 60_000,
  idleLockMs: 2 * 60_000,
  clipboardClearMs: 2 * 60_000,
  screenOffLock: true,
  screenshotsAllowed: false,
  selfDestructEnabled: false,
  selfDestructMaxAttempts: 10,
  showRemainingAttempts: false,
  autoSnapshotEnabled: false,
  autoSnapshotIntervalMs: 24 * 60 * 60 * 1000,
  autoSnapshotRetention: 10,
  accentColor: 'blue',
  highContrast: false,
  websiteIconsEnabled: false,
  copyButtonsVisible: true,
  maskLength: false,
  vaultSort: 'newest',
  categorySort: 'alphabetical',
  categoryColumns: 2,
  vaultExtrasExpanded: false,
  wifiSuggestionsEnabled: false
};
const PREFERENCE_KEY = 'passmanager.ui-preferences-v1';

export function normalizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFERENCES };
  const source = raw as Partial<UserPreferences>;
  const validBackground = LOCK_OPTIONS.some(option => option.value === source.backgroundLockMs);
  const validIdle = IDLE_OPTIONS.some(option => option.value === source.idleLockMs);
  const validClipboard = CLIPBOARD_OPTIONS.some(option => option.value === source.clipboardClearMs);
  return {
    mode: source.mode === 'expert' ? 'expert' : 'simple',
    appearance: source.appearance === 'light' || source.appearance === 'dark' ? source.appearance : 'system',
    language: normalizeLanguagePreference(source.language),
    textSize: source.textSize === 'normal' || source.textSize === 'extra-large' ? source.textSize : 'large',
    backgroundLockMs: validBackground ? source.backgroundLockMs! : DEFAULT_PREFERENCES.backgroundLockMs,
    idleLockMs: validIdle ? source.idleLockMs! : DEFAULT_PREFERENCES.idleLockMs,
    clipboardClearMs: validClipboard ? source.clipboardClearMs! : DEFAULT_PREFERENCES.clipboardClearMs,
    screenOffLock: source.screenOffLock !== false,
    screenshotsAllowed: source.screenshotsAllowed === true,
    selfDestructEnabled: source.selfDestructEnabled === true,
    selfDestructMaxAttempts: [5, 10, 15, 20].includes(source.selfDestructMaxAttempts ?? 0)
      ? source.selfDestructMaxAttempts! : DEFAULT_PREFERENCES.selfDestructMaxAttempts,
    showRemainingAttempts: source.showRemainingAttempts === true,
    autoSnapshotEnabled: source.autoSnapshotEnabled === true,
    autoSnapshotIntervalMs: SNAPSHOT_INTERVALS.some(option=>option.value===source.autoSnapshotIntervalMs)
      ? source.autoSnapshotIntervalMs! : DEFAULT_PREFERENCES.autoSnapshotIntervalMs,
    autoSnapshotRetention: Number.isInteger(source.autoSnapshotRetention) &&
      source.autoSnapshotRetention! >= 1 && source.autoSnapshotRetention! <= 30
      ? source.autoSnapshotRetention! : DEFAULT_PREFERENCES.autoSnapshotRetention,
    accentColor: source.accentColor==='teal'||source.accentColor==='violet' ? source.accentColor : 'blue',
    highContrast: source.highContrast===true,
    websiteIconsEnabled: source.websiteIconsEnabled===true,
    copyButtonsVisible: source.copyButtonsVisible!==false,
    maskLength: source.maskLength===true,
    vaultSort: isSortMode(source.vaultSort) ? source.vaultSort : DEFAULT_PREFERENCES.vaultSort,
    categorySort: isSortMode(source.categorySort) ? source.categorySort : DEFAULT_PREFERENCES.categorySort,
    categoryColumns: source.categoryColumns===1||source.categoryColumns===2||source.categoryColumns===3
      ? source.categoryColumns : DEFAULT_PREFERENCES.categoryColumns,
    vaultExtrasExpanded: source.vaultExtrasExpanded===true,
    wifiSuggestionsEnabled: source.wifiSuggestionsEnabled===true
  };
}
export function loadPreferences(): UserPreferences {
  try { return normalizePreferences(JSON.parse(window.localStorage.getItem(PREFERENCE_KEY) || 'null')); }
  catch { return { ...DEFAULT_PREFERENCES }; }
}
export function savePreferences(preferences: UserPreferences) {
  try {
    // UI settings only, never keys, plaintext vault data or passwords.
    window.localStorage.setItem(PREFERENCE_KEY, JSON.stringify(normalizePreferences(preferences)));
  } catch { /* WebView storage may be unavailable */ }
}
export function shouldLockAfterBackground(start: number | null, now: number, durationMs: number): boolean {
  if (start === null) return false;
  return now - start >= durationMs;
}
export function shouldLockAfterIdle(lastActivity: number, now: number, durationMs: number): boolean {
  return now - lastActivity >= durationMs;
}
