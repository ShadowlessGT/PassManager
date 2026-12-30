# Zusammenführung

Der Client vergleicht lokalen und entfernten Inhalt mit dem zuletzt bestätigten, authentifizierten gemeinsamen Stand. Unabhängige Einträge und unabhängige Felder werden zusammengeführt. Passwort, Wechselzeit und Historie bilden eine Gruppe. Konkurrierende Änderungen dieser Gruppe verlangen eine Entscheidung. Löschen gegen Bearbeiten ist ein Konflikt. Gerätezeiten bestimmen keinen Gewinner.

Vor einer Konfliktentscheidung werden lokale und entfernte Revision erneut geprüft. Die nicht ausgewählte Cloud-Version bleibt als historische Revision erhalten. Lokale Schreibvorgänge verwenden die bestehende Sicherungsarchitektur. Die Konfliktoberfläche im Labor verbirgt Werte bis zur ausdrücklichen Anzeige.

Feldlisten, Anhänge und Kategorienzuordnungen werden als atomare Felder behandelt. Semantische Spezialfälle und konkurrierende Kategorienumbenennungen benötigen zusätzliche Qualifizierung.
