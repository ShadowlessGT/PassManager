# Firebase-Sicherheitsgrenzen

Die neuen Regeln erlauben nur dem authentifizierten Eigentümer das Anlegen begrenzter unveränderlicher Objekte bei serverseitig aktivierter UID. Direkte Client-Schreibzugriffe auf Head, Commit und Freigabe sind gesperrt. Die Callable-Funktion prüft UID, Freigabe, Schlüsselhülle, Baseline und Vorgänger in einer Transaktion. Eine separate administrative Freigabe verlangt den bestehenden dedizierten Migrations-Claim und überprüft den aktuellen Auth-Datensatz.

Nach dem ersten P0.17-Head sperren Regeln P0.16- und Legacy-Schreibpfade. Wartungsfunktionen verweigern die Bereinigung migrierter Konten. Die Kontolöschung entfernt ausschließlich die Daten des authentifizierten Kontos einschließlich neuer Unterkollektionen.

Firebase kann Inhalt und kryptografische Integrität ohne Schlüssel nicht validieren. Der Client prüft diese lokal. Serverseitige Mengen- und Ratenbegrenzung für direkte Objektanlagen, Geräteattestierung und unabhängiges Regel-Audit fehlen. Keine Regeln oder Functions wurden bereitgestellt.

Für eine spätere Freigabe wären die neuen Regeln, die Ausnahme für `incrementalObjects.ciphertext` in den Indexdefinitionen und die Functions `activateIncrementalSync`, `rotateIncrementalWrappingKey`, `setIncrementalAccess` und `getIncrementalLegacyArchive` bereitzustellen. Bestehende Regeln und Indizes müssen zusammengeführt und zunächst separat qualifiziert werden. Das aktuelle Client-Labor ist produktiv gesperrt.
