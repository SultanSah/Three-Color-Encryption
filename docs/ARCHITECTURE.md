# Architecture

## Overview

PrismSeal 5.0.0 uses one shared cryptographic core with two application shapes:

- a browser UI for human interaction
- a CLI plus Agent skill for AI and automation workflows

The shared core lives in `shared/tri-color-core.js`; `shared/prism-card.js` implements the offline Prism Card used by the opt-in v4/v5 Human Wall. The web UI, CLI, skill, export-page generator, batch ZIP builder, migration/rotation commands, and file-container implementation all use the core. v3 remains the default for ordinary packets, batches, `.pseal` files, and their export pages. v5 "Human Wall 2.0" is the current opt-in human-gate format: single/quorum packets (Prism Card + optional per-share WebAuthn Passkey PRF) and single-share streaming v5 files; v4 packets remain decrypt-compatible. The browser smoke test verifies that the thin UI layer is actually wired to this core (the original 1.0.0 release had a missing UI import that unit-style validation did not catch).

## Layer Map

### 1. Shared core

Files: `shared/tri-color-core.js` and `shared/prism-card.js`. `tri-color-core.js` imports the vendored Argon2id implementation from `vendor/noble-hashes/argon2.js`, the generated export-page runtime from `shared/argon2-runtime.js`, and Prism Card parsing/formatting helpers from `shared/prism-card.js`. `prism-card.js` imports `vendor/qrcode-generator/qrcode.mjs` for QR SVG generation and uses `globalThis.crypto` for card generation/hash derivations (Node 20+ and browsers). The browser workbench additionally loads `vendor/jsqr/jsQR.js` as a classic script (UMD global `jsQR`) for local camera QR scanning.

Responsibilities:

- color normalization, canonicalization, ternary skeleton generation, and passphrase normalization (Unicode NFC, max 1024 characters)
- legacy v1/v2 PBKDF2/AES-GCM key derivation and v3/v4/v5 Argon2id (default) / PBKDF2 fallback derivation
- v2/v3/v4/v5 surface color and packet ID derivation, plus v5 file ID derivation
- strict packet, batch, file, v4/v5 human-gate validation, including v5 passkey descriptor/PRF validation
- v1/v2/v3/v4/v5 decryption; v3 single-packet, batch, and file encryption; opt-in v4 single-card and k-of-n quorum encryption; opt-in v5 single/quorum packet encryption and single-share v5 streaming file encryption (v1/v2/v3 packet and v2/v3 file encryption selectable for compatibility)
- v4/v5 random content-key generation, per-share AES-GCM key wrapping, Shamir secret sharing over GF(2^8), per-share KDF handling, quorum reconstruction, aggregate gate work budgets; v5 additionally folds the optional per-share PRF output (base64 or `null`) into key material and binds the passkey descriptor in AAD
- Prism Card generation, Crockford Base32 card-code formatting/parsing/checksum, card ID/swatch derivation, and printable card HTML/QR generation (`shared/prism-card.js`)
- v3 batch MAC derivation/verification and KDF work-budget enforcement
- v3 streaming file encryptor/decryptor plus in-memory v2/v3/v5 file helpers and v5 streaming encryptor/decryptor (`createFileEncryptorV5`/`createFileDecryptorV5`/`parseFileHeaderV5`)
- v1/v2 → v3 migration and color/passphrase rotation
- legacy v1 decryption and export-page support; v4/v5 packets are rejected by batch, migrate, and rotate paths; `rotate-file` rejects v5
- standalone HTML export-page generation and embedded decrypt runtime (v3, v4, and v5 pages inline the vendored Argon2id runtime; v4/v5 pages add dedicated share-input/decrypt runtimes; v5 pages add a pasted-PRF input for passkey shares)
- UTF-8-flagged ZIP archive generation with traversal guards
- decrypt-source parsing and batch formatting

This is the source of truth for cryptographic and schema behavior.

### 2. Human-facing browser UI

Files: `index.html`, `app.js`, `style.css`

Responsibilities:

