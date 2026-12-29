# P0.16 Audit-Unterlagen

## Prüfauftrag und Geltungsbereich

Prüfgegenstand sind lokale Datenhaltbarkeit, Vertraulichkeit, Wiederherstellbarkeit und die Trennung von Cloud-Konten. Die Unterlagen beschreiben den Quellcode. Eine unabhängige Prüfung und eine Produktionsfreigabe stehen aus. Es wurden keine realen Kundentresore verwendet.

## Architektur und Vertrauensgrenzen

1. Die Oberfläche hält entschlüsselte Daten und den abgeleiteten Schlüssel während der entsperrten Sitzung im JavaScript-Speicher. Sperren verwirft die aktiven Referenzen. Eine garantierte Speicherlöschung durch die JavaScript-Laufzeit ist nicht möglich.
2. `src/crypto.ts` verschlüsselt den vollständigen Tresor lokal. `src/storage.ts` speichert verschlüsselte Hüllen in IndexedDB. Revisionen und strikte Transaktionen schützen die Aktivierung vor konkurrierenden und fehlgeschlagenen Schreibvorgängen.
3. Android bewahrt zusätzliche verschlüsselte Generationen im privaten App-Speicher unter `noBackupFilesDir` auf. `EncryptedReplicaWriter` verwendet AtomicFile, Dateisynchronisation, Verzeichnis-fsync und Rückleseverifikation. WebView-Erhaltung und Wiederherstellung sind getrennt zu prüfen. Kopien auf demselben Gerät schützen nicht vor Verlust des gesamten Geräts.
4. `src/cloudOutbox.ts`, `src/cloudSync.ts` und `src/App.tsx` verwalten die zustimmungsgebundene verschlüsselte Warteschlange. Firebase Auth liefert die UID, Firestore speichert verschlüsselte Generationen und einen revisionsgebundenen Kopf. Der Client prüft den bestätigten Serverstand vor dem Quittieren.
5. `src/chunkedCloud.ts` enthält den standardmäßig deaktivierten Kandidaten für große Tresore. Verschlüsselung erfolgt vor der Aufteilung. Dieser Pfad benötigt passende Regeln und Backend-Funktionen. Seine Bereitstellung ist gesondert freizugeben.
6. Optionale native Forensik liest verfügbare app-eigene Kandidaten. Wiederherstellung und Import erfordern eine bewusste Aktion. OTA-Pfade werden getrennt über signierte Manifeste und ZIP-Prüfsummen abgesichert und sind standardmäßig gesperrt.

## Kryptografie und Schlüssel

PBKDF2-HMAC-SHA-256 mit 600.000 Iterationen leitet einen AES-256-GCM-Schlüssel aus dem Master-Passwort ab. Ein zufälliges 16-Byte-Salt und ein zufälliger 12-Byte-GCM-Nonce werden je nach Format mit der Hülle gespeichert. Der Web-Crypto-Standard verwendet ohne abweichende Angabe einen 128-Bit-GCM-Tag. Der Nonce wird pro Verschlüsselung neu erzeugt. Das Master-Passwort wird nicht an Firebase übermittelt.

Das Master-Passwort bleibt Grundlage der Wiederherstellung. Die optionale Geräteentsperrung exportiert den abgeleiteten Schlüssel in den nativen SecureStorage nach Geräteauthentifizierung. Der genaue Schutz hängt von Plattform, Plugin und Gerätehardware ab. Die Authentifizierung vor dem Zugriff ist in `src/device.ts` zu prüfen. Ein Passwortwechsel kann ältere Sicherungen an das frühere Passwort binden.

Metadaten wie Zeitstempel sind nicht als zusätzliche GCM-AAD gebunden. GCM schützt den verschlüsselten Inhalt, allein jedoch nicht die Aktualität eines vollständig zurückgespielten gültigen Datensatzes. Zufallsquelle, Passwortstärke, Schlüsselzugriff und Replay-Schutz gehören in die externe Prüfung. OTA nutzt einen gepinnten öffentlichen P-256-Schlüssel und SHA-256 zur Bundle-Prüfung. Testschlüssel und Produktionsschlüssel sind getrennt.

## Bedrohungsmodell

| Angreifer oder Fehler | Schutz | Verbleibendes Risiko |
|---|---|---|
| Einzelner Schreibfehler oder Prozessabbruch | Atomare Aktivierung, Rückfallkopien, Fail-Closed | Physische Haltbarkeit und OEM-Dateisysteme offen |
| Diebstahl verschlüsselter Dateien | PBKDF2 und GCM | Offline-Raten bei schwachem Master-Passwort |
| Kompromittiertes entsperrtes Gerät | Sperren und optionale Gerätesicherung | Zugriff auf Klartext im Arbeitsspeicher möglich |
| Fremdes Firebase-Konto | UID-Bindung und Firestore-Regeln | Gestohlene Kontositzung kann eigene Cloud-Daten gefährden |
| Veraltetes oder konkurrierendes Gerät | Transaktion, Vorgängerrevision, separate Generationen | Manuelle Konfliktauflösung erforderlich |
| Manipulierte oder unvollständige Sicherung | GCM-Prüfung, Manifest- und Digest-Prüfung | Server kann GCM ohne Schlüssel nicht authentifizieren |
| Manipuliertes OTA-Bundle | Signatur und SHA-256, Rollback-Watchdog | Kompromittierter Signierschlüssel oder Lieferweg erfordert gesonderte Prüfung |
| Verlust aller lokalen Kopien | Optionale externe verschlüsselte Sicherung | Ohne unabhängige externe Kopie keine Wiederherstellung |

