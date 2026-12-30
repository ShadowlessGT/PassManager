# P0.16 – Produktionsqualifizierung Version 40

## Status

Die freigegebene Firebase-Bereitstellung ist erfolgt. Es gab keine Play- oder OTA-Veröffentlichung und keine Installation auf dem Samsung. Die interne Veröffentlichung von V40 benötigt eine separate Freigabe.

**GO für die separat freizugebende interne V40-Veröffentlichung.** Die kontrollierten Live-Tests einschließlich natürlichem Token-Ablauf sind bestanden. Externer Sicherheitsaudit und physische Stromausfalltests bleiben ausstehend. Eine vollständige P0.16-Produktionsabnahme wird damit nicht erklärt.

Ausgangspunkt `037df86`, Branch `main`. Den finalen Commit enthält die Git-Historie dieses Berichts.

## Produktiver Stand

Projekt `password-manager-parola`, Region `europe-west3`. Gezielte Deployments:

- `deleteOwnAccount` aktualisiert, vor Freigabe einer Migration. Rekursive Bereinigung ausschließlich der authentifizierten UID einschließlich Chunk-Unterdaten und Formatfreigabe. Frische Anmeldung und Bestätigung bleiben erforderlich.
- `getCloudFormatAccess`, `setCloudFormatAccess`, `cleanupOwnChunkStaging`, `pruneOwnChunkGeneration` angelegt. Alle fünf Funktionen ACTIVE, Node 22. Die vier neuen Funktionen sind auf je zwei Instanzen begrenzt.
- Die beiden administrativen Callables prüfen zusätzlich den aktuellen Auth-Datensatz, den deaktivierten Zustand und den Zeitpunkt der letzten Token-Gültigkeitsänderung. Ein noch gültiger alter Token darf einen entzogenen Claim nicht wieder nutzbar machen.
- Firestore-Regeln entsprechen SHA-256 `46c74092f00fc9be24f819e9ca3197448ccbce7c459d09c9220f18a949b8a84e`.
- Collection-Composite-Index `chunkStaging` mit `state ASC, createdAt ASC` ist READY. Einzelne Feldindex-Ausnahmen für `parts.data`, `vaults.envelope.ciphertext` und `generations.envelope.ciphertext` sind bestätigt. Kein pauschales Index-Deployment.
- Laufzeitidentität, Secret-Konfiguration und vorhandene Umgebungswerte der Kontolöschung blieben erhalten. Die Laufzeit fügte `FUNCTION_REGION` hinzu.
- Kein Tarifwechsel, keine neue kostenpflichtige Infrastruktur, keine globale Formatfreigabe. Das kostenlose Staging blieb unverändert.

Der DPAPI-geschützte Vorher-Snapshot enthält Rules, Indexkonfiguration und die vorherige Function inklusive Quellarchiv. Die lokale Entschlüsselung und Archiv-Prüfsumme wurden vor dem Deployment geprüft. Der Snapshot ersetzt keinen Datenbank-Restore-Test.

## Echte Tests und Grenzen

Es wurden ausschließlich die zwei vorbereiteten synthetischen Auth-Identitäten verwendet. Das Zielkonto wurde für getrennte Testphasen mit derselben UID neu erstellt. Es gab keine Migration eines Kundentresors. Zugangsdaten und Tokens wurden nicht protokolliert.

| Prüfung | Nachweis |
| --- | --- |
| Auth und Berechtigung | Echte Tokens, falscher und fehlender Token, normaler Benutzer, fremde UID, konkurrierende Revisionen und Selbstfreigabe geprüft. Aktueller Claim und Entzug mit zuvor ausgestelltem Token erneut geprüft. |
| Legacy | Synthetischer Root im alten Format les- und schreibbar, Migration erhält Legacy-Archiv, migrierter Root für alte Schreib- und Lesepfade gesperrt. Regeln gegen frühere Produktions-Snapshot-Regeln und Kandidat im Emulator geprüft. Kein Test mit signierten V37-/V39-Android-Binaries auf realer Hardware. |
| Große Sicherung | Verschlüsselter synthetischer Tresor deutlich über 900.000 Zeichen mit PNG und Anhangsdaten. Alle Segmente und vollständiger entschlüsselter Inhalt auf separatem SDK-Client verglichen. |
| Automatik | Echte Cloud mit verschlüsselten Änderungen für Hinzufügen, Bearbeiten, Löschen, Kategorie, Bild und Anhang. Synchronisationskern und historische Generationen geprüft. Browser-UI mit getrennten Edge-Profilen prüfte automatische Sicherung, Bearbeitung, Hinzufügen, Papierkorb, Offline-Warteschlange, Reload, Wiederverbindung und historische Wiederherstellung. Offline wurde über Firestore-Netzwerksperre und Browser-Online-Signal simuliert. |
| Fehler und Konflikt | Unvollständiger synthetischer Upload blieb ohne Head-Aktivierung, Überschreiben eines Parts wurde abgewiesen, veraltete Revision abgewiesen. Integritätsprüfung beim Lesen verwendet SHA-256 und authentifizierte Entschlüsselung. |
| Rollback | Zielkonto eingefroren. Weitere Schreibversuche abgewiesen, bestätigter Stand und Historie weiter lesbar. Keine Rückkonvertierung. Kein globaler Rules-Rollback bei existierenden Chunk-Köpfen. |
| Wartungs-Callables | Echte Cleanup-Ausführung ohne alte Staging-Dokumente, fremde UID und Pruning des geschützten Heads abgewiesen. Separater synthetischer Test mit 22 Generationen entfernte eine freigegebene alte Generation und bestätigte die beiden neuesten vollständig. |
| Kontolöschung | Fehlende Bestätigung und fehlende Auth abgewiesen. Frisch angemeldetes synthetisches Ziel gelöscht, fremde UID im Payload blieb wirkungslos. Auth-Lookup bestätigte Löschung des Zielkontos und Fortbestand des Operators. |
| Bereinigung | Operator-Claim entzogen und alte Token abgewiesen. Ein natürlich abgelaufener echter ID-Token ergab HTTP 401. Beide synthetischen Auth-Konten nach den Tests gelöscht und ihre Abwesenheit bestätigt. Ziel-Sicherungen wurden bei der ausdrücklich getesteten Kontolöschung entfernt. |

