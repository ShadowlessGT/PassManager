# P0.16 Sicherheitsstand und Abschlussmatrix

Fortsetzung ab `18ba7ec` auf `main`. P0.16 ist **offen**. Es wurden keine internen oder öffentlichen Releases, produktiven Firebase-Änderungen oder Änderungen am Samsung durchgeführt. Version 39 bleibt unverändert verfügbar.

Geprüfter Quellstand dieser Fortsetzung `c554b91`.

Alle praktischen Nachweise verwenden synthetische Daten. Ein erfolgreicher Test belegt keine Wiederherstellung persönlicher Passwortdaten. Die Produktionsreife ist nicht bestätigt.

## Sicherheitsmatrix

| Anforderung | Implementierung | Nachweis | Wiederherstellung | Restrisiko / Blocker | Kosten |
|---|---|---|---|---|---|
| Fail-Closed und Revisionen | Implementiert | Storage-, Browser- und CAS-Tests | Veraltete Wiederherstellung wird abgewiesen | Verlust des gesamten App-Speichers nicht sicher von Neuinstallation unterscheidbar | Lokal |
| Atomare Speicherung | Implementiert | Android-Prozess-Kill bei Verschlüsselung, Öffnen, Schreiben, Sync, Abschluss, Verifikation | Vorherige oder neue native Kopie entschlüsselt | Kein physischer Stromausfall getestet | Lokal |
| Dauerhaftigkeit | Android-Datei- und Verzeichnis-Sync, IndexedDB mit strikter Dauerhaftigkeit | JVM, Android-Emulator, Browser | Kopierfehler aktiviert keine vollständige Sicherung | Tatsächliches Verhalten bei Stromverlust und auf anderen Dateisystemen offen. Nicht unterstützte strikte Transaktionen werden abgewiesen | Lokal |
| Platzmangel und Migration | Implementiert | Injizierter Platzfehler, WebView-/IndexedDB-Prozessabbrüche vor und nach Schreiben sowie während Migration | Vorheriger Stand erhalten | Tatsächlich volles Gerät und weitere OEM-/WebView-Versionen offen | Lokal |
| Lokale Aufbewahrung | Implementiert | Native und Browser-Retention mit authentifizierten Kopien | Zwei unterschiedliche nichtleere Kopien je Salt geschützt | Unprüfbare und manuelle Kopien bleiben erhalten. Keine absolute Platzobergrenze | Lokal |
| Master-Passwort und Selbstzerstörung | Implementiert | Storage- und Sicherheitstests | Frühere Generationen bleiben mit früherem Passwort zugänglich | Biometrie und Keystore-Rotation auf weiteren realen Geräten offen | Lokal |
| Automatische Cloud-Sicherung | Geordnete verschlüsselte Warteschlange mit 32 Aufträgen / 256 MiB Ciphertext-Länge | Browser-IDB mit drei Offline-Änderungen, Wiederanlauf und geordneter Bestätigung; Firestore-Emulator mit automatischem Worker, Konto- und Konfliktprüfungen | Bestätigte Generationen entschlüsselt | Kein nativer Hintergrunddienst. Bei voller Warteschlange wird der lokale Schreibvorgang abgewiesen. Leere Tresore überschreiben keine gefüllten Sicherungen | Reads/Writes je Auftrag |
| Cloud-Konflikte | Implementiert | Firestore-Emulator mit konkurrierenden Revisionen und Kontowechsel | Beide gültigen Generationen bleiben erhalten | Produktionsregeln unverändert, Altclients benötigen gesonderte Übergangsplanung | Transaktions-Reads/Writes |
| Cloud-Aufbewahrung | Implementiert, konservativ begrenzt | Firestore-Emulator mit authentifizierten Generationen, geschütztem Kopf, beschädigtem Teil und Rate-Limit | Historische Generationen vor und nach Bereinigung entschlüsselt | Dokumentpfad bis 500 Dokumente / 32 MiB je Prüfung. Chunk-Pfad prüft bis 64 Manifeste und entfernt höchstens eine Generation pro Aufruf. Unverifizierbare Kopien und ältere Historien können wachsen | Siehe Kostenanalyse |
| Große Cloud-Tresore | Chunk-Kandidat standardmäßig aus | Firestore-Emulator mit verschlüsseltem BMP, großen Textfeldern, unterbrochenem Upload und Konkurrenz | Vollständiger synthetischer Inhalt verglichen. Historie lädt zunächst nur Metadaten | Vor Freigabe Regeln, Callable, Indexkonfiguration und Betrieb prüfen. Maximal 256 × 300.000 Base64-Zeichen | Reads/Writes je Teil |
| APK und Migration | Implementiert | Frühere isolierte 38→39-Prüfung mit Debug-Signatur, aktuelle Android-Regression | Synthetische native Kopie erhalten | Play-signierte Übergänge und weitere Altversionen offen | Lokal |
| Signierte OTA | Quellcode vorhanden, standardmäßig gesperrt | Android-Emulator mit realem App-Bundle, temporärem P-256-Testschlüssel, manipuliertem Manifest, veränderter ZIP, unterbrochenem Download und Watchdog-Rollback | Gefüllter Tresor vor und nach jedem Wechsel entschlüsselt und Inhaltsdigest verglichen | Testschlüssel und lokale Transportzuordnung ersetzen im Test den produktiven Schlüssel und HTTPS. Produktionssignatur und Lieferweg nicht geprüft | Lokal |
| Biometrie und Lizenz | Bestehende Implementierung | Unit-Tests und Builds | Kein neuer realer Gerätenachweis | OEM-Keystore, biometrische Änderungen und Lizenzwechsel offen | Externe Dienste separat |
| Kontolöschung | Backend-Quellcode implementiert | 14 Node-22-Tests und Admin-SDK-Emulatorprüfung | Keine Kundendaten verwendet | Produktionsberechtigungen und Deployment offen | Reads und Löschungen |
| PITR, Backups und Exporte | Dokumentiert | Dokumentationsprüfung | Kein produktiver Restore | IAM, Kostenfreigabe und isolierte Restore-Übung offen | Kostenanalyse |
| Unabhängige Sicherheitsprüfung | **Offen** | Eigene Codeprüfung und automatisierte Prüfungen durchgeführt | Kein unabhängiger Nachweis | Externe qualifizierte Prüfung von Speicher, Kryptografie, Regeln und Wiederherstellung erforderlich | Prüfaufwand offen |

