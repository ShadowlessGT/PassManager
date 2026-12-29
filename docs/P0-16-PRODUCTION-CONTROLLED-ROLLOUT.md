# P0.16 – Kontrollierte Cloud-Einführung im Produktionsprojekt

## Entscheidung

**Freigabe für Produktionsänderungen ausstehend. Version 40 bleibt bis zum erfolgreichen echten Test NO-GO für die interne Veröffentlichung.** Die vorhandene Infrastruktur erlaubt die Vorbereitung eines kontobezogenen Tests. Es wurden keine produktiven Ressourcen verändert und keine Konten oder Tresore angelegt. Das kostenlose Staging blieb unverändert.

## Lesender Produktionsbefund

- Projekt `password-manager-parola`, Nummer `693424731365`. Abrechnung ist aktiv und ein Abrechnungskonto verknüpft. Firestore Native liegt in `europe-west3`.
- Cloud Functions, Cloud Build, Artifact Registry und Cloud Run sind bereits aktiviert. Sechs Functions der zweiten Generation sind ACTIVE mit Node.js 22. Die für P0.16 benötigten vier neuen Callables fehlen noch.
- IAM-Prüfungen des angemeldeten Betreibers bestätigten die abgefragten Rechte für Functions, Build, Artifact Registry, Run-IAM, Rules, Indexe und Auth-Benutzer. `actAs` für die vorhandene und die standardmäßige Runtime-Identität ist bestätigt. Die vorhandene Runtime verwendet die bereits bestehende Rolle `Editor`. Eine erfolgreiche Bereitstellung und Runtime-Berechtigung sind damit noch nicht praktisch bewiesen.
- Aggregationsabfragen ergaben 0 `chunkHeads`, 0 aktivierte und 0 eingefrorene Formatfreigaben. Die Abfragen liefern nur Anzahlen. Vor einer Bereitstellung erneut prüfen und bei unerwartetem Bestand stoppen.
- Produktionsregeln unterscheiden sich von `firestore.rules`. Live existiert kein `chunkStaging`-Composite-Index. Die drei vorgesehenen Feld-Ausnahmen sind bisher geerbt und nicht deaktiviert.
- Die vorhandene `deleteOwnAccount`-Implementierung verwendet keine rekursive Vault-Löschung und behandelt `cloudFormatAccess` noch nicht. Der Kandidat ergänzt diese Bereinigung für den jeweils frisch authentifizierten Benutzer. Die übrigen fünf laufenden Functions bleiben bei einer gezielten Bereitstellung unverändert.

## Nachweise und Grenzen

`node scripts/inspect-p016-production-readonly.mjs` prüft Projekt, Billing, Dienste, Functions, IAM, Regeln und aggregierte Anzahlen lesend. `node scripts/inspect-p016-production-functions.mjs` vergleicht bereitgestellten Function-Quelltext im Speicher mit dem lokalen Stand. Es werden keine Tokens, Konfigurationswerte oder Quellarchive ausgegeben. Die vorhandenen Function-Exporte stimmen textlich mit den lokalen Exporten überein. Hilfsmodule unterscheiden sich, insbesondere die Kontolöschung.

`node scripts/run-p016-production-compat.mjs` prüft synthetische Legacy-Lese-, Schreib- und Löschvorgänge gegen die tatsächlich gelesenen Produktionsregeln und gegen den Kandidaten. Beide bestanden. Die Kandidatenregeln bestehen zusätzlich Versionskonflikt- und Selbstfreigabeprüfungen.

`node scripts/run-p016-production-compat.mjs --rules` prüfte die neuen Regeln einschließlich UID-Isolation, Migration, Historie, Pruning, Staging-Bereinigung und Konflikten im isolierten Emulator. `--callables` prüfte Autorisierung, Freigabe, Freeze und Restore mit Emulator-Tokens. `npm --prefix functions test` bestand mit 16 Tests. Der Functions-Emulator verwendete Node 24, Produktion verwendet Node 22. Reale Produktions-Callable-Tests stehen aus. Unbekannte externe Leser von Ciphertext-Feldindexen und sämtliche historischen App-Versionen konnten nicht vollständig praktisch verifiziert werden.

Das vorhandene signierte V40-AAB bestand SHA-256-, JAR-, ZIP-, Upload-Zertifikat- und Webasset-Prüfung. SHA-256 `af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568`. Die native Git-Provenienz ist nicht im AAB signiert enthalten. Google Play wurde nicht verändert.

## Lokale Testidentitäten und Sicherung

`node scripts/prepare-p016-production-test-accounts.mjs` hat zwei zufällige synthetische Identitäten lokal vorbereitet. `identity-plan.json` unter `%LOCALAPPDATA%/ParolaProductionQualification/` enthält die vorgesehenen UIDs und E-Mail-Identitäten zur Freigabe. Passwörter liegen ausschließlich DPAPI-geschützt in `accounts.dpapi`. Es gibt noch keine entsprechenden Firebase-Konten. Der Operator soll nur vorübergehend den Claim `parolaCloudMigrationAdmin=true` erhalten. Das Zielkonto erhält keinen administrativen Claim.

`node scripts/snapshot-p016-production-rollback.mjs` hat Rules, relevante Indexkonfiguration, vorherige `deleteOwnAccount`-Konfiguration und deren Quellarchiv lesend gesichert. Die lokale Sicherung liegt DPAPI-verschlüsselt im Unterordner `rollback`. Der DPAPI-Roundtrip wurde geprüft. SHA-256 des gesicherten Function-Quellarchivs `ae34467adb8a6d4d206a55616ec724cb8f373223ac98993a81f2b2dacd4f8f99`. Eine tatsächliche Produktionsrücknahme wurde nicht durchgeführt.

