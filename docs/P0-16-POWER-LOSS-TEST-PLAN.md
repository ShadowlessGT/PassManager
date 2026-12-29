# P0.16 Plan für physische Stromausfalltests

## Freigabe und Aufbau

Status geplant, nicht ausgeführt. Physische Stromunterbrechungen erfordern eine gesonderte Freigabe. Ausschließlich entbehrliche, separate Android-Testhardware mit synthetischen Daten verwenden. Keine Kundenhardware, kein Samsung des Nutzers, kein Rooting und kein Umgehen der App-Sandbox. Nur geeignete, vom Gerätehersteller unterstützte und sicher betriebene Prüftechnik einsetzen. Ein normaler Prozessabbruch ist kein Stromausfall.

Gerätemodell, Android- und WebView-Version, Dateisystem soweit regulär ermittelbar, Build-Hash, Signatur, freier Speicher und Testgerätekennung dokumentieren. Isolierten Testbuild mit gezielten Phasenmarkern verwenden. Marker enthalten nur Phase und synthetische Lauf-ID. Ein externer Prüfrechner erfasst den Marker und steuert die zugelassene Unterbrechung. Vorab Referenz-Tresore und deren Inhaltsdigests außerhalb des Geräts verschlüsselt sichern.

## Schreibphasen

| Phase | Erwartung nach Wiederanlauf |
|---|---|
| Vor und während Schlüsselableitung/Verschlüsselung | Bisheriger aktiver Tresor und Rückfallkopie bleiben lesbar |
| Vor Öffnen der AtomicFile | Keine Änderung am letzten gültigen Stand |
| Nach Öffnen und während Schreiben | Unvollständiger neuer Stand wird nicht als gültig aktiviert |
| Nach Datei-fsync vor Abschluss | Alter oder vollständig neuer Stand bleibt entschlüsselbar |
| Nach Abschluss vor Verzeichnis-fsync | Kein Verlust aller gültigen Generationen, Ergebnis und Dateisystemverhalten erfassen |
| Nach Verzeichnis-fsync vor Rückleseprüfung | Vollständige Generation oder sichere Rückfallkopie verfügbar |
| Vor und während strikter IndexedDB-Transaktion | Keine teilweise aktivierte Revision oder Outbox |
| Nach IDB-Commit vor UI-Bestätigung | Vollständiger neuer Stand oder überprüfbare Rückfallkopie |
| Während Migration und Master-Passwort-Wechsel | Alter Stand bleibt mit altem Passwort zugänglich, neuer Stand nur bei vollständiger Aktivierung |
| Während Aufbewahrungsbereinigung | Aktiver Stand und geschützte gültige Generationen bleiben erhalten |
| Während Cloud-Upload und vor lokaler Quittierung | Unvollständiger Stand wird nicht aktiviert, Wiederholung bleibt sicher |
| Während Wiederherstellung und OTA-Wechsel | Keine teilweise Wiederherstellung, gültiger Tresor und kompatibler Rollback bleiben verfügbar |

## Durchführung

1. Mit vollständigem synthetischem Tresor einschließlich Bild und Anhang einen geprüften Ausgangsstand herstellen. Einen zweiten Stand mit eindeutig anderen Feldern vorbereiten.
2. Zunächst ohne Unterbrechung jeden Phasenmarker und die Prüfdaten verifizieren. Reale Stromunterbrechung erst nach gesonderter Freigabe und Sicherheitsprüfung des Aufbaus auslösen.
3. Je Phase mindestens zehn unabhängige Läufe mit variierendem Auslösezeitpunkt durchführen. Nach jedem Start ohne automatische Neuerstellung alle angebotenen Generationen prüfen und lokal entschlüsseln.
4. Inhaltsdigest, Eintragszahl, Bild- und Anhangvergleich, aktive Revision, geschützte Kopien und sichtbare Fehlermeldungen erfassen. Weder Passwörter noch Klartext protokollieren. Zusätzlich Startverhalten und Wiederherstellung prüfen.
5. Bei Verlust des letzten gültigen Standes, stiller Neuerstellung oder unvollständigem Erfolg sofort stoppen, Gerät und verschlüsselte Artefakte sichern, Fehler reproduzieren und Korrektur erneut prüfen.

## Abnahme

Jeder Lauf benötigt einen gültigen vorherigen oder vollständig bestätigten neuen Stand und mindestens eine zugängliche geschützte Sicherung. Unklare Ergebnisse gelten als offen. Ergebnisse gelten nur für die getestete Hardware und Firmware. Prozess-Kill-, Emulator- und Platzfehler-Injektion werden getrennt protokolliert und ersetzen diesen Test nicht.