## Nachweise und Grenzen

- `npm test -- --run` mit 199 Tests, Web-Build und Browser-QA erfolgreich. Firestore-Emulator prüfte große verschlüsselte Generationen, historische Wiederherstellung und serverseitige Bereinigung. 14 Backend-Tests unter Node 22 erfolgreich.
- Android-JVM-Tests und lokale Debug-/Release-Builds erfolgreich. Die Testskripte `test-p016-storage-faults.py`, `test-p016-idb-interruption.py` und `test-p016-signed-ota.py` verwenden ausschließlich dedizierte Emulatoren.
- Der signierte OTA-Test nutzt dieselbe Manifestprüfung und Staging-Funktion mit einem temporären Testschlüssel und realen nativen Updater-Downloads. Die Test-Transportzuordnung und Debug-Fixtures sind in Release-Builds nicht enthalten. Der private Produktionsschlüssel wurde nicht verwendet.
- Die Chunk-Historie lädt Manifeste seitenweise und entschlüsselt nur ausgewählte Generationen. Die Emulatorprüfung lädt eine ältere Seite und öffnet deren letzten Stand.
- Die eigene Prüfung umfasste Schreib- und Wiederherstellungspfade, Schlüsselableitung und AES-GCM, Cloud-Einwilligung, UID-Wechsel, revisionsgebundene Regeln, Löschpfade und OTA-Verifikation. `npm audit` meldete zum Prüfzeitpunkt in beiden Paketen keine bekannten Schwachstellen. Das ersetzt keine unabhängige Prüfung.
- Der Vorfall vom 28./29.12. bleibt ursächlich unbewiesen. Es wurden synthetische Fehlerpfade getestet. Simulierte Prozessabbrüche und Kapazitätsfehler sind keine Stromausfalltests.

## Freigabesperre und offene Nachweise

Keine Veröffentlichung oder produktiven Infrastrukturänderungen. Chunk-Uploads benötigen passende Regeln und Backend sowie `VITE_P016_CHUNKED_CLOUD=true` und `VITE_DELETE_ACCOUNT_BACKEND=functions`. Der sichere OTA-Pfad benötigt `VITE_P016_OTA_SAFE=true`. Die Flags bestätigen keine Bereitstellung.

Offen bleiben eine unabhängige Sicherheitsprüfung, physische Stromausfalltests auf freigegebener isolierter Hardware, echte ENOSPC- und Dateisystemtests, weitere Geräte und Altversionen, langfristige Offline-/Mehrgerätetests sowie die signierte Produktionslieferkette. Die Bereinigung kann bei beschädigten oder nicht authentifizierbaren Daten aussetzen. Die serverseitige Chunk-Prüfung kann AES-GCM ohne Master-Schlüssel nicht selbst authentifizieren und verlässt sich dafür auf die lokale Prüfung des autorisierten Clients.

