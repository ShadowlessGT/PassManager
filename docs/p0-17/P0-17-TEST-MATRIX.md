# Testmatrix

| Bereich | Nachweis | Status |
| --- | --- | --- |
| AES-GCM, Kontextbindung, falscher Schlüssel, Schlüsselketten | `src/incremental.test.ts`, Callable-Emulator | Automatisiert |
| Rotation von Datenschlüssel und Master-Passwort, neue Anhänge, historische Entschlüsselung | Unit, Auth-/Functions-/Firestore-Emulator, Edge und Android-WebView | Praktisch im synthetischen Labor |
| Wiederaufnahme eines alten verschlüsselten Plans nach Rotation | Unit mit unterbrochenem Upload und neuer Schlüsselgeneration | Automatisiert |
| Sichere Bereinigung | Emulator mit vorgestellter Testuhr, Lease, Schutz bestätigter und junger Objekte, Löschung eines alten Waisen | Automatisiert; konservative Grenze in `P0-17-GC-RETENTION.md` |
| Initialstand, Änderungen, unveränderte Anhänge, vollständiger Inhaltsvergleich | Unit, Firestore-Emulator, lokaler Benchmark bis 54 MiB | Automatisiert |
| Löschabsicht, Tombstones, fehlende Segmente, Drei-Wege-Merge | Unit | Automatisiert |
| Zwei unabhängige SDK-Clients, konkurrierende Passwörter, explizite Entscheidung und historische Wiederherstellung | `scripts/test-p017-callables.mjs` | Praktisch im Firebase-Emulator |
| UID-Isolation, Freigabe, Schreibsperre alter Clients, Freeze, Epochenschutz | Firestore-Regeln und Callable-Emulator | Automatisiert |
| Serverliste für synthetische Testkonten, falscher Zweck, Client-Schreibversuch, Kontolöschung ohne Fremddatenverlust | `scripts/test-p017-callables.mjs`, Functions-Unit-Tests | Automatisiert im isolierten Emulator |
| Gerätebindung, signierte Aktivierung und Rotation, Gerätesperre | Auth-/Functions-Emulator und Browser-/Android-WebView-Labor | Automatisiert und praktisch im synthetischen Labor |
| Manuelle Einzelsynchronisierung, automatischer Restabgleich, exakter Vergleich | Edge und Android-WebView mit Firebase-Emulatoren | Praktisch im synthetischen Labor |
| Offline-Änderung, dauerhafte lokale Speicherung, WebView-/Browser-Neuladen, automatische Synchronisierung | SDK-Netzwerk deaktiviert, echter Seitenneustart in Edge und Android-WebView | Praktisch im synthetischen Labor; kein physischer Netz-/Stromausfall |
| V37/V39/V40-Cloudformate, unveränderte Altstände und verschlüsselter Rückexport | `scripts/test-p017-callables.mjs` mit synthetischen Root-/Chunk-Formaten | Automatisiert; keine historischen Produktionsbinärdateien |
| Android-Update 37/39/40 → 41, Erhalt von Tresor, Snapshot, Replica und Einstellungen | `scripts/build-p017-upgrade-fixtures.ps1` und `scripts/test-p017-native-upgrade.py` | Praktisch auf benanntem Test-AVD mit simulierten Versionscodes und separater Paketkennung |
| V41-Web-/AAB-Metadaten und Assetgleichheit | `scripts/verify-p017-candidate.py` | Lokal geprüft |
| Physischer Stromausfall, externe Prüfung, reale Cloud-Abrechnung, echte Geräte und OTA-Feldtests | Keine physische oder produktive Prüfung autorisiert | Offen |
| Langfristige Begrenzung bestätigter Historie, vollständige Missbrauchs- und Lastqualifizierung | Konservative Aufbewahrung schützt bestätigte Daten | Offen |

Reproduktion der Emulator-Tests erfolgt mit den in den jeweiligen Skripten geprüften `demo-`-Projektkennungen. Das Android-Labor prüft die AVD- und APK-Identität vor jeder Installation und verwendet ausschließlich `.p017lab`. Die Upgrade-Fixtures verwenden Debug-APKs aus dem aktuellen Quellstand mit simulierten Versionscodes. Sie prüfen die OS-Aktualisierung und unveränderte entschlüsselbare Speicherdaten, keine historischen Release-APKs.

Web-Build und TypeScript, 222 Vitest- und 17 Functions-Tests bestanden. Die isolierten Browser-, Android-, Firestore- und Callable-Nachweise sind separat ausführbar. `npm test`, `npm --prefix functions test` und die Befehle in `P0-17-MASTER-PLAN.md` liefern die lokalen Prüfungen.
