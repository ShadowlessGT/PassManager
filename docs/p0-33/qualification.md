# P0.33 – Cloud-Einstellungen und V49

## Ausgangsstand

Am Prüfungstag zeigte die Google-Play-API V37 im Produktionskanal, V47 im internen Kanal und V20 im Beta-Kanal als abgeschlossen. Der höchste vorhandene Bundle-VersionCode war 47. V48 aus Commit `18d22d2` war lokal signiert und nicht in Play hochgeladen. Die Abfrage änderte keinen Track.

## Änderungen

- Die bestehende inkrementelle Statusanzeige bleibt erhalten. Der alte Sicherungsstatus und die alte Größenabschätzung erscheinen nur im Legacy-Modus.
- Statusinformationen werden dem angemeldeten Konto zugeordnet. Unbekannte und gesperrte Zustände werden getrennt angezeigt.
- Die redundante Synchronisierungsaktion in der Historie entfällt. Historische Prüfung und Export bleiben erreichbar.
- Technische Aktionen erhalten einheitliche Schaltflächen. Bestehende Insets und mobile Layoutregeln bleiben erhalten.
- Keine Änderung an Synchronisierungsprotokoll, Kryptografie, Firebase-Regeln oder Datenschutzmechanismen.

## Nachweise

- TypeScript erfolgreich, 241 Tests bestanden, ein Test übersprungen.
- Isolierter Firestore-Emulator mit 323 synthetischen Einträgen: je fünf geänderte Objekte bei Anlegen, Bearbeiten und Löschen, Offline-Wiederaufnahme und exakter Inhaltsvergleich erfolgreich.
- Android-Release-Build erfolgreich. Isolierte Debug-App auf Android-Emulator installiert und gestartet. Status- und Navigationsleisten am Startbildschirm visuell geprüft. Die authentifizierte Cloud-Seite wurde dort nicht visuell geprüft.
- Signatur, Upload-Zertifikat, Paketname, Version und eingebettete Web-Assets geprüft. Build-Marker bindet den Kandidaten an den Quellstand.

## Kandidat

`tools/play-release/out/Parola-v0.7.31-vc49-P033-SIGNED.aab`

SHA-256 `FD0CB8161C3B4EE1D1B3442C9E081CA1260066BA79B007A5288524BD8726B674`

V49 ist lokal vorbereitet. Es wurde kein Release veröffentlicht und kein persönliches Gerät verändert. Eine authentifizierte Sichtprüfung auf einem Testgerät und die separate Veröffentlichungsfreigabe stehen aus.
