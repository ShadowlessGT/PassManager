# P0.16 Ausfalltest-Matrix

Die [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md) enthält den aktuellen Stand. Die nachfolgenden älteren Bewertungen beziehen sich auf die damaligen Testläufe.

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
