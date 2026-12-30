# Parola 0.7.22 – interner Play-Test

Am 30.12.2026 wurde das vorhandene signierte AAB mit VersionCode 40 über die Google Play Developer API hochgeladen und ausschließlich dem internen Testkanal zugewiesen.

## Verifikation

- Paket `com.shadowlessstudios.passwordmanager`, Version `0.7.22`, VersionCode `40`.
- SHA-256 des lokalen und bei Play gelisteten AAB `af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568`.
- Erneute API-Abfrage meldet `internal` mit Code 40 und Status `completed`.
- `production` blieb bei Code 37, `beta` bei Code 20. `alpha` hatte keine Releases.
- Die bestehende Testerzuordnung wurde unverändert gelassen. Die frühere Prüfung von V39 dokumentiert die Liste TamerGT mit einem Konto. Die Play API meldet aktuell keine Google-Gruppen und stellt einzelne E-Mail-Listen nicht bereit. Die aktuelle Mitgliedschaft der Liste konnte in der Console nicht erneut geprüft werden, da die geöffnete Browsersitzung kein entsprechendes Entwicklerkonto zeigte.
- Die API-Bestätigung belegt die Kanalzuweisung. Verfügbarkeit auf einem konkreten Gerät hängt von Play-Verarbeitung und der Testeranmeldung ab.

## Zugang

[Internen Test öffnen](https://play.google.com/apps/testing/com.shadowlessstudios.passwordmanager)

[Play-Store-Seite](https://play.google.com/store/apps/details?id=com.shadowlessstudios.passwordmanager)

Mit dem autorisierten Google-Konto den Testbeitrittslink öffnen. Das Update kann nach Verarbeitung durch Google Play erscheinen. Die Installation auf dem Samsung bleibt eine separate Nutzerentscheidung.

## Grenzen

Keine Firebase-Änderungen, keine öffentliche Veröffentlichung, keine Samsung-Installation und keine Migration des persönlichen Tresors. Die vollständige P0.16-Sicherheitsabnahme bleibt entsprechend dem [Qualifizierungsbericht](P0-16-PRODUCTION-QUALIFICATION.md) offen.
