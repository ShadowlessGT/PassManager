# Abgleich mit den 17 Abschlusskriterien des Masterplans

Basis `149327c`, ergänzende serverseitige Kontoschranke in diesem Stand. Nachweise und Testgrenzen stehen in der [Testmatrix](P0-17-TEST-MATRIX.md). Die Bewertung bezieht sich auf lokale synthetische Tests.

| Kriterium | Stand und Nachweis |
| --- | --- |
| 1 Einzeländerung | Lokal implementiert und im Browser-/WebView-Labor geprüft. |
| 2 Unveränderte Einträge | Referenzwiederverwendung in `incrementalVault`, Unit- und Benchmark-Nachweis. |
| 3 Unveränderte Anhänge | Separate verschlüsselte Referenzen, Unit- und Benchmark-Nachweis. |
| 4 Mehrgeräte-Merge | Drei-Wege-Merge, zwei SDK-Clients im Emulator. Semantische Kategorie-Sonderfälle bleiben ein Prüfbereich. |
| 5 Konkurrierende Passwörter | Explizite Entscheidung und Erhalt beider historischen Stände im Emulator. |
| 6 Löschungen | Tombstones und Löschabsichten in Unit-Tests. Konflikt gegen Bearbeiten wird nicht still überschrieben. |
| 7 Offline-Neustart | Edge und Android-WebView mit deaktiviertem SDK-Netzwerk und Seitenneustart. Physische Netzwechsel bleiben offen. |
| 8 Upload-Wiederaufnahme | Dauerhafte Pläne, Wiederholung und Konfliktfälle automatisiert. Physische Stromunterbrechung bleibt offen. |
| 9 Einzelsicherung | Synthetisch im Browser-/WebView-Labor geprüft. |
| 10 Vollsicherung | Vollständiger Stand und verschlüsselter Export lokal geprüft. |
| 11 Historische Wiederherstellung | Vollständiger Inhaltsvergleich im Emulator, einschließlich Anhängen und Schlüsselrotation. |
| 12 V40 erhalten | Synthetische V40-Segmente und V37/V39-Formate im Emulator unverändert. Keine historischen Produktionsbinärdateien geprüft. |
| 13 Migration und Rollback | Synthetische Migration und verschlüsselter Rückexport geprüft. Rückkehr zum alten Cloud-Schreibformat bleibt gesperrt. |
| 14 UID und Integrität | Regeln, Callables und authentifizierte Verschlüsselung im Emulator geprüft. Unabhängiges Audit und Ressourcenmissbrauch bleiben offen. |
| 15 Performance und Kosten | Lokaler Payload-Benchmark und transparentes Kostenmodell vorhanden. Reale Cloud-Abrechnung und Netzwerkwerte fehlen. |
| 16 Bestehende Funktionen | 222 Web- und 17 Functions-Tests am Basisstand, simulierte Android-Upgrades. Historische APKs, OTA-Feldtests, Browser-/Desktop-Integration und umfassende UI-/Sprachabnahme nicht vollständig praktisch qualifiziert. |
| 17 Externe Prüfungen | Unabhängiger Audit, physischer Stromausfall, reale Cloud- und Lastprüfung ausdrücklich offen. |

**Freigabegrenze** Die lokale Qualifizierung erlaubt die Vorbereitung eines kontrollierten Tests. Sie erteilt keine Produktionsfreigabe. Die ursprüngliche vollständige Abnahme ist wegen der offenen Nachweise nicht abgeschlossen.
