# P0 emergency recovery

Read-only recovery panel before unlock: current vault, previous copy, snapshots, encrypted file, authenticated cloud download. No recovery writes. Atomic creation rejects any existing record. Storage failure blocks creation.

Verified on VPSTAGOL01L: 163 unit tests, TypeScript/Vite build, isolated Edge recovery integration with actual IndexedDB and mocked Firebase, wrong password, background lock, sign-out and sign-out during delayed key derivation, unchanged encrypted copies. Real Android and Firebase recovery not tested. Firebase web SDK configuration retrieved using authorized CLI, ignored locally. Original OTA signing key unavailable in checked locations; private PC offline. No deployment or phone changes. Root cause of user's missing vault remains unknown.