- collect the shared three-color key, optional passphrase, and v3 KDF selection, plus text/file inputs
- **Human Wall panel**: generate/download/import Prism Cards (code entry or `.json/.html/.htm/.txt` file, 2 MiB limit; active card kept only in page memory, not `localStorage`), optionally scan a card QR with the local camera via vendored `jsQR` (local canvas frames, manual entry always available), toggle v4 single-card mode in the single-encryption panel (active card + sidebar colors/passphrase/KDF), decrypt v4 single packets and download v4 HTML exports through the existing single/decrypt panels, and run k-of-n quorum encryption (2–16 complete participants, sidebar KDF for all shares, threshold 1..complete participants) and quorum decryption (paste/import JSON or HTML, one row per share, any k complete rows)
- **v5 Human Wall flows**: in the single-encryption panel, the Human Wall checkbox (`singleHumanGate`) creates v4 with the active Prism Card; an additional **v5 Passkey PRF** checkbox (`singlePasskeyGate`) creates a v5 1-of-1 packet via real WebAuthn PRF (`navigator.credentials.create` then `get`; user gesture, user verification, origin/RP ID binding) and offers a passkey JSON download (`v5PasskeyDownloadBtn`, contains the PRF secret, for CLI interop). The Decrypt panel detects v5 single passkey packets and shows a “使用 Passkey 验证并解密” button (`passkeyDecryptBtn`) that re-invokes WebAuthn with the stored descriptor (checks `rpId === location.hostname`), using the active Prism Card + sidebar colors/passphrase; v5 card-only packets decrypt without that button. The File panel has a **v5 人类气闸** checkbox (`fileHumanGate`) producing a v5 single-share container, plus an optional **Passkey PRF** checkbox (`filePasskeyGate`) that creates a passkey and binds it to the file, with a passkey JSON download (`filePasskeyDownloadBtn`); v5 file decryption performs WebAuthn with the stored descriptor and auto-detects v2/v3/v5 magic. **The Human Wall quorum encrypt/decrypt sections remain v4-only (no passkey); v5 quorum packets are not handled in the UI and are routed to CLI `--credential-file` or a v5 exported HTML page with manually pasted PRFs.** WebAuthn calls live in the UI layer, not in the shared core/export pages.
- render the live mixed-color theme preview
- call shared core functions for single, batch, decrypt, file, v4/v5 Human Wall, and migrate/rotate modes
- stream v3/v5 file chunks through `createFileEncryptor`/`createFileDecryptor`/`createFileEncryptorV5`/`createFileDecryptorV5` and trigger browser downloads for JSON, HTML, ZIP, and `.pseal` artifacts
- display validation/decryption errors and legacy input warnings

The browser layer stays thin and does not own cryptographic logic, except that WebAuthn/passkey prompts and PRF extraction must happen in the browser UI because the shared core and export pages cannot call WebAuthn. Browser file mode processes v3/v5 containers in chunks (v5 files are single-share with optional passkey; the UI uses `createFileEncryptorV5`/`createFileDecryptorV5`), but available browser memory still bounds practical size; legacy v2 containers decrypt in memory (up to 64 MiB). The active Prism Card and latest passkey PRF remain in page memory (not `localStorage`); downloaded passkey JSON is a secret file.

### 3. CLI interface

File: `cli.js`

Commands:

