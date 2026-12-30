# Datenmodell

`incrementalObjects/{revision}` enthält einen unveränderlichen AES-GCM-Umschlag mit technischem Kontext. Typen sind Eintrag, Kategorie, Anhang, Fragment, Einstellungen und Manifest. Eintragsinhalt, Passwortverlauf und Anhangsreferenzen liegen im verschlüsselten Payload. Löschungen sind verschlüsselte Tombstones. Große Payloads werden in authentifizierte Fragmente zerlegt.

`incrementalHeads/current` enthält Wurzelreferenz, Sequenz, Tresor-, Schlüssel- und Geräte-ID. `incrementalCommits/{revision}` erhält bestätigte Wurzeln. `incrementalKeys/{keyId}` enthält verschlüsselte Schlüsselhüllen. `incrementalAccess/{uid}` ist ausschließlich serverseitig schreibbar.

Sichtbar bleiben technische IDs, Objekttypen, Größen, Elternbeziehungen, Aktivität und Gerätereferenz. Kategorienamen, Titel, Passwörter, Notizen, Historien und Anhangsinhalte werden verschlüsselt. Personen sind im bestehenden Modell Zeichenketten innerhalb des Eintrags und haben noch keine eigenständigen IDs.
