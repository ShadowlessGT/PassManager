# Architekturentscheidung

Gewählt ist eine hybride Architektur aus unveränderlichen verschlüsselten Objektrevisionen, einem atomar aktivierten Manifest und erhaltenen historischen Manifesten. P0.16-Vollsicherungen bleiben ein separater Wiederherstellungsweg.

| Variante | Bewertung |
| --- | --- |
| Eintragsdokumente | Kleine Änderungen, ohne Revisionen unzureichender Konflikt- und Wiederherstellungsschutz. |
| Änderungsjournal | Effizient bei Änderungen, Wiederherstellung hängt von vollständiger Kette ab. |
| Revisionen und Manifest | Nachvollziehbare Stände, atomare Aktivierung, zusätzliche Metadaten. |
| Checkpoints und Änderungen | Schnelle Wiederherstellung zwischen Checkpoints, komplexe Journalpflege. |
| Hybrid | Gewählte Grundlage. Unveränderliche Manifestwurzeln bilden vollständige Checkpoints, P0.16 bleibt erhalten. |

32 deterministische Manifestseiten begrenzen die bei Einzeländerungen erneut übertragenen Metadaten. Ein Head-Wechsel erfolgt per serverseitiger Transaktion. Die letzte bestätigte Wurzel bleibt erhalten. Das Format wird erst nach expliziter Freigabe und Prüfung des Ausgangsstands aktiviert. Die Infrastruktur bleibt lokal vorbereitet.

Kosten für Initialisierung und viele kleine Dokumente sind höher. Die automatische Bereinigung entfernt ausschließlich sicher eingegrenzte alte Waisen. Bestätigte Historie bleibt erhalten. Die Grenzen sind in `P0-17-GC-RETENTION.md` dokumentiert.
