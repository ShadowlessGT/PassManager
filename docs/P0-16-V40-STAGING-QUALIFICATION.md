# P0.16 – Version 40: Staging-Qualifizierung

Der aktuelle Stand der separat eingerichteten Spark-Umgebung und die verbleibenden Freigabeblocker stehen in [Firebase-Staging](P0-16-FIREBASE-STAGING-SETUP.md). Die folgenden Angaben dokumentieren den früheren Prüfstand.

## Entscheidung

**NO-GO für die kontrollierte interne Veröffentlichung zum jetzigen Stand.** Die lokalen Integrationsprüfungen sind bestanden. Eine separate, autorisierte Firebase-Staging-Umgebung mit echten Firebase-ID-Tokens und den vorgesehenen Laufzeitberechtigungen ist nicht nachgewiesen. Das zugängliche Projektverzeichnis zeigte nur `password-manager-parola` für Parola. Dieses Produktionsprojekt wurde nicht als Testumgebung verwendet. Es wurden keine Cloud-Ressourcen angelegt oder geändert.

## Nachweise

| Prüfung | Ergebnis und Grenze |
| --- | --- |
| Auth und administrative Callables | Lokaler Auth-, Functions- und Firestore-Emulator bestanden. Die Callables wurden über HTTP mit vom Auth-Emulator ausgestellten Tokens aufgerufen. Diese Tokens sind nicht für Produktion oder echtes Staging gültig. |
| Rechte und UID-Isolation | Nicht angemeldet, ungültiges Token, normaler Benutzer, fremde UID, Selbstfreigabe und veraltete Revision abgewiesen. Administratorfreigabe und Audit-Ereignisse geprüft. |
| Migration und Rücknahme | Synthetischen Legacy-Stand migriert und archiviert. Alte Root-Schreibversuche abgewiesen. Anderes Konto bleibt im Legacy-Format. Einfrieren stoppt Uploads, historischer Stand bleibt entschlüsselbar. Erneute Freigabe mit neuer Revision geprüft. |
| Große Tresore | Mehrteiligen verschlüsselten Tresor mit Bild und Zusatzdaten vollständig entschlüsselt und verglichen. Browser-E2E prüft manuelle und automatische Sicherung, Offline-Neustart und historischen Restore in getrenntem Browserprofil. |
| Echte Umgebung | Auth-Token-Verifikation, IAM, Region, Quoten, Netz und Play-Auslieferung bleiben offen. Der Functions-Emulator lief mit Node 24 statt der konfigurierten Node-22-Runtime. |

Reproduzierbar mit `firebase.cmd emulators:exec --project demo-parola-p016-callable --config firebase.p016-callable-emulator.json --only auth,firestore,functions "node scripts/test-p016-callables.mjs"` sowie `scripts/test-p016-cloud-e2e.ps1`. Nur synthetische Konten und Daten verwenden. Die erwarteten Permission-Denied-Meldungen gehören zu den Negativtests.

Das aktuelle Tresormodell enthält Bilder und Text-/Zusatzfelder. Separate beliebige Dateianhänge sind darin nicht definiert und wurden nicht als eigenständiger Dateityp geprüft.

## Artefaktprüfung

Das vorhandene `tools/play-release/out/Parola-v0.7.22-vc40-SIGNED.aab` hat SHA-256 `af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568`. JAR-Verifikation und ZIP-Integrität bestanden. Upload-Zertifikat SHA-1 `541D17691DE2793AB4370B829B014B9A73AF8506` entspricht der bisherigen Upload-Identität. Das selbstsignierte Zertifikat verwendet SHA1withRSA für seine Selbstsignatur. Die Play-App-Signatur wird separat von Google verwaltet.

