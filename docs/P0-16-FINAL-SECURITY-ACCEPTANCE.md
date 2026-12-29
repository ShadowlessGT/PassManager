# P0.16 Sicherheitsabnahme

**Aktueller Status offen.** Die vollständige, fortlaufende Bewertung steht in der [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Die nachfolgenden Angaben dokumentieren den früheren internen Teststand 39. Es wurde kein neuer Release veröffentlicht.

Die Fortsetzung ergänzt geordnete Offline-Sicherung, begrenzte Chunk-Bereinigung, strikte Schreibtransaktionen und signierte OTA-Emulatortests. Eine vollständige Abnahme bleibt wegen der in der Matrix genannten offenen Nachweise gesperrt.

Produktionsabnahme gesperrt. Die Implementierung ist noch nicht produktionsreif. Ausschließlich der interne Testrelease 39 wurde freigegeben. Öffentlicher Play-Release, OTA und Änderungen an produktiven Regeln oder Infrastruktur bleiben gesperrt.

Geprüft wurden TypeScript-Build, synthetische Storage- und Importtests, Firestore-Regeln sowie Upload-Idempotenz im Demo-Emulator und der Android-Debug-Build mit JVM-Tests. Ein zunächst fehlgeschlagener Test verglich Objektreferenzen statt Inhalte und wurde korrigiert.

Offene P0-Nachweise umfassen Android-Update mit gefülltem synthetischem Tresor, Abbrüche und Speichermangel, dauerhafte Hintergrundsicherung, Aufbewahrung, große Anhänge, plattformübergreifende Wiederherstellung, Browser-End-to-End und unabhängige Prüfung. Ein echter Cloud-Test mit Kundendaten ist nicht erfolgt. Die bekannte Produktionsursache bleibt unbewiesen. Keine Produktionsinstallation wurde verändert.

Ein isolierter Android-Test hat den Wechsel von einer synthetischen Emergency-Installation 38 auf die reguläre Debug-Version 39 mit erhaltener und lokal entschlüsselter nativer Generation praktisch bestätigt. Der reguläre Release-Build wurde lokal mit dem Upload-Schlüssel signiert und geprüft. Die Play-signierte Aktualisierung wurde auf diesem Weg nicht getestet.

Die vollständige Sicherheitsabnahme bleibt gesperrt. Insbesondere fehlen Nachweise für Speichermangel und Unterbrechungen auf Android, zuverlässige Hintergrundausführung, sichere Aufbewahrungsgrenzen, große Anhänge, plattformübergreifende Wiederherstellung und unabhängige Prüfung. Version 39 schützt WebView-Dateien vor dem ersten regulären Start und hält vorhandene Snapshots zurück. Die ursprünglichen Parola-Einträge wurden nicht wiederhergestellt. Der Nutzer wählt den separaten Import der vorhandenen PasswordSafe-Quelle. Eine Installation auf dem Samsung wurde nicht vorgenommen.
