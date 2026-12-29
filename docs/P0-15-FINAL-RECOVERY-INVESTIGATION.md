# P0.15 – Abschließende Wiederherstellungsuntersuchung

## Ergebnis

Der ursprüngliche Parola-Tresor wurde nicht nachweislich wiederhergestellt. Der Nutzer meldet, dass die angezeigten Kandidaten offenbar vom 29.12. stammen und keine ursprünglichen Passwörter enthielten. Die Anzahl dieser Kandidaten wurde nicht unabhängig erfasst. Ein vollständiger ursprünglicher Stand und dessen Eintragszahl sind unbekannt.

Die ältere PasswordSafe-CSV ist eine konkrete Teilquelle. Der bestehende Parola-Importer wurde lokal im Arbeitsspeicher mit dieser Datei geprüft und ordnete 324 Zeilen zu 324 Einträgen zu, ohne übersprungene Zeilen. 267 Einträge hatten ein primäres Passwortfeld, 131 zusätzliche Felder wurden zugeordnet. Das ist eine Formatprüfung, keine Bestätigung der Aktualität oder Vollständigkeit. Ein separat verschlüsselter Export wurde noch nicht erstellt. Die lokale Passworteingabe für eine vorbereitete Exportprüfung ließ sich in dieser Sitzung nicht zuverlässig bedienen und wurde beendet.

## Umfang und Schutz

Work-PC, Branch main, Ausgangsstand 5cef7f3. Produktionsstand 0.7.20 (37) anhand des historischen Release-Standes 8f2159f und der P0-Berichte untersucht. Keine App-Initialisierung, Installation, Datenlöschung, Cloud-Änderung oder Änderung an Originaldateien. Auf dem Samsung wurden ausschließlich die vier bereits bekannten öffentlich zugänglichen Download-Dateien lesend gehasht und im Speicher geprüft. Keine Passwortwerte ausgegeben oder als Klartext gespeichert. Die App-Sandbox wurde nicht umgangen.

## Native Forensik

Die eingesetzte Notfallaktivität verwendet einen separaten Prozess ohne WebView. Der Code durchsucht app_webview rekursiv bis Tiefe 12 und berücksichtigt dort .log, .ldb und .sst in Verzeichnissen mit der Endung leveldb. Zusätzlich werden passend benannte JSON-Dateien direkt unter no_backup/vault-replica gelesen. Der Reader öffnet keine LevelDB-Engine. Er prüft CRC32C, unterstützt fragmentierte Logs, SSTable-Blöcke und rohe Snappy-Kompression. Formatprüfung verlangt das bekannte v1-Envelope mit 600000 PBKDF2-Iterationen, 16 Byte Salt, 12 Byte Nonce und ausreichend langem Ciphertext. Erst erfolgreiche AES-GCM-Entschlüsselung mit passendem Passwort und gültigem Inhalt bestätigt einen Kandidaten.

Die Suche ist unvollständig. Andere App-Verzeichnisse, SQLite-IndexedDB, externe Blob-Dateien, unbekannte Serialisierungen, abweichende Dateinamen und andere Envelope-Versionen werden nicht allgemein untersucht. Die Erkennung sucht nach bestimmten JSON-/V8-Feldmustern und hat Längen- und Blockgrenzen (unter anderem 4096 Zeichen für ein JSON-Muster und 64 MiB für Blöcke bzw. native Kopien). Beschädigte oder abgeschnittene Records können weitere Funde derselben Datei verhindern. Gelöschte bzw. kompaktierte Daten können fehlen. Die Dateisuche wertet Sequenznummern, Tombstones und Manifest nicht als konsistenten Datenbankzustand aus. Übersprungene Quellen werden nur teilweise gezählt. Ein fehlender Treffer beweist deshalb keine Abwesenheit.

Das angezeigte Datum stammt aus updatedAt im Envelope, bei nativen Kopien ergänzt die Herkunft den Dateinamen. Es ist kein verifizierter Dateiänderungszeitpunkt und nicht durch GCM authentifiziert. Ein formal erkannter, aber nicht entschlüsselbarer Kandidat bleibt von einem fehlenden oder unlesbaren Datensatz zu unterscheiden. Falsches Passwort und beschädigter Ciphertext können dieselbe Fehlermeldung ergeben.

## Firebase und Cloud

Das autorisierte, aus vorhandener Projektdokumentation bekannte Google-Konto wurde über Firebase Auth nachgeschlagen. Die zwei Schreibweisen derselben Gmail-Adresse ergaben zusammen eine UID. Für diese UID lieferte der direkte Firestore-Lesezugriff auf vaults/{uid} HTTP 404 und die generations-Unterkollektion null Dokumente. Es wurden keine fremden Konten aufgelistet. Die aktuelle CLI-Anmeldung beweist keine historische App-Anmeldung. Weitere frühere Nutzerkonten sind ohne belegte Zuordnung offen.