- `encrypt` / `batch` — create v3 packets/envelopes by default; `--format v4` creates a 1-of-1 v4 Human Wall packet and requires `--card-code` or `--card-file`; `--format v5` creates a 1-of-1 v5 Human Wall packet and requires `--card-code`/`--card-file` plus optional `--passphrase` and `--passkey-file`; `--format v1`/`--format v2` are legacy compatibility only (v1 prints a warning); `batch` accepts only v1/v2/v3 and rejects `--format v4/v5`
- `decrypt` — decrypt v1/v2/v3 packets/batches and v4/v5 single/quorum packets plus exported pages; v3 passphrase options supported; v4 single uses `--card-code`/`--card-file` (plus colors/passphrase); v5 single adds `--passkey-file`; v4/v5 quorum uses repeated `--credential-file` JSON entries (top-level colors optional with credential files; v5 passkey inline or via `passkeyFile`; top-level `--passkey-file` is rejected with `--credential-file`)
- `card generate` — create a printable Prism Card HTML (`--out`) and optional card JSON (`--json-out`), with optional `--label`; the stdout summary omits the card code, while the HTML/JSON contain the secret code
- `quorum-encrypt` — create a k-of-n v4 or v5 packet from at least two `--participant-file` JSON files and an explicit `--threshold`; supports `--html-out`; participant files accept `{label, colors, passphrase, cardCode|cardFile, kdf?, iterations?, memoryKiB?, parallelism?}` and (v5) `passkey?|passkeyFile?`; v5 is auto-selected when any participant has `passkey` or `passkeyFile`, otherwise v4
- `migrate` — verify/reuse v3, or re-encrypt v1/v2 artifacts as v3; split batches into multiple v3 envelopes with `.part-N` file suffixes
- `rotate` / `rotate-file` — verify/decrypt with old colors and old passphrase, then re-encrypt as v3 with new colors and/or passphrase (packets, batches, exported pages, and `.pseal` files); v4/v5 packets are rejected by `migrate`/`rotate` (decrypt with the required shares and create a new packet/file); `rotate-file` accepts v2/v3 only and rejects v5 with a clear message
- `encrypt-file` / `decrypt-file` — stream `.pseal` containers (v3 default, chunked; `--format v2` writes the legacy in-memory container; `--format v5` writes a single-share human-gated v5 container requiring `--card-code`/`--card-file` and optional `--passkey-file`) with overwrite protection; `decrypt-file` auto-detects v2/v3/v5 magic; card/passkey options apply only to v5 containers
- `help` / `version`

The CLI reads text from flags, files, or stdin, writes artifacts only to explicit output paths, and prints structured JSON summaries to stdout. Passphrase options (flags, files, or environment variables) and KDF controls apply to v3 encryption/rotation and v4/v5 single/quorum encryption; requesting them while creating v1/v2 packets or batches is rejected. v4/v5 `cardFile`/`passkeyFile` and participant/credential paths resolve from the current working directory. `--passkey-file` is enforced as v5-only for `encrypt` and is used for single-packet v5 `decrypt`; v5 quorum requires passkey material inside each `--credential-file` (top-level `--passkey-file` is rejected with credentials). All commands refuse to overwrite existing outputs unless `--force` is supplied. Card HTML/JSON, passkey JSON, and participant/credential files may contain secret card codes or PRF outputs; keep them offline.

### 4. Agent skill

Directory: `skills/three-color-encryption-agent`

Responsibilities:

- tell an agent when to use the CLI
- define preferred workflows for single, batch, decrypt, file, migrate, rotate, Prism Card, and v4/v5 Human Wall tasks (including v5 passkey JSON and v5 single-share files)
- keep AI execution aligned with the shared core and CLI contracts

### 5. Test and verification layer

- `tests/` — zero-dependency `node:test` coverage for core, export pages, ZIP, file containers, CLI, v3, v4 (Prism Card, single/quorum, tamper, scope rejection, simulated export pages), v5 (passkey PRF single/quorum, tamper, export pages, streaming files, scope rejection), the Argon2id test vector, and release tooling; `scripts/smoke-browser.mjs` attaches a CDP virtual authenticator with `hasPrf: true` and covers v5 single passkey and v5 file passkey flows (including passkey JSON download, missing-card/origin-mismatch rejections, and v5 quorum CLI/export-page guidance)
- `scripts/validate.mjs` — legacy integration/validation script kept for compatibility
- `scripts/smoke-browser.mjs` — zero-dependency headless Chrome/Edge smoke test over CDP
- `scripts/vendor-argon2.mjs` — regenerates `shared/argon2-runtime.js` from `vendor/noble-hashes/` (`npm run vendor:argon2`)
- `scripts/release-manifest.mjs`, `scripts/verify-release.mjs`, `scripts/package-release.mjs` — SHA-256 manifest, offline Ed25519 verification, and release packaging (`npm run release:manifest`, `npm run release:verify`, `npm run release:package`); details in `release/README.md`
- `.github/workflows/ci.yml` — tests, validation, build, and browser smoke
- `.github/workflows/pages.yml` — validates, builds, and deploys `dist/`
- `.github/workflows/release.yml` — on version tags, runs tests/build, generates and signs the release manifest (Ed25519), verifies it, packages the archive, and publishes GitHub Release assets

