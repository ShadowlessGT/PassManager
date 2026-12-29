# Reguläre App und Wiederherstellung

Version 39 startet regulär. Der native forensische Zugriff ist über die Wiederherstellungsansicht optional erreichbar. Der bestehende PasswordSafe-Import bleibt verfügbar. Bei expliziter Aktivierung eines entschlüsselten Kandidaten wird der bisherige Stand vorher als verschlüsselte Kopie gesichert. Ein Export allein aktiviert keinen Kandidaten.

## Nachweise

175 Webtests, Webbuild, Android-Release- und Debug-Build sowie Android-JVM-Tests erfolgreich. Firestore-Regeln und Cloud-Tests wurden in der lokalen Emulatorumgebung geprüft. Ein dedizierter Android-Emulator wurde mit synthetischem Stand 38 auf 39 aktualisiert. Der native Notfallzugriff konnte die erhaltene synthetische Generation entschlüsseln. Dieser Test verwendete Debug-Signierung und ersetzt keinen Play-Update-Test. Der UI-Automatisierungstest benötigt noch eine stabile Ausführung.

Der lokal erzeugte Release-AAB ist mit dem Upload-Schlüssel signiert. Die Signatur wurde geprüft. Die installierte Play-App verwendet einen anderen Signaturschlüssel. Ein reguläres Update erfordert einen kompatiblen, von Google Play signierten Build und einen in Play noch verfügbaren VersionCode. Keine Installation oder Veröffentlichung wurde vorgenommen.

## Sichere Reihenfolge

1. In der vorhandenen Emergency-Version alle erreichbaren Kandidaten separat als verschlüsselte .parola-Dateien außerhalb des App-Speichers exportieren. Jeder Kandidat benötigt gegebenenfalls sein damaliges Master-Passwort.
2. Jede exportierte Datei unabhängig erneut lokal entschlüsseln und Anzahl sowie Vollständigkeit prüfen. Ohne verifizierten externen Export kein Update.
3. Erst nach abgeschlossener Sicherheitsprüfung den internen Testrelease für ausschließlich das autorisierte Konto zur Freigabe vorlegen. Produktionskanal unverändert lassen.
4. Nach ausdrücklicher Installationsfreigabe ausschließlich regulär aktualisieren. Keine Deinstallation, keine Löschung der App-Daten. Danach vorhandene Daten und optionalen forensischen Zugriff prüfen.

## Verbleibende Risiken

WebView kann beim Start eigene Speicherdateien verändern. Der Emulator belegt keinen Erhalt aller Datenbankreste auf dem Samsung. Automatische Aufbewahrungsgrenzen, Android-Abbruchtests, Hintergrundsicherung, große Anhänge und plattformübergreifende Wiederherstellung sind noch nicht vollständig abgesichert. Die Sicherheitsabnahme bleibt offen. Es wurde kein ursprünglicher Tresor als gerettet bestätigt.
