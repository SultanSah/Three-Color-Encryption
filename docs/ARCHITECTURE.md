# Architecture

## Overview

PrismSeal uses one shared cryptographic core with two application shapes:

- a browser UI for human interaction
- a CLI plus Agent skill for AI and automation workflows

The shared core lives in `shared/tri-color-core.js`. The web UI, CLI, skill, export-page generator, batch ZIP builder, migration/rotation commands, and file-container implementation all use it. The browser smoke test verifies that the thin UI layer is actually wired to this core (the original 1.0.0 release had a missing UI import that unit-style validation did not catch).

## Layer Map

### 1. Shared core

File: `shared/tri-color-core.js` (imports the vendored Argon2id implementation from `vendor/noble-hashes/argon2.js` and the generated export-page runtime from `shared/argon2-runtime.js`).

Responsibilities:

- color normalization, canonicalization, ternary skeleton generation, and passphrase normalization (Unicode NFC, max 1024 characters)
- legacy v1/v2 PBKDF2/AES-GCM key derivation and v3 Argon2id (default) / PBKDF2 fallback derivation
- v2/v3 surface color and packet ID derivation
- strict packet, batch, and file validation
- v1/v2/v3 decryption; v3 single-packet, batch, and file encryption (v1/v2/v3 packet and v2/v3 file encryption selectable for compatibility)
- v3 batch MAC derivation/verification and KDF work-budget enforcement
- v3 streaming file encryptor/decryptor plus in-memory v2/v3 file helpers
- v1/v2 → v3 migration and color/passphrase rotation
- legacy v1 decryption and export-page support
- standalone HTML export-page generation and embedded decrypt runtime (v3 pages inline the vendored Argon2id runtime)
- UTF-8-flagged ZIP archive generation with traversal guards
- decrypt-source parsing and batch formatting

This is the source of truth for cryptographic and schema behavior.

### 2. Human-facing browser UI

Files: `index.html`, `app.js`, `style.css`

Responsibilities:

- collect the shared three-color key, optional passphrase, and v3 KDF selection, plus text/file inputs
- render the live mixed-color theme preview
- call shared core functions for single, batch, decrypt, file, and migrate/rotate modes
- stream v3 file chunks through `createFileEncryptor`/`createFileDecryptor` and trigger browser downloads for JSON, HTML, ZIP, and `.pseal` artifacts
- display validation/decryption errors and legacy input warnings

The browser layer stays thin and does not own cryptographic logic. Browser file mode processes v3 containers in chunks, but available browser memory still bounds practical size; legacy v2 containers decrypt in memory (up to 64 MiB).

### 3. CLI interface

File: `cli.js`

Commands:

- `encrypt` / `batch` — create v3 packets/envelopes by default; `--format v1` or `--format v2` is legacy compatibility only (v1 prints a warning)
- `decrypt` — decrypt v1/v2/v3 packets, batches, and exported pages; v3 passphrase options supported
- `migrate` — verify/reuse v3, or re-encrypt v1/v2 artifacts as v3; split batches into multiple v3 envelopes with `.part-N` file suffixes
- `rotate` / `rotate-file` — verify/decrypt with old colors and old passphrase, then re-encrypt as v3 with new colors and/or passphrase (packets, batches, exported pages, and `.pseal` files)
- `encrypt-file` / `decrypt-file` — stream `.pseal` containers (v3 default, chunked; `--format v2` writes the legacy in-memory container) with overwrite protection
- `help` / `version`

The CLI reads text from flags, files, or stdin, writes artifacts only to explicit output paths, and prints structured JSON summaries to stdout. Passphrase options (flags, files, or environment variables) and KDF controls apply to v3 encryption and rotation; requesting them while creating v1/v2 packets or batches is rejected. All commands refuse to overwrite existing outputs unless `--force` is supplied.

### 4. Agent skill

Directory: `skills/three-color-encryption-agent`

Responsibilities:

- tell an agent when to use the CLI
- define preferred workflows for single, batch, decrypt, file, migrate, and rotate tasks
- keep AI execution aligned with the shared core and CLI contracts

### 5. Test and verification layer

