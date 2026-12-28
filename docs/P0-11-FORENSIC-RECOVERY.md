# P0.11 Forensische Wiederherstellung

## Ergebnis

Die ursprünglichen Produktionsdaten wurden nicht wiederhergestellt. Das betroffene Samsung wurde während P0.11 nicht verändert. Es gab keine Installation, Entsperrung, Löschung, Cloud-Überschreibung oder Veröffentlichung auf dem Produktionsgerät beziehungsweise im Produktionsdienst.

## Nativer Notfallzugriff

Die separate Android-Aktivität läuft im Prozess `:vault_recovery` ohne WebView oder Capacitor-Initialisierung. Sie liest vorhandene Dateien aus dem eigenen `app_webview`-Bereich und den nativen Tresorkopien. Sie öffnet keine LevelDB-Engine. Die Quellen werden nicht migriert, bereinigt oder neu angelegt. Nur ein ausdrücklich gewählter Dokumentexport schreibt eine verschlüsselte Kopie an das vom Nutzer gewählte Ziel.

Der Reader prüft CRC32C von LevelDB-Logrecords und Tabellenblöcken, unterstützt fragmentierte Logs, SSTables und rohe Snappy-Blöcke. Er sucht nach den bekannten V8-serialisierten Envelope-Feldern. Kandidaten werden auf Format und Base64-Längen geprüft. Erst eine erfolgreiche AES-GCM-Prüfung mit dem ursprünglichen Passwort bestätigt den verschlüsselten Inhalt. Angezeigt werden Herkunft, gespeichertes Datum und die Anzahl der Einträge nach erfolgreicher Prüfung. Das Datum ist nicht durch GCM authentifiziert. Passwörter und entschlüsselte Inhalte werden nicht protokolliert oder exportiert.

Die Suche ist bewusst begrenzt. Sie unterstützt die bekannten V8-Feldkodierungen und höchstens 100 Kandidaten, Blöcke bis 64 MiB und Verzeichnistiefen bis 12. Externe IndexedDB-Blobs, unbekannte Chromium-Formate, beschädigte oder bereits überschriebene Blöcke und nicht mehr vorhandene Daten können fehlen. Ein Kandidat kann aus historischen, bereits logisch gelöschten LevelDB-Daten stammen. Eine vollständige Rekonstruktion aller Generationen wird nicht zugesichert.

## Wiederherstellbarkeit

Eine Wiederherstellung ist möglich, wenn ein vollständiger verschlüsselter Envelope in einem erhaltenen aktuellen Datensatz, Snapshot, Rückfallbestand, Export oder autorisierten Cloud-Backup existiert und das zugehörige ursprüngliche Master-Passwort bekannt ist. Gültige CRCs allein beweisen keine GCM-Integrität. Bei bereits kompaktierten oder überschriebenen LevelDB-Daten können frühere Werte fehlen. Große ausgelagerte IndexedDB-Werte werden von diesem Reader noch nicht rekonstruiert.

Die Produktionsversion besitzt den neuen Notfallzugriff noch nicht. Android erlaubt keinen Zugriff auf deren privaten Speicher durch eine andere normale App oder ADB. Ohne vorhandenen Export beziehungsweise autorisierte Cloud-Anmeldung kann die vorhandene Installation hier nicht forensisch ausgelesen werden. Eine signierte, kompatible Aktualisierung wäre ein gesonderter Eingriff und wurde nicht durchgeführt. Vor einer solchen Entscheidung müssen Signatur, Version, Updatepfad und Gerätezustand geprüft werden. Ein Update auf dem Produktionsgerät ist ausdrücklich nicht freigegeben.

## Firebase

Die separate Browser-Recovery kann nach autorisierter Anmeldung den aktuellen UID-gebundenen Datensatz und bis zu 30 ältere Generationen lesen. Sie zeigt die angemeldete UID und den serverseitigen Zeitpunkt an. Es wurde kein Produktionskonto abgefragt. Frühere UID-Zuordnungen lassen sich ohne autorisierte Anmeldung der jeweiligen Konten oder ausdrücklich freigegebene administrative Metadaten nicht feststellen. Auth-Tokens werden nicht aus WebView-Dateien extrahiert. Ultra ist kein Nachweis für eine Sicherung.

## Reproduzierbare Prüfung

- Android Studio JBR und SDK mit `scripts/build-android-forensic.ps1 -UnitTests` verwenden. Der ursprüngliche Build scheiterte an fehlenden lokalen Abhängigkeiten und nicht gesetztem JAVA_HOME/ANDROID_HOME. Nach regulärer Online-Auflösung der Gradle-Abhängigkeiten gelangen Debug-Build und Unit-Tests auch offline mit den unveränderten Projektversionen.
- `npm test -- --maxWorkers=2` prüft den synthetischen Fehlerablauf. Die alte Fehlklassifizierung und das Überschreiben werden im Test simuliert. Der neue Pfad blockiert Neuerstellung bei erhaltenen Wiederherstellungspunkten.
- Für einen frischen, dedizierten AVD mit Namen `parola-forensic-*` kann `python scripts/test-forensic-emulator.py emulator-PORT` verwendet werden. Das Skript verlangt einen Emulator und eine noch nicht installierte Parola-App. Es installiert ausschließlich das Debug-APK, dessen Fixture-Aktivität im Release fehlt. Es deaktiviert Netzwerk im Test-AVD und simuliert APK-Ersetzung und normalen WebView-Start.
- Auf Android 35 wurden zwei echte, synthetische WebView-LevelDB-Kandidaten gefunden. Beide wurden mit AES-GCM geöffnet, mit einem beziehungsweise null Einträgen. Nach APK-Ersetzung mit derselben Signatur und Version sowie nach normalem WebView-Start waren weiterhin zwei Kandidaten lesbar. Dies ist ein begrenzter Test und deckt keinen Wechsel der Android-/WebView-Version oder APK-Signatur ab.

## Risiken

Auch eine reguläre APK-Aktualisierung kann durch App-Code, Provider, WebView-Initialisierung, OTA-Mechanismen oder geänderte Origins Auswirkungen auf den Speicher haben. Die Android-Paketersetzung behält üblicherweise App-Daten bei. Ein normaler WebView-Start kann IndexedDB öffnen oder initialisieren und LevelDB kann unabhängig kompaktieren. Deshalb zuerst den separaten Notfallpfad verwenden, sofern er in einer autorisierten, signierten Version verfügbar ist. Die Emulatorbeobachtung ist keine Garantie für das Produktionsgerät.
