import { blankEntry, makeField } from './types';
import type { EntryField, VaultEntry } from './types';

export type NetworkKind = 'wifi' | 'lan';
export type WifiSecurity = 'WPA' | 'SAE' | 'WEP' | 'nopass' | 'unknown';
export type NetworkDraft = { kind: NetworkKind; name: string; ssid: string; security: WifiSecurity; hidden: boolean; password: string; router: string; username: string };
export const NETWORK_CATEGORIES = ['WLAN', 'LAN'] as const;
export const NETWORK_LABELS = ['SSID', 'WLAN-Sicherheit', 'WLAN verborgen', 'Router / Adresse'] as const;
const field = (entry: VaultEntry, label: string) => entry.fields?.find(f=>f.label===label)?.value ?? '';
const allowed = new Set<string>(NETWORK_LABELS);
export const isNetworkEntry = (entry: VaultEntry) => (entry.icon==='wifi' || entry.icon==='network') && entry.fields?.some(f=>allowed.has(f.label)) === true;
export const validSecurity = (s: string): s is WifiSecurity => ['WPA','SAE','WEP','nopass','unknown'].includes(s);
export const emptyNetwork = (kind: NetworkKind='wifi'): NetworkDraft => ({kind,name:'',ssid:'',security:'unknown',hidden:false,password:'',router:'',username:''});

export function networkDraft(entry: VaultEntry): NetworkDraft {
  const security = field(entry,'WLAN-Sicherheit');
  return {kind:entry.icon==='network'?'lan':'wifi',name:entry.title,ssid:field(entry,'SSID'),security:validSecurity(security)?security:'unknown',hidden:field(entry,'WLAN verborgen')==='Ja',password:entry.password,router:field(entry,'Router / Adresse'),username:entry.username};
}
export function validateNetwork(d: NetworkDraft): string | null {
  if (!d.name.trim() || d.name.trim().length>120) return 'Bitte einen Netzwerknamen mit maximal 120 Zeichen angeben.';
  if (d.kind==='wifi' && (!d.ssid.trim() || new TextEncoder().encode(d.ssid).length>32 || /[\u0000-\u001f\u007f]/u.test(d.ssid))) return 'SSID benötigt 1–32 UTF-8-Bytes ohne Steuerzeichen.';
  if (!validSecurity(d.security)) return 'Unbekannter Sicherheitstyp.';
  if (d.password.length>1024 || /[\u0000-\u001f\u007f]/u.test(d.password)) return 'Passwort zu lang oder enthält Steuerzeichen.';
  if (d.router.length>253 || /[\u0000-\u001f\u007f]/u.test(d.router)) return 'Netzwerkadresse ungültig.';
  if (d.kind==='wifi' && d.security==='nopass' && d.password) return 'Ein offenes WLAN hat kein WLAN-Passwort.';
  return null;
}
export function makeNetworkEntry(d: NetworkDraft, existing?: VaultEntry): VaultEntry {
  const error=validateNetwork(d); if(error) throw Error(error);
  const old=existing??blankEntry();
  const nextFields=(old.fields??[]).filter(f=>!allowed.has(f.label));
  function put(label: string,value: string) {
    const prior=old.fields?.find(f=>f.label===label);
    nextFields.push(prior?{...prior,kind:'text',value,updatedAt:Date.now()}:makeField(label,'text',value));
  }
  if(d.kind==='wifi') {put('SSID',d.ssid);put('WLAN-Sicherheit',d.security);put('WLAN verborgen',d.hidden?'Ja':'Nein');}
  put('Router / Adresse',d.router);
  const category=d.kind==='wifi'?'WLAN':'LAN';
  return {...old,title:d.name.trim(),password:d.password,username:d.username,icon:d.kind==='wifi'?'wifi':'network',fields:nextFields,
    categories:[...new Set([...old.categories.filter(c=>!NETWORK_CATEGORIES.includes(c as typeof NETWORK_CATEGORIES[number])),category])],
    updatedAt:Date.now(),passwordChangedAt:d.password!==old.password?(d.password?Date.now():undefined):old.passwordChangedAt};
}
/** Restricted basic network metadata. Arbitrary custom fields remain Ultra-only. */
export function basicNetworkField(entry: VaultEntry, f: EntryField): boolean {
  if(!isNetworkEntry(entry)||f.kind!=='text'||!allowed.has(f.label)||entry.fields?.filter(x=>x.label===f.label).length!==1)return false;
  const draft=networkDraft(entry);
  if(validateNetwork(draft))return false;
  if(f.label==='SSID')return draft.kind==='wifi';
  if(f.label==='WLAN-Sicherheit')return draft.kind==='wifi'&&validSecurity(f.value);
  if(f.label==='WLAN verborgen')return draft.kind==='wifi'&&['Ja','Nein'].includes(f.value);
  return f.label==='Router / Adresse';
}
/** Android's saved-network API accepts personal WPA2/WPA3 and open networks.
 * A 64-digit raw PSK or WEP key can be stored but not passed as a passphrase. */