## Runtime Model

### Shared key input: three colors plus optional passphrase

Users or agents provide three distinct color codes. The shared core normalizes them to `#RRGGBB`, sorts them numerically, and treats the sorted result as the canonical key set. v3 also accepts an optional passphrase string (NFC-normalized, max 1024 characters; empty or omitted means no passphrase); it determines `hasPassphrase` and enters key material and batch MAC derivation. v4 makes the colors, optional passphrase, and Prism Card secret **per human share**, so each share can use different values, KDFs, and passphrase modes. v5 additionally allows an optional per-share passkey PRF factor: the browser derives a 32-byte PRF from a passkey credential and per-share 32-byte salt; the core stores only the descriptor `{credentialId, salt, rpId}` and folds the base64 PRF (or `null`) into the key material.

### v3 packet flow

1. Generate a random 32-byte salt and 12-byte IV.
2. Resolve KDF options: Argon2id default (m=19456 KiB, t=2, p=1) or explicit PBKDF2-HMAC-SHA256 fallback (default 600,000 iterations), with bounds enforced.
3. Derive a 256-bit raw key from `JSON.stringify(["PrismSeal:key-material","v3",C1,C2,C3,triSkeleton,passphrase])` via Argon2id or PBKDF2.
4. Derive the public surface (`mixedColor`, tones) from `SHA-256("PrismSeal:v3:surface|" + rawKey + "|" + salt + "|" + iv)` and the public `packetId` from base64 salt and IV.
5. Build JSON-structured AAD binding version, KDF name and parameters, passphrase mode, title, timestamp, surface, packet ID, and IV.
6. Encrypt the text with AES-GCM-256 using the derived key, IV, and AAD.
7. Output fields: version, title, createdAt, kdf, hasPassphrase, iv, mixedColor, lightTone, darkTone, packetId, cipherText.

Decryption validates all fields before work, requires the passphrase when `hasPassphrase` is true, repeats the derivation with the packet's version and KDF, rebuilds the AAD, and decrypts. Wrong keys/passphrases and tampered metadata share one generic failure message.

### v4 Human Wall flow (single and quorum)

