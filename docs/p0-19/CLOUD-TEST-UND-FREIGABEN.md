# P0.19 – Kontrollierter Cloud-Test

## Änderungsliste zur gesonderten Freigabe

Projekt `password-manager-parola`, Region `europe-west3`. Die letzte lesende Bestandsaufnahme steht im [V41-Rolloutplan](../p0-17/P0-17-CLOUD-ROLLOUT.md). Sie ist keine aktuelle Live-Verifikation. Vor einer Freigabe aktive Rules-Release, Indexdefinitionen, Functions-Revisionen, IAM, Abrechnung und Quoten erneut lesend erfassen und wiederherstellbare Konfigurationen sichern. Keine Kundendokumente lesen.

| Bestandteil | Geplante Änderung |
| --- | --- |
| `firestore.rules` | Vollständigen Stand aus diesem Commit gegen die aktive Fassung diffen. Eigentümergebundene Incremental-Pfade und private Freigabe-/GC-Pfade ergänzen. Legacy-Schreibschutz bei vorhandenem Head erhalten. Nicht migrierte Konten müssen weiterhin ihre bisherigen Pfade verwenden können. |
| `firestore.indexes.json` | Feldindex-Ausnahme `incrementalObjects.ciphertext` ergänzen. Vorhandenen `chunkStaging(state,createdAt)`-Index und Ausnahmen für `parts.data`, `vaults.envelope.ciphertext`, `generations.envelope.ciphertext` erhalten. Standardindex für `incrementalCommits.sequence` prüfen. |
| Neue Functions | `activateIncrementalSync`, `rotateIncrementalDataKey`, `registerIncrementalDevice`, `revokeIncrementalDevice`, `incrementalGarbageCollection`, `getIncrementalLegacyArchive`, `setIncrementalAccess`, `rotateIncrementalWrappingKey` in Frankfurt bereitstellen. |
| Bestehende Functions | `deleteOwnAccount`, `cleanupOwnChunkStaging`, `pruneOwnChunkGeneration` mit kompatiblem Schutz aktualisieren. Sonstige Functions und Secrets erhalten. Kein pauschales Löschen oder Deployment aller Functions. |
| Kontofreigabe | Dedizierter Administrator mit `parolaCloudMigrationAdmin`. Für jede bestätigte synthetische Test-UID ein serverseitiges Dokument `incrementalQualificationAccounts/{UID}` mit `approved: true` und `purpose: synthetic-cloud-qualification`. Danach `setIncrementalAccess` mit Ziel-UID und erwarteter Revision. Keine globale Aktivierung. |

Keine neue Datenbank, Buckets, TTL, PITR, kostenpflichtigen Zusatzdienste oder automatische Migration vorsehen. Functions und Datenverkehr verursachen nutzungsabhängige Kosten. Vor Freigabe Testdauer, Kontingente, Budgetwarnungen und einen manuellen Abbruchverantwortlichen festlegen. Regeln sind datenbankweit wirksam und müssen auch für nicht migrierte Konten getestet werden.

## Erforderliche Freigaben

1. Lesende aktuelle Bestandsaufnahme und Vergleich mit den geplanten Änderungen, inklusive IAM, Kostenrahmen und Wiederherstellungsstand. Anschließend konkrete Deployment-Diffs zur Entscheidung vorlegen.
2. Separat das produktive Rules-/Index-/Functions-Deployment mit genau diesen Revisionen und Rücknahmeplan freigeben. Bis dahin keine Änderungen.
3. Synthetische Testkonten, deren UIDs, Administratorrechte und zeitlich begrenzte serverseitige Freigaben ausdrücklich bestätigen. Mindestens ein freigegebenes Testkonto und ein nicht freigegebenes Kontrollkonto nutzen. Keine Kundenzuordnung übernehmen.
4. Echte Cloud-Tests mit synthetischen Daten, getrennten Testinstallationen, Kostenrahmen und Stopprecht freigeben. Installation oder Play-Veröffentlichung benötigen eine eigene Freigabe. Ein Deployment allein autorisiert keine Installation.
5. Persönliche Migration separat entscheiden. Die synthetische Freigabeschranke ist dafür ungeeignet. Kein persönliches Konto als synthetisch markieren. Zuvor externe Sicherung, unabhängige Wiederherstellungsprüfung und einen gesondert geprüften Berechtigungsweg verlangen.
6. Externes Audit und physische Stromausfalltests auf separater Hardware separat beauftragen und freigeben.

## Cloud-Testmatrix

Alle Schritte mit eigens erzeugten Daten. Für Mehrgerätefälle zwei getrennte Installationen desselben synthetischen Kontos verwenden. Ein weiteres Konto prüft Isolation und fehlende Freigabe. V37, V39 und V40 mit separaten synthetischen Beständen prüfen. Keine realen Passwörter in Logs schreiben.

