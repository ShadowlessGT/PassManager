# P0.12 Signiertes Notfallupdate

## Stand

Der Produktions-Tresor wurde nicht wiederhergestellt. Das Samsung blieb unverändert. Es wurden keine App-Daten gelöscht, keine Cloud-Daten überschrieben und keine Veröffentlichung oder Play-Console-Uploads durchgeführt.

Der lokale Build enthält den Notfallpfad. Eine mit dem Google-Play-App-Signaturschlüssel kompatible Produktionsdatei liegt noch nicht vor. Das lokale Upload-Zertifikat ist für ein direktes Update ungeeignet. Die vorhandene DPAPI-Konfiguration für die Upload-Signierung fehlt auf diesem Work-PC. Die Signaturvorbereitung wurde deshalb ohne Änderung eines Schlüssels abgebrochen.

## Build und Identität

- Paket `com.shadowlessstudios.passwordmanager`
- Notfallvariante `0.7.21-emergency`, VersionCode 38, gegenüber installiertem VersionCode 37
- Die Verfügbarkeit von VersionCode 38 in allen Play-Tracks muss vor einem Upload in der Play Console geprüft werden.
- Installiertes APK, über lesenden öffentlichen APK-Zugriff geprüft, Signer SHA-256 `677E7AE6498F5F38513636C8189A104DF7B266C957B5216E38E721C171F98DD6`
- Lokaler Alias parola, Zertifikat SHA-256 `A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43`. Die öffentliche Zertifikatsliste wurde ohne Keystore-Integritätsprüfung gelesen. Der Fingerabdruck entspricht der bisherigen Upload-Identität im Projekt. Es wurde kein privater Schlüssel ausgelesen.
- Die Zertifikate stimmen nicht überein. Ein APK mit dem lokalen Upload-Schlüssel würde ohne passende Signaturhistorie das installierte Play-APK nicht aktualisieren. Google Play signiert ausgelieferte APKs mit dem App-Signaturschlüssel.

Lokale, nicht veröffentlichte Artefakte

| Datei | SHA-256 | Status |
| --- | --- | --- |
| `android/app/build/outputs/apk/emergency/app-emergency-unsigned.apk` | `0A012367B9301536695FEA155826D2DB1C6364E70447DDF48C987516C7733148` | Unsigned, nicht installierbar |
| `android/app/build/outputs/bundle/emergency/app-emergency.aab` | `4AE8AF2677F0C0A6645F9723647CC0EF12AB3A6CC0B7CD09E5E4AC9992DC8E3C` | Unsigned, für spätere Upload-Signierung |
| `android/app/build/outputs/forensic-test/emergency-test-debug-key-v4.apk` | `1EC8656856BAFD61CEEA9FD4C0E5002D33C3034FF3F1A8D00B9B71152612A98C` | Nur mit Debug-Schlüssel signiertes Test-APK, für das Samsung ungeeignet |

Die Hashes gelten für den hier erzeugten Build. Ein neuer Build kann andere Hashes ergeben. `scripts/sign-emergency-play-bundle.ps1` nutzt ausschließlich eine vorhandene, lokal bereitgestellte DPAPI-Upload-Konfiguration und überprüft das Zertifikat. Ohne diese Konfiguration wird nichts signiert. Zugangsdaten gehören weder in das Repository noch in den Chat.

## Notfallstart

Der Build-Typ emergency entfernt die normale MainActivity sowie Provider, Services und Receiver aus dem gemergten Manifest. Als Launcher bleibt ausschließlich der native Notfallzugriff. Es gibt keine Internet-Berechtigung, keinen WebView-Start und keine automatische Cloud-Sicherung. Es werden keine Tresore erstellt, migriert, rotiert oder wiederhergestellt.