1. **Prism Card**: `generatePrismCard({label})` draws a random 20-byte secret from `crypto.getRandomValues`, encodes it as a Crockford Base32 `PSPC1-…` code with a 4-character CRC32 checksum (32 payload + 4 checksum), and derives the public card ID (`PC-` + 32-bit SHA-256 prefix) and 12 verification swatches. `buildPrismCardPage` emits a script-free printable HTML page with the code, QR SVG (from `vendor/qrcode-generator/qrcode.mjs`), swatches, ID, and offline warning. The card HTML/JSON/QR contain the secret; CLI stdout omits it.
2. **Encryption (1-of-1)**: `encryptPacket(plainText, title, colors, {version:"v4", cardCode|cardSecret, passphrase?, kdf/...})` resolves one canonical color set, one card secret, one normalized passphrase, and one KDF config, then creates a 1-of-1 gate. **Quorum**: `encryptQuorumPacket(plainText, title, participants, {threshold?, kdf?...})` accepts 1–16 participants, each with `{label?, colors, cardCode|cardSecret, passphrase?, kdf/memoryKiB/iterations/parallelism?}`; threshold defaults to all participants in the core API and must be within 1..participants.
3. **Packet construction (`encryptPacketV4WithShares`)**: validate plaintext/title; enforce share count, threshold, and aggregate KDF budgets (Argon2id `Σ(m×t) ≤ 16,000,000`; PBKDF2 `Σiterations ≤ 64,000,000`); generate a random 32-byte CEK; split the CEK with Shamir over GF(2^8) (AES polynomial `0x11b`) into `total` shares; generate random 32-byte `packetSalt`, 12-byte payload `iv`, and per-share 32-byte KDF salts and 12-byte `wrapIv`s; derive each share KEK from `["PrismSeal:key-material","v4",C1,C2,C3,triSkeleton,passphrase,base64(cardSecret)]`; wrap each 32-byte share with AES-GCM-256 under the share KEK and share wrap AAD (48-byte `wrappedShare`); derive `packetId` from base64 `packetSalt`/`iv`; derive `mixedColor`/tones from the CEK, `packetSalt`, and `iv`; encrypt the payload under the CEK with the payload `iv` and payload AAD (which includes every share descriptor and wrapped share); output the v4 fields (no top-level `kdf`/`hasPassphrase`).
4. **Decryption (`decryptPacketV4`)**: validate the packet (schema, total/threshold, ordered shares, labels, KDF bounds, aggregate budgets, lengths, base64, colors, packet ID). Build credentials from `options.credentials` or a single `{colors, passphrase, cardCode|cardSecret, shareIndex?}`. For each credential, infer index 1 only when `total === 1`; multi-share packets require `shareIndex`. Skip indexes that already unwrapped; note missing cards; require a passphrase when the target share's `hasPassphrase` is true; derive the share KEK with that share's KDF; unwrap with the share wrap AAD. Wrong credentials are ignored; each supplied credential runs one KDF for its target share index only (repeat attempts on a not-yet-unwrapped index can repeat the KDF). If fewer than threshold shares unwrap, report missing card (`A Prism Card is required…`), single-packet missing passphrase, quorum card-required, or `Not enough valid human shares…` as documented. Otherwise take the first k valid shares by index, reconstruct the CEK via Lagrange interpolation at 0, and decrypt the payload with the payload AAD; payload failures are generic. In the workbench UI, a v4 single packet is decrypted in the Decrypt panel using the active Prism Card plus the sidebar colors/passphrase; a multi-human packet is routed to the quorum decrypt section, which renders one row per share (colors, passphrase, card code) and submits rows that have all three colors (unfilled rows are skipped). The UI calls `decryptCollection(packet, null, {credentials})` for quorum decryption.
5. **Card scanning/entry**: manual code entry always works; optional camera QR scanning in the browser uses vendored `jsQR` (classic script global `jsQR`) on local canvas frames obtained from `getUserMedia` (camera permission/secure context required). Scanning stops after a successful decode; if the camera or jsQR is unavailable, manual entry/card-file import remains available. The active card is held only in page memory (not `localStorage`). Camera/QR is convenience, not liveness or a biometric.
6. **Export page**: `buildExportPage` dispatches v4 packets to a dedicated self-contained page that inlines the vendored Argon2id runtime and a v4 decrypt runtime, emits one `[data-share-index]` credential section per share, and lets the user fill any k shares. No external assets/QR libraries are used; measured single/quorum pages are roughly 174–175 KB. v1/v2/v3 page generation is unchanged.
7. **Scope enforcement**: `encryptBatchItems`/`buildBatchEnvelope`/`validateBatchEnvelope` reject v4/v5 packets; `resolvePacketCollection` rejects bare v4/v5 arrays; `migrateCollection`/`rotateCollection` reject v4/v5 with a clear error; CLI `batch` rejects `--format v4/v5`; `encrypt-file` accepts v2/v3/v5 and rejects v4; `rotate-file` rejects v5. Changing v4 factors requires decrypting with the required shares and creating a new v4 packet.

### v5 Human Wall 2.0 flow (single, quorum, passkey)

