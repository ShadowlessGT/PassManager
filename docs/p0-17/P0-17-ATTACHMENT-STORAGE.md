# Anhänge

Bild- und Anhangszeichenketten werden separat in höchstens 128.000 UTF-16-Einheiten zerlegt und verschlüsselt. Überlange JSON-Nutzdaten erhalten zusätzliche authentifizierte Fragmente. Eintragsrevisionen enthalten verschlüsselte Referenzen. Unveränderte lokale Anhänge übernehmen ihre bisherigen Referenzen. Uploads sind sequenziell und anhand identischer Revisionen wiederholbar.

Die Implementierung verarbeitet bestehende Daten-URLs im Speicher. Echtes Streaming aus nativen Dateien und Android-Low-Memory-Benchmarks stehen aus. Firestore-Ciphertext ist von der Indexierung ausgenommen. Cloud Storage wäre bei sehr großen Dateien eine Alternative, erfordert jedoch eigene Berechtigungs-, Kosten- und Migrationsprüfung. Es wurde kein Dienst aktiviert.

Alle bestätigten Revisionen bleiben derzeit erhalten. Eine spätere Bereinigung muss alle aktiven und historischen Wurzeln, offene Konflikte und laufende Uploads berücksichtigen.
