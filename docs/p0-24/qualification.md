# P0.24 – V44 hotfix qualification

Version 0.7.26 (44). Base 3da0b90. Local release candidate only.

## Changes

- New .parola V2 format uses a random file salt, HKDF-SHA-256 and independently authenticated AES-GCM frames. The header, frame index, type and length are authenticated. A mandatory final frame detects truncation, reordering and trailing bytes.
- Android uses the Storage Access Framework and bounded bridge calls. The selected document is reopened and compared with the original serialized vault where the provider permits this. If reopening is unavailable, the user must select and verify the file. A provider that cannot establish an empty destination is rejected. A failed write can leave a partial destination document; it is never used as a verified backup.
- V1 encrypted JSON backups remain readable and can still be exported as historical envelopes. V1 uses a single AES-GCM envelope and requires whole-envelope decryption. V2 reads and parses incrementally. The active vault model and existing local encryption/replica API still require memory proportional to vault size. Device memory, provider limits and OS limits remain relevant.
- Destination free space is checked when a provider exposes a regular file descriptor. Remote providers may not report capacity. A write error is handled without modifying the active vault.
- Guided cloud setup requires a verified backup. The local master key is reused while unlocked; a different cloud password is requested only for a detected different wrapping salt. Existing cloud rules and backend architecture are unchanged.
- The 100 MB application-level native replica cap was removed. Native replica APIs still use Java arrays and the existing full-envelope bridge; large-vault persistence needs device-specific qualification.

## Evidence

- Vitest regression: 235 passed, one opt-in size test skipped in the default suite.
- Separate synthetic 50, 100, 250 and 500 MiB runs passed encryption, segmented read/decryption and exact image and history comparison in Node. These tests reconstruct the in-memory model. They do not establish 500 MiB persistence on Android.
- Isolated Android AVD parola-forensic-p016-v40-5cbe6446, separate package com.shadowlessstudios.passwordmanager.p024lab. The original Java plugin was reproduced in a debug-only fixture with 31 MiB and returned the 30 MB error. The new plugin saved and reopened a 31 MiB synthetic file through the actual Android picker. Manual selection, password entry and full comparison also succeeded.
- Dark and light WebView layouts inspected on the emulator. The screenshots contain synthetic data only. The legacy screenshot includes debug-only test controls.
- TypeScript, Android unit tests, release bundle build, signature verification, package/version and asset/source fingerprint verification passed.
- No physical Samsung installation, Firebase changes, cloud uploads or Play publication performed.

## Signed candidate

Local file tools/play-release/out/Parola-v0.7.26-vc44-P024-SIGNED.aab, excluded from Git.

SHA-256 8C132AEE521F57034E944E63E53B20551C8F3263B3BA2F8ED72E75AB7BB174BD

The signing script checks the pinned upload certificate. Play App Signing is a separate identity.

## Reproduction

Run npm test and npx tsc --noEmit. Set P024_TEST_MIB to 50, 100, 250 or 500 and run npx vitest run src/streamBackup.large.test.ts separately for each size. Build the isolated lab with node scripts/build-p024-lab.mjs and Gradle :app:assembleDebug -Pp024Lab. Install only the lab package on the named synthetic AVD after checking its identity. Launch P024FixtureActivity. Never target a physical device.

For the release candidate run node scripts/build-p024-v44.mjs, Gradle :app:bundleRelease -Pp024Candidate and scripts/sign-p024-v44-local.ps1 on the authorized Windows signing account. No publication is performed.
