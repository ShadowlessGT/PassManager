import type {VaultData} from './types';
import {normalizePreferences} from './preferences';
import type {UserPreferences} from './preferences';

// Device-specific security controls, biometric material, local backup policies and
// permissions remain local. Restore only deliberately portable preferences.
const keys=['mode','appearance','language','textSize','accentColor','highContrast','copyButtonsVisible','maskLength','vaultSort','categorySort','categoryColumns','vaultExtrasExpanded'] as const;
export type PortableSettings=Pick<UserPreferences,typeof keys[number]>;
export function portableSettings(p:UserPreferences):PortableSettings {
 return Object.fromEntries(keys.map(k=>[k,p[k]])) as PortableSettings;
}
export function applyBackupSettings(current:UserPreferences,incoming:unknown):UserPreferences {
 if(!incoming||typeof incoming!=='object')return current;
 const source=incoming as Record<string,unknown>;
 const selected=Object.fromEntries(keys.filter(k=>Object.hasOwn(source,k)).map(k=>[k,source[k]]));
 return normalizePreferences({...current,...selected});
}
export function backupData(vault:VaultData,prefs:UserPreferences,includeImages:boolean):VaultData {
 const {backupWithoutImages:_,...clean}=vault;
 return {...clean,backupSettings:portableSettings(prefs),entries:vault.entries.map(e=>({...e,images:includeImages?[...e.images]:[]})),...(includeImages?{}:{backupWithoutImages:true as const})};
}
export function preserveLocalImages(remote:VaultData,local:VaultData):VaultData {
 if(!remote.backupWithoutImages)return remote;
 const images=new Map(local.entries.map(e=>[e.id,e.images]));
 return {...remote,entries:remote.entries.map(e=>({...e,images:[...(images.get(e.id)??[])]}))};
}
export function cloudFailure(error:unknown,operation:'upload'|'download'):string {
 const e=error as {code?:string;message?:string};
 const code=String(e?.code??'').replace(/^firestore\//,'');
 if(e?.message==='CLOUD_TOO_LARGE')return 'Die verschlüsselte Sicherung überschreitet das Cloud-Limit. Bitte eine vollständige .parola-Datei sichern.';
 if(e?.message==='CLOUD_BACKEND_REQUIRED')return 'Die segmentierte Cloud-Sicherung ist in dieser Version nicht vollständig konfiguriert. Lokale Daten bleiben erhalten.';
 if(e?.message==='CLOUD_CHUNK_CONSENT')return 'Bitte die segmentierte Cloud-Sicherung einmal manuell bestätigen. Ältere Versionen können danach dieses Konto nicht mehr für Cloud-Sicherungen verwenden.';
 if(e?.message==='CLOUD_FORMAT_FROZEN')return 'Die Cloud-Migration dieses Kontos ist pausiert. Gesicherte Stände bleiben lesbar. Lokale Daten bleiben erhalten.';
 if(e?.message==='CLOUD_EMPTY')return 'Leere Tresore ersetzen keine Cloud-Sicherung.';
 if(e?.message==='ACCOUNT_CHANGED')return 'Konto wurde gewechselt. Bitte Vorgang erneut starten.';
 if(e?.message==='CLOUD_CONFLICT')return 'Die Cloud-Sicherung wurde inzwischen geändert. Bitte erneut prüfen.';
 if(code==='permission-denied')return 'Cloud-Zugriff verweigert. Konto, Firebase-Regeln und App Check müssen geprüft werden. Deine lokalen Daten bleiben erhalten.';
 if(code==='unauthenticated')return 'Die Cloud-Sitzung ist nicht mehr gültig. Bitte einmal erneut anmelden.';
 if(['unavailable','deadline-exceeded','network-request-failed'].includes(code))return 'Cloud momentan nicht erreichbar. Bitte Verbindung prüfen und erneut versuchen.';
 if(code==='resource-exhausted')return 'Cloud-Speicherlimit oder Kontingent erreicht. Bitte als .parola-Datei sichern.';
 return (operation==='upload'?'Sicherung fehlgeschlagen.':'Sicherung konnte nicht geladen werden.')+' Deine lokalen Daten bleiben erhalten.';
}
