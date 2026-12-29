# P0.16 – Kontobezogene Cloud-Migration

Der aktuelle Produktionsbefund und die ausstehende Freigabe stehen im [kontrollierten Rollout-Plan](P0-16-PRODUCTION-CONTROLLED-ROLLOUT.md). Die [Staging-Qualifizierung](P0-16-V40-STAGING-QUALIFICATION.md) dokumentiert den früheren Ansatz.

## Status und Freigabe

**Aktuell NO-GO für die interne Veröffentlichung bis zur echten Staging-Prüfung.** Es wurde kein Konto freigegeben, kein Firebase-Deployment ausgeführt und kein Play-Release veröffentlicht. Die UID des Testkontos muss der berechtigte Betreiber vor der Freigabe verifizieren.

Lokaler signierter Kandidat `Parola-v0.7.22-vc40-SIGNED.aab`, VersionCode 40. SHA-256 `af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568`. Die JAR-Signatur wurde geprüft und entspricht dem bisherigen Parola-Upload-Zertifikat. Die Signatur der von Google Play ausgelieferten APK wird durch Google Play App Signing bestimmt. Es wurde keine Installation geprüft oder durchgeführt.

Ohne serverseitigen Eintrag gilt das bisherige Dokumentformat mit weniger als 900.000 Ciphertext-Zeichen. Die V40-App prüft den Status vom Server und fällt bei fehlender Berechtigung auf dieses Format zurück. Ein Lesefehler aktiviert keine Migration. Für ein freigegebenes Konto ist zusätzlich die lokale Zustimmung zum Formatwechsel erforderlich. Bestehende Sicherungen werden nicht global migriert.

Bei unversionierten Roots bleibt auch ein weiterer Schreibvorgang ohne Freigabe im unversionierten Format. Bereits versionierte Roots werden nicht herabgestuft. Der ursprüngliche Legacy-Pfad behält seine bisherigen Einschränkungen und Konfliktrisiken bis zur ausdrücklich freigegebenen Migration.

## Autorisierung

Die Sammlung `cloudFormatAccess/{uid}` ist für Clients ausschließlich unter der eigenen UID lesbar. Schreibzugriffe sind verboten. Nur der Admin-SDK-Backendpfad darf den Status ändern. Die Callable-Funktionen `getCloudFormatAccess` und `setCloudFormatAccess` verlangen den gesonderten, serverseitig vergebenen Custom Claim `parolaCloudMigrationAdmin=true`. Eine normale Anmeldung oder die bisherige Lizenz-Adminrolle reicht nicht. Der Betreiber muss die Claim-Vergabe getrennt autorisieren und kontrollieren. Das Programm vergibt selbst keine Claims.

`getCloudFormatAccess({uid})` liefert Zustand und Revision, bei fehlendem Eintrag `legacy, 0`. `setCloudFormatAccess({uid,state:"enabled",expectedRevision})` prüft das Zielkonto bei Firebase Auth und schreibt den Zustand samt Audit-Ereignis atomar. Bei konkurrierender Änderung schlägt die Revision fehl. `state:"frozen"` sperrt weitere segmentierte Schreibvorgänge. Die Functions liegen in `europe-west3`. Aufrufe dürfen nur aus einer kontrollierten, authentifizierten Administrationsumgebung erfolgen.

## Migration und Kompatibilität

Nur die freigegebene UID darf Staging, Teile, Manifest und Kopf erstellen oder ändern. Andere Konten behalten ihren bisherigen Pfad. Der Client archiviert den exakten bisherigen Root vor der ersten Kopfaktivierung. Die Regeln verlangen bei vorhandenem Root das unveränderte Original und eine übereinstimmende Archivkopie in derselben Transaktion. Die Teile werden zurückgelesen und lokal auf Hash und später beim Entschlüsseln auf AES-GCM-Integrität geprüft.

Nach Aktivierung sperren die Regeln Root-Lesezugriffe und Root-Schreibzugriffe. Dadurch erhält ein alter Client keine veraltete oder unvollständige Sicherung als aktuellen Stand. Bereits ausgelieferte Clients können keinen neuen spezifischen Update-Hinweis anzeigen; sie sehen gegebenenfalls einen allgemeinen Cloud-Zugriffsfehler. Die lokale Passwortverwaltung benötigt keinen Cloud-Zugriff. In V40 wird der Kontostatus angezeigt. Alte Clients können die neuen großen Datenstände nicht lesen. Ein transparenter Rückspiegel in das begrenzte Altformat ist nicht verlustfrei möglich.

## Rücknahme pro Konto

Den aktuellen Status samt Revision abrufen und nach Freigabe `frozen` setzen. Ohne aktivierten Kopf bleibt das Konto im bisherigen Format. Mit aktivem Kopf bleibt das segmentierte Format lesbar und wird schreibgeschützt. Auch Wartungsfunktionen prüfen die Freigabe. Root-Sperre und sämtliche Generationen bleiben erhalten. Eine Rückkehr alter Clients zum Schreiben wird für migrierte Konten bewusst nicht geöffnet. Das ist ein sicherer Betriebsstopp, keine Rückkonvertierung großer Tresore. Wiederaufnahme erfolgt nach Prüfung per `enabled` mit neuer Revision. Bei dauerhafter Rückkehr ist ein separat qualifizierter Vorwärts-Build beziehungsweise ein geprüfter verschlüsselter Export erforderlich.

## Bereitstellungsfolge nach gesonderter Freigabe

1. Aktuelle Regeln, Functions, Indizes und Sicherungsstand dokumentieren. Prüfen, ob bereits segmentierte Konten existieren. Bei unbekannten Konten stoppen und deren Zugriff gesondert klären. Keine automatische Massenfreigabe.
2. In einer isolierten Staging-Umgebung Rules, Indizes und Functions zusammen prüfen. Die bestehenden öffentlichen Clients mit unverändertem Root testen.
3. Erst nach expliziter Produktionsfreigabe kompatible Functions und Indizes sowie danach die Regeln bereitstellen. Vorhandene Indexdefinitionen zusammenführen. Keine pauschalen Deployments.
4. Berechtigten Operator und die verifizierte einzelne Test-UID festlegen. Status abrufen, ausschließlich diese UID freigeben, Revision und Audit-Ereignis prüfen. Keine weiteren Konten ändern.
5. Nach gesonderter Play-Freigabe den neuen signierten Kandidaten nur intern bereitstellen. Vor jedem Geräteupdate externe verschlüsselte Sicherung prüfen und Installation separat freigeben lassen.
6. Migration und historischen Restore mit synthetischem Testtresor prüfen. Bei Fehlern UID einfrieren, vorhandene Generationen erhalten und die schreibgeschützte Wiederherstellung prüfen.

## Nachweise und Grenzen

Die Firestore-Emulatortests prüfen UID-Isolation, verweigerte Selbstfreigabe, unveränderten Legacy-Root, erforderliches Archiv, Konflikte, Einfrieren und erneute Freigabe. Der Browser-E2E-Test prüft Standardformat, Freigabe, Zustimmung, Upload, Offline-Neustart und historischen Restore. Die Administrationslogik wird mit isoliertem Admin SDK und Unit-Tests geprüft. Die eigentliche Callable-Berechtigung muss in einer getrennten Staging-Umgebung mit echten Auth-Tokens überprüft werden. Ein unabhängiger Audit und physische Stromausfalltests bleiben offen. Kosten und allgemeine Restrisiken stehen im [V40-Plan](P0-16-V40-CLOUD-RELEASE-PLAN.md).
