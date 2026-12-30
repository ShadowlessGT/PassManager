import {Info} from 'lucide-react';
import {useState} from 'react';
import {useBackLayer} from './backNavigation';
import {currentLanguage} from './i18n';
import {translatedInfo} from './settingsInfoTranslations';

export const INFO={
  cloud:['Automatische Cloud-Sicherung überträgt nach Änderungen eine verschlüsselte Kopie, wenn du sie aktivierst. Sie kann Datenvolumen und Cloud-Speicher beanspruchen.','Automatic cloud backup uploads an encrypted copy after changes when enabled. It uses data and cloud storage.'],
  full:['Eine vollständige Sicherung enthält den gesamten Tresor. Sie kann größer sein als eine einzelne Änderung. Prüfe die Wiederherstellung vor einem Gerätewechsel.','A full backup contains the entire vault. It may be larger than a single change. Verify recovery before switching devices.'],
  incremental:['Synchronisiert geänderte verschlüsselte Teile nach einer bestätigten Migration. Die Funktion benötigt eine Kontofreigabe und eine geprüfte externe Sicherung.','Syncs changed encrypted parts after a confirmed migration. It requires account authorization and a verified external backup.'],
  single:['Synchronisiert gezielt einen Eintrag. Andere ausstehende Änderungen können danach weiter warten.','Syncs one selected entry. Other changes may remain pending.'],
  history:['Historische Sicherungen können frühere Stände enthalten. Prüfe einen Stand vor dem Export oder der Wiederherstellung.','History can contain earlier vault states. Verify a version before exporting or restoring it.'],
  local:['Lokale Sicherungen bleiben auf diesem Gerät. Bei Verlust oder Deinstallation können sie verloren gehen. Exportiere zusätzlich eine verschlüsselte Datei.','Local backups stay on this device and can be lost after uninstalling or losing it. Export an encrypted copy too.'],
  conflict:['Bei gleichzeitigen Änderungen können mehrere Versionen entstehen. Prüfe die Unterschiede und bestätige die gewünschte Version.','Concurrent changes can create multiple versions. Review the differences and confirm the desired version.'],
  restore:['Wiederherstellung kann den aktiven Tresor ersetzen. Prüfe den ausgewählten Stand und sichere den aktuellen Tresor vorher.','Recovery can replace the active vault. Verify the selected version and back up the current vault first.'],
  master:['Ein neues Master-Passwort verändert die lokale Verschlüsselung. Alte Sicherungen benötigen gegebenenfalls ihr bisheriges Passwort.','A new master password changes local encryption. Older backups may still need their previous password.'],
  biometric:['Die Gerätesperre kann den lokalen Tresor entsperren. Das Master-Passwort bleibt für Wiederherstellung und bestimmte Änderungen nötig.','Device authentication can unlock the local vault. The master password remains necessary for recovery and certain changes.'],
  lock:['Die automatische Sperre schützt den geöffneten Tresor nach der gewählten Zeit. Android kann Hintergrundzeiten verzögert melden.','Automatic locking protects the open vault after the selected interval. Android may report background time with a delay.'],
  destruction:['Automatisches Löschen bei fehlgeschlagener Entsperrung ist deaktiviert.','Automatic deletion after failed unlock attempts is disabled.'],
  transfer:['Verschlüsselte .parola-Dateien benötigen das Master-Passwort. CSV und Excel können Zugangsdaten im Klartext enthalten.','Encrypted .parola files require the master password. CSV and Excel may contain plaintext credentials.'],
  encryption:['Tresordaten werden lokal verschlüsselt. Ein starkes Master-Passwort und ein geschütztes Gerät bleiben wichtig.','Vault data is encrypted locally. A strong master password and a protected device remain important.'],
  limit:['Das ältere Format hat ein Dokumentlimit. Segmentierte Sicherungen haben eine höhere, weiterhin begrenzte Kapazität. Die Anzeige richtet sich nach der Kontofreigabe.','The legacy format has a document limit. Segmented backups have a higher, finite capacity. Availability depends on account authorization.'],
  ultra:['Ultra schaltet tarifabhängige Funktionen frei. Lokale Grundsicherheit und Wiederherstellung bleiben verfügbar.','Ultra enables plan-specific features. Basic local security and recovery remain available.']
} as const;
export type InfoKey=keyof typeof INFO;
export function SettingInfo({name,english=false}:{name:InfoKey;english?:boolean}){
  const [open,setOpen]=useState(false);
  const localized=translatedInfo(currentLanguage(),Object.keys(INFO).indexOf(name));
  useBackLayer(()=>setOpen(false),open,30);
  return <span className="setting-info">
    <button type="button" className="setting-info-button" aria-label={english?'Information':'Information'} aria-expanded={open}
      onClick={()=>setOpen(!open)}><Info size={17}/></button>
    {open&&<span className="setting-info-text" role="note">{localized??INFO[name][english?1:0]}</span>}
  </span>;
}
