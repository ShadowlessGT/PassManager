# P0 Tresorwiederherstellung und Speichersicherheit

## Vorfall und Rettungsstand

Die ursprünglichen Passwörter sind bisher nicht wiederhergestellt. Ein endgültiger Verlust ist ebenfalls nicht nachgewiesen. Keine Änderung, Installation, Löschung oder Entsperrung am Produktionsgerät wurde für diese Untersuchung ausgeführt.

Lesende ADB-Diagnose am verbundenen SM-S928B ergab Android 17, Parola 0.7.20 (37), WebView 159.0.8154.107 und 14 GB freien Speicher auf /data bei 97 % Belegung. Die Prozesshistorie enthält wiederholte LOW_MEMORY-Ereignisse am 28.12. Die verfügbaren, auf die App-UID begrenzten Logcat-Einträge enthielten bei der Prüfung keine Treffer für QuotaExceededError, IndexedDB, UnknownError, InvalidStateError, SQLiteDatabaseCorruptException oder ENOSPC. Der Logpuffer ist begrenzt. Aus fehlenden Treffern folgt keine Entwarnung.

In den zugänglichen Download- und Dokumentverzeichnissen des Geräts sowie den vorhandenen lokalen Standardordnern des Work-PC wurden keine .parola-Dateien gefunden. Andere Ordner, synchronisierte Konten und externe Geräte können weitere Sicherungen enthalten. Es wurde kein privater App-Speicher ausgelesen. Android verhindert den direkten Zugriff auf die Produktionsdatenbank. Die Cloud wurde ohne Benutzeranmeldung nicht abgefragt. Parola Ultra belegt keinen vorhandenen Backup-Datensatz.

## Codebefunde und Hypothesen

| Hypothese | Befund und Grenze |
| --- | --- |
| IndexedDB nicht erreichbar | Der frühere Startpfad konnte bei Lesefehlern wie eine neue Einrichtung aussehen. Der neue Start unterscheidet vorhandene, fehlende, beschädigte und unlesbare Daten. Synthetische Tests prüfen diese Zustände. Ein Fehler auf dem Gerät ist damit nicht bewiesen. |
| Fehlendes current | Vorhandene Snapshot- oder Wiederherstellungsschlüssel blockieren die Neuerstellung. Eine native Generation ohne current blockiert sie ebenfalls. |
| Quota und Prozessabbruch | IndexedDB-Transaktionen warten auf completion. Android speichert zusätzliche verschlüsselte Generationen über AtomicFile und prüft die geschriebenen Bytes. Die tatsächliche Ursache eines Prozessabbruchs während eines Schreibvorgangs ist offen. |
| Restore | Der frühere Code löschte Snapshots beim Restore und ersetzte die einzige Rückfallkopie. Der neue Pfad erhält Snapshots und archiviert die vorherige Rückfallkopie. Wiederholter Restore wird synthetisch geprüft. |
| Master-Passwort-Wechsel | Alte lokale Schlüsselkopien werden nach Rotation entfernt. Native Kopien werden nach Speicherung des neuen Schlüssels nach Salt bereinigt. Ein Bereinigungsfehler wird gemeldet. Externe Sicherungen behalten ihr ursprüngliches Passwort. |
| Gleichzeitige Schreibzugriffe | Lokale Änderungen werden serialisiert und gegen den zuletzt geöffneten verschlüsselten Stand geprüft. Cloud-Transaktionen prüfen die Revision und UID. Abweichende Cloud-Stände stoppen automatische Uploads. |
| Biometrie und Selbstzerstörung | Biometrie entschlüsselt denselben Tresor. Die optionale Selbstzerstörung löscht nach fehlgeschlagenen AES-GCM-Prüfungen lokale Daten. Beschädigung und falsches Passwort können dabei gleich aussehen. Diese Funktion ist ein verbleibendes Datenverlustrisiko. Ob sie beim Vorfall aktiv war, ist unbekannt. |
| Origin, WebView, APK und OTA | IndexedDB ist an den Origin gebunden. Ein Origin-Wechsel kann einen leeren Speicher sichtbar machen. Kein historischer Origin-Wechsel oder ursächliches Update ist nachgewiesen. Native Kopien liegen außerhalb des WebView-Origins. |
| Cloud und Kontowechsel | UID-gebundene Serverabfragen und Revisionsprüfung verhindern versehentliches Überschreiben durch andere Konten oder Geräte. Neue Uploads bewahren den vorherigen verschlüsselten Stand als Generation. Alte Sicherungen werden unverändert gelesen. |
| Android-Backup | allowBackup ist deaktiviert. Die vorhandenen Ausschlussregeln verhindern die erwartete automatische Sicherung. Ein früheres autorisiertes Gerätebackup bleibt zu prüfen. |
| Google Drive und OneDrive | Dateiexporte können in diesen Zielen liegen. Für die Prüfung ist eine autorisierte Anmeldung oder eine bereitgestellte .parola-Datei erforderlich. |

