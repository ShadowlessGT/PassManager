# P0.16 Speicherarchitektur

Aktueller Nachweis in der [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Vor dem Fortschreiben wird der aktive Digest geprüft. Native Kopien reservieren freien Speicher und synchronisieren den Dateideskriptor vor der Bestätigung.

Die begrenzte automatische Aufbewahrung schützt zwei unterschiedliche authentifizierte nichtleere Kopien je Salt. Unverifizierte und manuelle Kopien werden nicht automatisch gelöscht. Deshalb besteht keine absolute Speicherobergrenze.

Kritische IndexedDB-Schreibtransaktionen verlangen die Dauerhaftigkeitsstufe `strict`. Ohne Bestätigung wird abgebrochen. Android synchronisiert zusätzlich die Verzeichniseinträge nach der Aktivierung nativer Kopien und während der WebView-Sicherung. Das Verhalten bei physischem Stromverlust bleibt praktisch ungeprüft.

IndexedDB-Lesezugriffe brechen eine unerwartete Neuanlage ab. Die Einrichtung prüft vorhandene lokale Kopien und bei angemeldeter Sitzung den Cloud-Stand. Fehler bleiben Fehler. Schreibvorgänge erfordern die erwartete vorherige Revision.

Ein lokaler Schreibvorgang prüft den neuen verschlüsselten Inhalt, schreibt auf Android zunächst eine separate AtomicFile-Kopie und speichert anschließend Generation, Metadaten, Vorgänger und aktiven Stand gemeinsam in einer IndexedDB-Transaktion. Metadaten enthalten UUIDs, Revision, Vorgänger, Format und SHA-256. Der Digest erkennt inkonsistente Metadaten und ersetzt keine AES-GCM-Authentifizierung. Eine konkurrierende Änderung kann eine zusätzliche, nicht aktivierte native Kopie hinterlassen. Auch sie bleibt zur Prüfung erhalten.

Ältere Passwortgenerationen bleiben nach Passwortwechsel erhalten und benötigen das frühere Passwort. Biometrische Schlüssel bleiben gerätegebunden. Automatische Löschung nach fehlgeschlagener Entsperrung ist deaktiviert.

Offen bleiben plattformspezifische Nachweise für Stromausfall und Dateisystem-Dauerhaftigkeit, eine geprüfte mehrstufige Aufbewahrung und Kapazitätsgrenzen. Die native Kopie und IndexedDB teilen das Gerät als Ausfallbereich. Browser-IndexedDB-Generationen teilen dieselbe Datenbank. Unbegrenztes Wachstum ist möglich. Vor einer Bereinigung müssen mindestens zwei unabhängig geprüfte Generationen erhalten bleiben. Die geplante Aufbewahrung umfasst die letzten 20 Generationen, Tagesstände für 30 Tage, Wochenstände für 12 Wochen und Monatsstände für 12 Monate. Die Revision bestimmt die Reihenfolge, Kalenderdaten dienen nur der Auswahl.