Die Wiederherstellung wurde mit synthetischen Daten bewiesen. Es wurde kein persönlicher Tresor geöffnet oder verändert. Der natürliche Token-Ablauf wurde nach der tatsächlichen Ablaufzeit geprüft. Der Token blieb im Arbeitsspeicher.

Die abschließenden Aggregationsabfragen ergaben 0 Chunk-Heads, 0 aktive und 0 eingefrorene Formatfreigaben. Beide Testidentitäten fehlen im Auth-Lookup. Deployment-Artefakte und gewöhnliche Cloud-Logs bleiben nach den bestehenden Aufbewahrungsregeln erhalten.

## V40

- AAB `tools/play-release/out/Parola-v0.7.22-vc40-SIGNED.aab`
- Version `0.7.22`, Code `40`, Paket `com.shadowlessstudios.passwordmanager`.
- SHA-256 `af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568`.
- Upload-Zertifikat SHA-1 `541D17691DE2793AB4370B829B014B9A73AF8506`. JAR- und ZIP-Prüfung bestanden, 35 Webassets stimmen mit dem lokalen V40-Build überein. Keine vorbereiteten Testidentitäten oder Operator-Claim im AAB gefunden.
- Die seit `037df86` vorgenommenen Änderungen betreffen Backend, Tests und Dokumentation. Der signierte AAB wurde nicht neu gebaut. Eine signierte Git-Commit-ID ist im AAB nicht enthalten.

## Ressourcen und Kosten

Cloud Monitoring, Messung am 30.12.2026 um 09:29 UTC, Zeitfenster ab 29.12. 21:45 UTC. Projektweite Firestore-Metriken meldeten 1.143 Reads, 345 Writes und 293 Deletes. Diese Zähler enthalten auch normalen Betrieb, können verzögert sein und sind keine exakte Zuordnung zu den Tests.

Cloud-Run-Request-Zähler für die Functions meldeten `deleteOwnAccount` 14, `getCloudFormatAccess` 32, `setCloudFormatAccess` 31, `cleanupOwnChunkStaging` 8 und `pruneOwnChunkGeneration` 1. Spätere Aufrufe sind darin noch nicht enthalten.

Die gemessenen Dokumentoperationen allein ergeben bei den bisherigen illustrativen Raten von 0,039 / 0,117 / 0,013 USD je 100.000 Reads / Writes / Deletes rund 0,00089 USD vor Freikontingenten. Dies ist keine Rechnungsangabe. Rechenzeit, Builds, Artifact Registry, Speicher, Indexaufbau und Netzwerk können zusätzliche Kosten verursachen. Eine tatsächliche Rechnung oder testbezogene Gesamtkosten wurden nicht ermittelt. Instanzgrenzen sind kein Kostenlimit.

Preisgrundlagen und Freikontingente können sich ändern. Siehe [Firestore-Preise](https://cloud.google.com/firestore/pricing) und [Cloud-Run-Preise](https://cloud.google.com/run/pricing). Das bestehende Modell `scripts/estimate-p016-v40-cost.mjs` liefert Szenarien für laufende Nutzung.

## Restrisiken und Rücknahme

- Bei einem Fehler neue Migrationen stoppen und betroffene Test-UID einfrieren. Vorhandene Chunk-Daten lesbar erhalten. Globale alte Rules nur nach erneutem Nachweis fehlender Chunk-Köpfe und laufender Schreibvorgänge erwägen. Kein pauschales Zurückspielen der Datenbank.
- Globale Rules gelten für alle Clients. Historische oder fremde Integrationen, die auf die ausgenommenen Ciphertext-Feldindexe angewiesen sind, wurden nicht vollständig erfasst.
- Die erfolgreiche Pruning-Prüfung verwendete ausschließlich die synthetische Testhistorie. Zeitverhalten und Abrechnung bei langfristigem produktivem Betrieb bleiben zu beobachten.
- Unabhängiger Audit und physische Stromausfalltests bleiben offen. Keine vollständige P0.16-Produktionsabnahme.
- GitHub hat keine Repository-Webhooks oder Deployments gemeldet. Historische Workflow-Einträge sind aktiv gelistet, ihre Dateien fehlen auf `main`. Organisationsweite externe Integrationen sind damit nicht ausgeschlossen.

## Nachweise

Die Skripte unter `scripts/*p016*production*` und `scripts/*p016*approved*` dokumentieren die gezielten Prüfungen und Deployments. Schreibende Skripte verlangen eine ausdrückliche Aufrufflag. Nur nach neuer Freigabe ausführen. Produktionsidentitäten und Rollback-Material liegen DPAPI-geschützt außerhalb des Repositorys.

`npm --prefix functions test` bestand mit 17 Tests. Der isolierte Callable-Emulator bestand. `verify-p016-runtime-preservation.mjs`, `verify-p016-deployment.mjs`, `inspect-p016-production-functions.mjs` und die AAB-Prüfungen bestätigten den bereitgestellten Stand. Ein vollständiger unabhängiger Audit wurde nicht durchgeführt.
