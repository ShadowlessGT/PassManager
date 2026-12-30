# P0.22 – Ergebnis der kontrollierten Produktionsqualifizierung

## Bereitstellung

Am 30.12.2026 im Projekt `password-manager-parola` ausschließlich Firestore-Regeln und Indizes bereitgestellt. Die aktive Rules-Revision ist `a11d336b-6cfe-45f5-97a1-de293932f9ed`. Die normalisierte SHA-256 stimmt mit `firestore.rules` überein. Die Ausnahme `incrementalObjects.ciphertext` ist aktiv, der vorhandene `chunkStaging`-Index ist READY. Bestehende Function-Revisionen und Datenbankregion wurden durch Vergleich der verschlüsselten Vorher-/Nachher-Snapshots als unverändert bestätigt.

Keine Functions, Storage-Buckets, Tarifänderungen oder weiteren Dienste bereitgestellt. Der DPAPI-geschützte Rollback-Snapshot liegt unter `%LOCALAPPDATA%\ParolaProductionQualification\rollback`. Die Rules gelten für die gesamte Datenbank. Bei einer Rücknahme muss berücksichtigt werden, ob inzwischen Konten migriert wurden.

## Tatsächlicher Cloud-Test

Zwei neu angelegte synthetische Auth-Konten, drei getrennte SDK-Clientinstanzen, ausschließlich künstliche Daten. Keine Kundentresore gelesen oder verändert. Die temporäre Ultra-Berechtigung galt nur für das Zieltestkonto. Die folgenden Prüfungen erreichten den erfolgreichen Abschluss vor der Bereinigung.

| Prüfung | Ergebnis |
| --- | --- |
| Ultra-Berechtigung und Kontrollkonto ohne Berechtigung | Bestanden |
| Synthetische Bildkonvertierung, Erhalt der lokalen Originale | Bestanden |
| Vollständige Erstübertragung und unverändertes Legacy-Archiv | Bestanden |
| Alte Schreibzugriffe nach Migration und fremder UID-Zugriff | Abgewiesen |
| Exakte Wiederherstellung in einer zweiten SDK-Clientinstanz | Bestanden |
| Segmentierte Bildübertragung und Wiederherstellung | Bestanden |
| Inkrementelle Passwortänderung | Bestanden |
| Deaktiviertes Netzwerk, verschlüsselte lokale Wiederaufnahme und erneute Synchronisierung | Bestanden |
| Gleichzeitige Passwortänderung | Konflikt erkannt, lokaler Stand erhalten |
| Historische Wiederherstellung | Bestanden |

Der Test verwendet den echten Firebase-Dienst und den V43-Synchronisierungscode. Bildkonvertierung im Produktionstest erfolgte mit FFmpeg. Der zuvor bestandene Browsertest prüft separat die WebP-Konvertierung der App. Die zweite Instanz war ein isolierter SDK-Client, keine installierte Android-App. Nativer Google-Login und Android-WebView auf einem realen Gerät wurden hier nicht geprüft.

Die ersten Testläufe erforderten Korrekturen am Testaufbau. Ein Legacy-Testdatensatz überschritt das bekannte alte Limit. Ein Vergleich unterschied fehlende und undefinierte optionale Felder, anschließend wurde eine versehentliche Referenzänderung im Testfixture korrigiert. Die App und das AAB wurden dafür nicht geändert. Es gab keinen festgestellten Verlust von Kundendaten.

Die automatische Bereinigung meldete zunächst einen unbestätigten Abschluss. Ein separater lesender Auth-/Firestore-Nachweis bestätigte danach, dass beide Testidentitäten, deren Tresor-Unterkollektionen und die temporäre Berechtigung nicht mehr vorhanden sind. Lokale verschlüsselte Testdateien wurden ebenfalls entfernt.

## Release

V43 / 0.7.25, signiertes AAB `tools/play-release/out/Parola-v0.7.25-vc43-P021-SIGNED.aab`, SHA-256 `96C01380FA8DBEE5E4F70679987E1A75DB68AE219151131096A9D64C248FC090`. Signatur, Metadaten und 35 Web-Assets erneut geprüft. Die lesende Play-API-Abfrage listete VersionCode 43 weder unter Bundles noch unter Tracks. Die endgültige Annahme durch Play erfolgt erst beim Upload.

**GO für einen kontrollierten internen Google-Play-Test**, nach separater Veröffentlichungsfreigabe. Keine Veröffentlichung oder Samsung-Installation vorgenommen. Öffentliche Freigabe bleibt offen. Unabhängiger externer Sicherheitsaudit, physische Stromausfalltests und sichere langfristige Historienbereinigung stehen aus. Automatische Löschung historischer Sicherungen bleibt deaktiviert.
