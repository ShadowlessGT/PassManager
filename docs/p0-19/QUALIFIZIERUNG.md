# P0.19 – Cloud- und Release-Qualifizierung

## Entscheidung

**GO** für die Vorbereitung isolierter synthetischer Tests und die Vorlage der Freigaben. **NO-GO** für produktive Firebase-Änderungen, echte Cloud-Tests, Veröffentlichung und Samsung-Installation ohne die jeweils gesonderte Freigabe. **NO-GO** für die persönliche Migration. Keine dieser Aktionen wurde im Rahmen dieser Prüfung ausgeführt. Die lokale Qualifizierung ersetzt keine Prüfung auf dem produktiven Backend oder mit Play-signierten Installationen.

Ein konkreter Vorbehalt für V42 besteht zusätzlich bei eingefrorenen Konten. `cloudIncrementalStatus` in `src/cloud.ts` kann bei vorhandenem Head „active“ melden, bevor der eingefrorene Zugriffsstatus berücksichtigt wird. Der Server muss den Schreibzugriff weiterhin ablehnen. Vor Freigabe des Rollout-Tests den Statuspfad korrigieren und erneut qualifizieren oder einen überprüften, serverseitig kontrollierten Testablauf mit expliziter Statusprüfung vereinbaren. Die Anzeige allein darf keine erfolgreiche Rücknahme bestätigen. Eine Codekorrektur würde einen neuen signierten Kandidaten erfordern. V42 wurde hier unverändert gelassen.

## Kandidat

Basis `97d2aba`, `0.7.24 (42)`, Paket `com.shadowlessstudios.passwordmanager`. Vorhandenes `tools/play-release/out/Parola-v0.7.24-vc42-SIGNED.aab` geprüft. SHA-256 `5815D8D1EE96C2A91AF0CA72A7A853DD20E1F69D71259EDAC4C5551D866AD73B`. `jarsigner -verify` erfolgreich, selbstsigniertes Upload-Zertifikat, ohne Zeitstempel. Zertifikat SHA-256 `A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43`. Dies ist die Upload-Identität. Die Play-App-Signatur muss vor einem tatsächlichen Update separat anhand der Play-Konfiguration beziehungsweise eines Play-signierten Artefakts geprüft werden.

`python scripts/verify-p018-candidate.py tools/play-release/out/Parola-v0.7.24-vc42-SIGNED.aab --require-signature` bestand mit 35 Web-Assets. Quellfingerabdruck `10c7b956e6bb9a62400eb2a913fdc25a624136cddd47a8c9aaa17da89779cd6b`. Die Prüfung vergleicht Kandidat und erwartete lokale Build-Eingaben; sie ist kein unabhängiger Herkunftsnachweis. Kein Neubuild.

## Abnahmematrix

Die Nachweise stammen aus den bestehenden Berichten, soweit nicht oben ausdrücklich neu geprüft. „Lokal“ umfasst je nach Zeile automatisierte Tests oder isolierte Emulatoren. Es wurden keine Kundentresore untersucht.

