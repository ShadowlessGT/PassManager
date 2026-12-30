# P0.22 – Produktionsstand und Freigabe

## Lesender Preflight

Am 30.12.2026 über Firebase CLI und deren authentifizierten Google-API-Zugriff geprüft. Projekt `password-manager-parola`, Firestore Native in `europe-west3`, Abrechnung aktiv. Keine Kundentresore gelesen. Regeln, Indexkonfiguration, Datenbankmetadaten, Abrechnungsstatus und Funktionsmetadaten wurden lokal mit Windows-DPAPI gesichert und der Rundlauf geprüft. Der Snapshot liegt unter `%LOCALAPPDATA%\ParolaProductionQualification\rollback` und wird nicht eingecheckt.

Aktive Rules-Revision `05e77fc7-65cc-44d0-b26e-61e2a0458387`. Normalisierte SHA-256 der Live-Regeln `b69661d57f12fa5c90586aff5ae34635ba4534ef79bbc28a4a60f66afa95b80c`, lokal `4ad878371c81f0aff4706c77269394ccbff4204f65849e2e57fc299881792b8c`. Der Live-Stand enthält die P0.21-Regeln noch nicht.

## Zur abschließenden Freigabe

1. Ausschließlich `firestore.rules` bereitstellen. Ergänzt Eigentümerbindung, unveränderliche verschlüsselte Objekte, Schlüssel, atomare Revisionen und Legacy-Archivierung. Nach Migration sperren die Regeln alte Cloud-Schreibpfade für dieses Konto. Die Regeln gelten datenbankweit und verursachen zusätzliche abhängige Lesezugriffe. Nicht migrierte Konten behalten ihre bisherigen Schreibpfade.
2. Ausschließlich `firestore.indexes.json` bereitstellen. Neu ist die Index-Ausnahme für `incrementalObjects.ciphertext`. Der vorhandene `chunkStaging`-Index mit `state ASC, createdAt ASC` ist READY und bleibt erhalten. Die bestehenden Ausnahmen für `parts.data`, `vaults.envelope.ciphertext` und `generations.envelope.ciphertext` bleiben erhalten.
3. Keine Functions bereitstellen oder löschen. Keine Datenbank, kein Storage, keine TTL, kein Tarifwechsel und keine zusätzlichen Dienste. Bestehende Lizenz-, Gutschein- und Kontolöschfunktionen bleiben unverändert.

Vor Bereitstellung Live-Revision und Indizes erneut mit dem Snapshot vergleichen. Bei Drift, unerwarteten Index-Löschungen oder fehlgeschlagenen Regeln stoppen. Danach aktive Rules-Revision und Indexstatus unabhängig nachlesen. Rücknahme nur nach Prüfung, ob bereits ein Konto migriert wurde. Alte Regeln könnten sonst alte Schreibpfade wieder öffnen.

## Testkonten und Cloud-Qualifizierung

Die lokal vorbereiteten früheren synthetischen P0.16-Identitäten existieren laut lesendem Auth-Lookup nicht im Produktionsprojekt. Für echte Tests wird ein ausdrücklich freigegebenes synthetisches Zielkonto benötigt. Ein zweites normales Kontrollkonto ist für den Nachweis der UID-Isolation erforderlich. Keine administrativen Claims vergeben. Bestehende Konten oder Kundentresore werden nicht verwendet.

Für den praktischen Ultra-Test ist zusätzlich eine zeitlich begrenzte `accessEntitlements`-Berechtigung ausschließlich für das neue synthetische Zielkonto erforderlich, sofern keine passende bestehende Testberechtigung bereitsteht. Diese Berechtigung bedarf einer separaten ausdrücklichen Bestätigung. Keine vorhandene Kundenberechtigung ändern.

Nach Freigabe mit synthetischen Daten vollständige Sicherung, Einzeländerung, segmentierte Bilder, Originalerhalt, Ultra, zweite isolierte Installation, Offline-Wiederaufnahme, Konflikte, Legacy-Archiv und UID-Isolation prüfen. Keine persönliche Migration oder Samsung-Installation. Daten- und Kostenumfang begrenzen und synthetische Testdaten nach Abschluss erhalten, bis eine gesonderte Bereinigung freigegeben wird.

## Qualifizierung

V43-AAB lokal geprüft, SHA-256 `96C01380FA8DBEE5E4F70679987E1A75DB68AE219151131096A9D64C248FC090`. 35 Web-Assets und Version stimmen überein. Kein Neubuild. Lokale Firestore-Regeltests einschließlich Legacy 21 bestanden. Direkter P0.21-Transaktionstest einschließlich Migration und Rotation bestanden.

GO für den vorgeschlagenen, separat freizugebenden Rules-/Index-Schritt. NO-GO für interne Veröffentlichung bis zum erfolgreichen echten Cloud-Test. Externer Sicherheitsaudit, physische Stromausfalltests und sichere langfristige Historienbereinigung bleiben offen. Automatische Löschung historischer Sicherungen bleibt deaktiviert.
