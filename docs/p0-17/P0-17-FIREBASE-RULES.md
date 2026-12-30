# Firebase-Sicherheitsgrenzen

Die neuen Regeln erlauben nur dem authentifizierten Eigentümer das Anlegen begrenzter unveränderlicher Objekte bei serverseitig aktivierter UID. Direkte Client-Schreibzugriffe auf Head, Commit und Freigabe sind gesperrt. Die Callable-Funktion prüft UID, Freigabe, Schlüsselhülle, Baseline und Vorgänger in einer Transaktion. Eine separate administrative Freigabe verlangt den bestehenden dedizierten Migrations-Claim und überprüft den aktuellen Auth-Datensatz.

Nach dem ersten P0.17-Head sperren Regeln P0.16- und Legacy-Schreibpfade. Wartungsfunktionen verweigern die Bereinigung migrierter Konten. Die Kontolöschung entfernt ausschließlich die Daten des authentifizierten Kontos einschließlich neuer Unterkollektionen.

Firebase kann Inhalt und kryptografische Integrität ohne Schlüssel nicht validieren. Der Client prüft diese lokal. Serverseitige Mengen- und Ratenbegrenzung für direkte Objektanlagen, Geräteattestierung und unabhängiges Regel-Audit fehlen. Keine Regeln oder Functions wurden bereitgestellt.

Die produktive Basis wurde am 30.12.2026 ausschließlich lesend geprüft. Die erforderlichen Änderungen und Freigabeschritte stehen in [Cloud-Rollout](P0-17-CLOUD-ROLLOUT.md). Der V41-Kandidat benötigt eine explizite Build-Freigabe, serverseitige Kontofreigabe und lokale Zustimmung.
