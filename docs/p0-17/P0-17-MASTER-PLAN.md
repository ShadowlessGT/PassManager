# P0.17 Arbeitsstand

Ausgangspunkt `b50d94f`, Branch `main`. V40 bleibt der Standard. V41 ist ein lokal zu bauender Kandidat mit expliziter Build-Freigabe und serverseitiger Kontofreigabe. Es wurden keine produktiven Firebase-Änderungen, Veröffentlichungen oder Samsung-Installationen ausgeführt.

## Lokal umgesetzt

- Verschlüsselte Revisionen, Manifestseiten, wiederverwendete Anhänge, Löschabsichten und Drei-Wege-Merge.
- Dauerhafte verschlüsselte Upload-Pläne, Wiederaufnahme und explizite Konfliktentscheidungen.
- Einzelabgleich, automatischer Restabgleich, historische Exporte und geschützte Legacy-Archive.
- Rotation von Master-Passwort und Datenschlüssel mit vollständiger Neuverschlüsselung des aktuellen Stands und rückwärts lesbarer Schlüsselhistorie.
- Konservative automatische Bereinigung mit Server-Lease und Epochenschutz gemäß `P0-17-GC-RETENTION.md`.
- Kontobezogene Aktivierung, UID-Isolation und gesperrte alte Cloud-Schreibpfade.
- Lokaler V41-Build und getrennte Signaturprüfung.

## Nachweise

Die [Testmatrix](P0-17-TEST-MATRIX.md) enthält die tatsächlich ausgeführten Prüfungen. Die Browser- und Android-Labore verwenden ausschließlich Demo-Emulatoren. Der Android-Upgrade-Test simuliert alte Versionscodes mit Debug-APKs des aktuellen Quellstands. Kosten und Messgrenzen stehen in `P0-17-CLOUD-COSTS.md` und `P0-17-PERFORMANCE-BENCHMARKS.md`.

Der [Abgleich der Abschlusskriterien](P0-17-CLOSURE-MATRIX.md) und die [Cloud-Rolloutplanung](P0-17-CLOUD-ROLLOUT.md) enthalten die aktuelle Freigabegrenze. Der [Cloud-Testplan](P0-17-CLOUD-TESTPLAN.md) bleibt bis zur ausdrücklichen Freigabe unausgeführt.

## Grenzen

Bestätigte Historie bleibt vollständig erhalten und wächst weiter. Physische Stromausfall- und OTA-Feldtests, unabhängige Sicherheitsprüfung und reale Cloud-Kostenmessung bleiben offen. Vor einer produktiven Einführung sind die dokumentierten Risiken und die Aufbewahrungsstrategie freizugeben. Ein lokaler Kandidat ist keine Veröffentlichungsfreigabe.