Im Repository wurden keine Deployment-Workflows gefunden. Externe Webhooks bleiben ohne Zugriff auf ihre Konfiguration unbestätigt. Es wurden keine Deploy-Skripte ausgeführt. Kosten und Voraussetzungen stehen in der [Kostenanalyse](P0-16-CLOUD-COST-ANALYSIS.md).

## Finale Qualifizierung ab d7bb559

Die folgenden Nachweise ergänzen die obige Matrix. Der Anwendungscode wurde für diese Qualifizierung nicht verändert. Alle neuen Tests nutzen synthetische Daten und lokale Emulatoren.

| Anforderung | Technisch implementiert | Automatisiert verifiziert | Praktisch verifiziert | Offen und Restrisiko |
|---|---|---|---|---|
| Anmeldung und Cloud-Einwilligung | Ja | Auth-/Firestore-E2E | Echte Oberfläche in isoliertem Edge-Profil | Kein produktiver Auth-Dienst |
| Automatische Sicherung nach Hinzufügen, Bearbeiten und Papierkorb | Ja | E2E vergleicht vollständige entschlüsselte Eintragsfelder mit lokalem Stand | Ja, Browser mit lokalen Firebase-Emulatoren | Leere Tresore ersetzen keine gefüllte Cloud-Sicherung |
| Offline-Warteschlange, Neustart und Wiederanlauf | Ja | Zwei Offline-Änderungen, persistierte Queue, automatische Serverbestätigung | Ja, Browser-Neustart mit kontrolliertem SDK-Netzstatus | Keine physische Netzunterbrechung oder Android-Hintergrundgarantie |
| Historische Wiederherstellung | Ja | Historische Generation entschlüsselt und vollständigen wiederhergestellten Inhalt verglichen | Ja, zweites unabhängiges Edge-Profil über Wiederherstellungsoberfläche | Kein neuer Android-Installationsnachweis |
| Konflikte, Konto- und UID-Schutz, große Generationen | Ja, Chunk-Pfad optional | Vorhandene Firestore- und Integrationstests | Frühere Emulator-Nachweise oben | Chunk-Pfad standardmäßig aus, Produktionsregeln und Backend nicht bereitgestellt |
| Lokale Haltbarkeit, Migration, APK und signiertes OTA | Ja, mit genannten Einschränkungen | Vorhandene Storage-, Android- und OTA-Tests | Frühere dedizierte Android-Emulator-Nachweise oben | Physischer Stromverlust, OEM-Verhalten und Produktionssignaturen offen |
| Kritische interne Prüfung | Dokumentiert | 199 Anwendungstests und 21 Regelprüfungen bestanden | Codeprüfung und gezielte E2E-Prüfung | Kein unabhängiger Audit |
| Physischer Stromausfall | Testplan erstellt | Phasen und Abnahmekriterien dokumentiert | Nicht durchgeführt | Separate Hardware und Freigabe erforderlich |
| Unabhängige Sicherheitsabnahme und Produktionsfreigabe | Unterlagen vorbereitet | Nicht verifiziert | Ausstehend | Externe Prüfung, Hardwaretests und Lieferkette offen |

### Reproduzierbare Nachweise

- `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-p016-cloud-e2e.ps1` erfolgreich. Der Test startet ausschließlich lokale Auth- und Firestore-Emulatoren mit Demo-Projekt und zwei getrennten Edge-Profilen. Der zweite Stand wird über die historische Auswahl der regulären Oberfläche wiederhergestellt.
- `npm.cmd test` erfolgreich mit 199 Tests in 47 Dateien. `npm.cmd run build` erfolgreich. `npm.cmd run test:rules` erfolgreich mit 21 Regelprüfungen. `npm.cmd --prefix functions test` erfolgreich mit 14 Tests. `node scripts/recovery-browser-qa.mjs` erfolgreich.
- Audit-Unterlagen stehen im [Audit-Paket](P0-16-AUDIT-PACKAGE.md), der nicht ausgeführte physische Test im [Hardware-Testplan](P0-16-POWER-LOSS-TEST-PLAN.md).
- Die neuen Tests und Dokumente verwenden den Anwendungsstand `d7bb559`. Frühere Android-Nachweise beziehen sich auf die oben genannten Quellstände und wurden hier nicht erneut ausgeführt.

### Freigabestatus

Die genannten Softwarepfade sind implementiert und die neuen Browser-/Emulator-Nachweise sind bestanden. Eine unabhängige Sicherheitsabnahme sowie Produktionsfreigabe stehen aus. Physische Haltbarkeit und weitere Geräte-/Lieferkettenprüfungen sind weiterhin offen. P0.16 ist deshalb noch nicht vollständig sicherheitsqualifiziert. Keine Veröffentlichung, keine produktiven Firebase-Änderungen und keine Änderung am Samsung.
