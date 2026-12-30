# P0.26 – V45

## Ergebnis

Der native Start zeigt während der unveränderten WebView-Sicherungsprüfung das Parola-Logo und einen unbestimmten Fortschrittsindikator. Es gibt keine Mindestdauer. Die Notfallaktionen erscheinen nur bei fehlgeschlagener Sicherung. Fenster, WebView und initiales HTML erhalten einen dunklen Hintergrund.

Die V44-Oberfläche speicherte den Verbindungsmarker vor der bestätigten Erstübertragung und konnte die Automatik trotz fehlender Bestätigung einschalten. V45 trennt einen ausstehenden Schlüsselkontext von der bestätigten Verbindung und prüft Serverrevision, Sequenz und lokalen Wiederaufnahmestand vor der Freigabe. Ein vorhandener Legacy-Stand und seine Bilder müssen zum lokalen Stand passen. Abweichungen werden angehalten. Fehleranzeigen enthalten nur fest definierte Codes und Verarbeitungsschritte.

Die konkrete Ursache des Fehlers auf dem persönlichen Konto ist nicht nachgewiesen. V44 lieferte dafür keinen ausreichenden Fehlercode. Es wurde keine Produktionssynchronisierung erzwungen und keine Änderung am Samsung vorgenommen.

## Lokale Nachweise

- TypeScript, 235 Vitest-Tests und Android-Debug-Unit-Tests bestanden.
- `node scripts/test-p026-diagnostics.mjs` prüft Redaktion und ausstehende Marker.
- `firebase emulators:exec --only firestore --project demo-parola-p021 "node scripts/test-p021-firestore.mjs"` bestanden. Ausschließlich synthetischer Demo-Stand.
- Der ältere P0.17-Emulatortest scheitert an einer überholten Erwartung einer obligatorischen kontobezogenen Freigabe. Er ist kein Nachweis für die aktuelle P0.21-Regelarchitektur.
- Vergleich auf isoliertem Android-Emulator mit identischer synthetischer Web-Oberfläche und V44-/V45-Nativeinstieg, je fünf Läufe. Median bis zur beobachteten MainActivity kalt 1659/2385 ms, warm 194/213 ms. Die Messung umfasst ADB-Abfragen und erfasst keine fertige WebView-Darstellung. Kein Geschwindigkeitsgewinn nachgewiesen. Emulatorlast und Dateisicherung beeinflussen den Wert. Keine Messung auf dem Samsung.

## Kandidat und Freigabe

- 0.7.27 (45), Paket `com.shadowlessstudios.passwordmanager`
- `tools/play-release/out/Parola-v0.7.27-vc45-P026-SIGNED.aab`
- SHA-256 `E0A09B37BAC3455CE337DEA5C1BB53D90B012363EF3DC45DC3FA55E815A55EA7`
- Upload-Zertifikat, Signatur, Manifest, Web-Assets und Quellfingerabdruck lokal geprüft.
- Keine Veröffentlichung. Für die echte Aktivierung ist zunächst die gesonderte interne Veröffentlichung und anschließend ein autorisiertes Update auf V45 erforderlich. Danach den Cloud-Status prüfen und bei abweichendem Stand anhalten. Erst die bestätigte Serverrevision belegt die Aktivierung.
