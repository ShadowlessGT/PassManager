# Migration und Rücknahme

Eine Migration verlangt ein serverseitig freigegebenes Konto, ausdrückliche Bestätigung einer extern geprüften Sicherung und einen vollständig vergleichbaren Ausgangsstand. Das Labor prüft vorhandene P0.16-Inhalte einschließlich Anhängen vor der Aktivierung. Neue Objekte werden separat hochgeladen und vor der ersten Aktivierung vollständig entschlüsselt und verglichen. Der Server vergleicht den bisherigen Cloud-Token beim Head-Wechsel.

Nach Aktivierung sperren Regeln alte Schreibpfade und den Zugriff auf den veralteten aktuellen Stand. Historische P0.16-Sicherungen bleiben lesbar. Ein Einfrieren der Freigabe stoppt weitere Schreibvorgänge. Die alten Schreibpfade werden nicht wieder geöffnet. Ein vollständiger Export aus einer authentifizierten P0.17-Wurzel ist der sichere Ausgangspunkt für eine spätere Rückführung.

Das Labor kann historische P0.16-Umschläge über einen eigentümergebundenen Archiv-Callable und die erhaltenen Segmentmanifeste lesen. Vor dem separaten `.parola`-Export wird der gewählte Stand mit seinem ursprünglichen Passwort entschlüsselt.

Die synthetischen V37-/V39-Einzel- und V40-Segmentformate wurden im Emulator migriert. Der Test ändert danach einen Eintrag, exportiert den neuesten Stand und prüft Entschlüsselung sowie den bestehenden Parola-Importvalidator. Die ursprünglichen Cloud-Objekte bleiben unverändert. Die Android-Updateprüfung verwendet simulierte Versionscodes und prüft den Erhalt der lokalen Daten.

Für eine Rückkehr zuerst den neuesten V41-Stand verschlüsselt exportieren und lokal prüfen. Danach kann eine ältere App den Export lokal importieren. Die P0.17-Cloud-Freigabe kann eingefroren werden. Die alten Cloud-Schreibpfade bleiben gesperrt, damit neuere Änderungen nicht verloren gehen. Ein automatisches Zurückschreiben in das alte Cloudformat ist nicht implementiert. Ein neuer Client kann bei abweichendem lokalem Inhalt nicht automatisch beitreten. Es wurde keine produktive Migration ausgeführt.
