# V41-Qualifizierung

**NO-GO für Release, internen Test und Produktion.** Version 40 bleibt unverändert. VersionCode 41 und VersionName 0.7.23 werden erst nach abgeschlossener lokaler Qualifizierung gesetzt. Es wurde kein signiertes AAB erstellt.

Lokal implementiert sind Protokollkern und isoliertes Labor. Automatisiert geprüft wurden Kernlogik sowie Auth-, Functions- und Firestore-Emulator einschließlich autorisierter und abgewiesener Callables. Ein isoliertes Edge-Profil und ein Android-WebView-Test mit separater Labor-Paketkennung prüften Labormigration, automatische Änderung und Inhaltsvergleich. Vollständige Offline-, APK-/OTA- und physische Gerätetests stehen aus. Die neuen Funktionen sind nur bei Vite-Entwicklungsmodus, explizitem Laborflag, Emulatorflag und einem `demo-`-Projekt erreichbar.

Vor einer nächsten Qualifizierung sind die offenen Punkte der Testmatrix zu schließen. Die P0.16-Sicherheitsprüfungen bleiben verbindlich. Keine Veröffentlichung, Installation oder produktive Firebase-Änderung wurde ausgeführt.
