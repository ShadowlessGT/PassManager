# Lokale Benchmarks

Reproduktion mit `node scripts/benchmark-p017.mjs` und `node scripts/benchmark-p017.mjs --capacity`. Die JSON-Dateien enthalten Messungen aller Szenarien. Synthetische Daten, Node 24 unter Windows. V40 verschlüsselt den ganzen Tresor, V41 plant neue Objekte und Manifestseiten. Gemessen sind JSON-Nutzdaten der erzeugten Ciphertexte einschließlich Protokollmetadaten, keine tatsächlichen Netzwerkpakete.

| Datensatz | V40 Passwortänderung | V41 | Ersparnis |
| --- | ---: | ---: | ---: |
| 100 Einträge | 37.094 B | 6.561 B | 82,31 % |
| 500 Einträge, 10 MiB Anhänge | 14.166.958 B | 10.293 B | 99,93 % |
| 1.000 Einträge, 30 MiB Anhänge | 42.314.986 B | 14.729 B | 99,97 % |
| 1.000 Einträge, 54 MiB Anhänge | 75.869.418 B | 14.493 B | 99,98 % |

Zufällige IDs und Nonces können die Werte geringfügig verändern. Die 95-%-Zielmarke wurde bei den großen Datensätzen erreicht. Initialer Upload benötigt mehr Objekte und teilweise mehr Bytes. Prozess-RSS ist ein kumulativer Node-Spitzenwert, keine Android-Messung. Netzwerk, realer Firestore-Abrechnungszähler, Android-RAM und Reaktionszeit bleiben offen.

Der gesonderte Schlüsselwechsel verschlüsselt den vollständigen aktuellen Stand einschließlich Anhängen neu. Gewöhnliche Änderungen behalten die inkrementelle Übertragung bei. Historische Stände bleiben mit ihren verschlüsselten früheren Schlüsseln lesbar.
