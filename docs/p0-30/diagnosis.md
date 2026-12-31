# P0.30 – Cloud-Diagnose

## Befund

Die produktive Diagnose erfolgte ausschließlich lesend über die vorhandene, regulär erneuerte Firebase-CLI-/Google-IAM-Anmeldung. Es wurden nur Metadaten projiziert. Es wurden keine Passwortinhalte, Schlüssel oder verschlüsselten Nutzdaten ausgelesen und keine Produktionsdaten verändert.

| Prüfung | Ergebnis |
| --- | --- |
| Auth-Konto | Eindeutig gefunden, nicht deaktiviert |
| Inkrementelle Objekte | 381 |
| Objektarten | 323 Einträge, 24 Kategorien, 33 Manifestobjekte, 1 Einstellungen, 0 separate Anhänge |
| Schlüsselhüllen | 1, Format 1, passende Konto- und Tresorzuordnung |
| Root-Kandidat | 1, ohne Vorgänger, passende Tresorzuordnung |
| Aktiver Head | Nicht vorhanden (404) |
| Bestätigte Commits | 0 |
| Zugriffssperre und GC-Lock | Nicht vorhanden |
| Legacy-Head und Legacy-Wurzeldokument | Nicht vorhanden |
| Firestore-Regeln | Veröffentlichte Regeln stimmen mit Repository überein |

Die Metadaten belegen weder erfolgreiche Entschlüsselung noch Vollständigkeit der enthaltenen Passwörter oder Originalbilder. Die Zahl der Eintragsobjekte ist keine verifizierte Anzahl entschlüsselter Einträge.

## Einordnung

Die gespeicherten Objekte liegen vor, die abschließende Aktivierung ist serverseitig nicht bestätigt. Der konkrete Fehler ist mit diesen Metadaten nicht eindeutig bestimmbar. Im Client werden nach dem Staging vorhandene Objekte erneut gelesen und geprüft. Erst anschließend werden Head und Commit transaktional aktiviert. Eine Unterbrechung während der Prüfung oder eine fehlgeschlagene Aktivierung sind mögliche Ursachen.

Die CLI-IAM-Anmeldung ist von einem Firebase-User-ID-Token zu unterscheiden. Die erneuerte CLI-Anmeldung funktionierte für diese Metadatenabfragen. Die ursprüngliche HTTP-401-Ursache und der Zustand der Anmeldung in der Android-App sind damit nicht bewiesen. Data-Access-Auditlogs sind möglicherweise nicht aktiviert oder nicht zugänglich. Die begrenzte Logabfrage lieferte keinen belastbaren Fehlernachweis.

## Wiederverwendung und nächster sicherer Schritt

Der vorhandene Client kann einen persistenten ausstehenden Plan mit identischem verschlüsseltem Inhalt erneut senden. Ohne diesen lokalen Plan kann die sichere Wiederverwendung allein anhand der Metadaten nicht zugesichert werden. Keine manuelle Aktivierung, kein Löschen und kein Ersetzen der vorhandenen Segmente vornehmen.

Für eine gezielte Diagnose werden vom betroffenen Client ausschließlich Verarbeitungsschritt und bereinigter Fehlercode benötigt. Vor einer erneuten Aktivierung müssen der lokale Plan und die zugehörige Sicherung erhalten bleiben. Eine Aktivierung erst nach Prüfung der entschlüsselten Vollständigkeit und der Zuordnung zum aktuellen lokalen Tresor vornehmen. Abweichende Stände dürfen nicht überschrieben werden.

## Reproduzierbarkeit

`scripts/inspect-p030-cloud-metadata.mjs` benötigt eine autorisierte Firebase-CLI-Anmeldung und die Umgebungsvariable `PAROLA_DIAGNOSTIC_EMAIL`. Das Skript gibt nur ausgewählte Metadaten aus.

Der isolierte Emulator-Test `scripts/test-p030-staged-resume.mjs` simuliert 323 synthetische Einträge und 24 Kategorien. Er prüft Unterbrechung nach Staging, Wiederverwendung desselben persistenten Plans, Aktivierung und exakten Inhaltsvergleich nach Wiederherstellung. Der Test bestand mit 381 Objekten. Dies ist kein Nachweis einer erfolgreichen Aktivierung des realen Kontos.

Es erfolgte keine Veröffentlichung, Geräteinstallation oder Produktionsänderung.
