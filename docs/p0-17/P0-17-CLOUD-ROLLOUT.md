# V41 · Cloud-Qualifizierung und Freigabe

## Entscheidung

GO für die Vorbereitung und isolierte Emulatorprüfung. **NO-GO für produktive Änderungen und echte Cloud-Tests ohne gesonderte Freigabe.** Kein Upload, kein Deployment und keine Änderung an Kundentresoren. Der vorhandene Kandidat bleibt unverändert. Die neue serverseitige Testkonto-Schranke wurde nach dem Kandidatenbau ergänzt.

## Lesende Bestandsaufnahme

Am 30.12.2026 über die vorhandene Firebase-Anmeldung geprüft. Projekt `password-manager-parola`, Standarddatenbank Frankfurt `europe-west3`, Native, Standard, Abrechnung aktiviert. PITR und Löschschutz sind deaktiviert. Es wurden keine Kundendokumente gelesen. Die aktive Rules-Release-ID ist `05e77fc7-65cc-44d0-b26e-61e2a0458387`. Die normalisierte Regelfassung entspricht der V40-Basis. Die produktiven Indexdefinitionen enthalten den zusammengesetzten `chunkStaging(state,createdAt)` sowie Ausnahmen für `generations.envelope.ciphertext`, `parts.data` und `vaults.envelope.ciphertext`.

Aktive Functions in Frankfurt sind `adminCreateGiftCodes`, `billingReadiness`, `cleanupOwnChunkStaging`, `deleteOwnAccount`, `getCloudFormatAccess`, `pruneOwnChunkGeneration`, `redeemGiftCode`, `refreshPlayEntitlement`, `setCloudFormatAccess`, `verifyPlayPurchase`. Die Liste bestätigt Bereitstellung und Region, keine Gleichheit des deployed Quellcodes. Vor einer Änderung sind aktuelle Release-Revisionen und wiederherstellbare Konfigurationen separat zu sichern.

## Konkreter Änderungssatz zur Freigabe

1. `firestore.indexes.json` um die Ausnahme `incrementalObjects.ciphertext` ergänzen. Bestehenden Composite-Index und die drei Ausnahmen erhalten. Die Abfragen auf `incrementalCommits.sequence` und Dokument-ID nutzen Standardindizes. Vor Deployment prüfen, dass diese aktiv sind. Kein zusätzlicher Composite-Index im aktuellen Code erforderlich.
2. `firestore.rules` aus diesem Commit gegen die live gelesene Basis prüfen. Neue private Pfade `incrementalQualificationAccounts` und `incrementalGcLocks`, eigentümerlesbare Freigabe, Heads, Commits und Geräte. Nur zugelassene Eigentümer dürfen unveränderliche Schlüssel und Objekte anlegen. Legacy-Lese-/Schreibschutz greift erst bei vorhandenem Incremental-Head. Bestehende P0.16-Pfade bleiben für nicht migrierte Konten erhalten. Regeln gelten datenbankweit und verursachen zusätzliche abhängige Reads.
3. Gezielt Functions in `europe-west3` bereitstellen. Neu benötigt werden `activateIncrementalSync`, `rotateIncrementalDataKey`, `registerIncrementalDevice`, `revokeIncrementalDevice`, `incrementalGarbageCollection`, `getIncrementalLegacyArchive`, `setIncrementalAccess`. Der zusätzlich exportierte Alias `rotateIncrementalWrappingKey` nutzt denselben geschützten Rotationspfad und kann mit bereitgestellt werden. `deleteOwnAccount`, `cleanupOwnChunkStaging` und `pruneOwnChunkGeneration` aus demselben Stand aktualisieren, damit neue Daten geschützt und bei ausdrücklich angeforderter Kontolöschung entfernt werden. Bestehende übrige Functions und Secrets unverändert lassen. Keine pauschale Löschung nicht ausgewählter Functions zulassen.
4. Keine neuen Produkte, Datenbanken, Storage-Buckets, TTL-Regeln oder automatischen Datenmigrationen. Cloud Functions benötigen aktive Abrechnung und die bestehenden IAM-/Secret-Berechtigungen. Aktivierung von PITR, Backups, Löschschutz, App Check oder zusätzlicher Infrastruktur erfordert eigene Prüfung und Freigabe.

## Reihenfolge und Kontoschranke

Vorab Deployment-Diff, IAM, Budgets, erlaubte UIDs und Testfenster freigeben. Indexausnahme, Regeln und gezielt benötigte Functions in dieser Reihenfolge bereitstellen und Deploymentstände verifizieren. Bis dahin keine Freigabedokumente oder Testmigrationen anlegen. Keine globale Aktivierung.

Ein Administrator erstellt nach Freigabe über einen vertrauenswürdigen Admin-Zugang genau ein Dokument `incrementalQualificationAccounts/{TEST_UID}` mit `approved: true` und `purpose: "synthetic-cloud-qualification"`. Die UID muss zuvor als neu angelegtes synthetisches Testkonto bestätigt werden. Clients dürfen diese Liste weder lesen noch schreiben. Der dedizierte Administrator-Claim `parolaCloudMigrationAdmin` wird am aktuellen Auth-Datensatz geprüft. Anschließend darf `setIncrementalAccess` mit Ziel-UID, `enabled` und erwarteter Revision aufgerufen werden. Fehlende oder falsche Freigabe wird abgewiesen. Erst die ausdrückliche lokale Zustimmung und der Vergleich mit der extern gesicherten Basis erlauben die Migration. Eine Freigabe allein migriert keine Daten.

Die Liste wird bei der Freigabe geprüft. Ihr Entfernen beendet eine bereits aktive Freigabe nicht. Zuerst `setIncrementalAccess` auf `frozen` setzen und die bestätigte Revision prüfen, danach die Listenfreigabe entfernen. Admin-Audit und Zeitfenster überwachen.

## Rücknahme

Bei Fehlern Testkonto einfrieren, automatische Synchronisierung pausieren, bestätigten Head und Historie erhalten. V41 den letzten gültigen Stand lokal vollständig entschlüsseln und separat verschlüsselt exportieren lassen, Inhalt prüfen. Rückimport in eine ältere App ausschließlich lokal und mit eigenem Nachweis. Nach Aktivierung bleiben alte Cloud-Schreibpfade gesperrt. Regeln oder Functions nicht auf V40 zurückrollen, solange Incremental-Heads existieren. Für nicht migrierte Konten bleiben die bisherigen Formate erreichbar. Backend-Rollback nur auf eine geprüfte Version, die den Head-Schutz beibehält. Keine Löschung, kein automatisches Zurückschreiben.

## Risiken und Grenzen

Direkte Objekterstellung hat keine serverseitige Rate- oder Mengenbegrenzung. Kontofreigabe, Größenlimit und überwachte Kosten reduzieren die Testfläche, verhindern Missbrauch durch ein kompromittiertes freigegebenes Konto jedoch nicht. Die Servertransaktion kann verschlüsselte Inhalte ohne Schlüssel nicht vollständig prüfen. Die unabhängige Prüfung bleibt offen. Budgetwarnungen sind keine harte Ausgabensperre. Vor breiter Freigabe sind belastbare Quoten, unabhängige Prüfung, reale Lastmessung und Aufbewahrungsentscheidung erforderlich.
