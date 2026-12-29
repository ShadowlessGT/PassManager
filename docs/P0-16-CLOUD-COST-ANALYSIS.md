# P0.16 Cloud-Kosten

Preisgrundlage ist beispielhaft Firestore Standard, regionale Standardpreise von 0,03 USD je 100.000 Reads, 0,09 USD je 100.000 Writes und etwa 0,15 USD je GiB und Monat. Preise und Region vor Freigabe prüfen. Quelle [Google Cloud Firestore Pricing](https://cloud.google.com/firestore/pricing). Freikontingente, Steuern, Index- und Metadatenaufschläge, Netzwerk, Auth und Backups sind nicht eingerechnet.

Modell mit 100 KiB je gespeicherter Generation, 10 Änderungen pro Tag, 30 Tagen und hypothetisch 300 Generationen plus aktivem Dokument pro Nutzer im stationären Zustand. Je Upload angenommen fünf Reads und zwei Writes. Die aktuelle Implementierung besitzt noch keine automatische Cloud-Bereinigung, daher wächst der tatsächliche Speicher weiter.

| Aktive Nutzer | GiB | Reads/Monat USD | Writes/Monat USD | Speicher USD | Summe USD/Monat |
|---:|---:|---:|---:|---:|---:|
| 100 | 2,87 | 0,04 | 0,05 | 0,43 | 0,53 |
| 1.000 | 28,71 | 0,45 | 0,54 | 4,31 | 5,30 |
| 10.000 | 287,06 | 4,50 | 5,40 | 43,06 | 52,96 |
| 100.000 | 2.870,56 | 45,00 | 54,00 | 430,58 | 529,58 |

Für 1 oder 100 Änderungen täglich die variablen Generationen und Operationen mit 0,1 oder 10 multiplizieren. Für 10 oder 500 KiB Speicher und Uploadvolumen mit 0,1 oder 5 multiplizieren. Uploadvolumen bei 100 KiB und zehn Änderungen beträgt rund 29,3 MiB je Nutzer und Monat. Ausgehender Verkehr bei Downloads wird zusätzlich berechnet. Wiederholungen, Konflikte und Transaktionswiederholungen erhöhen Reads. PITR und geplante Backups sind gesondert kostenpflichtig und nicht aktiviert. [PITR-Dokumentation](https://firebase.google.com/docs/firestore/pitr).
