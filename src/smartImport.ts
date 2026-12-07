import { blankEntry, makeField } from './types';
import type { VaultEntry } from './types';

export const SMART_TEXT_LIMIT = 200_000;
export const SMART_ENTRY_LIMIT = 200;
type Key = 'title' | 'username' | 'email' | 'password' | 'website' | 'pin';
type Fields = Partial<Record<Key, string>>;
export type SmartSuggestion = { entry: VaultEntry; selected: boolean; uncertain: boolean };
const aliases: [Key, RegExp][] = [
  ['title', /^(?:name|titel|dienst|service|anbieter|app|konto|account)$/iu],
  ['username', /^(?:benutzername|benutzer|nutzername|username|user|login(?:[ -]?name)?|nickname|kullanıcı adı)$/iu],
  ['email', /^(?:e[ -]?mail(?:[ -]?adresse)?|mail)$/iu],
  ['password', /^(?:passwort|password|pwd|kennwort|parola|şifre|sifre)$/iu],
  ['website', /^(?:url|website|webseite|homepage|link|domain)$/iu],
  ['pin', /^(?:pin|geheimzahl)$/iu]
];
function label(line: string): { key: Key; value: string } | null {
  const match = line.match(/^([^:：=\t]{1,35})(?:[:：=\t][ \t]*(.*))?$/u);
  if (!match) return null;
  const key = aliases.find(([, pattern]) => pattern.test(match[1].trim()))?.[0];
  return key ? { key, value: match[2] ?? '' } : null;
}
const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(s);
const isUrl = (s: string) => /^https?:\/\/[^\s]+$/iu.test(s);
const isMasked = (s: string) => /^[•●*]{3,}$/u.test(s);

/** Conservative local grouping: explicit labels, repeated fields and document/page
 * boundaries. Never manufacture secrets, or join across ambiguous headings. */
export function suggestCredentials(text: string): { suggestions: SmartSuggestion[]; ignored: number } {
  if (text.length > SMART_TEXT_LIMIT) throw new Error('Der Text ist zu lang (maximal 200.000 Zeichen).');
  const suggestions: SmartSuggestion[] = [];
  let fields: Fields = {}, uncertain = false, ignored = 0;
  const hasData = () => Boolean(fields.username || fields.email || fields.password || fields.website || fields.pin);
  const flush = () => {
    if (hasData()) {
      if (suggestions.length >= SMART_ENTRY_LIMIT) throw new Error('Zu viele Vorschläge. Bitte in kleinere Abschnitte aufteilen.');
      const entry = blankEntry();
      entry.title = fields.title || (fields.website && (() => { try { return new URL(fields.website).hostname; } catch { return ''; } })()) || '';
      entry.username = fields.username || '';
      entry.email = fields.email || '';
      entry.password = fields.password || '';
      entry.website = fields.website || '';
      if (fields.pin) entry.fields = [makeField('PIN', 'pin', fields.pin)];
      if (entry.password) entry.passwordChangedAt = entry.createdAt;
      suggestions.push({ entry, selected: false, uncertain: uncertain || !entry.title || !entry.password && !fields.pin || !entry.username && !entry.email && !fields.pin });
    }
    fields = {}; uncertain = false;
  };
  const lines = text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\f\n').split('\n');
  for (let i=0; i<lines.length; i++) {
    const raw = lines[i];
    if (raw === '\f' || /^\s*[-_=]{3,}\s*$/u.test(raw)) { flush(); continue; }
    const line = raw.trim();
    if (!line) {
      // A blank line is a soft break until a completed credential is present.
      if ((fields.password || fields.pin) && (fields.username || fields.email || fields.title)) flush();
      continue;
    }
    // OneNote and spreadsheets often paste actual tab-separated tables.
    const columns = raw.split('\t');
    const keys = columns.map(c => label(c.trim()));
    if (columns.length >= 2 && keys.every(k=>k && !k.value) && new Set(keys.map(k=>k!.key)).size === columns.length && keys.some(k=>k!.key==='password' || k!.key==='pin')) {
      flush();
      while (i+1<lines.length && lines[i+1].includes('\t')) {
        const cells = lines[++i].split('\t');
        if (cells.length !== columns.length) { ignored++; continue; }
        uncertain = true;
        for (let c=0;c<cells.length;c++) {
          const key=keys[c]!.key, value=cells[c].trim();
          if (!value) continue;
          if (value.length>10_000 || (key==='password' || key==='pin') && isMasked(value) || key==='pin' && !/^\d{3,16}$/u.test(value)) {ignored++;continue;}
          fields[key]=value;
        }
        flush();
      }
      continue;
    }
    const found = label(line);
    if (found) {
      let value = found.value;
      if (!value && i+1<lines.length) {
        const next = lines[i+1];
        if (next.trim() && next !== '\f' && !label(next.trim()) && !/^\s*[-_=]{3,}\s*$/u.test(next)) {
          value = next.trim(); i++; uncertain = true;
        }
      }
      if (!value || value.length > 10_000 || ((found.key === 'password' || found.key === 'pin') && isMasked(value)) || (found.key === 'pin' && !/^\d{3,16}$/u.test(value))) { ignored++; uncertain=true; continue; }
      if (fields[found.key] || (found.key === 'title' && hasData())) flush();
      fields[found.key] = value;
      continue;
    }
    if (isEmail(line) || isUrl(line)) {
      const key = isEmail(line) ? 'email' : 'website';
      if (fields[key]) flush();
      fields[key] = line; uncertain = true; continue;
    }
    // A short standalone heading immediately followed by a labeled field.
    const next = lines[i+1]?.trim() || '';
    if (line.length <= 100 && label(next) && !/[:=]/u.test(line)) {
      flush(); fields.title = line; uncertain = true; continue;
    }
    // Never infer an unlabeled password or attach arbitrary prose to an account.
    ignored++;
    if (hasData()) { uncertain = true; flush(); }
  }
  flush();
  return { suggestions, ignored };
}
