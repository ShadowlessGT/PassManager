# V41-Qualifizierung

**Lokale Qualifizierung mit dokumentierten Grenzen. Keine Produktions- oder Veröffentlichungsfreigabe.** Ausgangsstand `b50d94f`. Version 40 bleibt als bestehender Release-Stand unverändert verfügbar.

Der V41-Kandidat ist explizit beim lokalen Build zu aktivieren. Die normale V40-Konfiguration bleibt Standard. Selbst im Kandidaten benötigen Migration und Synchronisierung eine serverseitige Kontofreigabe und die bestehende Cloud-Zustimmung. Für die erste Migration wird eine ausdrücklich bestätigte externe Sicherung verlangt. Es wurden keine produktiven Firebase-Regeln oder Funktionen bereitgestellt.

Die Testmatrix enthält die praktischen Nachweise für synthetische Cloud-Migrationen, zwei SDK-Clients, Offline-Neustart, Einzel- und Automatikabgleich, Schlüsselrotation und historische Wiederherstellung. Android-Upgrade-Fixtures verwenden aktuelle Debug-APKs mit simulierten Versionscodes. Das sind keine Tests historischer Produktionsbinärdateien. Die vollständige Inhaltsprüfung verwendet synthetische Daten.

Der lokale AAB-Build wird mit `node scripts/build-p017-v41.mjs` und `:app:bundleRelease -Pp017Candidate` erzeugt. `scripts/verify-p017-candidate.py` prüft Paket, Versionscode, Marker und sämtliche Web-Assets. Die lokale Signierung erfolgt getrennt mit `scripts/sign-p017-v41-local.ps1` über die vorhandene DPAPI-Konfiguration. Es erfolgt kein Upload.

Lokal signierter Kandidat `tools/play-release/out/Parola-v0.7.23-vc41-SIGNED.aab`. SHA-256 `C85F00E6CDD7CE37BCC9804501A47E6A960E0F43968B0448015F1C333BEF1F01`. JAR-Signatur, Upload-Zertifikat und 35 Web-Assets geprüft. Upload-Zertifikat SHA-256 `A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43`. Das Play-App-Signaturzertifikat wird dadurch nicht nachgewiesen.

**Offen bleiben** die unabhängige Sicherheitsprüfung, physische Stromausfall-/OTA-Tests, reale Geräte- und Lastprüfung sowie produktive Cloud-Kostenmessung. Bestätigte Historie wird konservativ unbegrenzt geschützt. Die automatische Bereinigung entfernt nur sicher eingegrenzte alte Waisen. Vor einer Produktionsfreigabe sind Aufbewahrung und langfristige Kosten gesondert zu entscheiden. Eine Rückführung in alte Cloud-Schreibpfade ist gesperrt. Ein verschlüsselter Export ermöglicht die lokale Rückkehr.

Der Build wurde vor Commit `149327c` aus dessen Client-Quellstand erzeugt. Die aktuelle Prüfung bestätigt unveränderte Client-Dateien und die Gleichheit der lokalen Web-Assets mit dem AAB. Der Commit ist im AAB nicht kryptografisch eingebettet. Die ergänzte Kontoschranke betrifft ausschließlich Backend und Regeln. Jarsigner meldet ein selbstsigniertes Upload-Zertifikat und eine SHA-1-Signatur des Zertifikats. Die AAB-Signatur wurde mit SHA-256 erzeugt.

Die [Cloud-Freigabeentscheidung](P0-17-CLOUD-ROLLOUT.md) bleibt für produktive Änderungen und echte Cloud-Tests ohne ausdrückliche Freigabe NO-GO. Der [Cloud-Testplan](P0-17-CLOUD-TESTPLAN.md) und die [externen Prüfungen](P0-17-PHYSICAL-AND-AUDIT.md) stehen aus.
