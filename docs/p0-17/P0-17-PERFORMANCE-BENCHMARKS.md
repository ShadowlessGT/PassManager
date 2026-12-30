# Lokale Benchmarks

Reproduktion mit `node scripts/benchmark-p017.mjs` und `node scripts/benchmark-p017.mjs --capacity`. Die JSON-Dateien enthalten Messungen aller Szenarien. Synthetische Daten, Node 24 unter Windows. V40 verschlüsselt den ganzen Tresor, V41 plant neue Objekte und Manifestseiten. Gemessen sind JSON-Nutzdaten der erzeugten Ciphertexte einschließlich Protokollmetadaten, keine tatsächlichen Netzwerkpakete.

| Datensatz | V40 Passwortänderung | V41 | Ersparnis |
| --- | ---: | ---: | ---: |
| 100 Einträge | 37.094 B | 7.341 B | 80,21 % |
| 500 Einträge, 10 MiB Anhänge | 14.166.958 B | 12.161 B | 99,91 % |
| 1.000 Einträge, 30 MiB Anhänge | 42.314.986 B | 13.485 B | 99,97 % |
| 1.000 Einträge, 54 MiB Anhänge | 75.869.418 B | 14.493 B | 99,98 % |

Zufällige IDs und Nonces können die Werte geringfügig verändern. Die 95-%-Zielmarke wurde bei den großen Datensätzen erreicht. Initialer Upload benötigt mehr Objekte und teilweise mehr Bytes. Prozess-RSS ist ein kumulativer Node-Spitzenwert, keine Android-Messung. Netzwerk, realer Firestore-Abrechnungszähler, Android-RAM und Reaktionszeit bleiben offen.
