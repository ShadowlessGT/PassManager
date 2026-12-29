# P0.16 Version 40 – Bereitstellung und Rollback

Historischer Stand `6f1e2da`. Für den aktuellen Kandidaten und die kontobezogene Freigabe gilt der [Migrationsplan](P0-16-ACCOUNT-CLOUD-MIGRATION.md). Der hier genannte AAB-Hash gehört zum früheren Kandidaten.

## Freigabestatus

**NO-GO für den internen Test und Produktion.** Das signierte AAB ist lokal vorbereitet. Es wurden keine Firebase-Ressourcen geändert und keine Play-Veröffentlichung oder Samsung-Installation durchgeführt. Ein Konto, das erstmals auf Chunks umgestellt wurde, verliert bei älteren Clients den Cloud-Zugriff. Lokale Tresore bleiben erhalten. Die zwingende Anforderung uneingeschränkter Versionskoexistenz ist damit nicht erfüllt. Vor einer Freigabe ist eine geprüfte Koexistenzlösung oder eine ausdrücklich genehmigte Einschränkung für ein isoliertes Testkonto erforderlich.

## Artefakt und Umfang

- Paket `com.shadowlessstudios.passwordmanager`, VersionName 0.7.22, VersionCode 40.
- Lokales AAB `tools/play-release/out/Parola-v0.7.22-vc40-SIGNED.aab`.
- SHA-256 `22894c206705a5c6554510efedf96716e7b3fcf5c50bf898729ad09dd35d5548`.
- JAR-Signatur und erwartetes Upload-Zertifikat geprüft. SHA-1 `541D17691DE2793AB4370B829B014B9A73AF8506`. Selbstsigniertes Upload-Zertifikat ist bei JAR-Signierung erwartbar.
- Das vorhandene Zertifikat nutzt SHA1withRSA für seine Selbstsignatur. Das AAB wurde mit SHA256withRSA signiert. Ein Schlüsselwechsel wurde nicht vorgenommen.
- Der Upload-Schlüssel ist vom Google-Play-App-Signaturschlüssel getrennt. Nur Play liefert das mit dem App-Signaturschlüssel signierte Update. Die tatsächliche Play-Update-Kompatibilität muss später mit einem autorisierten Testkonto verifiziert werden.
- Der frühere Play-Nachweis in `docs/P0-12-EMERGENCY-RECOVERY.md` nennt für die ausgelieferte APK SHA-256 `677E7AE6498F5F38513636C8189A104DF7B266C957B5216E38E721C171F98DD6`. Diese Identität unterscheidet sich vom aktuellen Upload-Zertifikat. Die aktuelle Play-Konfiguration wurde hier nicht verändert.
- Release-Marker und enthaltenes JavaScript bestätigen Chunk-Protokoll und Functions-Backend. `VITE_P016_CHUNKED_CLOUD=true` und `VITE_DELETE_ACCOUNT_BACKEND=functions`. OTA bleibt deaktiviert, da dieser Build keinen separat freigegebenen sicheren OTA-Pfad aktiviert.
- Der native Notfallzugriff bleibt optional. Das normale Startverhalten ist durch das native Erhaltungstor geschützt.

## Lesender Infrastrukturstand

Projekt `password-manager-parola`, Standarddatenbank Firestore Native in `europe-west3` (Frankfurt), Abrechnung aktiviert. PITR und Löschschutz deaktiviert, keine geplanten Backups und keine zusammengesetzten Indizes gefunden. Keine Kunden-Dokumente gelesen.

Aktive Regeln `projects/password-manager-parola/rulesets/f2b89d63-a74a-48da-9f5a-9127a60e2ab7`, SHA-256 `010bd329d24f0c5ac90a12d1b77a3ff465dffdd11c79395ce6b6a6ecabe9fcf1`. Die Live-Regeln kennen keine Chunk-Köpfe. Die vorhandenen Funktionen sind adminCreateGiftCodes, billingReadiness, deleteOwnAccount, redeemGiftCode, refreshPlayEntitlement und verifyPlayPurchase. Die neuen Wartungsfunktionen fehlen.

