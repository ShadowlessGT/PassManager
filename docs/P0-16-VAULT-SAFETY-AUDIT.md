# P0.16 Sicherheitsbestand

Historischer Ausgangsstand. Die aktuelle Bewertung mit Tests, Restrisiken und Commit-IDs steht in der [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Eine Produktionsfreigabe liegt weiterhin nicht vor.

Stand d428f94, main. Grundlage sind Quellcode und P0.1–P0.15-Berichte. Die Produktionsursache ist unbekannt, die riskanten Pfade sind in P0.15 dokumentiert. Keine Produktionsänderungen oder Geräteinstallationen.

| Schutzmaßnahme | Implementiert | Getestet | Produktionsreif | Offene Risiken |
|---|---|---|---|---|
| IndexedDB, optimistische Revision | Ja | Storage-Regression | Eingeschränkt | Initialisierung beim Lesen, unbedingter Schreibpfad |
| Native Android-Replikate | AtomicFile, separate Dateien | P0.11–13 Emulator | Eingeschränkt | Nachgelagert, Aufbewahrung nach Zeit, keine Revisionskette |
| Lokale Snapshots | Ja | Storage-Regression | Eingeschränkt | Gleiche Datenbank, zeitgesteuert |
| Native Recovery | Ja | Emulator P0.11–13 | Eingeschränkt | Formatfilter und LevelDB-Grenzen |
| Cloud-Generationen | Firestore-Transaktion | Regeltests vorhanden | Eingeschränkt | Größenlimit, keine dauerhafte Queue |
| Firebase Authentication | Google und E-Mail | Bestehende Tests | Eingeschränkt | Abgelaufene Sitzung und Kontowechsel |
| Firestore-Regeln | UID-Isolation, Formatfilter | Emulator-Skripte vorhanden | Eingeschränkt | Alte Clients können aktuellen Stand ersetzen |
| Konfliktschutz | Erwartete Nonce und updatedAt | Bestehende Tests | Eingeschränkt | Keine geräteübergreifende Revisionskette |
| Passwortwechsel | Verschlüsselung und Rotation | Bestehende Tests | Nein | Ältere Kopien werden gelöscht |
| Biometrie | Android Keystore | Geräteabhängig | Eingeschränkt | Schlüsselverlust, Rotation |
| Selbstzerstörung | Optional | Sicherheitslogik | Nein | GCM-Fehler unterscheidet falsches Passwort und Beschädigung nicht |
| Import und Export | Verschlüsselte .parola, CSV, SQLCipher | Mapper-Tests | Eingeschränkt | Klartextexporte bewusst möglich |
| OTA und Android-Update | Bestehender Releaseprozess | P0.12–13 Emulator | Eingeschränkt | Kompatibilität und Updatepfade gesondert prüfen |

## Prioritäten

Lesefehler sperren die Einrichtung. Unbedingte Schreibpfade und automatische Löschung bei Entsperrfehlern schließen. Native Kopien vor Erfolgsbestätigung prüfen. Cloud-Uploads nur mit Einwilligung, UID-Bindung und dauerhafter Vormerkung. Alte Formate und externe Sicherungen erhalten. Keine Produktionsregeländerung, Veröffentlichung oder kostenpflichtige Infrastruktur ohne Freigabe.
