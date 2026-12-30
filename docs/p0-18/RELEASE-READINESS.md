# P0.18 · Lokaler Release-Kandidat

## Stand und Freigabe

Basis `99ba0b6` auf `main` im Originalprojekt. Der angegebene Stand
`149327c` ist ein Vorfahr. V41 wurde bereits für Google Play verwendet.
Deshalb verwendet der neue lokale Kandidat **0.7.24 (42)**. V39 bis V41,
Cloud-Regeln, Kundenkonten und produktive Daten wurden durch diesen Auftrag
nicht geändert.

**GO** für die Vorbereitung eines kontrollierten internen Tests nach Prüfung
der serverseitigen Voraussetzungen. **NO-GO** für öffentliche Veröffentlichung,
produktive Firebase-Änderungen, OTA und Installation auf dem Samsung ohne
gesonderte Freigabe. Die lokale Signatur belegt die Upload-Identität, die
Google-Play-App-Signatur muss für ein tatsächliches Update separat bestätigt
werden. Eine vollständige Produktionsabnahme liegt nicht vor.

## Oberfläche

Die Einstellungsübersicht enthält Sicherheit, Cloud, Sicherung, Darstellung,
Import/Export, Konto/Ultra und Über Parola. Suche und Synonyme werden lokal
ausgewertet. Kontextinformationen lassen sich aufklappen und über Android-Zurück
schließen. Kategorien, Suchbegriffe und kurze Informationen unterstützen die
19 App-Sprachen. Bestehende Detailtexte der App sind teilweise weiterhin
Deutsch. Die Versionsanzeige liest auf Android die installierte Version und
das aktive Web-Bundle. Web-Builds erhalten Versionswerte aus dem Gradle-Build.

Die Hintergrundfläche ist horizontal symmetrisch, mit gleichen horizontalen
Safe-Area-Abständen. Die Screenshots stammen aus einem isolierten Edge-Profil
mit synthetischen Einträgen bei 390 × 844 Pixeln. Sie zeigen keine
Samsung-Aufnahme oder native Systemleisten.

| Vorher | Nachher |
| --- | --- |
| [Tresor](screenshots/before-vault.png) | [Tresor](screenshots/after-vault.png) |
| [Einstellungen](screenshots/before-settings.png) | [Einstellungen](screenshots/after-settings.png) |
| | [Cloud](screenshots/after-cloud.png), [Hellmodus](screenshots/after-display-light.png) |

## Cloud und persönliche Migration

Die Anzeige unterscheidet Legacy, segmentiert, pausiert, freigegeben,
aktiv und nicht bestätigten Status. Legacy hat weniger als 900.000
Base64-Zeichen pro vollständiger Sicherung, das segmentierte Format maximal
76.800.000. Inkrementelle Objekte sind einzeln begrenzt und unterliegen
Firestore-Kontingenten und Kosten. Der Fortschritt zeigt bestätigte Objekte,
geänderte Einträge, Anhänge und die Größe des verschlüsselten Plans.
Die Nutzdatengröße ist keine Messung des tatsächlichen Netzwerkverkehrs.
Erst die bestätigte Aktivierung gilt als abgeschlossen.

Vor einer erstmaligen Migration muss eine separat ausgewählte verschlüsselte
Datei lokal entschlüsselt werden. Einträge einschließlich Bildern und
Kategorien müssen mit dem aktuellen Tresor übereinstimmen. Eine Änderung seit
der Prüfung macht eine erneute Prüfung erforderlich. Übertragbare
Einstellungen werden beim Vergleich nicht geprüft. Die Dateiauswahl belegt
die Lesbarkeit zum Prüfzeitpunkt, nicht die dauerhafte externe Aufbewahrung.
Der Benutzer muss die Datei selbst außerhalb der App sicher aufbewahren.
Die Prüfung liest die Datei und importiert sie nicht. Es wurde kein persönlicher
Tresor geöffnet, exportiert oder migriert.