Die lesende IAM-Prüfung meldete Regeln- und Indexverwaltung, Functions create/update, serviceusage.services.use und iam.serviceAccounts.actAs. Das beweist keine Berechtigungen des konkreten Laufzeit-Servicekontos, keine Quoten und keine erfolgreiche Bereitstellung. Vor einem Deployment gesondert prüfen. Reproduzierbar mit `node scripts/inspect-p016-firebase.mjs` bei vorhandener lokaler Firebase-CLI-Anmeldung. Die Skriptausgabe enthält keine Zugangsdaten. Die gesicherten Regelquellen liegen nur im ignorierten lokalen Ausgabeordner.

## Format und Grenzen

V39 nutzt im bisherigen Dokumentpfad weniger als 900.000 Base64-Zeichen Ciphertext. Der gemeldete Fehler passt dazu; die installierte Samsung-Binärdatei und ihre konkrete Tresorgröße wurden nicht ausgelesen. V40 erlaubt höchstens 256 Teile mit je 300.000 Zeichen, insgesamt 76.800.000 Zeichen. Das entspricht maximal ungefähr 57.600.000 Byte verschlüsseltem JSON einschließlich GCM-Tag. Eingebettete Bilder und Text-Zusatzfelder zählen mit. WebView-RAM und Gerätespeicher können früher begrenzen. Das Modell besitzt keinen allgemeinen separaten Binäranhangstyp.

Vor der ersten Aktivierung archiviert V40 den bisherigen Root. Die Aktivierung erfolgt transaktional nach lokalem Rücklesen und Prüfen der Teile. Die Regeln erzwingen zusammenhängende unveränderliche Teile, eine aktive Upload-Lease und einen passenden Versionsvorgänger. Die Regeln können den kryptografischen Hash nicht selbst berechnen. Der Client prüft ihn beim Laden. Der angemeldete Eigentümer kann ungültige verschlüsselte Inhalte hochladen; serverseitige Echtheit ohne Master-Schlüssel ist nicht nachweisbar.

Ab Aktivierung sperren die Regeln alte Root-Lese- und Schreibzugriffe. Ein älterer Client desselben Kontos kann seine lokale Kopie weiter nutzen, aber keine aktuelle Cloud-Kopie laden oder hochladen. Ein V37/V39-Konto ohne Chunk-Kopf behält den bisherigen Pfad. Ein paralleler Wechsel zwischen alten und neuen Clients ist nicht als vollständig kompatibel freigegeben. Eine mögliche Lösung ist ein getrenntes V40-Namespace mit expliziter Kontofreigabe, versioniertem Legacy-Abgleich und Konfliktanzeige. Ein verlustfreier transparenter Rückspiegel in das begrenzte Altformat ist für große Tresore unmöglich. Diese Lösung ist noch nicht implementiert.

V40 fordert vor der ersten Nutzung eine gesonderte Zustimmung pro Konto und Gerät an. Eine frühere Zustimmung zur automatischen Sicherung reicht dafür nicht.

## Regeln, Indizes und Funktionen

Der Vorschlag umfasst `firestore.rules`, `firestore.indexes.json`, `firebase.json` und die Funktionen aus `functions/index.js`. Der Index unterstützt die Suche nach abgebrochenen Uploads. Große Ciphertext-Felder und Teile werden vom automatischen Feldindex ausgenommen. Vorhandene Projektindizes vor einer Bereitstellung zusammenführen.

Unvollständige Uploads werden bei einem späteren Wartungsaufruf nach mindestens 48 Stunden über eine authentifizierte, pro UID begrenzte Wartungsfunktion bereinigt. Ohne weiteren erfolgreichen Upload beziehungsweise Wartungsaufruf bleiben sie liegen. Die Funktion sperrt die Lease vor dem Löschen und schützt aktivierte Generationen. Die separate Pruning-Funktion prüft Kette, Aufbewahrungsfenster, zwei geschützte Generationen und Ciphertext-Hashes. Alte Manifeste bleiben als Kettenlinks erhalten. Kann die Kette nicht sicher geprüft werden, wird nichts gelöscht.

