# P0.16 Sicherheitsstand

Stand `4ee7975` auf `main`. Die öffentliche Version 37 und der interne Teststand 39 bleiben unverändert. Die folgenden Änderungen sind Quellcodekandidaten. Es erfolgte keine Veröffentlichung, kein Zugriff auf produktive Tresore und keine Änderung am Samsung.

## Abschlussmatrix

Die Produktionsreife ist für alle Zeilen **offen**. „Praktisch“ bezieht sich ausschließlich auf synthetische Daten. Ein geprüfter Testtresor belegt keine Wiederherstellung der ursprünglichen Kundendaten.

| Sicherheitsanforderung | Implementierung | Automatisierter / praktischer Nachweis | Wiederherstellungsnachweis | Restrisiko / Blocker | Cloud-Kosten | Commit |
|---|---|---|---|---|---|---|
| Fail-Closed, Neuinstallation | Implementiert | Storage-Tests, echter Browser-IDB | Synthetische Generation geöffnet | Vollständig fehlender App-Speicher ist von Neuinstallation lokal nicht sicher unterscheidbar | Keine | 7c9d771, ec8c526 |
| Native verschlüsselte Kopien | Implementiert für Android | JVM, Debug-Build, Emulator | Native Kopie lokal entschlüsselt | Gleiches Gerät und Dateisystem; iOS ohne gleichwertigen nativen Nachweis | Keine | d091b89 |
| Atomare Speicherung | Teilweise verifiziert | Browser-Transaktionsabbruch, JVM-Kopie mit Fehler-Injektion | Vorheriger Stand unverändert | Stromausfall, echte Dateisystemfehler und vollständige Phasenmatrix offen | Keine | ec8c526, 6433ce4 |
| Kapazität und Prozessabbruch | Teilweise implementiert | Native Platzreserve, injizierter Kopierfehler, Browser-Abbruch | Vorheriger Stand erhalten | Voller Datenträger und Prozess-Kill an allen Android-Schreibphasen praktisch offen | Keine | d091b89, ec8c526 |
| Lokale Generationen und Zeiger | Implementiert | Revisions-, Digest- und Manipulationstests, Browser-IDB | Historische Kopien und beschädigter Zeiger geprüft | SHA-256 ersetzt keine AES-GCM-Prüfung; Aufbewahrung unbegrenzt | Keine | ec8c526, 6433ce4 |
| Lokale Aufbewahrung | Teilweise | Erhalt älterer Stände geprüft | Alte Kopien bleiben auswählbar | Sichere begrenzte Bereinigung und Kapazitätsplanung fehlen | Keine | 7c9d771 |
| Migration und WebView | Teilweise verifiziert | Historischer Emulator-Test 38→39, aktueller Debug-Update-/Wiederholungstest 39→39 | Native synthetische Kopie geöffnet | Play-Signatur, OTA/Rollback und weitere Altversionen praktisch offen | Keine | c7ecdc2 |
| Master-Passwort-Wechsel | Implementiert, teilweise verifiziert | Storage-Tests, Outbox-Pfad | Alte verschlüsselte Generation bleibt erhalten | Alte Generation braucht früheres Passwort; Biometrie auf Geräten prüfen | Wie Cloud-Upload bei Einwilligung | ec8c526 |
| Selbstzerstörung | Automatische Löschung deaktiviert | Sicherheitstests | Keine Löschung bei Entsperrfehler | Alte Passwörter bleiben für erhaltene Generationen relevant | Keine | 7c9d771 |
| Cloud-Einwilligung und Outbox | Implementiert | Storage- und Netzwerk-Tests, Browser-QA | Verschlüsselte Warteschlange, UID- und Revisionsprüfung | Geschlossene App wartet bis Neustart; kein nativer Hintergrunddienst | Reads/Writes bei Upload und Wiederholung | d091b89, 9fe68aa |
| WLAN und Pausieren | Implementiert | Netzwerk-Tests, Build | Warteschlange bleibt erhalten | Bereits gesendete einzelne Requests lassen sich nicht zurückrufen | Geringere Mobilfunknutzung, keine garantierte Kostenreduktion | d091b89, 9fe68aa |
| Cloud-Generationen und Konflikte | Implementiert für bisherigen Pfad | Firestore-Emulator, Konflikt und Wiederholung | Historische Generation bleibt erhalten | Produktionsregeln und Altclients unverändert; bisheriger Pfad hat Dokumentlimit | Reads/Writes und Speicher je Generation | 7c9d771 |
| Große Cloud-Tresore | Kandidat, standardmäßig deaktiviert | Firestore-Emulator mit >1 MB, echte synthetische AES-GCM-Entschlüsselung, Abbruch und Konkurrenz | Vollständiger Inhalt verglichen | Maximal 76,8 Mio. Base64-Zeichen; Regeln, Backend und Feature-Freigabe ausstehend. Client prüft Vollständigkeit, Regeln können nicht alle Teile validieren | Mehr Reads/Writes je Teil | ea0bcb8, 4ee7975 |
| Cloud-Kontolöschung | Quellcode implementiert | 14 Backend-Tests unter lokalem Node 24 | Keine Löschung getestet mit Kundendaten | Verschachtelte Daten benötigen geprüfte serverseitige Bereinigung; Node-22-/Emulator-Integration offen | Löschoperationen und Reads | 9fe68aa |
| Cloud-Historie und Wiederherstellung | Implementiert | Browser-QA, Cloud-Emulator | Synthetische Cloud- und lokale Entschlüsselung | Große Historien können Speicher und Read-Kosten erhöhen | Reads pro geladenem Stand | 6433ce4 |
| Import und Export | Implementiert | Mapper- und Browser-Tests | Synthetische PasswordSafe- und .parola-Pfade | Persönlicher Import und Vollständigkeit der 324 Einträge nicht verifiziert | Keine lokale Nutzung | 7c9d771 |
| Biometrie und Lizenz | Bestehender Pfad | Bestehende Tests, lokale Builds | Kein neuer praktischer Gerätenachweis | Keystore-Verlust, Rotation und Lizenzwechsel auf Geräten offen | Firebase-/Play-Dienste separat | 7c9d771 |
| PITR, Backups, Export | Dokumentiert | Offizielle Dokumentation geprüft | Kein produktiver Restore durchgeführt | Projektkonfiguration, IAM, Kosten und Restore-Übung offen | Siehe Kostenanalyse | 4ee7975 |
| Unabhängige Sicherheitsabnahme | Offen | Keine externe Prüfung | Kein ursprünglicher Kundentresor gerettet | Vollständige Ausfallmatrix und unabhängige Prüfung fehlen | Aufwand offen | 4ee7975 |

