# Automatische Bereinigung

Der entsperrte, freigegebene Client prüft frühestens alle 30 Tage bei aktivierter Cloud-Synchronisierung. Ein Server-Lease sperrt Objektneuanlage und Aktivierung während der Prüfung. Die Epochennummer verhindert die Aktivierung eines vor der Prüfung begonnenen Uploads. Nach 30 Minuten läuft das Lease ab. Fehlende oder beschädigte Historie und fehlgeschlagene Entschlüsselung brechen die Bereinigung ab.

Der Server erlaubt ausschließlich die Löschung mindestens 30 Tage alter Objekte, die **nach** dem letzten bestätigten Commit erstellt wurden. Die Erstellungszeiten stammen von Firestore. Alle früheren Objekte und alle Commit-Wurzeln bleiben geschützt. Der Client markiert zusätzlich die authentifizierte Historie, deren Vorgänger und lokal gespeicherte ausstehende Pläne. Bei einer Wiederaufnahme werden neue Objekte aus dem dauerhaft verschlüsselten Plan erneut bereitgestellt.

Die Regel ist bewusst konservativ. Verwaiste Objekte vor dem letzten Commit und bestätigte Historie werden nicht gelöscht. Damit ist der Speicherbedarf historischer Generationen nicht hart begrenzt. Bei mehr als 200.000 Objekten oder überschrittener Lease-Dauer stoppt der Client. Die Inventur und historische Prüfung können erhebliche Lesekosten verursachen. Eine spätere sichere Historienaufbewahrung benötigt eine gesonderte Protokoll- und Aufbewahrungsentscheidung.

Der Emulator prüft Lease-Ausschluss, Schutz bestätigter und junger Objekte sowie Löschung eines synthetischen alten Waisen mit vorgestellter Testuhr. Es wurden keine echten Daten gelöscht.

## Entscheidung zur langfristigen Begrenzung

Eine harte Grenze bestätigter Historie ist im vorhandenen Protokoll nicht sicher durchsetzbar. Jeder bestätigte Commit bleibt über Vorgängerreferenzen und historische Manifeste erreichbar. Ein Objekt kann außerdem von mehreren Ständen, Konflikten und lange offline befindlichen Geräten benötigt werden. Ein pauschales Löschen nach Alter oder Anzahl würde diese Zusagen brechen. Der aktuelle Kandidat löscht deshalb keine bestätigten Stände.

Für eine begrenzte Historie wären eine ausdrücklich vereinbarte Aufbewahrungsfrist, unabhängig entschlüsselbare und vollständig geprüfte Checkpoints, eine atomar aktivierte neue Historiengrenze sowie ein Verfahren zur Wiederanbindung lange offline befindlicher Geräte erforderlich. Offene Konflikte und ausstehende Pläne müssten über die Grenze hinweg sicher gepinnt oder separat archiviert werden. Erst nach nachgewiesener Wiederherstellung und vollständiger Erreichbarkeitsprüfung dürfte gelöscht werden. Diese Protokolländerung ist im signierten Kandidaten nicht enthalten. Bis zu ihrer gesonderten Qualifizierung bleibt die konservative Aufbewahrung verbindlich.
