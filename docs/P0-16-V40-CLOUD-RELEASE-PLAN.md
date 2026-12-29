# P0.16 Version 40 – Cloud-Vorbereitung

## Ursache und Nachweisgrenze

Version 39 verwendet im Standardbuild den Dokumentpfad mit weniger als 900.000 Base64-Zeichen Ciphertext. Das entspricht ungefähr 675.000 Byte verschlüsseltem Inhalt vor Base64, abzüglich GCM-Tag. Bilder und portable Einstellungen zählen mit. Der segmentierte Pfad war ohne `VITE_P016_CHUNKED_CLOUD=true` ausgeschaltet. Die zusätzliche Backend-Option muss `VITE_DELETE_ACCOUNT_BACKEND=functions` sein.

Die Meldung passt zu dieser Grenze. In fünf lokal vorhandenen, als V39 bezeichneten AABs wurde der alte Limitpfad im JavaScript gefunden und kein aktives Chunk-Protokoll. Die installierte Samsung-Binärdatei und deren konkrete Tresorgröße wurden nicht ausgelesen. Die Zuordnung eines bestimmten lokalen AABs zur Installation bleibt unbestätigt. Der automatische Aktivierungspfad prüft nun ebenfalls die Größe vor dem Einreihen.

## Build und Grenzen

`npm run android:sync:p016-v40` erstellt das explizite V40-Webbundle und synchronisiert es lokal mit Android. Die eingecheckte Modusdatei enthält ausschließlich die beiden Feature-Flags. Öffentliche Firebase-App-Konfiguration kommt aus der lokalen Umgebung. Der Release-Asset-Schritt verweigert ein Bundle ohne passenden V40-Marker. Die normale Web-Build-Konfiguration aktiviert den Pfad weiterhin nicht.

