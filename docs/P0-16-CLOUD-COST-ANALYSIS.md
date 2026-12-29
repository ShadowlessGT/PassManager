# P0.16 Cloud-Kosten

Stand 29.12.2026. Es wurden keine produktiven Einstellungen abgefragt oder kostenpflichtigen Dienste aktiviert. Die folgende Modellrechnung ist eine Schätzung, keine Rechnung oder Zusage.

Die begrenzte automatische Bereinigung des bisherigen Dokumentpfads verursacht zusätzliche Reads zur Authentifizierung sowie Transaktions-Reads und Löschungen. Bei mehr als 500 Dokumenten oder 32 MiB Ciphertext-Länge entfällt die Bereinigung. Die Modellrechnung berücksichtigt diese Zusatzkosten und die neue Aufbewahrungsstrategie noch nicht.

## Zusätzliche Sicherungsoptionen

- [PITR](https://firebase.google.com/docs/firestore/pitr) ermöglicht Wiederherstellung innerhalb eines Fensters von bis zu sieben Tagen. Zusätzlicher Speicher und Wiederherstellungsoperationen verursachen Kosten.
- [Geplante Backups](https://firebase.google.com/docs/firestore/backups) benötigen einen geeigneten kostenpflichtigen Tarif und IAM-Berechtigungen. Speicher wird nach Volumen und Zeit berechnet, Wiederherstellung separat.
- [Verwalteter Export](https://firebase.google.com/docs/firestore/manage-data/export-import) benötigt Abrechnung, Cloud Storage und Berechtigungen für den Dienstaccount. Reads pro Dokument, Bucket-Speicher und gegebenenfalls Netzwerk kommen hinzu. [Geplante Exporte](https://firebase.google.com/docs/firestore/solutions/schedule-export) benötigen zusätzlich Scheduler und Functions mit eigenen Kosten.
- Exporte enthalten weiterhin verschlüsselte Tresore. Wiederherstellung, getrennte Zugriffsrechte, Aufbewahrung und Schlüsselverwaltung müssen praktisch geprüft werden. Keine dieser Infrastrukturänderungen ist freigegeben.

Beim Chunk-Kandidaten wachsen Reads und Writes mit der Zahl der Teile. Wiederholungen und die vollständige Rückleseprüfung erhöhen die Kosten. Der Kandidat ist standardmäßig deaktiviert. Aktuelle Region, Tarif und Preise vor jeder Freigabe anhand der [Preisliste](https://cloud.google.com/firestore/pricing) prüfen.

Preisgrundlage ist beispielhaft Firestore Standard, regionale Standardpreise von 0,03 USD je 100.000 Reads, 0,09 USD je 100.000 Writes und etwa 0,15 USD je GiB und Monat. Preise und Region vor Freigabe prüfen. Quelle [Google Cloud Firestore Pricing](https://cloud.google.com/firestore/pricing). Freikontingente, Steuern, Index- und Metadatenaufschläge, Netzwerk, Auth und Backups sind nicht eingerechnet.

Modell mit 100 KiB je gespeicherter Generation, 10 Änderungen pro Tag, 30 Tagen und hypothetisch 300 Generationen plus aktivem Dokument pro Nutzer im stationären Zustand. Je Upload angenommen fünf Reads und zwei Writes. Die tatsächliche Aufbewahrung hängt von Änderungsrhythmus und Verifizierbarkeit ab. Große oder unverifizierbare Historien können weiter wachsen.

| Aktive Nutzer | GiB | Reads/Monat USD | Writes/Monat USD | Speicher USD | Summe USD/Monat |
|---:|---:|---:|---:|---:|---:|
| 100 | 2,87 | 0,04 | 0,05 | 0,43 | 0,53 |
| 1.000 | 28,71 | 0,45 | 0,54 | 4,31 | 5,30 |
| 10.000 | 287,06 | 4,50 | 5,40 | 43,06 | 52,96 |
| 100.000 | 2.870,56 | 45,00 | 54,00 | 430,58 | 529,58 |

Für 1 oder 100 Änderungen täglich die variablen Generationen und Operationen mit 0,1 oder 10 multiplizieren. Für 10 oder 500 KiB Speicher und Uploadvolumen mit 0,1 oder 5 multiplizieren. Uploadvolumen bei 100 KiB und zehn Änderungen beträgt rund 29,3 MiB je Nutzer und Monat. Ausgehender Verkehr bei Downloads wird zusätzlich berechnet. Wiederholungen, Konflikte und Transaktionswiederholungen erhöhen Reads. PITR und geplante Backups sind gesondert kostenpflichtig und nicht aktiviert. [PITR-Dokumentation](https://firebase.google.com/docs/firestore/pitr).