Die native Suche liest vorhandene LevelDB-Logs, Tabellen und native Kopien. Kandidaten bleiben getrennt erhalten. Die Auswahl beginnt mit einem Platzhalter. Datum und Herkunft werden angezeigt, das Datum ist nicht authentifiziert. Erst die lokale Passwortprüfung bestätigt AES-GCM und zeigt Eintragsnamen sowie Eintrags- und Kategorienanzahl. Ein falsches Passwort löst keine Löschung aus. Die Vorschau wird beim Verlassen gesperrt.

Der verschlüsselte Export verwendet den Android-Dokumentdialog mit zufälligem Dateinamen und verweigert nicht leere beziehungsweise nicht überprüfbare Ziele. Die Originalquellen werden nicht verändert. Ein endgültiger Import ist im Notfallmodus nicht vorgesehen.

## Prüfungen

- Android-Build für APK und AAB sowie Android-Unit-Tests bestanden.
- Synthetisches Update auf einem dedizierten Android-35-AVD von VersionCode 37 auf 38 mit gleicher Testsignatur bestanden.
- Mehrere ältere und leere Kandidaten blieben nach dem Update auffindbar und lokal entschlüsselbar.
- Falsches und richtiges Passwort, Kandidatenauswahl, Exportabbruch, zwei separate verschlüsselte .parola-Exporte und Neustart bestanden.
- Das gemergte APK-Manifest enthält nur die Notfallaktivität als Einstieg und keine Internet-Berechtigung. Die Normalaktivität und die üblichen Hintergrundkomponenten fehlen.
- Der Emulator verwendet synthetische Daten und eine Debug-Testsignatur. Der Test belegt keine Play-Signaturkompatibilität und keine Vollständigkeit der Produktionsdaten.
- Die Suchgrenzen aus P0.11 bleiben bestehen, insbesondere externe IndexedDB-Blobs, unbekannte Formate und bereits komprimierte oder überschriebene Datensätze.

## Vorgesehener privater Installationsweg

Ein eingeschränkter interner oder geschlossener Play-Testtrack derselben App ist der geeignete Kandidat. Dazu die vorhandene Upload-Identität lokal sicher bereitstellen, VersionCode und App-Signatur in der Play Console prüfen und die berechtigten Tester eingrenzen. Ein Track-Release macht das Bundle für seine Tester verfügbar und benötigt eine gesonderte Entscheidung. Es wurde keiner angelegt oder veröffentlicht.

Internal App Sharing signiert APKs mit einem eigenen Testzertifikat. Dieser Weg ist für die vorhandene Produktionsinstallation ungeeignet. Siehe [Google Play App Signing](https://developer.android.com/studio/publish/app-signing), [interne Tests](https://support.google.com/googleplay/android-developer/answer/9845334) und [Internal App Sharing](https://support.google.com/googleplay/android-developer/answer/9844679).

Vor einer Installation am Samsung müssen die tatsächlich von Play signierte Version, ihre Signatur beziehungsweise Signaturhistorie, der VersionCode und die Testerzuordnung geprüft werden. Keine Deinstallation durchführen. Die Installation erfordert eine ausdrückliche Freigabe des Nutzers.

## Lokaler Ablauf nach gesonderter Freigabe

1. Play-Update über den geprüften privaten Track beziehen. Den Notfallzugriff öffnen.
2. Kandidaten anhand von Herkunft und Datum einzeln auswählen. Der neueste Stand kann leer sein.
3. Das ursprüngliche Master-Passwort ausschließlich am Gerät eingeben.
4. Die schreibgeschützte Vorschau und Anzahl prüfen. Einen vollständigen Stand vom 28.12., danach 27.12. oder älter bevorzugen.
5. Den bestätigten Stand als separate verschlüsselte .parola-Datei exportieren und sicher aufbewahren. Originale erhalten.
6. Einen Import in einen aktiven Tresor erst nach gesonderter Bestätigung planen. Die Rettung gilt erst als erfolgreich, wenn der Nutzer seine ursprünglichen Einträge lokal identifiziert und separat gesichert hat.
