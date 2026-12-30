# Externe Prüfung und physische Tests

## Unabhängiges Audit

Prüfer erhält den Commit, die Dokumente in diesem Verzeichnis, Regeln, Functions, Datenmodell und reproduzierbare Emulator-Skripte. Kein Zugriff auf Kundentresore oder Produktionsschlüssel. Schwerpunkt sind Schlüsselrotation und alte Passwort-Hüllen, Authentisierung und Gerätebindung, Replay nach Verlust lokaler Anker, Merge und Tombstones, GC-Lease und Referenzgraph, Berechtigungen bei Kontowechsel, Legacy-Sperren, Ressourcenmissbrauch und Account-Löschung.

Der Prüfer erstellt unabhängige Befunde mit Schweregrad, Reproduktion, Abhilfe und Nachprüfung. Offene kritische oder hohe Befunde verhindern eine breite Freigabe. Die bisherige interne Prüfung ist kein externes Audit.

## Physischer Stromausfall

Nur auf separater, ausdrücklich freigegebener Android-Testhardware mit synthetischen Daten und geeignetem sicherem Prüfaufbau. Keine Stromunterbrechung ohne separate Freigabe. Bei ungeeigneter Hardware entfällt der physische Test bis ein geeigneter Aufbau vorhanden ist.

1. Vor jedem Versuch einen gültigen verschlüsselten Referenzexport und lokale Wiederherstellung mit vollständigem Inhaltsvergleich prüfen.
2. Mit instrumentiertem Testbuild die Phasen lokale Verschlüsselung, Schreiben der neuen Generation, dauerhafte Bestätigung, Aktivierung des Zeigers, Upload einzelner Objekte, Head-Transaktion, Schlüsselrotation und Wiederaufnahme getrennt markieren. Nur Phasennamen und zufällige Test-IDs aufzeichnen.
3. Je Phase mit geeigneter Hardware nach Freigabe eine tatsächliche Stromunterbrechung auslösen. Zusätzlich zwischen zwei Phasen prüfen. Gerät wieder starten und lokale Daten und letzte bestätigte Cloud-Wurzel unabhängig vergleichen. Wiederholung mit vollem Speicher und unterbrochener Verbindung separat durchführen.
4. Erwartet wird mindestens der letzte vollständig bestätigte Stand. Unvollständige Generationen dürfen nicht aktiv werden. Nach Rotation muss mindestens der zuvor bestätigte Schlüssel verfügbar bleiben. Kein automatischer leerer Tresor und keine unbestätigte Cloud-Aktivierung.
5. Je Versuch Hardware, Build, Phase, Schnittzeit, Wiederanlauf und vollständigen Inhaltsvergleich festhalten. Bei Abweichung Test stoppen, Testdaten und Nachweise erhalten. OTA und APK getrennt auf isolierten Geräten mit gültigen Signaturen prüfen.

Prozessabbruch, Emulator-Neustart und simulierte Fehler bleiben eigenständige Tests. Sie belegen keine physische Stromausfallsicherheit.
