# P0.20 – Produktions-Cloud-Qualifizierung

## Entscheidung

**GO** für die lokale Qualifizierung des korrigierten Kandidaten und die Vorbereitung des begrenzten Tests. **NO-GO** für ein tatsächliches Deployment bis zur Bestätigung des konkreten Änderungssatzes, der vorgeschlagenen UIDs und des Kostenrahmens. Budgetwarnungen und Quoten konnten mit dem vorhandenen Zugang nicht vollständig verifiziert werden. **NO-GO** für interne oder öffentliche Veröffentlichung und persönliche Migration. Keine produktive Firebase-Änderung, kein Play-/OTA-Upload, keine Änderung am persönlichen Samsung. Es wurden keine produktiven Testkonten angelegt.

Basis `1175ca0`. Korrektur `dcc34c3`, ergänzender Backend-Schutz `541e5d6`. Der folgende Plan beschreibt ausschließlich beabsichtigte Änderungen. Die tatsächlich bereitgestellten Revisionen sind unverändert wie im Preflight. Ein echter Cloud-Test steht aus.

## Lesender Preflight

Am 30.12.2026 gegen `password-manager-parola` geprüft. Firestore Native in `europe-west3`, Abrechnung aktiv. Keine Kundentresore gelesen. Aggregationen der Freigabepfade ergaben jeweils 0 für aktive und eingefrorene Cloud-Format- und Incremental-Freigaben sowie 0 Qualifizierungsfreigaben. Dies ist eine Momentaufnahme.

| Bestandteil | Aktiver Stand |
| --- | --- |
| Firestore Rules | `projects/password-manager-parola/rulesets/05e77fc7-65cc-44d0-b26e-61e2a0458387` |
| Rules SHA-256 | live `46c74092f00fc9be24f819e9ca3197448ccbce7c459d09c9220f18a949b8a84e`, lokal `9af2596cdf087a78d151a40e443292eed4ef921b32ea0a9f7842c94ec3f07a4c` |
| Composite | `chunkStaging/state ASC, createdAt ASC`, READY, ID `CICAgOjXh4EK` |
| Feldindizes | Ausnahmen für `parts.data`, `vaults.envelope.ciphertext`, `generations.envelope.ciphertext` geprüft. `incrementalObjects.ciphertext` erbt derzeit Standardindizes. |
| Zu aktualisieren | `deleteOwnAccount` → `deleteownaccount-00002-giw`, `cleanupOwnChunkStaging` → `cleanupownchunkstaging-00001-huc`, `pruneOwnChunkGeneration` → `pruneownchunkgeneration-00001-nil` |
| Unverändert | `adminCreateGiftCodes` → `admincreategiftcodes-00001-veq`, `redeemGiftCode` → `redeemgiftcode-00001-nef`, `verifyPlayPurchase` → `verifyplaypurchase-00001-lug`, `billingReadiness` → `billingreadiness-00001-wex`, `refreshPlayEntitlement` → `refreshplayentitlement-00001-ciy`, `setCloudFormatAccess` → `setcloudformataccess-00003-kuv`, `getCloudFormatAccess` → `getcloudformataccess-00003-yog` |

Die drei zu aktualisierenden Functions nutzten dieselbe Quellarchiv-SHA-256 `5e8e4289edea70fb0b82a2a617d3424c87cee4137c5419c3eb25e9afc5a0d425`. Wiederherstellbare Konfiguration einschließlich Rules, Indexstand, Functions und Quellarchiv liegt DPAPI-geschützt unter `%LOCALAPPDATA%\ParolaProductionQualification\rollback`, letzter Stand `2026-12-30T19-30-15-536Z-p020-7232757d.dpapi`. DPAPI-Rundlauf geprüft. Die Datei enthält vertrauliche Konfiguration und gehört nicht ins Repository. Vor Deployment aktuelle Revisionen und Quellstand erneut vergleichen.

Die APIs für Functions, Build, Artifact Registry und Run sind aktiv. Die früher im selben Preflight geprüften IAM-Testberechtigungen für Rules, Index und Functions waren vorhanden, die vorhandene Laufzeitidentität hatte die Projektrolle Editor. Diese breite Rolle ist ein Restrisiko. Secret-Metadaten zeigen `PASSMANAGER_REDEMPTION_HMAC_KEY`, der Secret-Wert wurde nicht abgerufen. Budget-API lieferte HTTP 403. Quotenabfragen für Firestore, Functions und Run konnten nicht zuverlässig ausgewertet werden. Budgetwarnungen und konkrete regionale Quoten durch einen berechtigten Administrator prüfen lassen. Keine Tarif- oder Infrastrukturänderung vorgenommen.

