# P0.16 Ausfalltest-Matrix

Die [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md) enthält den aktuellen Stand. Die nachfolgenden älteren Bewertungen beziehen sich auf die damaligen Testläufe.

## Ergänzende Nachweise der Härtung

| Fehlerfall | Ausführung | Ergebnis |
|---|---|---|
| Verschlüsselung und native Schreibphasen | `test-p016-storage-faults.py` auf dediziertem Android-Emulator | Prozess-Kill vor Öffnen, nach Öffnen, Schreiben, Sync, Abschluss und Verifikation sowie während Verschlüsselung. Alte oder neue Kopie entschlüsselt |
| Speicherplatzmangel | Derselbe Test | Kapazitätsfehler injiziert, vorherige Kopie erhalten. Kein tatsächlich volles Dateisystem geprüft |
| IndexedDB und Migration | `test-p016-idb-interruption.py` | WebView-Prozess vor/nach Schreiben und während Migration beendet, Rollback geprüft |
| APK-Update | `test-p016-emergency-to-regular.py` | Synthetisch signierter Debug-Übergang 38→39, native Kopie entschlüsselt |
| OTA und Rollback | `test-p016-ota-rollback.py` | Lokale Debug-Bundles mit erfolgreichem Start und Watchdog-Rollback, synthetische Kopie geprüft |
| Cloud und Kontowechsel | `test:rules`, Worker-Tests und Browser-QA | Firestore-Emulator, konkurrierende Revisionen, Offline-/Retry- und UID-Prüfungen, historische Entschlüsselung |
| Physischer Stromausfall, echtes ENOSPC, Play-signierte OTA-/APK-Kette | Nicht praktisch geprüft | Offen |

Der zusätzliche signierte OTA-Test `test-p016-signed-ota.py` prüft den lokalen Testschlüssel, Manifestmanipulation, Archivintegrität und Watchdog-Rollback. Er verwendet einen gefüllten synthetischen Tresor und vergleicht den entschlüsselten Inhalt vor und nach dem Wechsel.

Neu geprüft wurden ein echter IndexedDB-Transaktionsabbruch, ein beschädigter aktiver Zeiger, ein unterbrochener nativer Kopiervorgang sowie ein abgebrochener Cloud-Upload. Der Firestore-Emulator prüfte zwei konkurrierende Geräte, alte Schreibpfade und einen großen verschlüsselten Rundlauf. Diese Tests simulieren keinen physischen Stromausfall.

| Bereich | Nachweis | Stand |
|---|---|---|
| Lesen, leer, beschädigt, Recovery | IndexedDB-Testdouble und Regression | Geprüft |
| Revision, konkurrierendes Schreiben | Storage-Tests | Geprüft |
| Metadaten und Digest | Ketten- und Manipulationstest | Geprüft |
| Passwortwechsel | Erhalt alter Kopien | Geprüft |
| Cloud-Outbox | Transaktion und Bestätigung bei neuerem Auftrag | Geprüft |
| Cloud-Generation | Firestore-Emulator, Wiederholung, Konflikt und UID-Wechsel | Geprüft |
| Firestore-Regeln | 21 Emulator-Assertions | Geprüft |
| Android Java | Gradle Debug und JVM-Tests | Geprüft |
| Prozessabbruch in jeder Phase, voller Datenträger | Gerät und Fehler-Injektion | Offen |
| Android-Update und WebView | Isolierte synthetische Installationen, native Vorabkopie und Import-Tresor | Teilweise geprüft |
| OTA und Rollback | Isolierte synthetische Installationen | Offen |
| Offline-Hintergrund, große Anhänge, mehrere Geräte | Praktische Langzeit- und Konflikttests | Offen |
| Browser-Wiederherstellung | Lokale und Cloud-Quelle mit synthetischen Daten im Browser | Geprüft |
| Plattformübergreifende Wiederherstellung | End-to-End-Prüfung | Offen |
| Unabhängige Sicherheitsprüfung | Externe Prüfung | Offen |

Die Testdouble-Tests simulieren keine reale IndexedDB-Dauerhaftigkeit oder Android-Prozessabbrüche. Keine destruktiven Tests auf dem Produktionsgerät.