Grenzen bleiben offen. Die Aufbewahrung ist bewusst kein hartes Speicherquotum. Ungültige, zukünftige und nicht authentifizierbare Generationen bleiben erhalten. Kettenprüfung und Pruning sind begrenzt, lange Ketten können Wartung blockieren. Commit-Marker und Manifeste bleiben bestehen. Angemeldete missbräuchliche Clients können ohne serverseitiges Upload-Kontingent viele Dokumente erzeugen. Vor öffentlicher Nutzung sind serverseitige Upload-Budgets, Alarmierung, App Check und verlässliche Wartung unter Last erforderlich. Budgetalarme begrenzen Kosten nicht automatisch.

## Kostenmodell

USD pro Monat, ohne Steuern, Rabatte oder Freikontingente. Die öffentlich angezeigten Frankfurt-Standardpreise sind 0,039 USD je 100.000 Reads, 0,117 USD je 100.000 Writes, 0,013 USD je 100.000 Deletes und 0,117 USD je GiB-Monat Speicher. Die Preisansicht kann sich ändern. `node scripts/check-firestore-pricing.mjs` prüft die öffentliche Preistabelle. [Firestore-Preise](https://cloud.google.com/firestore/pricing) und [Functions-Preise](https://cloud.google.com/functions/pricing).

Modellmix je aktivem Nutzer 50 % mit 0,25 MiB und 4 Änderungen/Monat, 35 % mit 2 MiB und 30, 14 % mit 10 MiB und 90, 1 % mit 40 MiB und 300. Größen beziehen sich auf Base64-Ciphertext. Angenommen werden 50 gespeicherte Generationen, 5 % Indexaufschlag plus 2 KiB Metadaten je Generation, 10 % Wiederholungen, 5 × Teile + 20 Reads, Teile + 4 Writes und Teile + 1 Deletes je Änderung im eingeschwungenen Zustand. Für Transfer werden zwei vollständige Rücklesevorgänge je Änderung und 0,12 USD/GiB angesetzt. Functions sind mit zwei Aufrufen je Änderung und angenommenen 0,0000264 USD/Aufruf inklusive Rechenzeit kalkuliert. Tatsächliche Wartung erfolgt seltener, kann bei großen Daten jedoch länger dauern.

| Aktive Nutzer | GiB gespeichert | Speicher | Reads | Writes | Deletes | Transfer | Functions | Summe USD |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 13,5 | 1,58 | 0,23 | 0,13 | 0,01 | 6,90 | 0,15 | 8,99 |
| 1.000 | 134,7 | 15,76 | 2,25 | 1,35 | 0,13 | 68,96 | 1,48 | 89,93 |
| 10.000 | 1.346,8 | 157,58 | 22,50 | 13,50 | 1,25 | 689,65 | 14,84 | 899,31 |
| 100.000 | 13.468,0 | 1.575,76 | 224,99 | 134,99 | 12,54 | 6.896,48 | 148,37 | 8.993,13 |

Dies ist eine Planungsrechnung, kein Kostenlimit. Tatsächliche Speicherung hängt von Zeitfenstern, geschützten Kopien, ausgefallener Bereinigung und Indexumfang ab. 50 Generationen sind eine Modellannahme. Netzwerkstaffeln und Freikontingente können die Kosten reduzieren. Andere Ziele, Fehlversuche, Index-Reads, Cloud-Run-Ressourcen, zusätzliche Wiederherstellungen und Missbrauch können sie erhöhen. PITR, Backups und Exporte sind nicht eingeschlossen. Reproduzierbar mit `node scripts/estimate-p016-v40-cost.mjs`.

## Prüfungen

- 205 Anwendungstests und 14 Backend-Tests bestanden. Die App zeigt eine größenabhängige Kostenmodellrechnung im Cloud-Bereich. Sie ersetzt keine Abrechnungsdaten.
- Firestore-Emulator erfolgreich, einschließlich Eigentümergrenzen, Legacy-Migration, Konflikten, fehlenden und nicht zusammenhängenden Teilen, Integrität und Staging-Bereinigung. Erwartete Permission-Denied-Meldungen gehören zu Negativtests.
- Isolierter Auth-/Firestore-/Browser-E2E-Test mit großem synthetischem Bild und Notizen bestanden. Manuelle Sicherung, automatische Änderungen, Offline-Neustart und historische Wiederherstellung in separatem Browserprofil mit Inhaltsvergleich geprüft.
- Android Release-Build, Signatur, ZIP-Integrität und Release-Marker geprüft.
- Android-Upgrade-Simulation im separaten AVD bestanden für 37→40 und 39→40. Regulärer Start, nativer Notfallstart, entschlüsselte synthetische Einträge mit Kategorie, Bild und Zusatzfeld, Snapshot, native Kopie und Einstellungen geprüft. Die alten VersionCodes wurden mit aktuellem Quellcode in Debug-APKs simuliert. Dies ersetzt keine Prüfung mit den tatsächlich ausgelieferten APKs und Play-Signaturen. Die reguläre Entsperr-Oberfläche wurde in dieser Simulation nicht bedient.
- Kein unabhängiges externes Audit und kein physischer Stromausfalltest. Die vollständige P0.16-Abnahme bleibt offen.

Die Android-Simulation verwendet ausschließlich das AVD `parola-forensic-p016-v40-5cbe6446` auf `emulator-5588`. Die Debug-APKs entstehen mit `:app:assembleDebug -Pp016UpgradeTestVersion=37` beziehungsweise 39 und 40. Sie werden als `tools/play-release/out/p016-synthetic-v<Code>.apk` abgelegt. `python scripts/test-p016-v40-upgrade.py` führt die Simulation aus und löscht ausschließlich synthetische App-Daten auf diesem exakt geprüften AVD zwischen den Fällen.

## Push-Sicherheit

Der aktuelle main enthält keine Workflow-Dateien. GitHub meldete zwei historische aktive Workflow-Einträge, deren Dateien auf main nicht vorhanden sind. Die lesende GitHub-API-Prüfung meldete keine Repository-Webhooks und keine Deployments. Organisationsweite externe Integrationen sind damit nicht ausgeschlossen. `node scripts/check-github-deployment-triggers.mjs` wiederholt die lesende Prüfung. Es werden keine Deployment-Befehle ausgeführt.

## Verbindliche spätere Bereitstellung

1. Zuerst die oben genannten Kompatibilitätsblocker lösen. Entscheidung und Testplan für ältere Clients, bestehende Chunk-Konten und Konflikte dokumentieren. Keine Migration erzwingen.
2. Nach konkreter Freigabe aktiven Ruleset, Indexkonfiguration, Functions-Versionen und Runtime-Konfiguration sichern. Backup-/Restore-Verfahren mit getrennten synthetischen Daten validieren. Kostenpflichtiges PITR oder Backups separat genehmigen lassen.
3. Regeln und Indizes zunächst im Staging-Projekt testen. Functions samt account deletion, Pruning und Cleanup mit alten und neuen Clients prüfen. Indexaufbau abwarten. IAM und Servicekonto prüfen.
4. Erst nach erneuter ausdrücklicher Produktionsfreigabe kompatible Functions und Indizes bereitstellen, danach Regeln. Keinen pauschalen Firebase-Deploy ausführen. Keine Datenmigration starten.
5. Bereitgestellte Versionen, Regeln und negative Zugriffe verifizieren. Kontrollierten Test mit separatem autorisiertem Konto durchführen. Gemischte Clients und Wiederherstellung prüfen.
6. Erst nach erfolgreicher Prüfung und gesonderter Play-Freigabe das geprüfte AAB intern hochladen, Testergruppe kontrollieren und Produktion unverändert lassen. Vor einem Samsung-Update externe verschlüsselte Sicherung samt Wiederherstellbarkeit prüfen und Installation separat freigeben lassen.

## Rollback

Bei Fehlern neue Aktivierungen stoppen und alle Generationen erhalten. Bereits verwendete Chunk-Pfade und ihre Leseregeln bleiben verfügbar. Nur eine rückwärtskompatible Functions-/Regelversion einsetzen. Alte Regeln allein würden Chunk-Zugriff blockieren oder veraltete Root-Schreibpfade öffnen. Bei Bedarf einen vorwärts gerichteten Android-Build mit höherem VersionCode erstellen. Kein automatisches Zurückschreiben in das Altformat, keine Löschung und keine Rückmigration. Vor weiteren Änderungen Inventur und separate Freigabe einholen.
