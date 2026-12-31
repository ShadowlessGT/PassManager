# P0.31 – V48

## Cloud

Die produktive Metadatenabfrage war ausschließlich lesend. Für das autorisierte Konto wurden 762 Objekte, zwei Root-Kandidaten, eine Schlüsselhülle, ein aktiver Head mit Sequenz 1 und ein bestätigter Commit mit Sequenz 1 gefunden. Head, Root und Commit sind vorhanden. Die Metadatenprüfung bestätigt keine Entschlüsselung oder inhaltliche Gleichheit der beiden Root-Kandidaten.

Es wurden keine Produktionsobjekte geändert oder gelöscht. Die Ursache der zusätzlichen Segmente wurde nicht nachgewiesen. Die Prüfung realer Änderungen durch einen vom Nutzer angelegten Testeintrag steht aus.

## Isolierter Test

Der Firestore-Emulatortest mit 323 synthetischen Einträgen und einem Bild prüfte Anlegen, Bearbeiten und Löschen. Je Vorgang wurden fünf Objekte verarbeitet. Das unveränderte Bild wurde nicht erneut übertragen. Ein injizierter Netzfehler hinterließ den dauerhaften Plan. Nach dessen erneutem Laden wurde die Synchronisierung fortgesetzt. Jeder bestätigte Stand wurde vollständig mit dem synthetischen lokalen Inhalt verglichen.

Reproduktion mit Java 21 und lokalem Emulator

`npx firebase emulators:exec --only firestore --project demo-parola-p032 "node scripts/test-p032-incremental.mjs"`

Das erneute Laden des Plans simuliert einen Prozessneustart. Eine echte Netzwerkunterbrechung oder ein Neustart auf dem Produktionsgerät wurden nicht durchgeführt.

## Oberfläche

Systemleisten und Ausschnitte werden ab Android 15 im nativen Fenster berücksichtigt. Die Weboberfläche berücksichtigt weiterhin Safe Areas in Dialogen und Browsern. Bestätigungszeit und Eintragszahl stammen aus dem bestätigten Head und dem zugehörigen lokalen synchronisierten Stand. Ausstehende Änderungen werden getrennt angezeigt. Wiederherstellung und technische Optionen sind einklappbar. Die externe Dateisicherung bleibt getrennt von der Cloud-Synchronisierung.

Die neuen Status- und Bedienelementtexte liegen für alle 20 unterstützten Sprachen vor. Bestehende andere App-Texte sind teilweise weiterhin nur auf Deutsch verfügbar.

Die Einstellungen und Systemleisten wurden auf einem isolierten Android-35-Emulator mit separater Debug-Paketkennung und synthetischem Tresor im hellen Design visuell geprüft. Die verbundene Produktions-Cloud-Oberfläche und alle Sprach-/Designkombinationen wurden dort nicht einzeln visuell geprüft.

## Release

Version 0.7.30 (48), signiertes AAB `tools/play-release/out/Parola-v0.7.30-vc48-P032-SIGNED.aab`.

SHA-256 `E66063C4D051AB86A8B082188AEAE06E4000A5B3C36D1D03FFA0A7322E6200BA`.

TypeScript und 237 Vitest-Tests bestanden, ein Test übersprungen. Release-Build und Upload-Zertifikat geprüft. Keine Veröffentlichung oder Installation auf dem Samsung. Keine Firebase-Konfigurationsänderung.
