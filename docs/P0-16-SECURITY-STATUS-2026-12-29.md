# P0.16 Sicherheitsstand und Abschlussmatrix

Stand der Härtung auf `main` ausgehend von `3c22e2a`. Diese Matrix ersetzt frühere Zwischenstände. P0.16 ist **nicht vollständig abgenommen**. Die öffentliche Version 37 und der interne Stand 39 bleiben unverändert. Es wurden keine Releases, produktiven Firebase-Änderungen oder Änderungen am Samsung durchgeführt.

„Praktisch“ bezeichnet ausschließlich synthetische Daten in isolierten Testumgebungen. Ein Testtresor ist kein Nachweis für die Wiederherstellung des ursprünglichen persönlichen Tresors. Produktionsreife bleibt für die Gesamtarchitektur offen.

Quellstand der Härtung `85d44cd` mit Vorstufen `1c4f692` und `739efb0`. Die in der Tabelle als nachfolgender Quellstand bezeichneten Korrekturen sind in `85d44cd` enthalten.

## Sicherheitsmatrix

| Anforderung | Implementierung | Automatisierter / praktischer Nachweis | Wiederherstellung | Restrisiko / Blocker | Kosten | Quellstand |
|---|---|---|---|---|---|---|
| Fail-Closed und Neuinstallation | Implementiert | Storage- und Browser-IDB-Tests | Vorhandener beschädigter Stand bleibt erhalten | Vollständig verlorener App-Speicher ist lokal nicht sicher von Neuinstallation unterscheidbar | Lokal | 3c22e2a |
| Native verschlüsselte Kopien | Android implementiert | JVM und Emulator mit AES-GCM | Vorherige oder neue Kopie entschlüsselt | Gleicher Datenträger, kein Schutz gegen dessen Totalverlust; iOS ohne gleichwertigen Nachweis | Lokal | 1c4f692 |
| Atomare Speicherung und Abbruch | Implementiert, praktisch teilweise verifiziert | Prozess-Kill bei Verschlüsselung, vor Öffnen, nach Öffnen, Schreiben, Sync, Abschluss und Verifikation | Erwartete alte oder neue Kopie entschlüsselt | Echter Stromverlust und tatsächliches ENOSPC nicht simuliert; Kapazitätsprüfung und injizierter Fehler getestet | Lokal | 1c4f692 |
| IndexedDB und Migration | Implementiert | Android-WebView-Kill vor/nach Schreiben und während Migration, Browser-Tests | Transaktionsrollback und alter Stand geprüft | Weitere WebView-/OEM-Versionen und reale beschädigte Dateisysteme offen | Lokal | 739efb0 |
| Versionszeiger und Wiederherstellung | Implementiert | Metadaten-, Manipulations- und Compare-and-Swap-Tests | Veralteter Restore darf aktiven Stand nicht ersetzen | Prüfsumme allein authentifiziert keinen Tresor, Entschlüsselung erforderlich | Lokal | 739efb0 und nachfolgender Quellstand |
| Lokale Aufbewahrung | Implementiert | Retention- und native Löschschutztests | Zwei authentifizierte unterschiedliche nichtleere Kopien je Schlüssel-Salt bleiben geschützt | Unverifizierte, alte manuelle und unbekannte Kopien bleiben erhalten. Keine absolute Speicherobergrenze bei wechselnden Schlüsseln oder unprüfbaren Kopien | Lokal | 1c4f692 |
| Master-Passwort und Selbstzerstörung | Implementiert | Storage- und Sicherheitstests | Alte verschlüsselte Generation bleibt erhalten | Frühere Generationen benötigen früheres Passwort. Biometrie und Keystore-Rotation auf realen Geräten offen | Lokal | 3c22e2a und nachfolgender Quellstand |
| Automatische Cloud-Sicherung | Implementiert bei Einwilligung | Worker-Tests, Firestore-Emulator mit mehreren automatischen Uploads, Offline-/Retry- und UID-Tests | Serverbestätigte verschlüsselte Generationen entschlüsselt | Kein nativer Hintergrunddienst bei geschlossener App, Wiederaufnahme beim nächsten Start | Reads/Writes je Versuch | 739efb0 |
| Cloud-Konflikte | Implementiert für bisherigen Dokumentpfad | Emulator mit konkurrierenden Revisionen und alten Schreibclients | Beide gültigen Generationen bleiben erhalten | Produktionsregeln unverändert. Regeln müssen vor Freigabe separat geprüft und ausgerollt werden | Transaktions-Reads/Writes | 739efb0 |
| Cloud-Aufbewahrung | Teilweise implementiert | Authentifizierte Bereinigung im Emulator, Schutz der letzten Kopien | Historische Generation erneut entschlüsselt | Bereinigung begrenzt auf bisherigen Pfad und Größenlimit. Große Historien und Chunk-Pfad bleiben unverändert | Bis zu 500 Dokumente / 32 MiB je Prüfung, maximal 50 Löschungen | 1c4f692 / 739efb0 |
| Große Tresore und Anhänge | Kandidat standardmäßig deaktiviert | Emulator mit verschlüsselten synthetischen Bildern und großem Text, Abbruch und Konkurrenz | Vollständiger entschlüsselter Inhalt verglichen | Chunk-Regeln, serverseitige Durchsetzung, Grenzen und Aufbewahrung vor Freigabe offen | Reads/Writes je Teil, zusätzlicher Speicher | 4ee7975 / 739efb0 |
| Cloud-Historie und Import | Implementiert | Browser-QA und Firestore-Emulator, PasswordSafe-/Parola-Importtests | Historischer synthetischer Stand entschlüsselt und wiederhergestellt, Vorgänger erhalten | Persönliche 324 Einträge nicht geprüft | Reads pro geladenem Stand | 739efb0 |
| APK und OTA | Quellcode implementiert | Dedizierter Emulator 38→39 und 39→39, native Kopie; lokales OTA mit funktionierendem und absichtlich nicht bereitem Bundle samt Rollback | Synthetischer Tresor nach Update und Rollback geprüft | Keine Play-signierte Aktualisierung geprüft. OTA-Test nutzt Debug-Fixture, nicht die produktive signierte Lieferkette. OTA-Freigabeflag standardmäßig aus | Keine Test-Cloud | 739efb0 |
| Biometrie und Lizenz | Bestehender Pfad | Unit-Tests und Build | Kein zusätzlicher praktischer Nachweis | OEM-Keystore, biometrische Änderung, Lizenzwechsel und Altgeräte offen | Externe Dienste separat | 3c22e2a |
| Kontolöschung | Backend-Quellcode implementiert | 14 Node-22-Tests und Firebase-Admin-Integration gegen Emulator | Kein Test an Kundendaten | Produktionsbereitstellung und Berechtigungen nicht geprüft | Reads und Löschungen | 3c22e2a und nachfolgender Quellstand |
| PITR, Backups und Exporte | Dokumentiert | Offizielle Dokumentation geprüft | Kein produktiver Restore | IAM, Kostenfreigabe und isolierte Restore-Übung offen | Siehe Kostenanalyse | 4ee7975 |
| Unabhängige Sicherheitsprüfung | **Offen** | Eigene Codeprüfung und automatisierte Abhängigkeitsprüfung sind keine unabhängige Prüfung | Kein unabhängiger Nachweis | Externe Prüfung von Kryptografie, Speicher, Regeln und destruktiven Pfaden erforderlich | Prüfaufwand offen | 739efb0 und nachfolgender Quellstand |

