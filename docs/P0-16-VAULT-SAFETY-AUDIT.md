# P0.16 Sicherheitsbestand

Historischer Ausgangsstand. Die aktuelle Bewertung mit Tests, Restrisiken und Commit-IDs steht in der [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Eine Produktionsfreigabe liegt weiterhin nicht vor.

## Eigene Prüfung der Härtung

- Speicherpfade verlangen konsistente Metadaten und erwartete Vorgänger. Wiederherstellungen prüfen zusätzlich den aktiven verschlüsselten Stand vor dem Austausch. Native Kopien werden synchronisiert und vor dem Löschen erneut geprüft.
- AES-GCM authentifiziert den entschlüsselten Inhalt. SHA-256 dient der Konsistenzprüfung und ersetzt keine Authentifizierung. Historische Kopien können ältere Master-Passwörter benötigen.
- Unbenutzte destruktive Löschpfade wurden entfernt. Die Aufbewahrung erhält nicht verifizierbare Kopien und schützt authentifizierte Rückfallstände. Vollständig verlorene Datenträger bleiben ein Ausfallrisiko.
- Die Firestore-Quellregeln und der Client prüfen revisionsgebundene Änderungen und Kontozuordnung. Emulatorprüfungen decken konkurrierende und veraltete Schreibvorgänge ab. Produktionsregeln wurden nicht geprüft oder geändert.
- Abhängigkeiten wurden aktualisiert. Die lokalen Prüfungen mit `npm audit` meldeten zum Prüfzeitpunkt in beiden Paketen keine bekannten Schwachstellen. Das ist keine vollständige Kryptografieprüfung.

Eine unabhängige Prüfung durch eine andere qualifizierte Stelle steht weiterhin aus. Diese Eigenprüfung und die automatisierten Tests erfüllen sie nicht.

## Weitere Eigenprüfung der Fortsetzung

- Kritische IndexedDB-Transaktionen verlangen nun `strict`. Android synchronisiert Dateien und Verzeichniseinträge vor der Bestätigung. Der Emulator prüft Prozessabbrüche, keine physische Stromunterbrechung.
- Die Cloud-Warteschlange behält aufeinanderfolgende Änderungen und prüft die Konto- sowie Revisionszuordnung. Eine volle Warteschlange bricht die lokale Transaktion ab. Leere Sicherungen werden nicht über einen gefüllten Stand geschrieben.
- Chunk-Bereinigung prüft serverseitig Kopf, Kette, Aufbewahrungsfenster und Ciphertext-Digests. Die lokale Entschlüsselung zweier geschützter Kopien und des Kandidaten bleibt erforderlich. Der Server besitzt keinen Master-Schlüssel und kann die AES-GCM-Authentifizierung nicht unabhängig nachweisen.
- Die Wiederherstellungsansicht lädt große Cloud-Generationen erst bei Auswahl. Dadurch werden nicht sämtliche verschlüsselten Bilddaten gleichzeitig geladen.
- Signierte OTA-Testpakete wurden ausschließlich mit kurzlebigen Testschlüsseln und lokalem Transport geprüft. Die produktive Freigabe bleibt gesperrt.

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