| Schritt | Erwarteter Nachweis |
| --- | --- |
| 1. Ausgangslage | Legacy-Sicherung mit Einträgen, Kategorien, Historie, Bildern und Anhängen erstellen. Verschlüsselte Referenzdatei getrennt sichern. Kontrollkonto bleibt im Legacy-Format. |
| 2. Rechte | Ohne Auth, mit fremder UID, fehlender Freigabe oder falschem Admin-Claim Aktivierung, Lesen und Schreiben geschützter Pfade versuchen. Alle unzulässigen Vorgänge werden abgewiesen. |
| 3. Migration und vollständige Sicherung | Freigegebenes Konto nach lokal geprüfter Referenz und ausdrücklicher Zustimmung aktivieren. Große Daten blockweise übertragen, Unterbrechung und Wiederaufnahme prüfen. Kein Erfolg vor bestätigtem Head. |
| 4. Wiederherstellung | Auf separater Installation entschlüsseln. Kanonischen Inhalt, Anzahl, Kategorien, Historie und Hashes der Anhänge lokal mit Referenz vergleichen. Keine Klartextinhalte protokollieren. |
| 5. Inkremente | Einen Eintrag hinzufügen, ändern und löschen. Automatische und manuelle Synchronisierung getrennt prüfen. Nur erforderliche Objekte übertragen; Payload und tatsächliche Reads/Writes getrennt messen. |
| 6. Mehrgeräte-Merge | Beide Geräte offline auf gemeinsamer Basis ändern, auch denselben Eintrag und Löschung gegen Änderung. Nach Wiederverbindung beide gültigen Stände erhalten und Konflikte sichtbar lösen. |
| 7. Offline und Neustart | Upload unterbrechen, Prozess neu starten, Konto wechseln und zurückwechseln. Keine fremde UID und keine doppelten bestätigten Revisionen. Nach Netzrückkehr ohne manuelle Aktion fortsetzen. |
| 8. Schlüsselrotation | Master-Passwort beziehungsweise Datenschlüssel nach vorgesehenem Verfahren wechseln. Historische Stände, Anhänge, Warteschlangen und zweites Gerät prüfen. Alte Schlüssel nur nach erfolgreichem Nachweis gemäß Verfahren ablösen. |
| 9. Historie und Aufbewahrung | Historische Generation separat wiederherstellen. GC mit verwaisten und referenzierten Objekten prüfen, einschließlich lange offline befindlicher Geräte. Bestätigte Historien und offene Konflikte bleiben erhalten. |
| 10. Rücknahme | Konto serverseitig einfrieren, Revision und abgewiesene Schreibversuche prüfen. Legacy-Schreibversuche nach Aktivierung müssen scheitern; lokale Nutzung älterer Clients bleibt möglich. Kontrollkonto und seine Sicherungen bleiben unverändert. |

Bei Inhaltsabweichung, falscher UID, unbestätigtem Head, unzulässigem Legacy-Schreiben, unklarer Rotation oder Kostenüberschreitung stoppen. Automatische Synchronisierung pausieren, `setIncrementalAccess` auf `frozen` setzen und serverseitig verifizieren. Erst danach Freigabeliste entfernen. Head, Historie und Regeln mit Legacy-Schutz erhalten. Keine Rücksetzung auf V40-Regeln bei vorhandenen Heads. Einen verifizierten verschlüsselten Export sichern. Die UI kann bei eingefrorenem Head „active“ anzeigen, deshalb Status und Ablehnung direkt serverseitig prüfen.

## Persönlicher Tresor und Samsung-Abnahme

Der gemeldete Stand von 323 Einträgen wurde hier nicht auf dem Samsung verifiziert. Vor jeder persönlichen Migration eine vollständige verschlüsselte Datei außerhalb der App sicher aufbewahren. In einer getrennten Umgebung mit ursprünglichem Master-Passwort öffnen und Anzahl, sämtliche Einträge und Anhänge lokal vergleichen. Auch Historie, Kategorien und Einstellungen prüfen. Die Dateiprüfung in V42 vergleicht Einträge und Kategorien einschließlich Bildern, bestätigt keine dauerhafte externe Aufbewahrung und prüft übertragbare Einstellungen nicht vollständig.

Für eine spätere ausdrücklich freigegebene Samsung-Abnahme

- Play-App-Signatur, VersionCode und Update ohne Deinstallation vorab prüfen.
- App öffnen und unveränderte Anzahl, lokale Entsperrung und Anhänge prüfen.
- Externe Sicherung unabhängig öffnen und vollständig vergleichen.
- Cloud-Format und Berechtigung prüfen. Persönlichen Tresor nicht über die synthetische Testfreigabe aktivieren.
- Erst nach separater Migrationsfreigabe synchronisieren und bestätigte Wiederherstellung prüfen. Bei Abweichung stoppen und Sicherungen erhalten.

Diese Checkliste ist keine Freigabe für Installation, Datenzugriff oder Migration.