## Prüfungen

- `npm test -- --run` mit 193 Tests in 45 Dateien. `npm run build`, Browser-QA und Firestore-Emulator-Regeltests separat ausführen.
- Android `:app:testDebugUnitTest :app:assembleDebug :app:assembleRelease`. Der Release-Build ist lokal unsigniert und wird nicht veröffentlicht.
- Die 14 Backend-Tests liefen unter Node 22. Browser-QA und Firestore-Emulator einschließlich Regeltests waren erfolgreich.
- Der Android-Übergang 38→39 wurde auf einer frischen dedizierten AVD mit synthetischer Kopie durchgeführt. Nach einem UI-Timing-Fehler wurde die Prüfung auf dem bereits aktualisierten Teststand fortgesetzt und die Kopie erfolgreich entschlüsselt.
- `scripts/test-p016-storage-faults.py`, `scripts/test-p016-idb-interruption.py` und `scripts/test-p016-ota-rollback.py` verwenden ausschließlich explizit geprüfte dedizierte Emulatoren und synthetische Daten.
- Der Vorfall vom 28./29.12. wurde als synthetischer möglicher Fehlerpfad untersucht. Seine tatsächliche Ursache ist unbewiesen.
- `npm audit` für Root und Functions meldete zum Prüfzeitpunkt keine bekannten Schwachstellen. Abhängigkeiten und Advisories ändern sich. Eigene Codeprüfung ergänzte Restore-CAS und entfernte ungenutzte destruktive Pfade.

## Freigabesperre

Keine öffentliche oder interne Veröffentlichung, keine produktiven Firebase-Regeln, Backends, OTA-Updates oder Migrationen. Chunk-Uploads bleiben ohne `VITE_P016_CHUNKED_CLOUD=true` und `VITE_DELETE_ACCOUNT_BACKEND=functions` deaktiviert. Diese Flags bestätigen keine Bereitstellung. Der sichere OTA-Pfad benötigt `VITE_P016_OTA_SAFE` und bleibt standardmäßig deaktiviert.

Im Repository wurden keine automatischen Deployment-Workflows gefunden. Externe Webhooks sind ohne Zugriff auf deren Konfiguration nicht vollständig auszuschließen. Es wurden keine Deploy-Skripte ausgeführt.

Für eine vollständige Abnahme fehlen insbesondere unabhängige Prüfung, echte Speicher-/Stromausfalltests, weitere Geräte und historische Versionen, produktionsnahe signierte OTA-/Play-Tests, langfristige Offline-/Mehrgerätetests und eine vollständige Cloud-Aufbewahrung für große Chunk-Tresore. Die lokale und Cloud-Bereinigung löscht nur im jeweils geprüften Umfang. Nicht verifizierte Kopien bleiben erhalten.