## Firestore und Löschung

`firestore.rules` bindet Zugriffe an die angemeldete UID und prüft Format, Größen und Revisionen. Cloud-Generationen, Kopfzeiger und Chunk-Regeln sind getrennt zu prüfen. Eigentümerrechte erlauben bestimmte Löschungen. Ein kompromittiertes Eigentümerkonto ist daher kein unabhängiger Aufbewahrungsschutz. Admin-SDK-Zugriffe umgehen Clientregeln und benötigen getrennte IAM-Prüfung. Die serverseitige Chunk-Prüfung kann ohne Tresorschlüssel die GCM-Authentizität nicht feststellen.

Lokale und Cloud-Aufbewahrung schützen geprüfte Generationen nach konservativen Regeln. Nicht prüfbare Kopien können den Speicherbedarf erhöhen. Die letzte gültige Kopie darf nicht durch Bereinigung ersetzt werden. Die Kosten und Voraussetzungen für PITR, Backups und Exporte stehen in [der Kostenanalyse](P0-16-CLOUD-COST-ANALYSIS.md). Es wurden keine kostenpflichtigen Dienste aktiviert.

## Interne kritische Prüfung

Geprüfte Pfade umfassen `src/storage.ts`, `src/vaultRetention.ts`, `src/cloudOutbox.ts`, `src/cloudSync.ts`, `src/cloudGenerations.ts`, `src/chunkedCloud.ts`, `src/device.ts`, `src/crypto.ts`, `firestore.rules` und die nativen Schreib- und Forensikpfade. Insbesondere sind Löschpfade, Kontowechsel, leere Tresore, Reihenfolge der Bestätigung und Schlüsselwechsel zu prüfen. Die vorhandenen Einschränkungen zu Metadaten, Eigentümerlöschung, Gerätekompromittierung und physischer Haltbarkeit bleiben offen für unabhängige Bewertung.

Die Prüfung ist eine interne Quellcodeprüfung mit automatisierten Tests. Sie ersetzt keine unabhängige Auditierung. Für die externe Übergabe sind Commit-ID, Testprotokolle, Regeln, Build-Flags und die [Abschlussmatrix](P0-16-SECURITY-STATUS-2026-12-29.md) gemeinsam zu prüfen. Keine Produktionszugänge oder Kundendaten beilegen.

## Reproduktion

Im Projektstamm mit installierten Abhängigkeiten und für die Emulatoren geeignetem JDK ausführen.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:rules
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-p016-cloud-e2e.ps1
```

Der E2E-Test erzwingt ein Demo-Projekt, Auth- und Firestore-Emulatoren auf Loopback sowie synthetische Konten. Zwei getrennte Edge-Profile bilden unabhängige Installationsspeicher ab. Der Test verwendet die echte Oberfläche und die Firebase-SDKs. Offline werden SDK-Netzwerk und Browser-Netzstatus kontrolliert simuliert. Nach einem Seitenneustart wird die Verbindung wieder aktiviert. Die Wiederherstellung erfolgt über die historische Auswahl der zweiten Oberfläche. Entschlüsselte Inhalte werden im Test verglichen und nicht ausgegeben.

Der Test belegt den WebView-nahen Webpfad, keine physische Android-Installation und keine reale Internetunterbrechung. Der reguläre E2E-Pfad nutzt das dokumentbasierte Cloud-Format. Große Chunk-Generationen und Konflikte haben separate Emulator-Tests. Die vorhandenen Android-Skripte `scripts/test-p016-storage-faults.py`, `scripts/test-p016-idb-interruption.py` und `scripts/test-p016-signed-ota.py` verlangen eine explizit benannte dedizierte Debug-Emulation. Ihre Voraussetzungen und Grenzen stehen in der Abschlussmatrix. Nicht auf Kundengeräten ausführen.

## Übergabe an unabhängige Prüfer

Prüfer sollen Schlüsselableitung und Export, native Dateihaltbarkeit, IDB-Migration, alle Löschpfade, UID-Wechsel während Upload und Bereinigung, Regeln samt Admin-IAM sowie OTA-Schlüsselrotation eigenständig prüfen. Erwartet werden reproduzierbare Befunde mit Schweregrad, betroffener Revision und Nachtest. Physische Versuche folgen dem [Hardware-Testplan](P0-16-POWER-LOSS-TEST-PLAN.md). Eine Produktionsfreigabe erfordert eine gesonderte Entscheidung.