## Zur Bestätigung vorgesehener Änderungssatz

1. `firestore.indexes.json` ergänzen um Ausnahme `incrementalObjects.ciphertext` ohne Feldindizes. Bestehenden Composite und drei Ausnahmen erhalten. Standardindex `incrementalCommits.sequence` beibehalten.
2. `firestore.rules` aus `541e5d6` bereitstellen. Eigentümerbindung, serverseitige Freigabe, unveränderliche Objekte und geschützte GC-Pfade ergänzen. Legacy-Schreiben bei Incremental-Head oder eingefrorenem Konto verhindern. Nicht migrierte Konten behalten ihre bisherigen Pfade. Regeln wirken für die gesamte Datenbank, zusätzliche abhängige Reads sind möglich.
3. Nur diese acht neuen Functions in Frankfurt bereitstellen und deren neue Revisionen anschließend erfassen: `activateIncrementalSync`, `rotateIncrementalDataKey`, `registerIncrementalDevice`, `revokeIncrementalDevice`, `incrementalGarbageCollection`, `getIncrementalLegacyArchive`, `setIncrementalAccess`, `rotateIncrementalWrappingKey`.
4. Ausschließlich `deleteOwnAccount`, `cleanupOwnChunkStaging`, `pruneOwnChunkGeneration` aktualisieren. Die beiden Cleanup-Callables verweigern auch eingefrorenen Konten die Bereinigung. Andere Functions, Secrets und Konfigurationen erhalten. Kein pauschales Functions-Deployment und keine Löschung von Functions.
5. Keine neue Datenbank, Buckets, TTL, PITR, Tarifänderung oder globale Freigabe. Keine Cloud-Migration durch App-Installation oder Deployment.

Nach Bestätigung zuerst Drift und Rücknahme prüfen, dann Index, Rules und gezielte Functions bereitstellen. Indexbereitschaft, aktive Revisionen und Rules-Release unabhängig nachlesen. Bei Abweichung stoppen. Erst danach Testkonten anlegen und einzeln freigeben. Regeln und Functions bleiben bei einem späteren Freeze mit Head-Schutz bestehen.

### Vorgeschlagene synthetische Identitäten

Die folgenden zufällig erzeugten UIDs sind **Vorschläge**, noch nicht angelegt oder auf Existenz geprüft. Vor dem Anlegen auf Kollision prüfen und bei Kollision stoppen. Keine vorhandene Identität übernehmen.

| Rolle | UID |
| --- | --- |
| Incremental, zwei getrennte Installationen | `p020-14c123c70107cdbe6aa4a9f7` |
| Nicht freigegebene Legacy-Kontrolle | `p020-e4449a84bd6d11ef5030d9db` |
| V37-Migration | `p020-aadb667e0551eabf4051c065` |
| V39-Migration | `p020-a52fe1ee95aa103152cc6136` |
| V40-Migration | `p020-3e4918cea786e6068f966f16` |
| Temporativer synthetischer Administrator | `p020-072133b85e481fa58074f2c5` |

Nur Incremental- und Migrationskonten erhalten je ein Dokument `incrementalQualificationAccounts/{UID}` mit `approved: true` und `purpose: synthetic-cloud-qualification`. Der getrennte Administrator erhält zeitlich begrenzt `parolaCloudMigrationAdmin` und setzt `setIncrementalAccess` mit expliziter UID und erwarteter Revision. Kontrollkonto und Administrator erhalten keinen Vault-Grant. Keine Wildcards, keine persönlichen Konten. Authentifizierung und lokale Testgeheimnisse getrennt und geschützt bereitstellen.

## Kosten und Grenzen zur Bestätigung

Vorschlag maximal 48 Stunden, sechs neue Identitäten, 1.000 Einträge und 30 MiB Anhänge je großem Referenzbestand. Obergrenzen für die gesamte Testphase 2 Mio. Reads, 200.000 Writes, 50.000 Deletes, 2 GiB gespeicherte Testdaten, 2 GiB Egress, 2.000 Callable-Aufrufe mit höchstens zwei Wiederholungen je Testschritt. Bei Erreichen einer Grenze stoppen. Diese Grenzen sind organisatorisch zu überwachen, die Software setzt keine harte projektweite Kostensperre. Produktionsverkehr kann Messwerte überlagern.