Die Datenbankmetadaten meldeten deaktiviertes Point-in-Time-Recovery und 3600 Sekunden Aufbewahrung. earliestVersionTime lag am 29.12.2026, 08:08 UTC. Damit war kein Stand vom 27./28.12. über diesen Mechanismus erreichbar. Die Backup-Liste für alle Standorte lieferte null Backups. Diese Befunde gelten für das abgefragte Projekt und den Prüfzeitpunkt. Frühere externe Exporte sind damit nicht ausgeschlossen. Die historische App speicherte je UID den aktuellen Stand. Der neuere Code legt bei Überschreibung vorherige Stände in generations ab. Die Existenz dieser Funktion beweist keine tatsächlich angelegten Generationen.

Google Drive wurde nach Parola, PassManager, PasswordSafe, Passwortmanager und Vault gesucht. Die explizite Papierkorbsuche nach Parola und PasswordSafe lieferte keine Treffer. Ohne relevante Dateien konnte keine Versionshistorie geprüft werden. Generische Suchbegriffe wie Sicherung lieferten unspezifische Treffer. OneDrive wurde im lokal synchronisierten Ordner anhand relevanter Namen geprüft, ohne Treffer. Die Webansicht verlangte Anmeldung. Online-Papierkorb und nicht synchronisierte Versionshistorien bleiben offen. Die Nutzerfreigabe für lesenden Zugriff liegt vor.

## Rechner

Auf dem Work-PC wurden Downloads, Dokumente, Desktop und der OneDrive-Synchronisationsordner gezielt nach relevanten Namen und Sicherungsbezeichnungen durchsucht. Es wurden keine zusätzlichen passenden Exporte identifiziert. Die lokalen File-History-Standardpfade waren nicht vorhanden. Externe oder anders konfigurierte Sicherungsziele wurden nicht vollständig untersucht. Es erfolgte kein vollständiger Laufwerksscan.

Der Privat-PC TAMERBAHAR-PC war über den Bridge-Tunnel nicht erreichbar. Der Pfad N:\Shadowless Studios\Apps\PassManager war auf dem Work-PC nicht verfügbar. Untersuchung des Privat-PCs und seiner Sicherungen bleibt offen. Ein erneuter Verbindungsaufbau der privaten Bridge und die gezielte Suche in Downloads, Dokumenten, Backup- und Synchronisationsordnern sind der nächste Schritt.

## Samsung-Downloads

Alle vier Dateien waren lesbar. Die SHA-256-Werte wurden aus den unveränderten Quelldateien berechnet. Sie belegen die bei dieser Prüfung gelesenen Bytes. Ohne frühere Vergleichswerte beweisen sie keine historische Unversehrtheit.

| Datei | Bytes | SHA-256 |
|---|---:|---|
| PasswordSafe_2026-11-15-1432.db | 19542016 | b2a7edd3ef20f37b98c8867e6ca90b35c9ca7e167670621204faa8aea24568f7 |
| PasswordSafe_2026-11-13_19-00-14.csv | 47593 | 92c629ceddc39c75bfda12e0431907ad269b6b2fa1e19034a7d384b87e83b4c9 |
| PasswordSafe_2024-09-30-0132.db | 14256128 | 73d581a3792df1441bcf142242475f6156c7c54280a1e3229d31d903730b9301 |
| PasswordSafe_2023-06-28.db | 8976384 | 57e2b298d1d70ba8f8030d0da4e3a3bc87852b2f0cbcc99a5fc510ba4e6d65cf |

Die .db-Dateien besitzen keine SQLite-, PWS3- oder KDBX-Kennung. Das ist mit SQLCipher vereinbar, bestätigt das Format jedoch nicht. Parola enthält einen nativen schreibgeschützten SQLCipher-Importer für Versionen 4, 3 und 2 mit relationalem Mapping. Die Prüfung erfordert das ursprüngliche PasswordSafe-Passwort und eine erfolgreiche Datenbanköffnung. Eintragszahlen und ältester/neuster gültiger DB-Stand sind unbekannt. Dateinamen legen Daten nahe, belegen sie nicht.

Die CSV ist UTF-8 mit Semikolon und 31 Spalten. 324 nichtleere Datenzeilen wurden durch den tatsächlichen Parola-Importer in 324 Einträge abgebildet. Die Datei ist Klartext und muss geschützt bleiben. Der neueste bestätigte lesbare Fremdexport ist nach Dateiname vom 13.11.2026. Die .db vom 15.11. ist neuer benannt und hat noch ungeprüften Inhalt. Die CSV ist die derzeit bestgeprüfte Quelle für eine separate verschlüsselte Sicherung. Originale unverändert lassen.

### Sicherer späterer Import

