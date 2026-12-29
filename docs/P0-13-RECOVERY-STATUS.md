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
