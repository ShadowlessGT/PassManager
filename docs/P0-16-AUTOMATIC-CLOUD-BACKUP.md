# P0.16 Automatische Cloud-Sicherung

Aktueller Stand und offene Nachweise stehen in der [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Frühere Aussagen zu unveränderten Regeln und fehlender Segmentierung beschreiben den ursprünglichen Stand.

Der Vordergrund-Worker prüft WLAN, Konto und Einwilligung. Nach einem Passwortwechsel wird der verschlüsselte Auftrag gemeinsam mit der lokalen Revision gespeichert. Bei einer ausdrücklich gewählten Wiederherstellung wird die automatische Sicherung pausiert. Bereits laufende Netzwerkrequests können nicht zurückgerufen werden.

Der standardmäßig deaktivierte Chunk-Kandidat prüft SHA-256, unveränderliche Teile und den revisionsgebundenen Zeiger. Der Emulator prüft Migration, konkurrierende Geräte, Abbruch und Entschlüsselung großer synthetischer Tresore. Die Regeln und das Backend sind ausschließlich Quellcode. Für spätere Freigabe sind vollständige serverseitige Validierung, Ressourcenlimits und Kontolöschung gesondert zu prüfen.

Der bisherige Dokumentpfad bereinigt historische Generationen begrenzt und schützt authentifizierte Kopien. Bei zu großen oder nicht verifizierbaren Historien bleibt die Bereinigung aus. Der Chunk-Pfad besitzt noch keine freigegebene Bereinigung. Die Warteschlange läuft beim App-Start weiter. Ein nativer Hintergrunddienst ist nicht vorhanden.

Die neue Quellcode-Implementierung enthält einen standardmäßig deaktivierten Chunk-Bereinigungsaufruf. Er prüft den aktuellen Kopf, die Aufbewahrungsregeln, zwei geschützte Generationen und die Ciphertext-Digests vor einer atomaren Löschung der Teile. Das Manifest bleibt als Verbindung in der Historie erhalten. Der Server kann AES-GCM ohne Master-Schlüssel nicht selbst prüfen. Die lokale Prüfung durch den autorisierten Client bleibt erforderlich.

Die verschlüsselte Warteschlange bewahrt bis zu 32 ausstehende Änderungen in Reihenfolge. Bei voller Warteschlange wird der lokale Schreibvorgang abgewiesen. Leere Tresore ersetzen keine gefüllte Cloud-Sicherung. Der Worker setzt bei geöffnetem oder erneut gestarteten Client fort.

Die Funktion erfordert eine erneute ausdrückliche Einwilligung für vollständige Sicherungen einschließlich Bildern. Bereits vorhandene ältere Aktivierungen gelten ohne diese Einwilligung als deaktiviert. Ausschließlich lokal verschlüsselte Envelopes werden zusammen mit UID und erwarteter Cloud-Revision im lokalen Transaktions-Outbox-Eintrag vorgemerkt.

Der Vordergrundprozess prüft die Warteschlange beim Start, bei Online-Ereignissen und regelmäßig. Er prüft UID und Revision, lädt transaktional hoch und liest vom Server zur Bestätigung zurück. Ein wiederholter identischer Upload ist idempotent. Bei Konflikt bleibt der Auftrag erhalten. Bei Kontowechsel erfolgt kein Upload für das alte Konto. Leere Tresore werden nicht automatisch hochgeladen. Ein neuerer lokaler Auftrag kann einen älteren zusammenfassen.

Cloud-Transaktionen erzeugen inhaltsadressierte unveränderliche Generationen und aktualisieren den aktiven Stand gemeinsam. Die bestehende UID-Regel bleibt unverändert. Große Tresore oberhalb des Dokumentlimits werden abgewiesen und bleiben lokal erhalten. Segmentierung mit signiertem beziehungsweise authentifiziertem Manifest und atomarem Zeiger oder verschlüsselter Objektspeicher benötigen eine gesonderte Sicherheitsprüfung und gegebenenfalls Kostenfreigabe.

Grenzen bleiben Android-Hintergrundausführung, fehlende native Hintergrundplanung, Aufbewahrung und Konfliktauflösung. Ein Upload kann bei geschlossener App bis zum nächsten Start ausstehen. Es wurden keine produktiven Regeln oder Dienste geändert.
