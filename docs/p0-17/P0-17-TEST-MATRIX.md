# Testmatrix

| Bereich | Nachweis | Status |
| --- | --- | --- |
| AES-GCM, Kontextbindung, falscher Schlüssel, Umschlüsselung | `src/incremental.test.ts` | Automatisiert |
| Initialstand, Änderung, unveränderte Anhänge, vollständiger Inhaltsvergleich | Unit und `scripts/test-p017-emulator.mjs` | Automatisiert und Firestore-Emulator |
| Löschabsicht, Tombstones, fehlende Segmente | Unit | Automatisiert |
| Drei-Wege-Merge, Passwortkonflikt, Löschen gegen Bearbeiten | Unit | Automatisiert |
| Wiederholung, konkurrierende Aktivierung, Rollback-Erkennung | Unit und Emulator | Teilweise automatisiert |
| Unterbrochener Upload, explizite Entscheidung | Unit mit simuliertem Transport | Automatisiert |
| Einzelabgleich ohne Übertragung anderer Änderungen | Unit | Automatisiert |
| UID-Isolation, Freigabe, unveränderliche Objekte, Sperre alter Clients, Freeze, Schlüsselhülle | Firestore-Emulator mit Admin-SDK-Transaktion | Automatisiert |
| Callable-Freigabe, Aktivierung, Schlüsselwechsel, fremde UID | Auth-/Functions-/Firestore-Emulator, `scripts/test-p017-callables.mjs` | Automatisiert mit synthetischen Auth-Tokens |
| Browser-Migration und automatische Einzeländerung | Separates Edge-Profil mit Firebase-Emulatoren, `scripts/test-p017-browser.mjs` | Praktisch im synthetischen Labor |
| Große Anhänge und vollständige Wiederherstellung | Lokaler Benchmark bis 54 MiB | Automatisiert |
| Browser-Offline-Neustart und Kontowechsel der vollständigen Oberfläche | Kein vollständiger Nachweis | Offen |
| Android-Emulator, OTA/APK-Upgrade, Low-Memory, Stromausfall | Kein P0.17-Nachweis | Offen |
| V37/V39/V40-Migration und Rückführung, physische Geräte | Kein vollständiger P0.17-Nachweis | Offen |
| Ressourcenmissbrauch, GC bei Konkurrenz, externe Prüfung | Kein vollständiger Nachweis | Offen |

Ausführung lokal mit `npm test`, `npm --prefix functions test` und `firebase emulators:exec --project demo-parola-p017 --config firebase.p016-compat-emulator.json --only firestore "node scripts/test-p017-emulator.mjs"`. Der separate Callable-Test läuft mit `firebase emulators:exec --project demo-parola-p017-callable --config firebase.p016-callable-emulator.json --only auth,firestore,functions "node scripts/test-p017-callables.mjs"`.

Browserlabor mit `firebase emulators:exec --project demo-parola-p017-browser --config firebase.p017-lab-emulator.json --only auth,firestore,functions "node scripts/test-p017-browser.mjs"`. Das separate Profil und die Testdaten sind synthetisch. Der Test umfasst Migration, automatische Änderung und vollständigen Inhaltsvergleich.

Die lokale TypeScript-/Web-Buildprüfung und 219 Vitest- sowie 17 Functions-Tests bestanden. Die bestehende P0.16-Emulator-Browserprüfung bestätigte historischen Restore und vollständigen Inhaltsvergleich. Die P0.16-Firestore-Regeltests bestanden ebenfalls.
