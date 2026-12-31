# P0.28 – V46

## Änderungen

Die Cloud-ID-Prüfung betrifft Eintrags- und Kategorie-IDs im gemeinsamen Namensraum. Die Diagnose zeigt ausschließlich Anzahlen. Die Reparatur erhält Reihenfolge und sämtliche Nutzdaten, erzeugt reproduzierbare Ersatz-IDs und passt eindeutige Kategorie-Elternverweise an. Mehrdeutige oder fehlende Eltern sowie aktive Cloud- oder lokale Wiederaufnahmezustände blockieren die Reparatur.

Vor der lokalen Änderung muss eine vollständige externe Sicherung entschlüsselt und verglichen werden. Die vorhandene atomare Tresorschreibung bewahrt den vorherigen verschlüsselten Stand. Nach der Reparatur wird eine erneute Sicherungsprüfung verlangt. Eine vorhandene Legacy-Cloud-Sicherung wird nur nach identischem Vergleich der deterministisch reparierten Inhalte und mit ihrem bisherigen Server-Token migriert.

Die Cloud-Oberfläche zeigt Bestätigung, ausstehende Änderungen, Fortschritt und Fehler. Die Automatik setzt eine bestätigte Verbindung voraus.

## Externe Dateisicherung

Der Nutzer wählt in den Cloud- und Sicherungseinstellungen einen Android-Dokumentordner mit dauerhaften Lese- und Schreibrechten. Die Funktion ist unabhängig von der Parola-Cloud. Der vorhandene V2-Export verschlüsselt und prüft vollständige Daten einschließlich Bildern und Einstellungen. Gerätespezifische Einstellungen werden im verschlüsselten Export erhalten; beim Import gelten weiterhin die bestehenden Sicherheitsregeln für portable Einstellungen.

Die App fasst kurz aufeinanderfolgende Änderungen zusammen. Nach vollständiger lokaler Prüfung übergibt sie eine verschlüsselte Datei an eine persistente Android-WorkManager-Warteschlange. Der Anbieter wird erneut gelesen und die Prüfsumme verglichen. Bei Fehlern bleibt der letzte bestätigte Stand erhalten. Aufbewahrung entfernt nur von der App erfasste ältere Dateien, nachdem zwei geschützte Dateien erneut gelesen wurden. Die letzte noch nicht fertig vorbereitete Sicherung wird nach erneutem Entsperren aus dem dauerhaft gespeicherten Tresor erzeugt.

Eine erfolgreiche Rücklesung durch einen Dokumentanbieter bestätigt keinen abgeschlossenen Google-Drive- oder OneDrive-Upload. Bei abgebrochenen Anbieter-Schreibvorgängen können unvollständige neue Dateien verbleiben. Anbieter müssen dauerhafte Ordnerrechte und Rücklesen unterstützen.

## Nachweise und offene Prüfung

- TypeScript und 237 Vitest-Tests bestanden.
- Synthetische Export-/Import-Rundläufe mit 50, 100, 250 und 500 MiB bestanden.
- Android-Debug-Unit-Tests einschließlich simuliertem Schreibabbruch und Prüfsummenvergleich bestanden.
- Firestore-Regeltest im isolierten Emulator bestanden.
- V46-Debugpaket mit eigener Laborkennung auf dem Android-Emulator gestartet.
- Echte SAF-Anbieter, Netzunterbrechungen und Prozessabbrüche während eines vollständigen Geräte-Workflows sind noch nicht praktisch verifiziert.
- Samsung ausschließlich auf Erreichbarkeit geprüft. Keine Installation, kein Auslesen des Tresors und keine Cloud-Aktivierung durchgeführt. Die reale Bestätigung erfordert V46 auf dem Gerät und eine anschließende nutzerautorisierte Prüfung.

## Release-Kandidat

0.7.28 (46), `tools/play-release/out/Parola-v0.7.28-vc46-P028-SIGNED.aab`.
SHA-256 `004B3106E30C7034CC5C762F3E6CD1EE65124BC1D8D89D6AC6DD1C90FC4843B7`.
Paket, Version, Upload-Zertifikat, Signatur und Quellfingerabdruck geprüft. Keine Veröffentlichung oder produktive Firebase-Änderung.
