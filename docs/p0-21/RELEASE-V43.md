# P0.21 – Lokaler Release-Kandidat

- VersionName 0.7.25
- VersionCode 43
- Paket `com.shadowlessstudios.passwordmanager`
- AAB `tools/play-release/out/Parola-v0.7.25-vc43-P021-SIGNED.aab` (lokal, nicht im Git-Repository)
- SHA-256 `96C01380FA8DBEE5E4F70679987E1A75DB68AE219151131096A9D64C248FC090`
- Upload-Zertifikat lokal geprüft, SHA-256 `A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43`
- Build-Eingabe-Fingerprint `cecf1cef9c11e9c4bed6972d53ba87e0d00d610d98a7f9cd65cad48b46f8e949`

## Nachweise

| Prüfung | Ergebnis |
| --- | --- |
| TypeScript und Vitest | Erfolgreich, 231 Tests |
| Firebase-Functions-Regression | Erfolgreich, 17 Tests |
| Firestore-Emulator | Direkte UID-Isolation, Legacy-Archiv, leere Cloud, Chunk-Übergang, Revisionen, Rotation und Sperren bestanden |
| Auth-Emulator | Synthetische E-Mail-/Google-Verknüpfung und Trennung mit unveränderter UID bestanden |
| Browser mit Firebase-Emulator | Synchronisierung, Wiederherstellung, Rotation, Einzeländerung und Offline-Neustart bestanden |
| Browser-Bildtest | Synthetisches JPEG mit 6.362.175 Base64-Zeichen ergab 1.672.311 in hoher und 149.387 in kompakter Qualität. PNG und Originalqualität unverändert |
| Android | Release-Bundle und Debug-Unit-Testtask erfolgreich |
| AAB | Signatur, Zertifikat, Paket, Version, 35 Web-Assets und Build-Eingabe-Fingerprint lokal geprüft |

Der Browser-Bildtest nutzt ein künstliches Muster und ist keine allgemeine Kompressionsquote. Die Google-Verknüpfung wurde im Auth-Emulator über das SDK geprüft. Die native Google-Auswahl auf einem realen Android-Gerät bleibt zu verifizieren.

## Freigabegrenzen

Es wurden keine Firebase-Produktionsänderungen, Veröffentlichungen, Installationen oder persönlichen Migrationen durchgeführt. Die VersionCode-Verfügbarkeit in Google Play wurde nicht geprüft. Das Upload-Zertifikat ist nicht automatisch das Google-Play-App-Signaturzertifikat.

Vor einer Veröffentlichung müssen die tatsächlichen Produktionsregeln und Indizes geprüft und separat freigegeben werden. Anschließend sind echte Cloud- und Android-Tests mit synthetischen Daten erforderlich. Langfristige automatische Löschung bleibt deaktiviert. Externer Sicherheitsaudit und physische Stromausfalltests stehen aus. Der Kandidat ist lokal qualifiziert und für diese kontrollierte Prüfung vorbereitet.