Auf einem vertrauenswürdigen separaten Parola-Testprofil zunächst die CSV lokal über den bestehenden Importdialog prüfen. Vorschau auf Zuordnung und Zusatzfelder kontrollieren. Einen separaten Tresor mit neuem lokal eingegebenem Master-Passwort verwenden. Anschließend als neue .parola-Datei außerhalb synchronisierter Ordner exportieren und mit demselben Passwort erneut öffnen und die Eintragszahl prüfen. Kein Import in den produktiven Tresor ohne Freigabe. Die .db-Dateien einzeln über den nativen PasswordSafe-Import mit dem ursprünglichen PasswordSafe-Passwort prüfen. Bei mehreren Quellen Überschneidungen erst nach lokaler Prüfung manuell entscheiden. Für die ursprünglichen .db-Dateien wurde keine Entschlüsselung bestätigt.

## Fehleranalyse

Nachgewiesene Codeeigenschaften und Fehler im Produktionsstand

- IndexedDB.open kann bei fehlender Datenbank einen Store neu anlegen. Der Start setzt hasVault zunächst auf false. Bei einem Lesefehler setzt der catch-Zweig eine Fehlermeldung und beendet den Ladezustand, ohne einen eigenen gesperrten Wiederherstellungszustand zu setzen. Dadurch kann die Erstellungsansicht erscheinen.
- Ein dauerhaft fehlschlagender erneuter Lesezugriff bricht die Einrichtung ab. Liefert ein späterer Zugriff jedoch keinen current-Datensatz, kann die Einrichtung einen leeren Tresor schreiben. Die alte unbedingte Schreiboperation prüft vorhandene Snapshots und Rückfallkopien nicht als Einrichtungssperre.
- Die alte Cloud-Wiederherstellung speichert den bisherigen current als previous-before-cloud-restore und löscht snapshot:-Schlüssel. Bei wiederholter Wiederherstellung kann die einzelne Rückfallkopie ersetzt werden. Snapshot-Rotation entfernt ältere Schlüssel gemäß Aufbewahrungsgrenze. Passwortwechsel und aktivierte Selbstzerstörung können weitere lokale Kopien löschen. Eine tatsächlich aktivierte Selbstzerstörung ist nicht belegt.
- Der aktuelle Code unterscheidet recovery/corrupt/fresh, sperrt Neuanlage bei vorhandenen Schlüsseln und erhält zusätzliche Rückfallkopien. Diese späteren Schutzmaßnahmen rekonstruieren bereits verlorene Daten nicht.

Reproduzierbarer möglicher Ablauf

Der synthetische Regressionstest simuliert einen gefüllten verschlüsselten Tresor, fehlenden current, einen leeren neu erzeugten Tresor und anschließende Snapshot-Wiederherstellung. Bei erhaltenem Snapshot ist dessen Entschlüsselung und Rückgewinnung möglich. Ein weiterer Test sperrt die Neuanlage bei vorhandener Rückfallkopie. Die Tests belegen die technischen Bedingungen in einem Testdouble, keinen konkreten Ablauf auf dem Samsung.

Ursache und Grenzen

Hoher Speicherverbrauch und LOW_MEMORY-Prozessabbrüche können unterbrochene Abläufe erklären. Sie beweisen weder eine Löschung noch eine Beschädigung von IndexedDB. Ein fehlender current-Datensatz, ein Speicherfehler mit späterem leerem Leseergebnis, Browser-Speicherbereinigung und Datenbankbeschädigung bleiben mögliche Ursachen. Der konkrete ursprüngliche Auslöser ist mangels damaliger Datenbank- und Ereignisaufzeichnung nicht nachgewiesen.

Neuanlage und nachfolgende Wiederherstellungen können frühere current- und Snapshot-Referenzen ersetzen oder löschen. Alte verschlüsselte LevelDB-Reste können vor Kompaktierung noch existieren. Ob sie auf dem Gerät vorhanden und mit dem ursprünglichen Passwort lesbar sind, ist unbekannt. Die gemeldeten neueren leeren Kandidaten beweisen keinen vollständigen Verlust aller historischen Bytes. Es wurde kein weiterer Android-Zugriff außerhalb des unterstützten Notfallmodus vorgenommen.

## Prüfung und offene Schritte

Die bestehenden synthetischen Tests storageRecovery, passwordSafeDb, passwordSafeRelational und importer bestanden mit 25 Tests. Die lokale CSV-Zuordnung wurde zusätzlich mit den tatsächlichen Daten ohne Ausgabe der Inhalte geprüft. Es liegt noch kein separat verifizierter .parola-Export vor. Die Wiederherstellung des ursprünglichen Parola-Tresors bleibt unbestätigt.

Priorität haben der separate verschlüsselte CSV-Export, die lokale Passwortprüfung der neueren .db und die Untersuchung des Privat-PCs. Online-OneDrive-Historie und Papierkorb benötigen eine angemeldete Sitzung. Weitere Firebase-UIDs benötigen eine belegte autorisierte Kontozuordnung. Vor einem weiteren Android-Update ist eine ausdrückliche Freigabe erforderlich.