Das Protokoll erlaubt 256 Teile mit jeweils maximal 300.000 Base64-Zeichen. Die Obergrenze beträgt 76.800.000 Zeichen, entsprechend ungefähr 57.600.000 Byte verschlüsseltem Klartextformat einschließlich GCM-Tag. Das umfasst JSON, Bilder und eingebettete Anhänge. Bilddateien sind selbst bereits Base64-kodiert. Browser-/WebView-Speicher und Arbeitsspeicher können früher begrenzen. Ein Firestore-Dokument ist auf 1 MiB begrenzt. Siehe [Firestore-Limits](https://firebase.google.com/docs/firestore/quotas).

Das aktuelle Tresormodell speichert Bilder als eingebettete Daten und Zusatzfelder als Text. Beliebige eigenständige Binäranhänge sind kein eigener Dateityp des Modells. Die verschlüsselte Dateiimportgrenze wurde an die Cloud-Obergrenze angeglichen.

## Lokale Prüfungen

Der isolierte Auth-/Firestore-E2E-Test verwendet ein synthetisches großes PNG und umfangreiche Notizen. Er prüft manuelle Sicherung, Aktivierung, automatische Änderungen, Offline-Neustart und historische Wiederherstellung in einem zweiten Browser-Profil mit vollständigem Inhaltsvergleich. Die Firestore-Emulatortests prüfen zusätzlich Migration, Archivierung des alten Roots, Sperrung alter Clients, Konflikte und serverseitige Bereinigung. Android-Release-Bundle und TypeScript-Build werden lokal erstellt. Das erzeugte Bundle ist unsigniert und wurde nicht installiert.

Die Befehle sind `npm run test:rules`, `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-p016-cloud-e2e.ps1` und `npm run android:sync:p016-v40` gefolgt von `gradlew :app:bundleRelease` mit lokalem Android SDK und JDK. Der Browser-Test simuliert Offline-Betrieb und belegt keine physische Samsung-Prüfung.

## Kompatibilität

V40 liest bei fehlendem Chunk-Kopf den bisherigen Dokumentstand. Vor der ersten Aktivierung wird ein vorhandener alter Root als separate historische Generation archiviert. Teile und Manifest werden zurückgelesen und geprüft, bevor eine Transaktion den Kopf aktiviert. Konflikte und UID-Wechsel brechen ab. Nach Aktivierung verweigern die vorgeschlagenen Regeln alten Clients den Root-Zugriff und alte Schreibversuche. Dadurch können V39-Clients für dieses Konto keine veraltete Root-Sicherung als aktuellen Stand verwenden. Sie benötigen V40 oder einen neueren kompatiblen Client für Cloud-Zugriff. Lokale Tresore bleiben unberührt.

Die Regeln sind ein Vorschlag im Repository. Ohne vorherige Prüfung und getrennte Bereitstellung funktioniert der Schutz auf dem Server nicht. Bereits existierende produktive Chunk-Köpfe und unarchivierte Roots müssen vor einer Freigabe gesondert geprüft werden.

## Cloud-Kosten

Beispiel mit 10 MiB bereits Base64-kodiertem Ciphertext ergibt 35 Teile, ein Manifest und einen Kopf, also ungefähr 37 Schreibvorgänge je neuer Generation. Upload, Rücklesen und Bestätigung verursachen mindestens etwa 110 Dokument-Reads. Regeln, Wiederholungen und Historie kommen hinzu. 30 Generationen belegen etwa 300 MiB zuzüglich Metadaten und Indizes.

Als reine Modellrechnung mit den veröffentlichten Standardpreisen für Iowa außerhalb der Freikontingente ergeben 1.000 solche Sicherungen etwa 0,0333 USD für 37.000 Writes und 0,033 USD für 110.000 Reads. 300 MiB kosten bei etwa 0,15 USD/GiB-Monat rund 0,044 USD monatlich. Ausgehender Transfer, Regel-Reads, Functions, Löschungen, Indexspeicher und Wiederholungen fehlen in dieser Rechnung. Die tatsächliche Datenbankregion und Abrechnung wurden nicht abgefragt. Kosten hängen von Region und Nutzung ab. Freikontingente gelten projektweit.

Quellen [Google Cloud Firestore Preise](https://cloud.google.com/firestore/pricing) und [Firebase Abrechnung](https://firebase.google.com/docs/firestore/pricing). Die tatsächlichen Preise sind vor Freigabe für die Projektregion zu prüfen. Weitere Annahmen stehen in der [Kostenanalyse](P0-16-CLOUD-COST-ANALYSIS.md).

## Vorbereitung und Freigabe

1. Regeln, Cloud Functions aus `functions/index.js` einschließlich `pruneOwnChunkGeneration` und `deleteOwnAccount`, IAM und vorhandene Indizes in einer separaten Testumgebung prüfen. Keine produktive Änderung wurde ausgeführt. Optionale Indexausnahmen für große Ciphertext-Felder mit vorhandenen Projektindizes zusammenführen. Keine bestehenden Indizes blind ersetzen.
2. Einen unabhängigen verschlüsselten Export und eine geprüfte Wiederherstellung vorbereiten. Vorhandene Root- und Generationsdaten sowie mögliche Chunk-Köpfe prüfen. Keine produktiven Konten als Testdaten verwenden.
3. Erst nach ausdrücklicher Freigabe passende Regeln und benötigte Functions bereitstellen. Alte Clients vor und nach der Migration prüfen. Erst danach einen signierten V40-Build für den gesondert freigegebenen internen Test bereitstellen. Keine automatische Veröffentlichung.
4. Testkonto mit manuellem Upload, Einwilligung, Offline-Änderungen und historischer Wiederherstellung prüfen. Erst nach vollständig bestätigtem Restore weitere Freigabe erwägen.

## Rollback

Bei Fehlern weitere Aktivierungen stoppen und vorhandene Generationen unverändert erhalten. Nach aktivem Chunk-Kopf die Root-Lesesperre beibehalten. Ein Zurücksetzen auf V39 kann den Chunk-Stand nicht lesen. Eine sichere Korrektur benötigt einen kompatiblen vorwärts gerichteten Build mit höherem VersionCode. Ein Rückexport in das alte Dokumentformat ist bei großen Tresoren nicht möglich. Historische Wiederherstellung zunächst separat entschlüsseln und prüfen. Serverregeln und Functions erst nach Inventur und gesonderter Freigabe zurücknehmen.