## Nachweise

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript und Vitest | `npx tsc --noEmit`, 225 Tests in 52 Dateien bestanden |
| Functions und WebExtension | 17 Functions- und 20 Extension-Tests bestanden |
| Android | Gradle V42 Bundle und Debug-Unit-Tests bestanden |
| UI | Synthetischer Edge-Test für Navigation, Suche, Info, Cloud und Hellmodus bestanden |
| P016 | Isolierter Browser-/Firestore-E2E mit historischer Wiederherstellung und vollständigem Vergleich bestanden, 21 Rules-Assertions bestanden |
| P017 | Firestore, Auth-Callables, Edge und Android-WebView mit synthetischen Daten bestanden, inklusive geprüfter externer Testdatei |
| Android-WebView | Ein erster Lauf scheiterte an einem älteren Debug-Versionscode. Nach lab-spezifischem V41-Build bestand der Wiederholungslauf. |
| Android-Upgrade | Synthetische Laborpakete V37/V39/V40 → V41 bestanden. Dies sind simulierte Versionscodes, keine historischen Produktions-APKs und kein V42-Upgrade-Nachweis. |

Die WebView-Laborprüfung verwendet den separaten Paketnamen
`com.shadowlessstudios.passwordmanager.p017lab` auf dem benannten Emulator.
Die UI-Screenshots und Navigationstests wurden im Browser geprüft.
Eine visuelle Abnahme auf verschiedenen echten Android-Geräten, ein
unabhängiger Audit und physische Stromausfalltests stehen aus.

## Signiertes Bundle

`tools/play-release/out/Parola-v0.7.24-vc42-SIGNED.aab` bleibt lokal und wird
nicht in Git eingecheckt. SHA-256
`5815D8D1EE96C2A91AF0CA72A7A853DD20E1F69D71259EDAC4C5551D866AD73B`.
Paket `com.shadowlessstudios.passwordmanager`, VersionCode 42, VersionName
0.7.24. Upload-Zertifikat SHA-256
`A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43`.
Der Signaturprüfer kontrolliert Manifest, Signaturblock, sämtliche Web-Assets
und den im Bundle enthaltenen Fingerabdruck der lokalen Build-Quellen.
Quellfingerabdruck `10c7b956e6bb9a62400eb2a913fdc25a624136cddd47a8c9aaa17da89779cd6b`.
Dieser umfasst versionierbare Build-Eingaben, keine lokalen Zugangsdaten.
Der Kandidat wurde nicht hochgeladen.

## Firebase-Freigabe

Die bestehenden Anforderungen und Rücknahme stehen im
[P017-Rolloutplan](../p0-17/P0-17-CLOUD-ROLLOUT.md). Für diese UI-Änderungen
wurden keine zusätzlichen Rules, Functions oder Indizes eingeführt.
Vor einem echten Test den aktuell bereitgestellten Stand mit
`firestore.rules`, `firestore.indexes.json` und den dort genannten Functions
abgleichen. Die frühere lesende Bestandsaufnahme ist kein Nachweis des
aktuellen Deployments. Bei Abweichungen sind Indexausnahme, Regeln und
gezielte Functions separat zur Freigabe vorzulegen. Keine globalen
Kontomigrationen oder Löschungen.

Erforderliche gesonderte Freigaben sind die konkrete serverseitige
Bereitstellung nach Diff, genau ein synthetisches Testkonto mit UID,
Testzeitfenster und Kostenrahmen sowie die interne Play-Veröffentlichung.
Ein Kontogrant aktiviert keine Migration. Bei Rücknahme Konto einfrieren,
Historie und Head erhalten und einen geprüften verschlüsselten Export
ermöglichen. Alte Schreibregeln nach einem Incremental-Head nicht reaktivieren.

Für das persönliche Konto erst nach gesonderter Freigabe den vollständigen
externen Export lokal entschlüsseln und mit dem aktiven Tresor vergleichen.
Danach Migration ausdrücklich bestätigen. Bei abweichendem oder leerem
Stand stoppen und keine vorhandene Cloud-Sicherung überschreiben.