Konservatives Rechenbeispiel ohne Freikontingente in USD, keine Rechnung oder garantierte Höchstsumme. Angenommen 0,05 / 0,15 / 0,02 USD je 100.000 Reads / Writes / Deletes ergeben 1,00 / 0,30 / 0,01 USD. 2 GiB für 2 Tage bei 0,15 USD/GiB-Monat ergeben rund 0,02 USD. 2 GiB Egress bei angenommenen 0,20 USD/GiB ergeben 0,40 USD. Bei 2.000 Aufrufen zu je 2 Sekunden, 1 vCPU und 0,25 GiB, angenommen 0,00005 USD/vCPU-s, 0,000005 USD/GiB-s und 2 USD/Mio. Aufrufe, rund 0,21 USD. Zusammen rund **1,94 USD** für diese Modellpositionen. Build, Artifact Registry, Logging, zusätzliche Rules-Reads, Steuern, Währung und länger gespeicherte Daten kommen gegebenenfalls hinzu. Bestehende Freikontingente werden geteilt.

Vorgeschlagener zusätzlicher Testkostenrahmen 10 USD, manueller Stopp bei geschätzten 5 USD oder unerwartetem Verbrauch. Abrechnungsdaten können verzögert sein. Budgetwarnungen sind keine harte Sperre. Ohne verifizierte Quoten, Budgetüberwachung und bestätigten Kostenrahmen kein Deployment. Keine kostenpflichtigen Dienste zusätzlich aktivieren. Quellen [Firestore-Preise](https://cloud.google.com/firestore/pricing), [Cloud Run-Preise](https://cloud.google.com/run/pricing), [Firebase-Tarife](https://firebase.google.com/pricing). Die obigen Sätze sind vorsichtige Modellannahmen und keine verbindlichen Projektpreise.

## Lokale Nachweise

- `npx tsc --noEmit`, 227 Vitest-, 17 Functions- und 20 Extension-Tests bestanden.
- 21 Firestore-Regelassertions bestanden. Zusätzlicher Emulator-Test prüft gültigen Legacy-Schreibzugriff vor Freeze und verweigerten Root-, Generation- und Chunk-Schreibzugriff danach.
- Auth-/Functions-Emulator prüft UID-Isolation, Freigaben, Migration, Merge, Rotation, Historie, GC und verweigerte Legacy-Bereinigung bei Freeze.
- Edge und Android-WebView im isolierten `.p017lab`-Labor bestanden. Die Tests prüfen Server-Freeze bei vorhandenem Head, Anzeige, abgelehnte Verbindung, Wiederaufnahme und synthetische Wiederherstellung. Keine Installation auf dem Samsung.
- Status hat Vorrang vor vorhandenem Head. Bei erkanntem Freeze werden Sitzung und automatische Synchronisierung im Panel beendet. Die Serverregeln und Functions bleiben die maßgebliche Sperre. Bei erneuter Statusabfrage wird Freeze angezeigt. Eine bereits laufende Anfrage kann vor Erkennung noch eintreffen und muss serverseitig abgewiesen werden.
- Externe Backup-Dateiprüfung vergleicht nun Einträge einschließlich Bilder und Historie, Kategorien und sämtliche portablen Einstellungen. Sie bestätigt die Lesbarkeit der gewählten Datei, ihre dauerhafte externe Aufbewahrung bleibt manuell zu prüfen.
- Lokale Tests ersetzen keine echten Cloud-, Auth-, IAM-, Kosten- oder Play-Tests.

## Echte Testmatrix nach gesonderter Bestätigung

| Bereich | Nachweis und Abbruchbedingung |
| --- | --- |
| Vollständige Sicherung | Große synthetische Referenz extern verschlüsseln, blockweise hochladen, Übertragung unterbrechen und fortsetzen. Dokumentgrößen und bestätigten Head prüfen. Keine Aktivierung unvollständiger Daten. |
| Inkremente | Passwort, Notiz, Kategorie ändern, Eintrag anlegen/löschen, Bild und großen Anhang hinzufügen. Automatisch und manuell synchronisieren. Unveränderte Anhänge dürfen nicht erneut übertragen werden. |
| Merge | Zwei Installationen desselben Testkontos. Unterschiedliche Einträge und Felder, gleiches Passwort, Löschen gegen Bearbeiten, Kategorie, falsche Uhr und verspätete Änderungen prüfen. Konfliktversionen erhalten. |
| Offline | Netz trennen, ändern, Prozess beenden, neu starten, Konto wechseln, Token erneuern und Netz verbinden. Keine fremde UID, keine doppelte bestätigte Revision, keine verlorene Änderung. |
| Rotation | Master-Passwort, Daten- und Wrapping-Key wechseln, unterbrochenen Wechsel und altes zweites Gerät prüfen. Historische Stände und Anhänge erneut entschlüsseln. Keine Schlüssel protokollieren. |
| Wiederherstellung | Aktuellen und historischen Stand sowie V40-Sicherung in separater Installation öffnen. Einträge, Kategorien, Personenreferenzen, Historie, Bilder, Anhänge und portable Einstellungen kanonisch lokal vergleichen. |
| Legacy | V37/39/40 mit getrennten synthetischen Daten migrieren. Unterbrechung und Wiederaufnahme testen. Nicht migrierte Kontrolle unverändert, alte Clients desselben migrierten Kontos dürfen nicht schreiben. |
| Isolation | Ohne Anmeldung, fremde UID, falscher Claim, fehlende Freigabe, manipulierte Revision/Referenz, fehlende Segmente, Replay und unzulässiges Löschen prüfen. Keine echten Konten verwenden. |
| GC | Junge Waisen, referenzierte Anhänge, Historie, Konflikte und parallele Uploads schützen. Die 30-Tage-Frist nicht umgehen. Alte Waisen sind nur im Emulator mit Testuhr zeitnah prüfbar. Ein realer Alterungstest erfordert ein separates längeres Fenster. |
| Freeze / Rollback | Konto einfrieren, Zustand und abgewiesene Schreibversuche unabhängig prüfen. Lokale Nutzung bleibt möglich, Head und Historie bleiben erhalten. Verschlüsselten Export separat wiederherstellen. Keine alten Rules bei vorhandenen Heads aktivieren. |

Für 1.000 Einträge und 30 MiB Anhänge Nutzdaten, messbaren Netzwerkverkehr, Reads/Writes, Functions, Speicher, Dauer, Wiederholungen und Kosten getrennt erfassen. Die bisherigen 99,97 % sind ein lokaler Payload-Vergleich. Echte Netzwerk- und Kosteneinsparungen sind noch ungemessen.

Sofort stoppen bei Inhaltsabweichung, UID-Fehler, unerlaubtem Zugriff, beschädigtem Head, unklarer Rotation, nicht wiederherstellbarer Sicherung, Legacy-Beeinträchtigung oder Kostenüberschreitung. Synchronisierung pausieren, betroffene Testkonten einfrieren, Sperre serverseitig verifizieren, gültige Exporte erhalten. Erst danach Freigaben entfernen und Admin-Claim sowie Tokens widerrufen. Nur eindeutig zugeordnete synthetische Testdaten nach gesonderter Kontrolle bereinigen. Keine globale Datenbank-Rücksetzung. Historische Sicherungen bleiben konservativ erhalten. Eine harte Historiengrenze ist derzeit nicht sicher implementierbar, siehe [GC-Strategie](../p0-17/P0-17-GC-RETENTION.md).

## Release-Kandidat

Final `tools/play-release/out/Parola-v0.7.24-vc42-P020-R2-SIGNED.aab`, SHA-256 `7DBC3CD4CD7C8D5B2F6D8279747907EC36029A9DF499DEA112DB3D96A7AE1397`. Paket `com.shadowlessstudios.passwordmanager`, VersionName `0.7.24`, VersionCode 42. Upload-Zertifikat SHA-256 `A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43` verifiziert. 35 Web-Assets und Quellfingerabdruck `30146c0220058c1f1d7888da2c77a16c1b2c6ef86986fc7c92ab86e135e1c7e7` geprüft. Fingerabdruck betrifft versionierbare Client-Build-Eingaben. Backend ist separat durch Commit und Deployment-Diff gebunden.

Reproduktion mit `node scripts/build-p018-v42.mjs`, anschließend `android/gradlew.bat :app:bundleRelease :app:testDebugUnitTest -Pp018Candidate` und `scripts/sign-p020-v42-local.ps1` in geeigneter Windows-/JDK-Umgebung. Signierskript überschreibt keine vorhandene Ausgabedatei. Der vorherige Kandidat bleibt unverändert. VersionCode 42 wurde nicht hochgeladen. Ob 42 in Google Play bereits belegt ist, wurde hier nicht unabhängig verifiziert. Vor einer späteren Veröffentlichung prüfen und nötigenfalls einen höheren Code verwenden.

## Persönliche Migration und offene Abnahmen

Der gemeldete persönliche Bestand von 323 Einträgen wurde nicht geprüft. Vor einer späteren Migration vollständigen verschlüsselten Export außerhalb der App sichern, unabhängig entschlüsseln und sämtliche Inhalte einschließlich Anhängen, Historie und Einstellungen lokal vergleichen. Persönliche Migration benötigt eine eigene Freigabe und einen separat qualifizierten Berechtigungsweg. Das persönliche Konto darf nicht als synthetisch markiert werden.

Unabhängiger externer Sicherheitsaudit und physische Stromausfalltests bleiben offen. Simulierte Prozessabbrüche ersetzen keine physischen Tests. Die lokale Prüfung ist kein unabhängiges Audit. Interne Play-Veröffentlichung und Samsung-Installation benötigen getrennte Freigaben.
