# P0.21 – Kontobasierte Synchronisierung

## Architektur

Firebase Authentication bestimmt die UID. E-Mail/Passwort und Google können nach erneuter Authentifizierung mit derselben UID verknüpft werden. Unterschiedliche UIDs werden nicht zusammengeführt. Das lokale Master-Passwort bleibt vom Anmeldepasswort getrennt.

Der Client verschlüsselt Tresorobjekte vor dem Upload. Firestore speichert unveränderliche verschlüsselte Objekte, Schlüsselhüllen und Revisionen unter der UID. Eine Transaktion aktiviert einen geprüften Manifeststand mit Vorgängerprüfung und gleichzeitigem Commit. Bestehende Legacy-Schreibpfade werden für migrierte Konten durch die Regeln gesperrt. Eine atomar erstellte Legacy-Referenz erhält den bisherigen Stand. Ohne bestätigten externen Export und Vergleich mit dem vorhandenen Cloud-Stand erfolgt keine Erstaktivierung. Abweichende oder ausstehende Altstände blockieren die Migration.

Ein Gerät benötigt keine Registrierung oder administrative Freigabe. Eine lokale Gerätekennung dient der Revisionszuordnung. Die bisherige serverseitige Sperre für bereits eingefrorene Konten bleibt wirksam. Lokale Originale werden unabhängig von der optionalen Ultra-Bildsynchronisierung vollständig exportiert. Bildsynchronisierung ist standardmäßig aus und wird pro Gerät und Konto gewählt. Bereits übertragene Bilder werden beim Abschalten nicht aus der Cloud entfernt.

## Bilder und Aufbewahrung

JPEG kann bei aktivierter Komprimierung als kleinere WebP-Version übertragen werden. Kompakt begrenzt die Kantenlänge auf 1600 Pixel bei Qualität 0,72, hohe Qualität auf 2560 Pixel bei 0,9. PNG, WebP und Originalqualität bleiben unverändert. Ist die Konvertierung nicht kleiner oder nicht verfügbar, wird das Original verwendet. Lokale Originale werden nicht ersetzt. Bei drohendem Verlust lokaler Bilder wird die Übernahme gestoppt.

Verschlüsselte Anhänge werden in getrennte begrenzte Objekte zerlegt. Unveränderte Objekte werden wiederverwendet. Integrität und Vollständigkeit werden beim Wiederherstellen geprüft. Automatische Löschung referenzierter historischer Objekte ist in diesem direkten Protokoll deaktiviert. Dadurch wächst der Speicherbedarf mit Änderungen. Eine sichere serverseitige oder vollständig erreichbarkeitsgeprüfte Aufbewahrungsstrategie bleibt erforderlich, bevor automatische Bereinigung aktiviert werden kann.

## Firebase und Bereitstellung

Erforderlich sind Firebase Authentication mit den gewünschten aktivierten Anbietern, Cloud Firestore und die geprüften Regeln aus `firestore.rules`. Die Indexausnahmen aus `firestore.indexes.json` für verschlüsselte Nutzdaten vermeiden unnötige Indexeinträge. Für die normale Synchronisierung werden keine neuen Cloud Functions, kein Cloud Storage und keine zusätzliche Datenbank benötigt. Bestehende Funktionen für Lizenzprüfung, Kontolöschung und Gutscheine bleiben unverändert erforderlich. Historische P0.20-Functions sind kein Bestandteil dieses Bereitstellungsplans.

Vor einer produktiven Bereitstellung Regeln und Indexkonfiguration exportieren, mit dem tatsächlichen Produktionsstand vergleichen und eine Rückrollmöglichkeit sichern. Zuerst Regeln und Indizes separat prüfen und nach ausdrücklicher Freigabe bereitstellen. Erst danach einen freigegebenen internen Client testen. Alte Konten bleiben ohne ausdrückliche Migration im alten Format. Nach einer Migration dürfen alte Clients den Cloud-Stand nicht überschreiben. Lokale Nutzung bleibt möglich.

Ein Rollback der App allein macht ein migriertes Konto nicht wieder beschreibbar im alten Format. Historische Sicherungen und verschlüsselte Exporte bleiben erhalten. Eine Rückmigration braucht einen gesonderten geprüften Export und eine bewusste Freigabe. Regeln nicht auf einen Stand zurücksetzen, der alte Clients wieder destruktiv schreiben lässt.

## Nachweise und Grenzen

Die lokalen Tests verwenden ausschließlich synthetische Daten und isolierte Emulatoren. `scripts/test-p021-firestore.mjs` prüft UID-Isolation, Legacy-Archiv, leere Cloud, segmentierte Legacy-Referenz, konkurrierende Revisionen, Schlüsselrotation und Sperre. `src/imageSync.test.ts` prüft Originalerhalt und Bildrichtlinien. Die übrigen Regressionstests prüfen die vorhandenen Speicher- und Synchronisierungspfade.

Der Emulator belegt keine echten Google-Anmeldungen, Produktionsregeln oder realen Cloud-Kosten. Vor Freigabe sind Anbieter-Verknüpfung auf Android, große reale Übertragungen mit synthetischen Daten, Wiederherstellung auf einem zweiten Gerät und die tatsächlich bereitgestellten Regeln gesondert zu verifizieren. Bei Bildern können browser- und geräteabhängige Encoder unterschiedliche Ergebnisse liefern. Die Regeln können verschlüsselte Inhalte nicht entschlüsseln oder deren fachliche Vollständigkeit selbst bestätigen.

Ein unabhängiger externer Sicherheitsaudit und physische Stromausfalltests stehen aus. Es wurde keine produktive Firebase-Änderung, Veröffentlichung, Installation auf dem Samsung oder persönliche Migration vorgenommen.