- `tests/` — zero-dependency `node:test` coverage for core, export pages, ZIP, file containers, CLI, v3, the Argon2id test vector, and release tooling
- `scripts/validate.mjs` — legacy integration/validation script kept for compatibility
- `scripts/smoke-browser.mjs` — zero-dependency headless Chrome/Edge smoke test over CDP
- `scripts/vendor-argon2.mjs` — regenerates `shared/argon2-runtime.js` from `vendor/noble-hashes/` (`npm run vendor:argon2`)
- `scripts/release-manifest.mjs`, `scripts/verify-release.mjs`, `scripts/package-release.mjs` — SHA-256 manifest, offline Ed25519 verification, and release packaging (`npm run release:manifest`, `npm run release:verify`, `npm run release:package`); details in `release/README.md`
- `.github/workflows/ci.yml` — tests, validation, build, and browser smoke
- `.github/workflows/pages.yml` — validates, builds, and deploys `dist/`
- `.github/workflows/release.yml` — on version tags, runs tests/build, generates and signs the release manifest (Ed25519), verifies it, packages the archive, and publishes GitHub Release assets

## Runtime Model

### Shared key input: three colors plus optional passphrase

Users or agents provide three distinct color codes. The shared core normalizes them to `#RRGGBB`, sorts them numerically, and treats the sorted result as the canonical key set. v3 also accepts an optional passphrase string (NFC-normalized, max 1024 characters; empty or omitted means no passphrase); it determines `hasPassphrase` and enters key material and batch MAC derivation.

### v3 packet flow

1. Generate a random 32-byte salt and 12-byte IV.
2. Resolve KDF options: Argon2id default (m=19456 KiB, t=2, p=1) or explicit PBKDF2-HMAC-SHA256 fallback (default 600,000 iterations), with bounds enforced.
3. Derive a 256-bit raw key from `JSON.stringify(["PrismSeal:key-material","v3",C1,C2,C3,triSkeleton,passphrase])` via Argon2id or PBKDF2.
4. Derive the public surface (`mixedColor`, tones) from `SHA-256("PrismSeal:v3:surface|" + rawKey + "|" + salt + "|" + iv)` and the public `packetId` from base64 salt and IV.
5. Build JSON-structured AAD binding version, KDF name and parameters, passphrase mode, title, timestamp, surface, packet ID, and IV.
6. Encrypt the text with AES-GCM-256 using the derived key, IV, and AAD.
7. Output fields: version, title, createdAt, kdf, hasPassphrase, iv, mixedColor, lightTone, darkTone, packetId, cipherText.

Decryption validates all fields before work, requires the passphrase when `hasPassphrase` is true, repeats the derivation with the packet's version and KDF, rebuilds the AAD, and decrypts. Wrong keys/passphrases and tampered metadata share one generic failure message.

### v3 batch flow

Each item is an independent v3 packet with its own salt, IV, ciphertext, and derivation. `encryptBatchItems` enforces 1–20 items, a shared `hasPassphrase` mode, a shared KDF policy, and the work budget (Argon2id `Σ(m×t) ≤ 1,000,000` KiB-iterations; PBKDF2 fallback `Σiterations + 600,000 ≤ 32,000,000`). `buildBatchEnvelope` derives `batchId` from ordered packet IDs and signs `batchMac` with an HMAC-SHA256 key derived by PBKDF2-HMAC-SHA256 (600,000 iterations, random 32-byte `batchSalt`) from the v3 batch-MAC key material; the MAC payload covers title, timestamp, count, batchId, KDF policy key, passphrase mode, and ordered packet IDs. `decryptCollection` verifies the MAC before decrypting packets. Bare packet arrays are rejected for v2/v3; only legacy v1 packet arrays remain accepted. Arrays of signed batch envelopes are accepted for multi-part outputs (≤200 packets total, no duplicate packets, aggregate PBKDF2 work ≤450,000,000 iterations and aggregate Argon2id work ≤200,000,000 KiB-iterations), with every envelope independently validated and MAC-verified.

### v3 streaming file flow

