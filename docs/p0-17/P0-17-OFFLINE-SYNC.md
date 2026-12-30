# Offline-Synchronisierung

Der bestehende lokale Tresor bleibt die erste dauerhafte Speicherung. Der bestätigte Basisstand und vorbereitete Upload-Pläne werden als verschlüsselter Zustand im lokalen IndexedDB-Speicher abgelegt. Pläne werden vor dem Upload gespeichert und verwenden beim Wiederholen identische Revisionen und Ciphertexte. Der Head wird erst nach bestätigter Übertragung aktiviert.

Im entsperrten Labor kann der lokal eingehende Daten-Schlüssel aus der Schlüsselhülle geladen werden. Automatik berücksichtigt die bestehende Cloud-Zustimmung; bei Verbindungsfehlern wird begrenzt wiederholt. Es wird kein Master-Passwort gespeichert. Änderungen während Offline-Zeiten werden beim nächsten Abgleich mit dem bestätigten Basisstand verglichen. Explizite Löschabsichten werden atomar mit dem lokalen Vault gespeichert.

Bei Änderungen während eines unterbrochenen Plans oder einem inzwischen fortgeschrittenen entfernten Head archiviert der Client den unterbrochenen Plan verschlüsselt und plant neu. Bis zu acht Pläne bleiben erhalten. Ohne gemeinsamen Basisstand oder nach Erreichen der Grenze stoppt er. Konkurrierende Aktivierung wurde im Emulator geprüft. Offline-Neustart wurde in Edge und Android-WebView mit synthetischen Daten geprüft. Physische Netzwechsel, Hintergrundbetrieb und Betrieb bei gesperrtem Tresor bleiben offen.
