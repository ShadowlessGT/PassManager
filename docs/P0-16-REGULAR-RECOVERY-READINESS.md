# Reguläre App und Wiederherstellung

Die nachfolgenden Release- und Testangaben sind historisch. Den aktuellen Quellcode- und Prüfstand enthält die [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Version 39 wurde im Rahmen dieser Fortsetzung nicht erneut veröffentlicht. Der persönliche Import wurde nicht verifiziert.

Version 39 startet regulär. Der native forensische Zugriff ist über die Wiederherstellungsansicht optional erreichbar. Der bestehende PasswordSafe-Import bleibt verfügbar. Bei expliziter Aktivierung eines entschlüsselten Kandidaten wird der bisherige Stand vorher als verschlüsselte Kopie gesichert. Ein Export allein aktiviert keinen Kandidaten.

## Nachweise

175 Webtests, Webbuild, Android-Release- und Debug-Build sowie Android-JVM-Tests erfolgreich. Firestore-Regeln und Cloud-Tests wurden in der lokalen Emulatorumgebung geprüft. Ein dedizierter Android-Emulator wurde mit synthetischem Stand 38 auf 39 aktualisiert. Der native Notfallzugriff konnte die erhaltene synthetische Generation entschlüsseln. Dieser Test verwendete Debug-Signierung und ersetzt keinen Play-Update-Test. Der UI-Automatisierungstest benötigt noch eine stabile Ausführung.

Der lokal erzeugte Release-AAB ist mit dem Upload-Schlüssel signiert. Die Signatur wurde geprüft. Die installierte Play-App verwendet einen anderen Signaturschlüssel. Ein reguläres Update erfordert einen kompatiblen, von Google Play signierten Build und einen in Play noch verfügbaren VersionCode. Keine Installation oder Veröffentlichung wurde vorgenommen.

## Ergänzende Prüfung für den internen Wechsel

Der Nutzer möchte die vorhandene PasswordSafe-Quelle selbst importieren. Die vier Originaldateien auf dem Samsung haben weiterhin dieselben SHA-256-Werte wie bei P0.15. Die CSV enthält bei der lokalen Zuordnung 324 Einträge ohne übersprungene Zeilen. Die drei vorhandenen .parola-Dateien bleiben erhalten und gelten als ungeprüft.

Version 39 startet zuerst eine native Startprüfung. Vor dem ersten WebView-Start werden app-eigene WebView-Dateien in den privaten No-Backup-Bereich kopiert und mit SHA-256 verglichen. Bei Fehler bleibt der reguläre Start gesperrt. Die native Forensik kann abgeschlossene Kopien lesen. Die Kopie umfasst WebView-Dateien mit möglicherweise sensiblen Sitzungsdaten und bleibt ausschließlich im privaten App-Speicher. Sie kann zusätzlichen freien Speicher und Zeit benötigen. Bereits vor dem Update verlorene Daten lassen sich dadurch nicht zurückholen.

Automatische Snapshot-Löschung ist ausgesetzt. Cloud-Zustimmung aus früheren Versionen ist ungültig und wird nach einem Import deaktiviert. Ein separater Import-Tresor lässt sich ausdrücklich anlegen. Dabei bleiben der bisherige aktive verschlüsselte Stand und seine Metadaten als Kopie erhalten. Bei Konflikt oder Speicherfehler wird abgebrochen.

178 Webtests, Webbuild, Android-JVM-Tests und signierter Release-Build wurden geprüft. Im isolierten Emulator öffnete die native Startprüfung nach einem Update die reguläre App. Der separate Import-Tresor öffnete den Importdialog mit synthetischen Daten. Frühere Tests prüften den synthetischen Wechsel 38 auf 39. Ein echtes Play-signiertes Update auf dem Samsung wurde nicht durchgeführt. Der vollständige P0.16-Nachweis bleibt offen.

## Sichere Reihenfolge

1. Originale PasswordSafe-Dateien unverändert behalten. Ungeprüfte .parola-Dateien nicht als bestätigte Sicherungen verwenden.
2. Nur den autorisierten internen Testkanal verwenden. Vor der Installation die Startprüfung vollständig durchlaufen lassen. Keine Deinstallation und keine Löschung von App-Daten.
3. In der regulären App den separaten PasswordSafe-Import vorbereiten, ein neues Parola-Master-Passwort lokal setzen und die ursprüngliche CSV oder eine unterstützte .db auswählen. Vorschau und Anzahl prüfen. Cloud-Sicherung bleibt pausiert.
4. Nach dem Import den neuen Tresor als verschlüsselte .parola-Datei separat sichern und erneut lokal prüfen.

## Interner Testrelease

Google Play zeigte Version 39 (0.7.21) als für interne Tester verfügbar. Nur die zuvor ausgewählte Liste TamerGT mit einem Konto blieb aktiviert. Der Produktionskanal wurde nicht geändert. Der Upload wurde mit SHA-256 `228B049E66DBF9024BE54AE8C024AF1561FB35173F7982F226DA9583EB04B49F` geprüft.

Play meldete neun nicht mehr unterstützte Gerätemodelle, darunter zwei Telefone. Die Telefonliste enthielt kein Galaxy S24 Ultra. Native Debug-Symbole wurden nicht hochgeladen. Eine Installation auf dem Samsung oder ein erfolgreicher Import dort wurde nicht bestätigt.

Der isolierte Browser-Recovery-Test bestand nach Anpassung einer veralteten Testannahme. Die Firestore-Emulatortests bestanden nach Abschalten des Vite-Dateiwächters für den Testlauf. Die zunächst fehlgeschlagenen Läufe zeigten einen veralteten Fixture-Aufruf und eine Windows-Dateisperre durch das Browser-Testprofil.

## Verbleibende Risiken

WebView kann beim Start eigene Speicherdateien verändern. Der Emulator belegt keinen Erhalt aller Datenbankreste auf dem Samsung. Automatische Aufbewahrungsgrenzen, Android-Abbruchtests, Hintergrundsicherung, große Anhänge und plattformübergreifende Wiederherstellung sind noch nicht vollständig abgesichert. Die Sicherheitsabnahme bleibt offen. Es wurde kein ursprünglicher Tresor als gerettet bestätigt.