`createFileEncryptor` writes magic `PRISMSEALFILEv3\n` + 4-byte header length + header JSON `{version, kdf, hasPassphrase, iv, mixedColor, lightTone, darkTone, packetId, chunkSize}`. Record 0 encrypts the metadata JSON (`meta`, index 0, `isFinal` false); records 1..N encrypt chunks (`data`, index 0..N-1, `isFinal` true only on the last; empty files have one empty final data record). The 12-byte nonce is the base IV with its last 4 bytes XORed with the big-endian record counter (meta 0, data `1 + index`); AAD binds version, KDF parameters, passphrase mode, packet ID, surface, IV, chunk size, kind, index, and `isFinal`. Each record is framed as 4-byte BE ciphertext length + ciphertext + tag. `createFileDecryptor` performs the reverse checks and rejects missing records, out-of-order indices, truncation, trailing bytes, wrong keys/passphrases, and tampering. Limits: up to 16 GiB and 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB), header and metadata ≤ 16 KiB. `encryptFileBytes`/`decryptFileBytes` wrap the same format in memory; encryption defaults to v3 and decryption auto-detects v2/v3 magic (legacy v2 `.pseal` is limited to 64 MiB).

### v2 and v1 legacy flows

v2 packets use `PrismSeal:v2|...` password material, PBKDF2-SHA256 (default 600,000 iterations), 32-byte salt, 12-byte IV, AES-GCM, structured AAD (`["PrismSealAAD","v2",...]`), a key-derived `mixedColor`, and a public `packetId`. v2 batches add `batchId` and a color-derived HMAC (`batchSalt`/`batchMac`), limited to 50 items and 32,000,000 combined iterations. v2 `.pseal` files are a single AES-GCM payload (metadata + raw bytes) limited to 64 MiB. v2 has no passphrase or Argon2id and remains decrypt-compatible. v1 packets use `TriColorCipher:v1` material, 210,000 iterations, 16-byte salt, and string AAD; their public `triFingerprint` and mixed-color average leak key-space information, so v1 is decrypt/migrate-only.

### Migration and rotation

`migrateCollection` resolves single packets, batches, legacy v1 arrays, and exported HTML pages, verifies batch MACs, decrypts with the original colors (and passphrase for v3 input), and re-encrypts legacy content as v3 with fresh salt/IV/timestamp/packetId and the selected passphrase/KDF options. Already-v3 single artifacts are verified and reused unless forced or re-titled; already-v3 batch envelopes are verified and reused unless forced or the prefix changes (a prefix change rebuilds/splits envelopes, reusing packets unless forced). Legacy batches and any rebuilt collection are split into multiple v3 envelopes by the 20-item and KDF-budget limits; split titles gain `Part N` (sanitized names unique within 64 characters; CLI outputs use `.part-N`).

`rotateCollection` always decrypts with the old colors and old passphrase, verifies source MACs, and re-encrypts every item as v3 with the new colors and new passphrase (the same colors are allowed for passphrase-only rotation), fresh randomness, and the same splitting rules. It works on v1/v2/v3 input. Rotation does not invalidate or delete old ciphertext copies.

## Why No Backend

The project remains intentionally static so it can be audited easily, hosted on GitHub Pages, forked without infrastructure, and used as a portable reference implementation. The tradeoff is that there is no server-side key recovery, access control, or audit log. `.pseal` encryption is local-first and has no key escrow. Release artifacts are verifiable with the included SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), independent of a backend.

## Tradeoffs and Limits

Advantages:

- no npm runtime dependencies and no frontend bundler; Argon2id is a vendored MIT-licensed subset (`vendor/noble-hashes/`, attribution in `THIRD_PARTY_NOTICES.md`) and the export-page bundle is generated by `scripts/vendor-argon2.mjs`
- one cryptographic source of truth
- portable encrypted pages, packets, batches, and files
- v3 defaults: Argon2id, optional passphrase, streaming files, rotation
- agent-friendly structured CLI
- automated core/browser smoke coverage and release verification tooling
- explicit hardening against path traversal, export-page injection, ZIP encoding issues, schema/KDF downgrade, and batch/file tampering

Limitations:

- three colors provide only about 2^69.42 possible sets; v3 raises offline guessing cost (Argon2id, optional passphrase) but cannot add entropy to the color set itself, and passphrase strength is the user's responsibility
- no recovery or escrow if colors or passphrase are lost
- rotation requires the old credentials and does not revoke or delete old ciphertext copies
- Argon2id is pure JavaScript: slower than native, memory-heavy at higher parameters, and without native side-channel or secure-memory guarantees; browser memory still bounds practical file sizes (use streaming APIs for large files)
- no secure memory wiping and no independent third-party security audit
- the trusted runtime remains the browser or local Node environment; host-page XSS can capture key input
- v1/v2 compatibility is a legacy risk; migrate old artifacts and treat old v1 exported pages as sensitive
