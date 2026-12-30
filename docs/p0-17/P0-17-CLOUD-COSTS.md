# Kostenmodell

Referenz sind die öffentlichen [Firestore-Standardpreise](https://cloud.google.com/firestore/pricing) für Frankfurt `europe-west3`, abgerufen am 30.12.2026. Listenpreise in USD je 100.000 Dokumente betragen 0,039 für Reads, 0,117 für Writes und 0,013 für Deletes. Speicher kostet 0,117 USD je GiB und Monat. [Cloud Run Functions](https://cloud.google.com/run/pricing) werden zusätzlich nach Aufrufen und Ressourcen abgerechnet.

`node scripts/estimate-p017-cost.mjs` erzeugt `cost-scenarios.json` für 100, 1.000, 10.000 und 100.000 Nutzer, 2 beziehungsweise 20 Änderungen pro Tag und drei Tresorgrößen. Das Modell nimmt 30 Tage, zehn erhaltene V40-Generationen, alle bestätigten V41-Revisionen, eine monatliche Inventur, einen jährlichen Schlüsselwechsel und keinen freien Tarif an. Die Operationszahlen sind Schätzungen aus dem aktuellen Protokoll. Die modellierte Internetübertragung zu 0,11 USD/GiB ist eine Annahme und kein verbindlicher regionaler Tarif.

Index- und Dokumentoverhead, freie Kontingente, Reads für Regelprüfungen, Wiederholungen, Initialisierung, Cloud-Functions-Compute und zusätzliche Geräte können die Rechnung verändern. Der modellierte V41-Aufrufzähler ermöglicht eine separate Compute-Schätzung. Die tatsächliche Abrechnung muss bei einer später autorisierten Qualifizierung gemessen werden. Es wurde keine Infrastruktur aktiviert.

Die Inventur liest die Objektkollektion seitenweise. Bei alten Waisen prüft der Client zusätzlich die gesamte bestätigte Historie kryptografisch. Diese zusätzlichen Reads und Löschungen sind im Modell nicht enthalten. Bestätigte Historie wird derzeit unbegrenzt geschützt und kann den Speicherbedarf langfristig erhöhen.
