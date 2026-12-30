# Qualifizierung mit echten Cloud-Diensten

Nur nach separater Freigabe des [Rollouts](P0-17-CLOUD-ROLLOUT.md). Alle Konten und Tresore sind eigens für den Test erzeugt. Keine privaten oder Kundenkonten. Zwei isolierte Testinstallationen, ein unverändertes V40-Kontrollkonto und ein separates nicht freigegebenes Konto. Keine Installation auf dem Samsung des Nutzers.

## Vorbereitung

- Freigegebene UIDs, Projekt, Region, Testfenster, Budget und verantwortliche Person protokollieren. Keine Passwörter oder Inhalte protokollieren.
- Rules-Release, Indexstatus, Function-Revisionen und AAB-Hash erfassen. Vorherige Konfiguration sichern. Testkonto mit synthetischem Tresor einschließlich Historie, Kategorien, Bildern und segmentiertem Anhang vorbereiten. Externen verschlüsselten Export lokal entschlüsseln und vollständig mit dem synthetischen Referenzstand vergleichen.
- Authentifizierung beider Geräte und explizite Zustimmung getrennt prüfen. Andere UIDs und fehlende, gefälschte oder eingefrorene Freigaben müssen abgewiesen werden. Den Versuch, eine Freigabe oder ein Objekt eines anderen Kontos direkt zu schreiben, testen. Kontrollkonto bleibt V40.

## Prüfungen

| Schritt | Erwarteter Nachweis |
| --- | --- |
| Erstabgleich V37, V39, V40 je mit eigenem Testkonto | Altformat und historische Sicherungen bleiben unverändert. Basisvergleich und bestätigter Head stimmen. Leere, beschädigte oder offline nicht lesbare Basis wird abgewiesen. |
| Einzelpasswort ändern, Notiz ändern, Eintrag hinzufügen/löschen, Kategorie umbenennen | Nur neue Objekte und notwendige Manifestseiten. Unveränderte Anhänge behalten Referenzen. Löschung wird auf Gerät B übernommen, kein Wiederaufleben. |
| Einzelabgleich und aktivierte Automatik | Einzelsicherung betrifft den gewählten Eintrag, Automatik verarbeitet den Rest. Ohne Zustimmung keine Uploads. Erst nach Serverbestätigung als synchronisiert anzeigen. |
| Zwei Geräte ändern verschiedene Einträge und verschiedene Felder | Beide Änderungen nach erneutem Abgleich vollständig vorhanden. Passwort und Historie bleiben zusammen. |
| Beide ändern dasselbe Passwort, danach Löschen gegen Bearbeiten | Expliziter Konflikt, beide Versionen wiederherstellbar. Entscheidung und spätere Wiederaufnahme prüfen. Falsche Gerätezeit und Zeitzonen ändern keinen Gewinner. |
| Offline ändern, Prozess beenden, neu starten, Verbindung wiederherstellen | Dauerhafte Pläne bleiben erhalten. Unterbrochenen Upload mehrfach fortsetzen, Netzwerk und Anmeldung wechseln. Kein doppelter Commit, keine Übernahme in ein anderes Konto. |
| Bilder und große Anhänge hinzufügen, entfernen und teilweise übertragen | Vollständige Wiederherstellung mit identischen Bytes. Fehlende oder manipulierte Segmente werden abgewiesen. Keine unveränderten Anhänge erneut übertragen. |
| Master-Passwort und Datenschlüssel wechseln | Aktueller und historischer Stand mit neuem Passwort lesbar. Zweites Gerät mit alten Offline-Änderungen verbindet nach Freigabe neu. Abbruch vor und nach Aktivierung bewahrt beide lokalen Zustände. |
| Historische Generation auf getrenntem Testgerät exportieren | Gesamten entschlüsselten Inhalt einschließlich Historie, Reihenfolge, Kategorien und Anhängen mit Referenz vergleichen. Keine reine Anzahlprüfung. |
| GC-Lease, Wiederholung und Abbruch | Nur alte, nachweislich nicht referenzierte Zwischenstände werden entfernt. Bestätigte Stände, offene Konflikte und wartende Pläne bleiben verwendbar. Fehlende Historie stoppt Bereinigung. |
| V37/V39/V40-Kontrollkonten und Rücknahme | Keine P0.17-Dokumente oder automatische Migration beim Kontrollkonto. Testfreigabe einfrieren, Schreibversuche abweisen, neueste V41-Wurzel verschlüsselt exportieren und lokal in ältere App importieren. Alte Cloud-Schreibpfade bleiben gesperrt. |

Für jeden Schritt Referenzzustand und Wiederherstellung mit lokalem tiefem Inhaltsvergleich prüfen. Nur Ergebnis, Revision, Anzahl, Dauer und Byte-/Operationszähler erfassen. Cloud-Metriken und tatsächliche Abrechnung gegen das Modell vergleichen. Bei Fehlern sofort einfrieren, keine Daten löschen und keine Legacy-Schreibpfade öffnen. Testdaten erst nach separater Freigabe entfernen.

## Abnahme

Alle Prüfungen müssen ohne unerklärte Abweichung bestanden sein. Kostenwarnungen und unerwartete Schreibvorgänge stoppen den Test. Die isolierte Prüfung ersetzt weder unabhängiges Audit noch physische Stromausfalltests. Eine erfolgreiche Cloud-Prüfung erteilt keine Play- oder Produktionsfreigabe.