## Zur ausdrücklichen Freigabe

1. Aktuelle Regeln, Functions, Indexe und Aggregatanzahlen mit dem gesicherten Stand vergleichen. Bei Drift, bereits vorhandenen Chunk-Köpfen oder unerwarteten Freigaben stoppen.
2. Gezielt in `europe-west3` die vier neuen Functions `getCloudFormatAccess`, `setCloudFormatAccess`, `cleanupOwnChunkStaging`, `pruneOwnChunkGeneration` bereitstellen und die bestehende `deleteOwnAccount` aktualisieren. Keine pauschale Functions-Bereitstellung. Die Aktualisierung der Kontolöschung muss vor der ersten Migration erfolgen. Bestehende Secret- und Runtime-Konfigurationen beim Deployment erhalten.
3. Den `chunkStaging`-Index für Collection, `state ASC, createdAt ASC` anlegen und auf READY warten. Die vorgesehenen Feld-Ausnahmen `parts.data`, `vaults.envelope.ciphertext`, `generations.envelope.ciphertext` einzeln prüfen und setzen. Andere produktive Indexe erhalten. Bestehende Abfragen auf diesen Feldern könnten betroffen sein. Die Parola-Clients fragen sie nicht ab.
4. `firestore.rules` veröffentlichen. Diese Regeln gelten global für die Datenbank. Unmigrierte Root-Dokumente bleiben les- und schreibbar, sofern die bisherigen Validierungen erfüllt sind. Nur eine serverseitig freigegebene UID kann Chunk-Daten schreiben. Ein Client mit aktivem Chunk-Kopf kann den alten Root nicht überschreiben oder als aktuellen Stand lesen. Lokale Zustimmung bleibt zusätzlich erforderlich.
5. Ausschließlich die zwei im lokalen Identitätsplan genannten synthetischen Auth-Konten erstellen. Nur dem Operator vorübergehend den Migrations-Claim geben. Ziel-UID nach Prüfung über `setCloudFormatAccess` mit aktueller Revision freigeben. Keine Massenmigration und keine Änderung anderer Konten.
6. Ausschließlich synthetische Daten des Zielkontos verwenden. Echte Callable-Tokens, Ablehnung normaler Benutzer und ungültiger Tokens, UID-Isolation, Legacy-Schutz, große verschlüsselte Bilder, automatische Sicherung, Historie und Freeze prüfen. Für einen echten abgelaufenen Token dessen Ablauf abwarten, ohne ihn zu protokollieren. Keine produktiven Kundentresore öffnen. Die Operator-Berechtigung danach entziehen. Testkonten bei Bedarf deaktivieren und Testdaten erhalten.
7. Nach bestandenem Test interne Play-Bereitstellung von Version 40 separat zur Freigabe vorlegen. Keine öffentliche Veröffentlichung und keine Installation am Samsung ohne Freigabe.

Die Bereitstellung verursacht mögliche zusätzliche laufende Kosten im bestehenden abgerechneten Projekt. Neue Functions sind auf jeweils zwei Instanzen begrenzt. Die Begrenzung ist kein Kostenlimit. Es wird kein weiteres kostenpflichtiges Projekt eingerichtet.

Die geplanten gezielten Deployment-Befehle wurden noch nicht ausgeführt. Sie gelten ausschließlich nach der Freigabe und erneuter Bestandsprüfung.

```text
firebase deploy --project password-manager-parola --only functions:deleteOwnAccount
firebase deploy --project password-manager-parola --only functions:getCloudFormatAccess,functions:setCloudFormatAccess,functions:cleanupOwnChunkStaging,functions:pruneOwnChunkGeneration
firebase deploy --project password-manager-parola --only firestore:rules
```

Die Indexänderungen erfolgen gezielt nach Schritt 3. Ein pauschales Index-Deployment kann sonst vorhandene, im lokalen Manifest fehlende Indexe zur Löschung vorschlagen. Die drei Feldänderungen und der neue Composite-Index werden einzeln geprüft. Für die Indexe gelten keine Löschfreigaben.

## Rollback

Zuerst nur die Test-UID mit neuer Revision auf `frozen` setzen und alle Sicherungen erhalten. Ohne aktiven Chunk-Kopf bleibt das Konto im Altformat. Mit aktivem Kopf bleibt der Chunk-Stand lesbar und schreibgeschützt. Keine automatische Rückkonvertierung oder Löschung.

Produktionsregeln erst auf das gesicherte Original zurücksetzen, wenn erneut nachgewiesen ist, dass keine aktiven Chunk-Köpfe existieren und keine Schreibvorgänge mehr laufen. Andernfalls kompatible Leseregeln beibehalten und Migrationen sperren. Die vorherige `deleteOwnAccount`-Version nur zurücksetzen, wenn dadurch keine Chunk-Daten verwaisen können. Indexe und neue Functions nicht automatisch löschen. Jede produktive Rücknahme benötigt eine gesonderte Freigabe.

## Git und Veröffentlichung

Ausgangspunkt `2c5850e`. Die GitHub-Prüfung zeigte keine Repository-Webhooks oder Deployments. Historische Workflow-Dateien fehlen auf `main`. Externe organisationsweite Integrationen sind damit nicht vollständig ausgeschlossen. Es wurden keine produktiven Deployments, Play-Veröffentlichungen oder Geräteinstallationen durchgeführt.
