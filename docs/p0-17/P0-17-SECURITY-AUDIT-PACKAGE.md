# Prüfunterlagen

## Umfang

Architektur, Datenmodell, Kryptografie, Merge und Migration sind in den benachbarten Dokumenten beschrieben. Kritische Pfade sind `src/incrementalCrypto.ts`, `incrementalKeyring.ts`, `incrementalVault.ts`, `incrementalSync.ts`, `incrementalTransport.ts`, `firestore.rules` und `functions/incrementalSync.js`.

## Bedrohungsmodell

Angreifer können Cloud-Dokumente ersetzen oder vertauschen, alte Stände anbieten, fremde Konten ansprechen oder abgebrochene Uploads hinterlassen. Der Client authentifiziert Inhalt und Kontext und prüft die Abstammung gegenüber seinem gespeicherten Basisstand. Serverregeln und Transaktionen erzwingen Eigentümerprüfung und unveränderliche Objekte. Ein kompromittierter Client oder ein kompromittiertes Master-Passwort bleibt ein wesentliches Risiko.

## Nachweise und Grenzen

Die Testmatrix und reproduzierbaren Emulator- und Benchmark-Skripte liegen daneben. Die interne Prüfung ist keine unabhängige Sicherheitsabnahme. Besonders zu prüfen sind die Schlüsselrotation, Replay nach Verlust lokalen Zustands, Ressourcenerschöpfung, die Geräteautorisierung und die sichere Bereinigung historischer Objekte. Vor produktiver Nutzung ist eine externe Prüfung erforderlich.
