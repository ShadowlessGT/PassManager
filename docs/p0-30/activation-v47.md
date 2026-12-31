# P0.30.1 – V47 Aktivierung

## Befund und Grenzen

P0.30 bestätigte 381 verschlüsselte Objekte und eine Schlüsselhülle. Head und Commits fehlten. Eine abgeschlossene Aktivierung ist damit nicht nachgewiesen.

Im bisherigen Code wurde bei der Erstaktivierung jedes bereits vorhandene Segment beim Staging zweimal serverseitig gelesen, danach erneut verifiziert und bei der vollständigen Rekonstruktion nochmals gelesen. Diese vermeidbare serielle Arbeit ist ein nachgewiesener Engpass. Sie kann Unterbrechungen begünstigen. Der konkrete ursprüngliche Fehler auf dem Samsung ist ohne bereinigten Client-Fehlercode weiterhin unbewiesen. Ein Berechtigungsfehler oder ein fehlgeschlagener Inhaltsvergleich kann anhand der Metadaten nicht ausgeschlossen werden.

## Änderung

Höchstens sechs parallele Segmentoperationen. Bereits vorhandene unveränderte Objekte werden nach exaktem Serververgleich wiederverwendet. Neu geschriebene Objekte werden vom Server zurückgelesen. Die vollständige Erstrekonstruktion authentifiziert und entschlüsselt die bereits geprüften Objekte und vergleicht den Inhalt vor der unveränderten Head-/Commit-Transaktion. Die Firestore-Regeln bleiben unverändert. Bei Fehlern werden laufende Worker abgewartet und der persistente Plan bleibt erhalten.

Eine automatische Wiederaufnahme erfolgt nur mit vorhandenem ausstehendem Schlüsselmarker und entschlüsselbarem, unverändertem lokalem Plan. Die ursprüngliche externe Sicherungsprüfung war Voraussetzung für dessen Erstellung. Bei fehlendem Plan oder abweichenden Daten bleibt die Sicherungsprüfung erforderlich. Es gibt keine automatische Löschung oder Überschreibung vorhandener Objekte.

Fehlercodes und Verarbeitungsschritte werden über eine native Allowlist auch im Release in Logcat geschrieben. Es werden keine Fehlertexte, Identitäten, Schlüssel oder Tresorinhalte geloggt.

## Nachweise

Der lokale Firestore-Emulatortest mit 323 synthetischen Einträgen, 24 Kategorien und 381 Objekten prüfte eine Unterbrechung, Wiederaufnahme, vollständige Rekonstruktion, exakten Inhaltsvergleich und idempotente Aktivierung. Der alte serielle Wiederaufnahme-/Prüfablauf benötigte 28.403 ms, der neue Ablauf 280 ms auf dem lokalen Emulator. Beide Messungen nutzten bereits bereitgestellte Objekte. Die Werte sind keine Laufzeitprognose für Mobilfunk oder Produktions-Firestore.

Reproduktion mit lokalem Firestore-Emulator und Java 21

`npx firebase emulators:exec --only firestore --project demo-parola-p031 "node scripts/test-p031-activation.mjs"`

## Offen

Die tatsächliche Aktivierung des Produktionskontos wurde in diesem Auftrag nicht ausgeführt. Falls sie erneut fehlschlägt, liefern Schritt und bereinigter Code unter dem Logcat-Tag ParolaSync die nächste Diagnosegrundlage. Die vorhandenen Segmente und externen Sicherungen bleiben erhalten. Keine Veröffentlichung und keine Installation auf dem Samsung.

## Release-Kandidat

Parola 0.7.29 (47), Paket com.shadowlessstudios.passwordmanager.
Signiertes AAB: tools/play-release/out/Parola-v0.7.29-vc47-P031-SIGNED.aab
SHA-256: A1A5F94CD395DA642EDA816650BBC4ACA80E969EF1FE40F13EA97EE4E06E13A4

Gradle Release-Bundle, Upload-Zertifikat und Quellcode-/Asset-Zuordnung geprüft. 237 Vitest-Tests bestanden, ein Test übersprungen. Keine Veröffentlichung oder Installation.
