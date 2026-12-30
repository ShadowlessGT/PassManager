# Migration und Rücknahme

Eine Migration verlangt ein serverseitig freigegebenes Konto, ausdrückliche Bestätigung einer extern geprüften Sicherung und einen vollständig vergleichbaren Ausgangsstand. Das Labor prüft vorhandene P0.16-Inhalte einschließlich Anhängen vor der Aktivierung. Neue Objekte werden separat hochgeladen und vor der ersten Aktivierung vollständig entschlüsselt und verglichen. Der Server vergleicht den bisherigen Cloud-Token beim Head-Wechsel.

Nach Aktivierung sperren Regeln alte Schreibpfade und den Zugriff auf den veralteten aktuellen Stand. Historische P0.16-Sicherungen bleiben lesbar. Ein Einfrieren der Freigabe stoppt weitere Schreibvorgänge. Die alten Schreibpfade werden nicht wieder geöffnet. Ein vollständiger Export aus einer authentifizierten P0.17-Wurzel ist der sichere Ausgangspunkt für eine spätere Rückführung.

Das Labor kann historische P0.16-Umschläge über einen eigentümergebundenen Archiv-Callable und die erhaltenen Segmentmanifeste lesen. Vor dem separaten `.parola`-Export wird der gewählte Stand mit seinem ursprünglichen Passwort entschlüsselt.

Keine produktive Migration ausgeführt. Automatischer Beitritt bei voneinander abweichenden lokalen Tresoren und vollständiger Rückführungsassistent fehlen. Ein neuer Client kann im Labor nur bei nachgewiesener Inhaltsgleichheit beitreten.
