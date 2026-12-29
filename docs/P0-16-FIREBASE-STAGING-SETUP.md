# P0.16 – Firebase-Staging für Version 40

## Entscheidung

**NO-GO für die interne Veröffentlichung.** Die kostenlose Staging-Umgebung ist eingerichtet und echte Auth-/Firestore-Prüfungen sind bestanden. Die administrativen Callables wurden nicht bereitgestellt. Ihre Prüfung mit echten Tokens, einschließlich abgelaufener Tokens, steht aus. Es gab keine Freigabe für Blaze oder kostenpflichtige Bereitstellungen.

## Tatsächlicher Stand

- Projekt `parola-manager-staging`, Nummer `511375883377`, Anzeigename Parola Staging. [Firebase Console](https://console.firebase.google.com/project/parola-manager-staging/overview). Die bevorzugte ID überschreitet die zulässigen 30 Zeichen.
- Abrechnung deaktiviert, Spark. Google Analytics ist nicht verknüpft. Firestore Native in `europe-west3`, Löschschutz aktiv.
- E-Mail/Passwort und anonyme Anmeldung aktiviert. Separate Web- und Android-App, Android-Paket `com.shadowlessstudios.passwordmanager.staging`.
- Firestore-Regeln stimmen mit `firestore.rules` überein. Der Index für `chunkStaging` ist READY. Die drei Feldindex-Ausnahmen sind aktiv.
- Drei synthetische Konten für Operator, Ziel und Kontrolle. Nur der Operator besitzt den Claim `parolaCloudMigrationAdmin`. Lokale Zugangsdaten liegen DPAPI-geschützt im Windows-Benutzerprofil, außerhalb von Git. Die Ziel-Freigabe wird nach dem Live-Test eingefroren.
- Das produktive Projekt wurde nicht geändert. Es gab keine Play-Veröffentlichung, OTA-Aktivierung oder Samsung-Installation.

## Nachweise

| Prüfung | Ergebnis |
| --- | --- |
| `node scripts/inspect-p016-staging.mjs` | Bestanden. Projektidentität, fehlende Abrechnung, Region, Auth, App-Registrierungen, Regelquelltext, Index und Feld-Ausnahmen geprüft. |
| `node scripts/test-p016-staging-live.mjs` | Bestanden mit echten Auth-Tokens und Firestore-Regeln. Ziel-/Kontroll-UID getrennt, ungültiges Token und Selbstfreigabe abgewiesen. Kontrolle verbleibt im Altformat. |
| Große Sicherung und Wiederherstellung | Synthetisches verschlüsseltes PNG über 900.000 Zeichen, vollständiger Klartextvergleich nur im Testprozess. Historische Generation entschlüsselt, veraltete Revision abgewiesen, alter Root-Schreibzugriff gesperrt. |
| Automatische Synchronisierung | `syncPendingCloud` mit echten Firestore-Ports, Offline-Netzabschaltung und Wiederaufnahme, Serverbestätigung und Quittierung geprüft. Persistente Warteschlange und Browser-Neustart wurden dabei nicht praktisch in der Cloud geprüft. |
| Rücknahme | Serverseitig gesetzter Zustand `frozen` sperrt weitere Uploads. Bestehender Stand bleibt entschlüsselbar. Freigaben wurden durch den Test über IAM für das synthetische Konto gesetzt. Dies ist kein Nachweis der Callable-Autorisierung oder des Audit-Logs. |
| Administrative Callables | Lokal bereits im Emulator geprüft, im echten Staging offen. Keine Functions bereitgestellt. Abgelaufene echte Tokens, Laufzeit-IAM und Deployment-Kompatibilität bleiben offen. |
| Bilder und Anhänge | PNG vollständig verglichen. Separate beliebige Dateianhänge sind im aktuellen Tresormodell nicht definiert und damit nicht verifiziert. |
| AAB | Vorhandenes signiertes V40-AAB mit SHA-256 `af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568` geprüft. JAR, ZIP, Upload-Zertifikat `541D17691DE2793AB4370B829B014B9A73AF8506`, V40-Marker und 35 Webdateien bestanden. Keine lokale Staging-ID, kein Staging-App-ID/API-Key im AAB. Keine neue Android-Signierung. |

Ausgangspunkt war `d1c4ffb`. Einrichtung und Tests sind in `057b301` dokumentiert. App- und Android-Quellcode blieben unverändert. Die Webdateien wurden erneut mit dem Produktionsbuild verglichen. Das AAB enthält keinen signierten Git-Herkunftsnachweis für den nativen Teil. Das Upload-Zertifikat belegt keine aktuelle Play-App-Signatur.

## Trennung und Betrieb

`.firebaserc` enthält benannte Aliase ohne Produktionsstandard. Schreibwerkzeuge verwenden die feste Staging-ID und prüfen Projekt-Nummer sowie deaktivierte Abrechnung. Produktions- und Staging-Builds prüfen Projekt-ID und lokale Konfiguration. Die Staging-Konfiguration und erzeugten Dateien sind ignoriert. Die produktive Android-Konfiguration wurde nicht ersetzt.

Einrichtung und Wiederholungsprüfungen unter Windows mit Node, `curl.exe`, Firebase-CLI-Anmeldung und .NET 8 SDK ausführen. Die Staging-App-Konfigurationen werden bei Bedarf mit `node scripts/setup-p016-staging.mjs config` lokal erneuert. Weitere ausdrücklich auf Staging beschränkte Aktionen sind `apps`, `auth`, `rules` und `indexes`. Für die synthetischen Konten dient `node scripts/provision-p016-staging-accounts.mjs`. Der Test erhält bestehende Generationen und legt neue synthetische Generationen an. `node scripts/build-p016-staging.mjs` erzeugt ausschließlich einen separaten Webbuild. `npm run build:p016-v40` bleibt der Produktions-Webbuild.

Die GitHub-Prüfung meldete keine Repository-Webhooks und keine Deployments. Zwei historische Workflow-Einträge sind aktiv, ihre Dateien fehlen auf `main`. Organisationsweite externe Integrationen lassen sich damit nicht ausschließen.

## Kosten und erforderliche Freigabe

Der aktuelle Spark-Stand hat kein verknüpftes Abrechnungskonto. Cloud Functions können erst mit Blaze bereitgestellt werden. Google verlangt dafür unter anderem Cloud Build und Artifact Registry. Es wurde kein Abrechnungskonto verknüpft und keine kostenpflichtige Infrastruktur aktiviert.

Firestore bietet eine kostenlose Datenbank mit 1 GiB Speicher, 50.000 Reads, 20.000 Writes und 20.000 Deletes pro Tag sowie 10 GiB monatlichem Ausgangstransfer. Bei Spark begrenzen Quoten die Nutzung. [Firestore-Preise](https://cloud.google.com/firestore/pricing)

Beispiel für ein später genehmigtes kleines Blaze-Staging pro Monat in USD. Bei 10.000 Aufrufen à 0,5 s mit 1 vCPU und 256 MiB ergeben sich vor Freikontingenten rund 0,13 USD für Laufzeit und Requests. Zehn Build-Minuten auf e2-standard-2 entsprechen 0,06 USD vor Freikontingenten. 1 GiB Containerbestand kostet rund 0,10 USD vor dem kontoweiten freien 0,5 GiB. Zusammen rund 0,29 USD vor Freikontingenten, zuzüglich Firestore, Netzwerk, Logs und Steuern. Bei verfügbaren Freikontingenten kann es deutlich weniger sein. Dies ist ein Szenario, keine Kostenobergrenze. [Cloud Run](https://cloud.google.com/run/pricing), [Cloud Build](https://cloud.google.com/build/pricing), [Artifact Registry](https://cloud.google.com/artifact-registry/pricing), [Firebase-Tarife](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)

Vor einer Freigabe Budgetalarme für das Staging-Projekt einrichten, Instanzgrenzen und Quoten prüfen, Container-Aufbewahrung begrenzen und Kosten überwachen. Budgetalarme allein stoppen keine Ausgaben. Unterstützte Spend Caps gesondert prüfen. Freikontingente können mit anderen Projekten desselben Abrechnungskontos geteilt sein. [Budget und Spend Caps](https://cloud.google.com/billing/docs/how-to/budgets)

Nach ausdrücklicher Kostenfreigabe können im isolierten Projekt gezielt `getCloudFormatAccess`, `setCloudFormatAccess`, `cleanupOwnChunkStaging` und `pruneOwnChunkGeneration` aus `firebase.p016-staging-functions.json` bereitgestellt werden. Vor jedem Schreibbefehl Projekt-ID und Abrechnung prüfen. Danach echte Operator-, Kontroll- und ungültige/abgelaufene Tokenfälle, Audit-Ereignisse, Migration und Rücknahme über die Callables prüfen. Anschließend verbleibende Browser-/Neustart-Nachweise und Freigabe erneut bewerten. Keine Produktionsänderung oder Veröffentlichung ohne eigene Freigabe.

Cloud-Functions-Bedingungen und Freikontingente sind in der [Functions-Dokumentation](https://firebase.google.com/docs/functions/faq-and-troubleshooting) beschrieben.