Der Webbuild wurde aus dem unveränderten App-Quellstand `45b9c47` erneut erzeugt. Alle 35 regulären Webdateien stimmen byteweise mit dem AAB überein. Die drei zusätzlich von Capacitor erzeugten Dateien stimmen mit den lokal synchronisierten Android-Assets überein. Das AAB enthält keine kryptografisch signierte Git-Provenienz. Die native Zuordnung stützt sich auf den früheren Buildnachweis und den unveränderten Android-Quellstand. Es erfolgte kein neuer Android-Build und keine Installation.

Prüfung mit `npm run build:p016-v40` und anschließend `python scripts/verify-p016-v40-artifact.py --web-dist dist` bei gesetztem `JAVA_HOME`.

## Voraussetzungen für echtes Staging

Ein getrenntes Firebase-Projekt mit Auth, Firestore, Functions in `europe-west3`, passenden IAM-Rechten, Abrechnung für Functions und getrennten Testkonten wird benötigt. Einen Operator mit dem Claim `parolaCloudMigrationAdmin=true`, ein Zielkonto und ein unbeteiligtes Kontrollkonto autorisieren. Tokens ausschließlich lokal beziehen und niemals protokollieren. Rules, Index und Functions im Staging zusammen prüfen, einschließlich Upload und Restore mit synthetischen Daten. Projekt-ID und Token-Audience müssen zum Staging gehören. Erst nach bestandenem Nachweis die interne Veröffentlichung erneut bewerten.

Kosten hängen von Laufzeit, Aufrufen, Datenmenge und Transfer ab. Lokale Emulatoren verursachen keine Firebase-Nutzungsgebühren. Für Cloud-Staging können Freikontingente greifen, Functions benötigen einen abrechenbaren Plan. Firestore Frankfurt nennt als Listenpreise 0,039 USD je 100.000 Reads, 0,117 USD je 100.000 Writes, 0,013 USD je 100.000 Deletes und 0,117 USD je GiB-Monat Speicher. Transfer, Functions, Build-Artefakte und gegebenenfalls Steuern kommen hinzu. Beispiel 1 GiB zusätzlicher Speicher für einen Monat kostet vor Freikontingenten 0,117 USD. Kein Festpreis oder Kostenlimit. Siehe [Firestore-Preise](https://cloud.google.com/firestore/pricing) und [Firebase-Tarife](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans). Keine kostenpflichtige Infrastruktur wurde angelegt.

## Zur Freigabe vorzulegende Produktionsänderungen

1. Aktuelle Rules, Indizes und Functions-Versionen sichern. Bestehende Chunk-Konten und Rückwärtskompatibilität prüfen. Bei unbekannten migrierten Konten stoppen.
2. Nach gesonderter Freigabe `getCloudFormatAccess` und `setCloudFormatAccess` sowie die kompatiblen Wartungsfunktionen `cleanupOwnChunkStaging` und `pruneOwnChunkGeneration` aus `functions/index.js` prüfen und gezielt bereitstellen. Bestehende Functions einschließlich Kontolöschung auf Kompatibilität prüfen. Keine pauschale Bereitstellung.
3. Index- und Feldindex-Ausnahmen aus `firestore.indexes.json` mit dem Live-Bestand abgleichen. Danach die kontobezogenen Regeln aus `firestore.rules` bereitstellen und negative Zugriffe prüfen. Diese Regeln sperren Chunk-Schreiben ohne Freigabe und alte Root-Zugriffe nach Aktivierung.
4. Operator-Claim getrennt autorisieren. Nur die ausdrücklich verifizierte Test-UID mit `setCloudFormatAccess` und aktueller Revision freigeben. Die App verlangt zusätzlich lokale Zustimmung. Keine globale Migration.
5. Bei Fehlern die UID mit neuer Revision auf `frozen` setzen. Historie und Chunk-Lesezugriff erhalten. Alte Rules allein sind kein sicherer Rollback. Eine verlustfreie Rückkonvertierung großer Tresore ins begrenzte Altformat ist nicht vorgesehen.

Es wurden keine produktiven Firebase-Änderungen, Play-Veröffentlichungen oder Geräteinstallationen durchgeführt. Sie benötigen jeweils eine gesonderte Freigabe.
