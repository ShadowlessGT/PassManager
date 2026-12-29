# P0.16 Migration

Aktueller Nachweis in der [Sicherheitsmatrix](P0-16-SECURITY-STATUS-2026-12-29.md). Beschädigte aktive Metadaten verhindern weitere Schreibvorgänge. Wiederherstellungen pausieren die automatische Cloud-Sicherung. Der Android-Test 39→39 entschlüsselte eine synthetische native Kopie. Play- und OTA-Übergänge bleiben offen.

Bestehende IndexedDB-Envelopes bleiben lesbar. Der erste erfolgreiche neue Schreibvorgang erzeugt die Revisionsmetadaten. Vorherige Daten werden als Rückfallkopie erhalten. Wiederherstellung verlangt lokale Entschlüsselung. Alte native Kopien werden nicht automatisch entfernt.

Vor einem regulären Update müssen vorhandene Wiederherstellungskandidaten separat verschlüsselt exportiert und durch erneutes Öffnen geprüft werden. Ein erfolgreicher APK-Update erhält üblicherweise App-Daten bei identischer Anwendungssignatur und höherem VersionCode. WebView kann beim Start dennoch seine Dateien verändern. Die Emergency-Edition 38 bleibt auf dem Produktionsgerät unverändert, bis die Sicherung und eine gesonderte Freigabe vorliegen.

Bei einem abgebrochenen Schreibvorgang bleibt die vorherige IndexedDB-Transaktion gültig. Eine vorab gespeicherte native Kopie kann als zusätzlicher Kandidat verbleiben. Cloud-Daten werden beim Start nicht automatisch überschrieben. Alte Passwortstände brauchen das damalige Master-Passwort. Migration und Wiederherstellung auf realen Altinstallationen sind vor Produktionsfreigabe praktisch nachzuweisen.
