# Automatische Bereinigung

Der entsperrte, freigegebene Client prüft frühestens alle 30 Tage bei aktivierter Cloud-Synchronisierung. Ein Server-Lease sperrt Objektneuanlage und Aktivierung während der Prüfung. Die Epochennummer verhindert die Aktivierung eines vor der Prüfung begonnenen Uploads. Nach 30 Minuten läuft das Lease ab. Fehlende oder beschädigte Historie und fehlgeschlagene Entschlüsselung brechen die Bereinigung ab.

Der Server erlaubt ausschließlich die Löschung mindestens 30 Tage alter Objekte, die **nach** dem letzten bestätigten Commit erstellt wurden. Die Erstellungszeiten stammen von Firestore. Alle früheren Objekte und alle Commit-Wurzeln bleiben geschützt. Der Client markiert zusätzlich die authentifizierte Historie, deren Vorgänger und lokal gespeicherte ausstehende Pläne. Bei einer Wiederaufnahme werden neue Objekte aus dem dauerhaft verschlüsselten Plan erneut bereitgestellt.

Die Regel ist bewusst konservativ. Verwaiste Objekte vor dem letzten Commit und bestätigte Historie werden nicht gelöscht. Damit ist der Speicherbedarf historischer Generationen nicht hart begrenzt. Bei mehr als 200.000 Objekten oder überschrittener Lease-Dauer stoppt der Client. Die Inventur und historische Prüfung können erhebliche Lesekosten verursachen. Eine spätere sichere Historienaufbewahrung benötigt eine gesonderte Protokoll- und Aufbewahrungsentscheidung.

Der Emulator prüft Lease-Ausschluss, Schutz bestätigter und junger Objekte sowie Löschung eines synthetischen alten Waisen mit vorgestellter Testuhr. Es wurden keine echten Daten gelöscht.
