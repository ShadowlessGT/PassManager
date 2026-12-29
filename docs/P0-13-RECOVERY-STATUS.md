# P0.13 Wiederherstellung

Die Emergency-Variante aus P0.12 bleibt unverändert. Eine Wiederherstellung des ursprünglichen Tresors ist bislang nicht bestätigt. Das Produktionsgerät wurde in P0.13 nicht verändert.

## Signierung

Der angegebene Keystore ist erreichbar. Sein öffentliches Zertifikat für den Alias parola entspricht der bisherigen Upload-Identität. Das installierte Play-APK hat ein anderes Signaturzertifikat. Siehe [P0.12](P0-12-EMERGENCY-RECOVERY.md) für Fingerabdrücke und synthetische Tests.

Die lokale DPAPI-Konfiguration fehlte. `scripts/prepare-emergency-signing.ps1` bietet eine lokale Passworteingabe an, erstellt die benutzergebundene DPAPI-Konfiguration und signiert und prüft das vorhandene AAB. Die Passwörter werden lokal eingegeben und nicht an den Chat übertragen. Eine vorhandene Konfiguration wird nicht überschrieben. Das signierte Bundle wird lokal abgelegt.

Aufruf in Windows PowerShell im Projektordner:

```powershell
powershell.exe -NoProfile -STA -File .\scripts\prepare-emergency-signing.ps1
```

Die lokale Statusdatei `%LOCALAPPDATA%\ParolaEmergencySigning-status.txt` enthält ausschließlich WAITING, FAILED oder SIGNED. SIGNED bestätigt die Upload-Signatur, keine Kompatibilität eines direkt installierbaren APK.

## Privater Installationsweg

Google Play App Signing signiert ausgelieferte APKs mit dem App-Signaturschlüssel. Die Upload-Signatur allein ermöglicht kein Update der vorhandenen Installation. Für den internen Test müssen die Play-Console-Zugriffsrechte, der freie VersionCode, die Testerzuordnung und die App-Signatur geprüft werden. Auf diesem Rechner war kein gcloud-Zugang verfügbar. Der Browser zeigte keine angemeldete Entwicklerkonsole. Es wurde kein Release hochgeladen oder aktiviert.

Nach Verfügbarkeit eines internen Play-Releases sind Signaturkompatibilität und Updatepfad zu prüfen. Vor der Installation ist die ausdrückliche Nutzerfreigabe erforderlich. Kein Entfernen der App, kein Löschen ihrer Daten. Die Risiken aus P0.12 bleiben bestehen, insbesondere können fehlende oder überschriebene Datensätze nicht garantiert wiederhergestellt werden.

Erst nach lokaler Entschlüsselung und separatem verschlüsseltem Export eines vom Nutzer als ursprünglich erkannten Tresors ist das Rettungsziel erreicht.

## Signierungsprüfung

Die gemeldete Zeile 90 der Fassung 942a1f8 ruft `ConvertFrom-SecureString` auf. Der vorherige Fehler in Zeile 47 betraf `ConvertTo-SecureString`. Beide gehören zu `Microsoft.PowerShell.Security`. Die benötigten Module werden jetzt ausdrücklich aus der Windows-PowerShell-Installation geladen. Die früheren Meldungen enthielten den ursprünglichen Befehlsnamen nicht separat.

`scripts/test-emergency-signing.ps1` prüft die Befehlsauflösung und führt mit Windows PowerShell 5.1 einen isolierten Gesamttest aus. Er verwendet einen temporären JKS-Testkeystore, synthetische Eingaben für den grafischen Konvertierungspfad, DPAPI, eine lokale Kopie des Emergency-AAB und die tatsächlichen JDK-Werkzeuge. Die signierte Kopie wird geprüft. Der Testdialog wird mit synthetischen Werten gespeist, die manuelle Eingabe wird dabei nicht geprüft. Die temporären Testdateien werden entfernt.

Der bestehende Produktionsprozess unter `tools/play-release` verwendet dieselbe DPAPI-Struktur und die gleichen JDK-Signierwerkzeuge. Seine automatische Übernahme setzt die lokale TAMGA-DPAPI-Datei voraus. Das zugehörige Verzeichnis fehlt auf diesem Rechner. Der zuletzt angezeigte reale Versuch erreichte die Keystore-Integritätsprüfung und wurde dort abgelehnt. Es liegt weiterhin keine erfolgreiche Produktionssignatur vor.