1. **Passkey enrollment (UI)**: in the browser, create/use a passkey with the PRF extension and a fresh 32-byte salt, requiring a user gesture and `userVerification: "required"`; read the 32-byte `prf.eval.first` through `navigator.credentials.get` with the same salt/credential. The UI may download a passkey JSON `{credentialId, salt, rpId, prf}` for CLI use. PRF output is never placed in a packet/file/export page.
2. **Encryption (single/quorum)**: `encryptPacket(plainText, title, colors, {version:"v5", cardCode|cardSecret, passphrase?, passkey?|...})` or `encryptQuorumPacketV5(plainText, title, participants, {threshold?, ...})`. The core validates the v5 passkey descriptor (`credentialId` unpadded base64url 8–1366 chars / 8–1024 bytes, 32-byte `salt`, hostname `rpId`) and the 32-byte PRF, builds the v5 key material (`["PrismSeal:key-material","v5",C1,C2,C3,triSkeleton,normalizePassphrase(passphrase),base64(cardSecret),prfBase64OrNull]`), derives each share KEK, wraps each Shamir share (or the single file CEK), and binds the gate v2/share/passkey descriptors in v5 AAD. The CLI `quorum-encrypt` auto-selects v5 when any participant has `passkey`/`passkeyFile` (else v4).
3. **Decryption (single/quorum)**: `decryptPacketV5` validates the gate v2 schema, ordered shares, labels, KDF budgets, passkey descriptors, and PRF length/credentialId match. For a passkey-required share it requires a `passkey` object with a 32-byte PRF (base64 or bytes); a missing passkey is recorded and surfaces as the explicit passkey-required error or as insufficient valid shares. A quorum succeeds with any k valid shares; a passkey share is only needed if it is among the k used. Errors: missing card/passphrase/passkey explicit for 1-of-1; generic for wrong factors/tampering; insufficient shares/card-required/passkey-required for quorum. Browser UI obtains the PRF via `navigator.credentials.get` with stored credentialId/salt/rpId and requires `rpId === location.hostname`; `127.0.0.1` fails WebAuthn RP ID validation (use `localhost` or HTTPS).
4. **v5 export page**: `buildExportPage` dispatches v5 packets to a dedicated self-contained page embedding the v5 decrypt runtime and Argon2id runtime, with share rows (`data-share-index`, `data-passkey`, `data-passkey-id`) including a `.share-prf` base64 input for passkey shares. The page cannot call WebAuthn (origin-bound); the user pastes a PRF obtained on the matching origin/CLI. No card/passphrase/plaintext/PRF output is embedded.
5. **v5 streaming files**: `createFileEncryptorV5` writes magic `PRISMSEALFILEv5\n` + 4-byte header length + header JSON `{version, gate(v2 with one share), packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}`, wraps the CEK as the single share with share AAD using `fileId`, and encrypts a metadata record plus ordered data records with derived nonces and v5 chunk AAD. `createFileDecryptorV5` validates the single-share gate, derives the KEK, unwraps the CEK, and decrypts records; missing card/passphrase/passkey errors are explicit and tamper/wrong-factor errors are generic. `rotate-file` rejects v5; decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format v5`.
6. **Scope enforcement**: v5 packets are rejected by batch envelopes, bare packet arrays, migrate, and rotate; v5 file headers claiming more than one share are rejected; `rotate-file` rejects v5; `--card-code`/`--card-file`/`--passkey-file` apply only to v5 file encrypt/decrypt (rejected for v2/v3/v4 file paths); v4 packets remain decrypt-compatible and unchanged.

### v3 batch flow

Each item is an independent v3 packet with its own salt, IV, ciphertext, and derivation. `encryptBatchItems` enforces 1–20 items, a shared `hasPassphrase` mode, a shared KDF policy, and the work budget (Argon2id `Σ(m×t) ≤ 1,000,000` KiB-iterations; PBKDF2 fallback `Σiterations + 600,000 ≤ 32,000,000`). `buildBatchEnvelope` derives `batchId` from ordered packet IDs and signs `batchMac` with an HMAC-SHA256 key derived by PBKDF2-HMAC-SHA256 (600,000 iterations, random 32-byte `batchSalt`) from the v3 batch-MAC key material; the MAC payload covers title, timestamp, count, batchId, KDF policy key, passphrase mode, and ordered packet IDs. `decryptCollection` verifies the MAC before decrypting packets. Bare packet arrays are rejected for v2/v3/v4/v5; only legacy v1 packet arrays remain accepted. v4/v5 packets are rejected by `buildBatchEnvelope`/`validateBatchEnvelope`/`encryptBatchItems`. Arrays of signed batch envelopes are accepted for multi-part outputs (≤200 packets total, no duplicate packets, aggregate PBKDF2 work ≤450,000,000 iterations and aggregate Argon2id work ≤200,000,000 KiB-iterations), with every envelope independently validated and MAC-verified.

### v3 streaming file flow

`createFileEncryptor` writes magic `PRISMSEALFILEv3\n` + 4-byte header length + header JSON `{version, kdf, hasPassphrase, iv, mixedColor, lightTone, darkTone, packetId, chunkSize}`. Record 0 encrypts the metadata JSON (`meta`, index 0, `isFinal` false); records 1..N encrypt chunks (`data`, index 0..N-1, `isFinal` true only on the last; empty files have one empty final data record). The 12-byte nonce is the base IV with its last 4 bytes XORed with the big-endian record counter (meta 0, data `1 + index`); AAD binds version, KDF parameters, passphrase mode, packet ID, surface, IV, chunk size, kind, index, and `isFinal`. Each record is framed as 4-byte BE ciphertext length + ciphertext + tag. `createFileDecryptor` performs the reverse checks and rejects missing records, out-of-order indices, truncation, trailing bytes, wrong keys/passphrases, and tampering. Limits: up to 16 GiB and 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB), header and metadata ≤ 16 KiB. `encryptFileBytes`/`decryptFileBytes` wrap the same format in memory; encryption defaults to v3 (`version:"v5"` selects the single-share v5 human-gate container) and decryption auto-detects v2/v3/v5 magic (legacy v2 `.pseal` is limited to 64 MiB). The v5 file flow shares the v3 framing/nonce/limits but uses magic `PRISMSEALFILEv5\n`, a single-share gate v2 header, per-record `"chunk"` AAD in the v5 domain, and the v5 key material (with optional PRF).

### v2 and v1 legacy flows

v2 packets use `PrismSeal:v2|...` password material, PBKDF2-SHA256 (default 600,000 iterations), 32-byte salt, 12-byte IV, AES-GCM, structured AAD (`["PrismSealAAD","v2",...]`), a key-derived `mixedColor`, and a public `packetId`. v2 batches add `batchId` and a color-derived HMAC (`batchSalt`/`batchMac`), limited to 50 items and 32,000,000 combined iterations. v2 `.pseal` files are a single AES-GCM payload (metadata + raw bytes) limited to 64 MiB. v2 has no passphrase or Argon2id and remains decrypt-compatible. v1 packets use `TriColorCipher:v1` material, 210,000 iterations, 16-byte salt, and string AAD; their public `triFingerprint` and mixed-color average leak key-space information, so v1 is decrypt/migrate-only.

### Migration and rotation

`migrateCollection` resolves single packets, batches, legacy v1 arrays, and exported HTML pages, verifies batch MACs, decrypts with the original colors (and passphrase for v3 input), and re-encrypts legacy content as v3 with fresh salt/IV/timestamp/packetId and the selected passphrase/KDF options. Already-v3 single artifacts are verified and reused unless forced or re-titled; already-v3 batch envelopes are verified and reused unless forced or the prefix changes (a prefix change rebuilds/splits envelopes, reusing packets unless forced). Legacy batches and any rebuilt collection are split into multiple v3 envelopes by the 20-item and KDF-budget limits; split titles gain `Part N` (sanitized names unique within 64 characters; CLI outputs use `.part-N`).

`rotateCollection` always decrypts with the old colors and old passphrase, verifies source MACs, and re-encrypts every item as v3 with the new colors and new passphrase (the same colors are allowed for passphrase-only rotation), fresh randomness, and the same splitting rules. It works on v1/v2/v3 input. Rotation does not invalidate or delete old ciphertext copies.

Both `migrateCollection` and `rotateCollection` reject v4/v5 packets with a clear error ("v4/v5 human-gate packets are not supported by migrate/rotate. Decrypt them with their human shares and create a new human-gate packet."). CLI `migrate`/`rotate` inherit this; there is no v4/v5 batch to migrate/rotate, and `rotate-file` accepts v2/v3 only (v5 files are rejected with a clear message). Changing v4/v5 factors requires decrypting with the required human shares (and PRF) and creating a new packet/file.

## Why No Backend

The project remains intentionally static so it can be audited easily, hosted on GitHub Pages, forked without infrastructure, and used as a portable reference implementation. The tradeoff is that there is no server-side key recovery, access control, or audit log. `.pseal` encryption is local-first and has no key escrow. Release artifacts are verifiable with the included SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), independent of a backend.

## Tradeoffs and Limits

Advantages:

- no npm runtime dependencies and no frontend bundler; Argon2id is a vendored MIT-licensed subset (`vendor/noble-hashes/`), QR generation uses vendored `qrcode-generator` 2.0.4 (MIT), optional browser QR scanning uses vendored `jsQR` 1.4.0 (Apache-2.0) as a classic script, and the export-page Argon2 bundle is generated by `scripts/vendor-argon2.mjs` (attribution in `THIRD_PARTY_NOTICES.md`)
- one cryptographic source of truth
- portable encrypted pages, packets, batches, and files
- v3 defaults: Argon2id, optional passphrase, streaming files, rotation
- opt-in v4 Human Wall: offline 160-bit Prism Card, random per-packet CEK, per-share AES-GCM wrapping, Shamir k-of-n quorum over GF(2^8), printable cards with QR, self-contained v4 export pages
- opt-in v5 Human Wall 2.0: per-share optional WebAuthn Passkey PRF factor (32-byte PRF; descriptor `{credentialId, salt, rpId}` stored; PRF never stored), user verification/origin binding in browser flows, v5 single/quorum packets and single-share v5 streaming files, v5 export pages with a pasted-PRF input for passkey shares
- agent-friendly structured CLI
- automated core/browser smoke coverage and release verification tooling
- explicit hardening against path traversal, export-page injection, ZIP encoding issues, schema/KDF downgrade, and batch/file tampering

Limitations:

- three colors provide only about 2^69.42 possible sets; v3 raises offline guessing cost (Argon2id, optional passphrase) but cannot add entropy to the color set itself, and passphrase strength is the user's responsibility
- v4/v5 Human Wall is a possession/knowledge/user-verification gate, not proof of unique humanity or an AI detector: the Prism Card is a bearer credential if copied; v5 passkey PRF adds an optional 32-byte factor with browser WebAuthn user verification/origin binding, but synced passkeys may replicate, PRF output is reusable if leaked, local agents can trigger WebAuthn prompts with user approval, and there is no liveness/attestation/trust policy; one human holding k cards/passkeys can satisfy k-of-n; coerced humans, compromised devices/extensions/virtual cameras/authenticators, and factor loss are outside the guarantee; v4 is single/quorum packets only; v5 adds single-share files only (no v5 batch/quorum files/migrate/rotate/rotate-file/resumable files)
- no recovery or escrow if colors or passphrase are lost
- rotation requires the old credentials and does not revoke or delete old ciphertext copies
- Argon2id is pure JavaScript: slower than native, memory-heavy at higher parameters, and without native side-channel or secure-memory guarantees; browser memory still bounds practical file sizes (use streaming APIs for large files)
- no secure memory wiping and no independent third-party security audit (v4/v5 Prism Card, v5 passkey/PRF handling, GF(2^8) sharing, QR vendor code, UI camera/passkey paths, and export-page runtimes included)
- the trusted runtime remains the browser or local Node environment; host-page XSS can capture key input
- v1/v2 compatibility is a legacy risk; migrate old artifacts and treat old v1 exported pages as sensitive