| Anforderung | Nachweis / Status | Offen |
| --- | --- | --- |
| P0.16 Fail-closed, atomare native Speicherung, unabhängige Generationen, Platzmangel und Abbruch | Implementiert, lokale Fehler- und Android-Emulatortests laut [P0.16-Matrix](../P0-16-FAILURE-TEST-MATRIX.md) | Physischer Stromausfall nicht geprüft |
| P0.16 Migration, Passwortwechsel, Wiederherstellung, destruktive Pfade | Lokale synthetische Tests und [Sicherheitsstatus](../P0-16-SECURITY-STATUS-2026-12-29.md) | Reale Kundengeräte und unabhängige Prüfung offen |
| P0.16 verschlüsselte Cloud-Warteschlange, UID, Konflikte, Historie und Wiederholung | Emulator-/Integrationstests laut [Cloud-Testplan](../p0-17/P0-17-CLOUD-TESTPLAN.md) und Abschlussmatrix | Echte Cloud und Kostenverhalten offen |
| P0.16 Versionskompatibilität, Import, Biometrie und Ultra | Bestehende lokale Regression, V37/39/40-Migrationssimulation | Play-signiertes Update und reale Geräte gesondert prüfen |
| P0.17 inkrementelle Änderungen, Anhänge, Historie und Mehrgeräte-Merge | Lokal qualifiziert, [Abschlussmatrix](../p0-17/P0-17-CLOSURE-MATRIX.md) | Echte Cloud und parallele Installationen offen |
| P0.17 Rotation, Offline-Wiederaufnahme, Migration, Rollback und vollständiger Vergleich | Lokale synthetische Tests laut Abschlussmatrix | Echte Cloud mit getrennten Installationen offen |
| P0.17 Payload und Kosten | [Benchmark](../p0-17/P0-17-PERFORMANCE-BENCHMARKS.md) und [Kostenmodell](../p0-17/P0-17-QUALIFICATION-COSTS.md) | 99,97 % bezieht sich auf den lokalen Nutzdatenfall, keine Netzwerk- oder Kostengarantie |
| P0.17 langfristige Aufbewahrung | [GC-Strategie](../p0-17/P0-17-GC-RETENTION.md) schützt bestätigte Historien und bereinigt konservativ verwaiste Objekte | Keine harte Obergrenze bestätigter Historien, Kosten können wachsen |
| P0.18.01 Darstellung | Lokale synthetische [Vorher-/Nachher-Bilder](../p0-18/RELEASE-READINESS.md) | Keine Samsung-Aufnahme oder Prüfung nativer Systemleisten |
| P0.18.02–04 Einstellungen, Suche, Infos | Implementiert und Browser-/Navigationstests laut Release-Bericht | Einzelne bestehende Detailtexte weiterhin deutsch |
| P0.18.05–06 Cloud-Status, Fortschritt, Version | Lokale Tests, Versionswerte aus Build; V42-Artefakt jetzt geprüft | Eingefrorener Status siehe Entscheidung; kein gemessener Netzwerkdurchsatz |
| P0.18.07–08 Cloud-Qualifizierung und persönliche Migration | Testplan und lokale Dateiprüfung vorbereitet | Echte Cloud und externe persönliche Sicherung nicht nachgewiesen |
| P0.18.09–10 Regression und Kandidat | [Release-Bericht](../p0-18/RELEASE-READINESS.md) nennt 225 Vitest-, 17 Functions-, 20 Extension- und 21 Rules-Tests sowie E2E-/Emulatorprüfungen; AAB jetzt erneut verifiziert | Keine neue allgemeine Testrunde; Play-Signatur und Installation offen |

## Grenzen der Aufbewahrung und Prüfung

Bestätigte Revisionen und ihre benötigten Objekte bleiben erhalten. Die Garbage Collection ist kein unbegrenztes historisches Pruning. Verwaiste Objekte werden konservativ nach Ablauf der Schutzfrist bereinigt. Die serverseitige Löschprüfung kann verschlüsselte Referenzgraphen und Offline-Pläne anderer Geräte nicht vollständig prüfen. Mehrgerätefälle und lange Offline-Zeiten sind deshalb Teil der Freigabeprüfung. Eine harte Grenze für bestätigte Historien benötigt ein separat qualifiziertes Checkpoint-/Referenzverfahren. Keine TTL oder pauschale Löschung aktivieren.

Die serverseitige Transaktion prüft Metadaten und Referenzen, kann verschlüsselten Inhalt ohne Schlüssel nicht vollständig verifizieren. Direkte Objektanlage besitzt keine harte serverseitige Mengen- oder Ratenbegrenzung. Budgetwarnungen sind keine Ausgabensperre. Zusätzliche Reads durch Regeln, Uploads, Historie, Wiederherstellungen und Functions verursachen variable Kosten. Vor einem echten Test aktuelle Tarife, Kontingente, Budget und Abbruchgrenzen prüfen.

## Unabhängige Prüfung und physische Tests

Der [Audit-Unterlagensatz](../p0-17/P0-17-SECURITY-AUDIT-PACKAGE.md) und der [Testplan](../p0-17/P0-17-PHYSICAL-AND-AUDIT.md) dienen als Grundlage. Interne Codeprüfung und simulierte Prozessabbrüche sind nachgewiesen, ein unabhängiges externes Audit und reale Stromunterbrechungen bleiben offen. Extern zu prüfen sind Schlüsselverwaltung, Verschlüsselung, Rechte, Referenzschutz und Wiederherstellung. Auf separater freigegebener Hardware Stromunterbrechungen an Verschlüsselung, Schreiben, Sync/Flush, Aktivierung, Migration und Wiederanlauf prüfen. Nach jedem Fall letzten gültigen Stand vollständig vergleichen. Keine Kundengeräte verwenden.