export function wifiConnectionError(d:NetworkDraft):string|null {
 const invalid=validateNetwork(d);if(invalid)return invalid;
 if(d.kind!=='wifi')return 'Nur WLAN kann verbunden werden.';
 if(d.security==='unknown'||d.security==='WEP')return 'Diesen Sicherheitstyp bitte in den Android-WLAN-Einstellungen verbinden.';
 if(d.security==='WPA'&&(!/^[\x20-\x7e]{8,63}$/u.test(d.password)))return 'WPA benötigt eine Passphrase mit 8–63 ASCII-Zeichen. Alternativ Android-WLAN-Einstellungen nutzen.';
 if(d.security==='SAE'&&(!/^[\x20-\x7e]{1,63}$/u.test(d.password)))return 'WPA3 benötigt eine gültige Passphrase. Alternativ Android-WLAN-Einstellungen nutzen.';
 return null;
}
const escapeWifi=(s:string)=>s.replace(/[\\;,":]/g,'\\$&');
export function wifiQrPayload(d: NetworkDraft): string {
  const error=validateNetwork(d);if(error)throw Error(error);
  if(d.kind!=='wifi'||d.security==='unknown'||d.security!=='nopass'&&!d.password)throw Error('Bitte Sicherheit und WLAN-Passwort ergänzen.');
  return 'WIFI:T:'+d.security+';S:'+escapeWifi(d.ssid)+';'+(d.security==='nopass'?'':'P:'+escapeWifi(d.password)+';')+'H:'+(d.hidden?'true':'false')+';;';
}
export function parseWifiQr(payload: string): NetworkDraft {
  if(!payload.startsWith('WIFI:')||payload.length>8192)throw Error('Kein unterstützter WLAN-QR-Code.');
  const values = new Map<string,string>();
  let token='', escaped=false;
  const add=()=>{if(!token)return;const pos=token.indexOf(':');if(pos<1)throw Error('Ungültiger WLAN-QR-Code.');const k=token.slice(0,pos);if(values.has(k))throw Error('Mehrdeutige WLAN-Daten.');values.set(k,token.slice(pos+1));token='';};
  for(const char of payload.slice(5)){
    if(escaped){token+=char;escaped=false;}
    else if(char==='\\')escaped=true;
    else if(char===';')add();
    else token+=char;
  }
  if(escaped)throw Error('Ungültige Escape-Sequenz.');
  add();
  const ssid=values.get('S')??'', rawType=values.get('T')??'nopass';
  const security=rawType==='WPA2'?'WPA':rawType==='WPA3'?'SAE':rawType;
  if(!validSecurity(security)||security==='unknown'||values.has('E')||values.has('I')||values.has('PH2')||values.has('A'))throw Error('Unternehmens-WLAN oder unbekannter Sicherheitstyp wird nicht unterstützt.');
  const d: NetworkDraft={...emptyNetwork(),name:ssid,ssid,security,password:values.get('P')??'',hidden:values.get('H')==='true'};
  const error=validateNetwork(d);if(error)throw Error(error);
  if(security!=='nopass'&&!d.password)throw Error('WLAN-QR-Code enthält kein Passwort.');
  return d;
}