## Speicherarchitektur

IndexedDB bleibt zunächst der aktive Speicher. Auf Android werden gefüllte Tresorstände zusätzlich als verschlüsselte, atomare Dateien im app-privaten noBackupFilesDir gespeichert. Diese Dateien sind unabhängig von IndexedDB und werden nach dem Schreiben byteweise geprüft. Bis zu 30 lesbare Generationen je Salt bleiben erhalten. Unlesbare Dateien werden nicht automatisch entfernt. Leere Tresore erzeugen keine neue native Generation. Native Kopien schützen gegen WebView-Speicherverlust, jedoch nicht gegen Deinstallation, Geräteverlust oder vollständigen Verlust der App-Daten.

Die Migration erfolgt nach erfolgreicher Entschlüsselung eines bestehenden Tresors. Der IndexedDB-Bestand bleibt erhalten. Ein Fehler der Zusatzsicherung wird angezeigt. Das ist eine zusätzliche Wiederherstellungsebene, keine vollständige Ablösung von IndexedDB. Lokale automatische Snapshots sind standardmäßig aktiv, sofern keine gespeicherte Deaktivierung vorliegt.

Die native Ebene benötigt ein APK mit dem neuen Plugin. Ein OTA-Bundle allein installiert das Plugin nicht. Auf älteren APKs bleibt der bisherige IndexedDB-Speicher aktiv.

Cloud-Automatik erfordert eine bestätigte manuelle Sicherung und anschließende ausdrückliche Aktivierung pro UID. Der Serverstand muss weiterhin der zuletzt verifizierten Revision entsprechen. Leere Tresore werden nicht hochgeladen. Frühere Cloud-Generationen werden in einer UID-gebundenen Untercollection erhalten. Die Oberfläche liest die neuesten 30. Die serverseitigen Regeln müssen vor einem Release geprüft und bereitgestellt werden. Eine automatische Cloud-Aufbewahrungsbereinigung ist noch nicht eingerichtet.

## Prüfung und Release

Automatisierte Vitest-Tests und isolierte Browser-Recovery-QA verwenden ausschließlich synthetische Daten. Die neuen Tests prüfen die Zustandserkennung, Fehlerweitergabe und den Erhalt von Snapshots bei wiederholtem Restore. Die Browser-QA prüft falsches Passwort, schreibgeschütztes Öffnen, Hintergrundsperre und Kontowechsel.

| Szenario | Ergebnis |
| --- | --- |
| Speicherfehler, fehlendes current, beschädigtes current | Synthetische Storage-Tests bestanden |
| Veralteter Schreibstand, wiederholter Restore | Synthetische Storage-Tests bestanden |
| Falsches Master-Passwort, ältere Sicherung, Offline-Lesen | Kryptografie- und Browser-Tests bestanden |
| Kontowechsel während Entschlüsselung | Isolierte Browser-QA bestanden |
| Master-Passwort-Wechsel, Cloud-Konflikt | Bestehende Richtlinien- und Kryptografietests bestanden, vollständiger Gerätetest offen |
| Leerer Restore, fehlgeschlagene Cloud-Sicherung | Schutzpfade im Code vorhanden, Ende-zu-Ende-Test offen |
| Voller Gerätespeicher, Prozessabbruch, Neustart | Android-Integrationstest offen |
| WebView-, APK- und OTA-Update, native Migration | Android-Integrationstest offen |
| Unterschiedliche Geräte und Cloud-Generationen | Firestore-Emulator- und Gerätetest offen |

Offen sind belastbare Android-Gerätetests für vollen Speicher, Prozessabbruch, Neustart, WebView-/APK-/OTA-Update und native Rotation. Der Android-Build benötigt den Kotlin-Gradle-Plugin-Download 2.2.20. Ohne verfügbaren Download ist die native Kompilierung nicht verifiziert. Firebase-Regeln und Cloud-Generationen müssen mit Emulator und autorisiertem Testkonto geprüft werden. Es wurde kein Release veröffentlicht. Der ursprüngliche OTA-Signaturschlüssel fehlt laut Vorfallbericht.

Vor weiteren Maßnahmen vorhandene verschlüsselte Dateien unverändert sichern. Im Notfallzugriff jede Quelle mit ihrem ursprünglichen Master-Passwort schreibgeschützt prüfen. Keine automatische Wiederherstellung ausführen. Für die tatsächliche Rettung müssen die ursprünglichen Einträge identifiziert und vom Nutzer bestätigt werden.
