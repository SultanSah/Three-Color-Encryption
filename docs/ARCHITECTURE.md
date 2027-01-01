# Architecture

## Overview

PrismSeal uses one shared cryptographic core with two application shapes:

- a browser UI for human interaction
- a CLI plus Agent skill for AI and automation workflows

The shared core lives in `shared/tri-color-core.js`. The web UI, CLI, skill, export-page generator, batch ZIP builder, migration commands, and file-container implementation all use it. The browser smoke test verifies that the thin UI layer is actually wired to this core (the original 1.0.0 release had a missing UI import that unit-style validation did not catch).

## Layer Map

### 1. Shared core

File: `shared/tri-color-core.js`

Responsibilities:

- color normalization, canonicalization, and ternary skeleton generation
- v1 legacy and v2 PBKDF2/AES-GCM key derivation
- v2 surface color and packet ID derivation
- strict packet, batch, and file validation
- v2 single-packet and batch encryption/decryption
- legacy v1 decryption and export-page support
- v1 → v2 migration
- standalone HTML export-page generation and embedded decrypt runtime
- UTF-8-flagged ZIP archive generation with traversal guards
- `.pseal` binary file-container encryption/decryption
- decrypt-source parsing and batch formatting

This is the source of truth for cryptographic and schema behavior.

### 2. Human-facing browser UI

Files: `index.html`, `app.js`, `style.css`

Responsibilities:

- collect colors and text/file inputs
- render the live mixed-color theme preview
- call shared core functions for single, batch, decrypt, and file modes
- trigger browser downloads for JSON, HTML, ZIP, and `.pseal` artifacts
- display validation/decryption errors and legacy input warnings

The browser layer stays thin and does not own cryptographic logic. File mode loads files up to 64 MiB into memory in this release.

### 3. CLI interface

File: `cli.js`

Commands:

- `encrypt` / `batch` — create v2 packets/envelopes by default; `--format v1` is legacy
- `decrypt` — decrypt packets, batches, exported pages, and legacy artifacts
- `migrate` — re-encrypt v1 artifacts as v2; verify/reuse v2 unless `--force`
- `encrypt-file` / `decrypt-file` — seal/open `.pseal` containers with overwrite protection
- `help` / `version`

The CLI reads text from flags, files, or stdin, writes artifacts only to explicit output paths, and prints structured JSON summaries to stdout. File and migration outputs require `--force` to overwrite existing paths.

### 4. Agent skill

Directory: `skills/three-color-encryption-agent`

Responsibilities:

- tell an agent when to use the CLI
- define preferred workflows for single, batch, decrypt, migrate, and file tasks
- keep AI execution aligned with the shared core and CLI contracts

### 5. Test and verification layer

- `tests/` — zero-dependency `node:test` coverage for core, export pages, ZIP, file containers, and CLI
- `scripts/validate.mjs` — legacy integration/validation script kept for compatibility
- `scripts/smoke-browser.mjs` — zero-dependency headless Chrome/Edge smoke test over CDP
- `.github/workflows/ci.yml` — tests, validation, build, and browser smoke
- `.github/workflows/pages.yml` — validates, builds, and deploys `dist/`

## Runtime Model

### Shared tri-color key input

Users or agents provide three distinct color codes. The shared core normalizes them to `#RRGGBB`, sorts them numerically, and treats the sorted result as the canonical key set.

### v2 packet flow

1. Generate a random 32-byte salt and 12-byte IV.
2. Derive a 256-bit raw key with PBKDF2-SHA256 (`PrismSeal:v2|...`, default 600,000 iterations).
3. Derive the public surface (`mixedColor`, tones) from the raw key + salt + IV and derive the public `packetId` from salt + IV.
4. Build JSON-structured AAD binding version, title, timestamp, surface, packet ID, and iterations.
5. Encrypt the text with AES-GCM-256 using the derived key, IV, and AAD.
6. Output fields: version, title, createdAt, iterations, salt, iv, mixedColor, lightTone, darkTone, packetId, cipherText.

Decryption validates all fields before work, repeats the derivation with the packet's version/iterations, rebuilds the AAD, and decrypts. Wrong keys and tampered metadata share one generic failure message.

### v1 legacy flow

v1 packets use the original `TriColorCipher:v1` password material, 210,000 iterations, 16-byte salt, and string AAD. They are accepted for decryption and migration only. v1 public metadata contains a ternary fingerprint and mixed-color average that leak enough information to reduce the key search to thousands of candidates in tested samples; new encryption uses v2.

### Batch envelopes

Each batch item is an independent packet (own salt/IV/ciphertext). v2 envelopes contain `batchId` derived from packet IDs plus a color-derived HMAC-SHA256 (`batchSalt` + `batchMac`) authenticating title, timestamp, count, ordered packet IDs, and batchId; v1 envelopes retain their legacy fingerprint/mixed color fields and separate compatibility limits (200 items / 50,000,000 iterations). v2 batches are limited to 50 items and a combined PBKDF2 budget of 32,000,000 iterations (including the batch MAC derivation). Bare v2 packet arrays are rejected to prevent MAC bypass; only legacy v1 arrays remain accepted. Export entries use sanitized titles and a ZIP writer that sets the UTF-8 filename flag, rejects traversal paths, and guards the 4 GiB format limit.

### File containers

`.pseal` files use a binary container with magic `PRISMSEALFILEv2\n`, a public header (version, KDF parameters, salt, IV, surface, packet ID), and AES-GCM ciphertext. The payload contains metadata (title, filename, MIME type, timestamp) plus raw file bytes, so filenames and file type are not exposed in plaintext. Size limits: 64 MiB file, 16 KiB metadata/header.

### Migration

`migrateCollection()` resolves single packets, batches, legacy v1 arrays, and exported HTML pages, decrypts with the original colors, and re-encrypts as v2 with fresh randomness. Already-v2 single artifacts are returned after verification unless forced. Legacy batch envelopes become one or more signed v2 batch envelopes (legacy batches over 50 items are split into parts); titles and batch titles are preserved unless overridden.

## Why No Backend

The project remains intentionally static so it can be audited easily, hosted on GitHub Pages, forked without infrastructure, and used as a portable reference implementation. The tradeoff is that there is no server-side key recovery, access control, or audit log. `.pseal` encryption is local-first and has no key escrow.

## Tradeoffs and Limits

Advantages:

- zero runtime dependencies and no build step
- one cryptographic source of truth
- portable encrypted pages, packets, batches, and files
- agent-friendly structured CLI
- automated browser smoke coverage
- explicit hardening against path traversal, export-page injection, ZIP encoding issues, and schema/downgrade attacks

Limitations:

- three colors provide only about 2^69.42 possible sets (v2 mitigates public-metadata shortcuts; it cannot add entropy to the color set itself)
- no recovery flow if original colors are lost
- no key rotation workflow or centralized governance
- 64 MiB in-memory file limit; no streaming encryption yet
- trusted runtime remains the browser or local Node environment
- v1 compatibility is a legacy risk; old artifacts should be migrated and old exported pages treated as sensitive
