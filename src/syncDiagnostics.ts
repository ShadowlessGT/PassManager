import {Capacitor,registerPlugin} from '@capacitor/core';
export type SyncDiagnosticStep='operation'|'connection'|'marker'|'legacy'|'key'|'local-state'|'sync'|'upload'|'verify'|'activate'|'confirmation';
const nativeLog=registerPlugin<{syncDiagnostic(input:{step:SyncDiagnosticStep;code:string}):Promise<void>}>('ParolaVaultReplica');
const messages:Record<string,string>={
  SYNC_ID_INVALID:'Einige Eintrags- oder Kategorie-IDs sind für die Cloud ungeeignet. Bitte zuerst eine externe Sicherung prüfen und die IDs reparieren.',
  SYNC_ID_REFERENCE_AMBIGUOUS:'Kategorie-Verweise sind mehrdeutig oder fehlen. Es wurde nichts geändert.',
  SYNC_ID_REPAIR_CLOUD_ACTIVE:'Ein vorhandener Cloud- oder Wiederaufnahmestand verhindert eine automatische ID-Reparatur.',
  SYNC_ID_REPAIR_VERIFY:'Der lokale Inhaltsvergleich wurde nicht bestätigt. Bitte die externe Sicherung aufbewahren.',
  EXTERNAL_BACKUP_REQUIRED:'Bitte zuerst die vollständige externe Sicherung prüfen.',
  'permission-denied':'Der Server hat den Zugriff abgelehnt. Bitte Kontofreigabe prüfen.',
  'unauthenticated':'Die Kontoanmeldung ist abgelaufen. Bitte erneut anmelden.',
  'unavailable':'Der Cloud-Server ist derzeit nicht erreichbar.',
  'deadline-exceeded':'Die Serverbestätigung hat zu lange gedauert.',
  'resource-exhausted':'Der Server hat die Anfrage wegen eines Limits abgelehnt.',
  'failed-precondition':'Der Serverzustand erfüllt die Voraussetzungen noch nicht.',
  BASELINE_DIFFERENT:'Der vorhandene Cloud-Stand weicht ab. Es wurde keine Migration freigegeben.',
  LEGACY_OUTBOX_PENDING:'Eine bisherige Sicherung steht noch aus. Bitte zuerst deren Status prüfen.',
  SYNC_LEGACY_IMAGES_REQUIRED:'Vorhandene Cloud-Bilder würden fehlen oder verändert. Bitte Bildsynchronisierung in Originalqualität wählen und erneut prüfen.',
  CLOUD_PASSWORD_REQUIRED:'Für die vorhandene Schlüsselhülle wird das Cloud-Master-Passwort benötigt.',
  SYNC_KEY_MISSING:'Die zugehörige Cloud-Schlüsselhülle fehlt. Die Synchronisierung wurde angehalten.',
  SYNC_KEY_CONTEXT:'Die Cloud-Schlüsselhülle gehört nicht zum erwarteten Tresor.',
  SYNC_MARKER_INVALID:'Der lokale Verbindungsmarker ist beschädigt. Bestehende Sicherungen bleiben erhalten.',
  SYNC_STATE_KEY_REQUIRED:'Der lokale Wiederaufnahmestand kann mit den vorhandenen Schlüsseln nicht geöffnet werden.',
  SYNC_RESUME_UNAVAILABLE:'Es liegt kein passender ausstehender Aktivierungsstand vor.',
  SYNC_BASE_REQUIRED:'Ein vorhandener Cloud-Stand benötigt einen geprüften lokalen Ausgangsstand.',
  SYNC_HEAD_INVALID:'Der Cloud-Stand passt nicht zur lokalen Schlüsselzuordnung.',
  SYNC_CONFIRMATION_FAILED:'Der Server hat den erwarteten Stand nicht bestätigt. Bitte den Status erneut prüfen.',
  SYNC_MIGRATION_VERIFY_FAILED:'Die vollständige Prüfung des neuen Cloud-Standes ist fehlgeschlagen.',
  SYNC_OBJECT_COLLISION:'Ein vorhandenes Cloud-Segment weicht ab. Die Synchronisierung wurde angehalten.',
  SYNC_OBJECT_MISSING:'Ein erwartetes Cloud-Segment fehlt.',
  SYNC_CONTEXT_MISMATCH:'Ein Cloud-Segment gehört nicht zum erwarteten Stand.',
  SYNC_ROOT_INVALID:'Die Cloud-Wurzel ist ungültig.',
  SYNC_MANIFEST_INVALID:'Das Cloud-Verzeichnis ist ungültig.',
  SYNC_REFERENCE_INVALID:'Ein Cloud-Verweis ist ungültig.',
  SYNC_ENTRY_INVALID:'Ein Cloud-Eintrag konnte nicht geprüft werden.',
  SYNC_CATEGORY_INVALID:'Eine Cloud-Kategorie konnte nicht geprüft werden.',
  SYNC_ORDER_INVALID:'Die Reihenfolge des Cloud-Tresors konnte nicht geprüft werden.',
  SYNC_FRAGMENT_INVALID:'Ein Cloud-Fragment konnte nicht geprüft werden.',
  SYNC_ATTACHMENT_INVALID:'Ein Cloud-Anhang konnte nicht geprüft werden.',
  SYNC_CONFLICT_REQUIRED:'Es besteht ein Konflikt. Bitte die Stände prüfen.',
  SYNC_REMOTE_CHANGED:'Der Cloud-Stand wurde zwischenzeitlich geändert.',
  SYNC_LOCAL_CHANGED:'Der lokale Stand wurde zwischenzeitlich geändert.',
  JOIN_REQUIRES_MATCHING_VAULT:'Lokaler und vorhandener Cloud-Stand müssen zuerst abgeglichen werden.',
  ACCOUNT_CHANGED:'Das angemeldete Konto wurde gewechselt.',
  SYNC_ACCESS_REQUIRED:'Die Cloud-Freigabe ist derzeit nicht verfügbar.',
  SYNC_DECRYPT_FAILED:'Die Schlüsselprüfung ist fehlgeschlagen. Bitte das passende Cloud-Passwort prüfen.',
  SYNC_UNEXPECTED:'Synchronisierung nicht bestätigt. Lokale Daten und Sicherungen bleiben erhalten.'
};
export function safeSyncDiagnostic(error:unknown,step:SyncDiagnosticStep){
  const e=error as {code?:unknown;message?:unknown;name?:unknown}|null;
  const raw=typeof e?.code==='string'?(e.code.startsWith('firestore/')?e.code.slice(10):e.code):'';
  const message=typeof e?.message==='string'?e.message:'';
  const code=Object.hasOwn(messages,raw)?raw:Object.hasOwn(messages,message)?message:
    e?.name==='OperationError'&&(step==='key'||step==='legacy')?'SYNC_DECRYPT_FAILED':'SYNC_UNEXPECTED';
  return {step,code,message:messages[code]};
}
export function logSyncDiagnostic(d:ReturnType<typeof safeSyncDiagnostic>):void {
  if(Capacitor.isNativePlatform())void nativeLog.syncDiagnostic({step:d.step,code:d.code}).catch(()=>{});
}
