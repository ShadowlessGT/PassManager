# Kryptografie und Schlüssel

P0.16 nutzt PBKDF2-SHA-256 mit 600.000 Iterationen und AES-256-GCM. P0.17 sieht einen zufälligen separaten AES-Datenschlüssel vor, verschlüsselt mit dem bestehenden masterpasswortabgeleiteten Schlüssel. Schlüsselhüllen enthalten öffentlichen Salt, Nonce und authentifizierten Ciphertext. Schlüsselmaterial und Master-Passwort verlassen den Client ausschließlich in verschlüsselter Form beziehungsweise gar nicht.

HKDF-SHA-256 trennt Schlüssel nach Konto, Tresor und Objekttyp. AES-GCM verwendet pro Vorgang zufällige 96-Bit-Nonces. AAD bindet Format, UID, Tresor, Typ, Objekt-ID, Revision und Vorgänger. Entschlüsselung prüft den erwarteten Kontext. Ein authentifiziertes Manifest bestimmt die gültigen Revisionen. Der Client prüft die Vorgängerkette gegen seinen bestätigten Stand. Wiederholte oder zurückgesetzte Wurzeln werden bei fehlender Abstammung abgelehnt.

`incrementalKeyring.ts` testet das Neuverpacken desselben Datenschlüssels. Der serverseitige Wechsel ist per CAS vorbereitet. Eine vollständige atomare Integration in den regulären Master-Passwort-Wechsel steht aus. Alte Schlüsselhüllen bleiben zur Wiederherstellung erhalten. Ein kompromittierter Datenschlüssel erfordert eine gesonderte vollständige Schlüsselrotation. Geräteauthentisierung und Replay auf einem Gerät ohne vertrauenswürdigen lokalen Anker bleiben Prüfbereiche.