## Testnachweise

- `npm test` 182 Tests in 42 Dateien erfolgreich.
- `npm run build` erfolgreich, Vite meldet große Bundles.
- `npm run test:rules` erfolgreich mit lokalem Demo-Firestore. Erwartete abgewiesene Regeltests erzeugen Permission-Denied-Meldungen.
- `node scripts/recovery-browser-qa.mjs` erfolgreich in isoliertem Edge-Profil mit synthetischer IndexedDB und Cloud-Testadapter.
- `android/gradlew :app:testDebugUnitTest :app:assembleDebug` erfolgreich. JVM-Test unterbricht eine private Kopie und prüft Wiederholung.
- Dedizierter Android-Emulator `parola-forensic-p016-77a657b1` mit synthetischem Bestand, Debug-Update 39→39 und native Entschlüsselung erfolgreich. Frühere 38→39-Ergebnisse stehen im Bereitschaftsbericht. Keine neue Play-signierte Installation geprüft.
- `functions` Syntaxprüfung und 14 Tests erfolgreich unter Node 24. Zielruntime ist Node 22.
- Keine echten Passwörter protokolliert. Der Produktionsvorfall vom 28./29.12. wurde als möglicher Fehlerpfad synthetisch reproduziert. Seine tatsächliche Ursache bleibt unbewiesen.

## Freigabesperre und nächste Nachweise

Keine internen oder öffentlichen Releases, produktiven Regeln, Backend-Deployments, OTA-Updates oder Migrationen. Die Chunk-Funktion bleibt ohne `VITE_P016_CHUNKED_CLOUD=true` deaktiviert. Vor einer späteren Freigabe sind passende Regeln, serverseitige Kontolöschung, Ressourcenlimits und Wiederherstellung unter Fehlerbedingungen getrennt zu prüfen. Der normale Client verlangt zusätzlich `VITE_DELETE_ACCOUNT_BACKEND=functions` für Chunk-Uploads. Ein gesetztes Flag bestätigt keine Backend-Bereitstellung.

GitHub enthält keine versionierten Actions-Workflows. Die geprüften Push-Commits hatten keine GitHub-Actions-Läufe. Externe Webhooks und Deployment-Integrationen konnten ohne Produktionszugriff nicht vollständig ausgeschlossen werden. Manuelle Deploy-Skripte wurden nicht ausgeführt.

Für eine vollständige Abnahme fehlen insbesondere Android-Kill- und Speichermangeltests in allen kritischen Phasen, OTA-/Rollback-Prüfungen, echte Offline-Langzeit- und Mehrgerätetests, sichere Aufbewahrungsgrenzen, Node-22-Backend-Integration sowie ein unabhängiger Audit. Bei fehlender Bestätigung bleiben Sicherungen erhalten. Produktionsreife ist nicht bestätigt.
