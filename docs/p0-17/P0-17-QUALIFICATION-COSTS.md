# V40 und V41 · Kostenabschätzung

Reproduktion mit `node scripts/estimate-p017-qualification.mjs`. Ergebnisse und alle Annahmen stehen in `qualification-costs.json`. Grundlage sind lokal gemessene JSON-Nutzdaten, keine produktiven Abrechnungsdaten. Die tatsächliche Rechnung hängt von Nutzung, Geräten, Aufbewahrung und Netzwerk ab.

## Szenarien pro Monat in USD

Ein schreibendes und ein empfangendes Gerät je Nutzer, zwei Passwortänderungen täglich, sechs Monate V41-Historie und zehn V40-Generationen. Die Werte enthalten modellierte Firestore-, Netzwerk- und Functions-Kosten ohne Freikontingente.

| Nutzer | V40, 100 Einträge | V41, 100 Einträge | V40, 500 Einträge / 10 MiB | V41, 500 / 10 MiB | V40, 1.000 / 30 MiB | V41, 1.000 / 30 MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.000 | 0,74 | 3,06 | 115,25 | 5,79 | 343,41 | 10,85 |

Die JSON-Datei enthält alle Größen für 100, 1.000, 10.000 und 100.000 Nutzer sowie 2 und 20 Änderungen pro Tag. Kleine Tresore können mit V41 teurer werden. Für 1.000 Nutzer mit 1.000 Einträgen und 20 Änderungen täglich ergeben sich ungefähr 2.956,86 USD für V40 und 39,96 USD für V41.

## Modellgrenzen

Standardpreise für Frankfurt werden als 0,039 / 0,117 / 0,013 USD je 100.000 Reads / Writes / Deletes und 0,117 USD je GiB-Monat angesetzt. Der Netzpreis von 0,11 USD/GiB ist eine illustrative Annahme für ausgehenden Verkehr. Uploads werden nicht als Egress berechnet. Für Functions gelten modelliert 1 vCPU, 0,25 GiB und 0,5 Sekunden pro Aufruf, zusätzlich zwei Sekunden je GC-Seite. Preise für CPU, RAM und Requests folgen dem Cloud-Run-Standardtarif. Die Quellen sind [Firestore](https://cloud.google.com/firestore/pricing) und [Cloud Run](https://cloud.google.com/run/pricing).

Das Modell setzt 15 % zusätzlichen Index-/Dokumentoverhead und 5 % zusätzliche Reads, Requests und Downloads an. V41 enthält eine vollständige Inventur je Monat und einen Schlüsselwechsel je Jahr. Eine vollständige erneute kryptografische Historienprüfung bei alten Waisen kann wesentlich mehr Reads auslösen. Die tatsächliche Laufzeit, Abrechnung von Regelabhängigkeiten, Speichergröße, Wiederholungen und Egress müssen im kontrollierten Test gemessen werden. Initialmigration, weitere Geräte, Cloud Logging, Artifact Registry, Backups und Steuern sind gesondert zu kalkulieren. Historie wächst über sechs Monate weiter, da bestätigte Revisionen derzeit geschützt bleiben. Die Modellwerte sind keine Kostenobergrenze.
