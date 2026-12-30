# P0.17 Arbeitsstand

Ausgangspunkt `9f3a707`, Branch `main`. Die produktive V40 bleibt unverändert. P0.17 ist ein lokaler Qualifizierungsstand mit ausschließlich im Entwicklungsmodus und für Demo-Emulatorprojekte zugänglichem Labor.

## Erledigt

- Architekturvergleich, verschlüsselte Revisionen, paginierte Manifeste und separate Anhangsobjekte.
- Lokaler Drei-Wege-Merge, explizite Konfliktentscheidungen, bestätigte Löschabsicht und Einzelabgleich.
- Persistierbarer verschlüsselter Synchronisierungszustand und wiederholbare Upload-Pläne.
- Lokale Firestore-Regeln, serverseitige Aktivierung und kontobezogene Freigaben vorbereitet.
- Unit-, Firestore-Emulator- und lokale Größen-/Laufzeitmessungen durchgeführt.

## Offen

Vollständige Browser-/Android-Qualifizierung des Labors, geräteübergreifender Schlüsselwechsel, belastbare Wiederaufnahme nach zwischenzeitlich verändertem lokalem oder entferntem Stand, sichere Garbage Collection, Ressourcen- und Missbrauchsgrenzen sowie unabhängige Prüfung. Die reguläre Oberfläche nutzt P0.16. Keine Freigabe für V41 oder produktive Migration.
