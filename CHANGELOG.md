# Changelog

All notable changes to this project will be documented in this file.

The format is based on Keep a Changelog and the project follows Semantic Versioning.

## [4.0.0] - 2027-01-01

### Added

- **Human Wall v4** packet format (`tri-color-cipher/v4`): content key (random 256-bit CEK) encrypts payload with AES-GCM-256; CEK is split with Shamir secret sharing over GF(2^8) into k-of-n human shares; each share is wrapped with AES-GCM under a per-human Argon2id/PBKDF2 key derived from that human's three colors, optional passphrase, and offline **Prism Card** secret; the payload AAD binds gate schema, threshold, total, all share descriptors (including wrapped shares), KDF parameters, passphrase modes, packet salt, IV, surface, and packet ID; the ciphertext is authenticated by the AES-GCM tag.
- **Prism Card (`prism-card/v1`)**: 20-byte (160-bit) random offline secret encoded as a `PSPC1-…` code (Crockford Base32 + CRC20 typo checksum), 12 derived verification swatches/glyphs, public `PC-XXXXXXXX` id, printable self-contained HTML card with QR code, card JSON export, and local browser camera QR scanning (`jsQR`, vendored Apache-2.0) with manual code entry fallback. New module `shared/prism-card.js`; vendored `qrcode-generator` 2.0.4 (MIT) and `jsQR` 1.4.0 (Apache-2.0) with license/README files and updated `THIRD_PARTY_NOTICES.md`.
- **Single-card & quorum APIs**: `encryptPacket(..., {version:"v4", cardCode|cardSecret, passphrase, kdf})`, `encryptPacketV4`, `encryptQuorumPacket(plain, title, participants, {threshold, kdf})`, `decryptPacket`/`decryptCollection` v4 support with per-share credentials; shares bounded to 1–16, threshold 1..total, ordered indexes/labels, per-share KDF bounds, aggregate v4 gate KDF budgets (Argon2id ≤16,000,000 KiB-iterations; PBKDF2 ≤64,000,000 iterations).
- **v4 export pages**: self-contained Human Wall pages with one local credential section per share (`data-share-index`: three colors, optional passphrase, Prism Card code), inline vendored Argon2id runtime and v4 decrypt runtime; v1/v2/v3 export pages unchanged.
- **CLI v4**: `card generate --out card.html [--json-out card.json] [--label name] [--force]`; `encrypt --format v4 --card-code|--card-file`; `decrypt` with `--card-code|--card-file` and/or repeated `--credential-file` JSON for quorum; `quorum-encrypt --threshold k --participant-file p1.json --participant-file p2.json …`; per-command option whitelist and help updated.
- **Web UI**: new "人类气闸 / Human Wall" panel with Prism Card generation/printable download/JSON download/import/manual code/camera QR scan/local active card, v4 single-card option in single encryption, v4-aware decrypt, quorum participant encryption, and quorum share decryption; new styles; screenshot regenerated.
- **Docs**: new `docs/HUMAN-WALL.md` (vision, AI-era use cases, threat model, architecture, honest limits, roadmap), plus updated CRYPTOGRAPHY, SCHEMA, THREAT_MODEL, ARCHITECTURE, FAQ, SECURITY, README, USAGE, Agent skill/CLI references, Chinese manual/whitepaper, deployment/contributor docs and CHANGELOG.
- **Tests**: new `tests/v4.test.mjs` (Prism Card codes/checksum/QR roundtrip via jsQR, v4 single card encrypt/decrypt/tampering, k-of-n quorum combinations/threshold tampering/insufficient shares, v4 export page VM single+quorum, v4 batch/migrate/rotate rejection) and CLI v4 card/single/quorum/negative tests; validate script probes v4 and vendored QR assets.

### Changed

- `package.json` version 4.0.0, description/keywords, and test list include `tests/v4.test.mjs`.
- v3 remains the default for ordinary packets, batches, streaming `.pseal` files, rotation, and migration; v4 is an opt-in single-packet/quorum Human Wall. Batch envelopes, migrate, rotate, and files reject v4 with clear errors; v4 packets are single artifacts and bare packet arrays remain rejected.
- v4 decrypt missing-card/missing-passphrase errors are explicit for single-share packets; quorum reports insufficient valid human shares or missing cards; wrong credentials/tampering use generic failures.
- Export-page runtime for v1/v2/v3 now carries the v4 version constant so shared `validatePacket` remains safe; v3 page size unchanged otherwise.

### Security

- Human gate adds an offline possession factor (Prism Card) and per-human secret sharing: a remote autonomous agent/scraper without the card cannot derive any share key; k-of-n quorum requires k distinct valid human credentials (cards/colors/passphrases). Gate policy, share wrap metadata, and wrapped shares are authenticated by AES-GCM AAD at both the share and payload layers.
- Share unwrapping is targeted by `shareIndex` (no all-shares KDF amplification for multi-share packets); credential/shares counts, labels, KDF bounds, and aggregate work budgets are validated; v4 packets cannot be placed in batches or rotated/migrated.
- Prism Card codes are bearer secrets: photographs/copies can be used; a single human holding k cards can satisfy k-of-n; local compromised devices, malicious extensions, virtual cameras, and coerced humans are outside the guarantee. No liveness/WebAuthn/hardware-bound proof is implemented yet.
- **Audit status:** no independent third-party security audit has been performed; v4 is internal design, review, and testing only. Release signing/verification remains self-attestation of artifact integrity.

### Tests

- `npm test` — core, export-page, ZIP, CLI, v3, v4, and release suites passing locally (see CI for the latest count).
- `npm run validate`, `npm run build`, `npm run smoke:browser`, and `npm run skill:validate` passing locally.
- After release: signed v4.0.0 assets verified offline with `scripts/verify-release.mjs` and live GitHub Pages checked for version 4.0.0 and Human Wall assets.

## [3.0.0] - 2027-01-01

### Added

- v3 packet format (`tri-color-cipher/v3`): optional fourth-secret passphrase (NFC-normalized, never stored), Argon2id default KDF (m=19,456 KiB, t=2, p=1, dkLen=32) with PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), 32-byte salt, AES-GCM-256, versioned JSON AAD binding KDF policy, passphrase mode, title, timestamp, surface, packet ID, and IV, and v3 domain-separated surface/packet-ID derivation.
- Vendored MIT-licensed `@noble/hashes@2.5.1` Argon2id subset under `vendor/noble-hashes/` (with `THIRD_PARTY_NOTICES.md` and `vendor/noble-hashes/README.md`) and generated `shared/argon2-runtime.js` via `npm run vendor:argon2` for self-contained v3 export pages. No npm runtime dependencies were added.
- v3 batch envelopes (`tri-color-cipher-batch/v3`): at most 20 items, one shared passphrase mode and KDF policy, `batchId` from ordered packet IDs, `batchMac` HMAC-SHA256 with key material and payload domain-separated for v3 (passphrase-bound), Argon2id work budget ≤1,000,000 KiB-iterations, PBKDF2 budget Σ iterations + 600,000 ≤32,000,000.
- v3 streaming `.pseal` format (`tri-color-file/v3`, magic `PRISMSEALFILEv3\n`): encrypted metadata record + per-chunk AES-GCM records, per-record IV/counter nonces, AAD binding header/KDF/passphrase mode/packet ID/surface/IV/chunk size/kind/index/isFinal, up to 16 GiB, chunk size 64 KiB–4 MiB, at most 16,384 chunks. Added `createFileEncryptor`/`createFileDecryptor`/`parseFileHeaderV3`; `encryptFileBytes`/`decryptFileBytes` default to v3 while auto-detecting legacy v2 on decrypt.
- `rotateCollection()` core API and CLI `rotate` command for packets, batches, and exported pages; CLI `rotate-file` for `.pseal` containers. Rotation decrypts with old colors/passphrase and always re-encrypts v3 with fresh randomness (colors and/or passphrase can change; same colors can be used for passphrase-only rotation).
- CLI passphrase options: `--passphrase`, `--passphrase-file`, `--old-passphrase[-file]`, `--new-passphrase[-file]`, plus `PRISMSEAL_PASSPHRASE`, `PRISMSEAL_OLD_PASSPHRASE`, `PRISMSEAL_NEW_PASSPHRASE`; KDF options `--kdf argon2id|pbkdf2`, `--memory-kib`, `--parallelism`, `--iterations`; streaming file options `--format v2|v3`, `--chunk-size`.
- Web UI: shared optional passphrase and KDF selector, v3 streaming file mode (browser `File.slice` chunking), and a new "迁移 / 轮换" (migrate/rotate) panel with JSON/HTML/ZIP downloads.
- Release provenance tooling: `scripts/release-manifest.mjs` (SHA-256 manifest + `SHA256SUMS.txt` + Ed25519 signature over exact manifest bytes), `scripts/verify-release.mjs` (offline verification of files, hashes, extras, sums, fingerprint, signature), `scripts/package-release.mjs` (reproducible ZIP + `.sha256` sidecar), `.github/workflows/release.yml`, committed `release/public-key.pem`, and `release/README.md` with verification instructions and key fingerprint.
- New test files `tests/v3.test.mjs` (Argon2id vector, passphrase/KDF/batch/rotation/migration/streaming tamper tests) and `tests/release.test.mjs` (signing, verification, packaging, negative cases); expanded core/export-page/CLI tests and v3 headless-browser smoke flows including rotation and multi-part split.

### Changed

- New packets, batches, and files default to v3. `--format v1`/`--format v2` and `encryptFileBytes(..., { version: "v2" })` exist only for legacy compatibility and reject passphrase/KDF options.
- `migrateCollection()` and `migrate` now target v3; v3 input is verified and reused unless `--force`/`--title`/`--prefix` requires re-encryption or envelope rebuild. Batch splitting uses v3 limits and KDF budgets (legacy batches over limits are split into v3 envelopes with `Part N` titles / `.part-N` CLI outputs).
- Export pages for v3 inline the vendored Argon2id runtime and render an optional passphrase field only when `hasPassphrase` is true; v1/v2 pages keep the smaller legacy runtime without Argon2id. v1 pages warn about the legacy key leak; v2 pages carry a migration note.
- `encrypt-file` now streams v3 containers by default; legacy `encrypt-file --format v2` uses the in-memory 64 MiB path. `decrypt-file` auto-detects v2/v3 magic; streaming outputs use temporary files and leave no partial output on failure.
- `package.json` version 3.0.0, description/keywords, and scripts (`vendor:argon2`, `release:manifest`, `release:verify`, `release:package`, updated `test` list).
- README, USAGE, AGENT_SKILL, skill references, Chinese user manual/whitepaper, architecture, cryptography, threat model, schema, FAQ, SECURITY, analysis, and release docs updated for v3 defaults, legacy migration, streaming files, rotation, and release verification.

### Security

- v3 uses distinct key-material/AAD/surface/packet-ID/batch-MAC domains from v2; KDF parameters are authenticated and bounded, and downgrade requests are rejected by validation. Argon2id output was cross-checked against an independent implementation using the RFC 9106 test vector.
- Batch metadata/membership/order remains MAC-authenticated; v3 MAC key derivation includes the passphrase, passphrase mode and KDF policy must match across items, and bare v2/v3 packet arrays are rejected.
- Streaming files authenticate every record with unique nonces and AAD binding kind/index/isFinal/header fields; missing metadata/final records, reordering, duplication, truncation, trailing bytes, wrong keys/passphrases, and record/header tampering are rejected. Decrypt failures clean up temporary output files.
- Passphrases are NFC-normalized and length/type-bounded; missing passphrases fail explicitly for single packets/files; decryption failures use unified generic messages. Streaming file writes pre-check overwrite guards and commit via rename.
- Release artifacts are signed with Ed25519 and covered by a SHA-256 manifest/SHA256SUMS verifier; the private key is stored only in the GitHub Actions `PRISMSEAL_SIGNING_KEY` secret, never in the repository or release assets.
- Review follow-ups: v3 batch MAC payload also binds the KDF policy key and `hasPassphrase`; `migrateCollection` decrypts every packet (including already-v3 batches) before reporting reuse; CLI commands reject unsupported options via per-command whitelists so `--old-passphrase`/`--new-passphrase` can no longer be silently ignored by `encrypt`/`batch`/`encrypt-file`; arrays of signed batch envelopes (multi-part outputs) are accepted by `resolvePacketCollection`, `decrypt`, `migrate`, and `rotate`, bounded to ≤200 packets, duplicate-packet rejection, aggregate PBKDF2 work ≤450,000,000 iterations and aggregate Argon2id work ≤200,000,000 KiB-iterations.
- **Audit status:** no independent third-party security audit has been performed. Reviews and testing in this release are internal self-assessment; see `SECURITY.md` and `docs/THREAT_MODEL.md` for limitations.

### Tests

- `npm test` — core, export-page, ZIP, CLI, v3, and release suites passing locally (see CI for the latest count).
- `npm run validate` — syntax checks, skill validation, v3 core/default checks, export runtime VM check, and CLI integration checks.
- `npm run build` — Pages artifact builds (includes vendored Argon2id files and generated runtime).
- `npm run smoke:browser` — headless Chrome passes v3 single/batch/file/rotate/migrate flows, legacy v2 file decrypt, multipart rotation, and download validation with no page errors.
- Local release tooling was tested end-to-end with a temporary Ed25519 key before the repository public key and GitHub secret were installed; the tag-triggered release workflow verifies the signed manifest before publishing.

## [2.0.0] - 2027-01-01

### Added

- v2 packet format (`tri-color-cipher/v2`): PBKDF2-HMAC-SHA256 with 600,000 default iterations, 32-byte salt, AES-GCM-256, structured JSON AAD, key-derived public surface, public packet ID.
- v2 batch envelope (`tri-color-cipher-batch/v2`) with deterministic `batchId`, per-packet encryption, 50-item limit, 32,000,000 combined PBKDF2 budget, and color-derived HMAC-SHA256 (`batchSalt` + `batchMac`) over title, timestamp, count, batchId, and ordered packet IDs.
- `migrate` CLI command and `migrateCollection()` core helper for re-encrypting legacy v1 packets, batches, and exported HTML pages as v2.
- `encrypt-file` / `decrypt-file` CLI commands and `.pseal` binary container (`tri-color-file/v2`) with encrypted filename/MIME/title/metadata and 64 MiB limit.
- Browser UI “文件加解密” file mode plus file-size guards and v2 copy/status updates.
- Strict packet/batch/file validation: versions, KDF bounds, lengths, base64, colors, IDs, dates; unified decryption error.
- New `tests/` suite with 36 `node:test` cases (core, export page, ZIP, file containers, CLI, migration guards, batch MAC/budget, option validation, UTF-8 stdin, split legacy migration, long-prefix part directories).
- Zero-dependency Chrome DevTools Protocol browser smoke test (`npm run smoke:browser`).
- Threat model, deep audit report, screenshot, and expanded documentation.

### Changed

- New encryptions default to v2; v1 is decrypt/import compatibility only. `--format v1` remains for explicit legacy tests and prints a warning.
- v2 AAD binds title, timestamp, surface, packet ID, and iterations; v2 no longer publishes `triFingerprint`.
- Batch envelopes v2 no longer carry key-derived `triFingerprint`/`mixedColor`; `batchId` is public-random-derived and authenticated by `batchMac`.
- CLI help, skill instructions, user manual references, FAQ, architecture, schema, cryptography, and README updated for v2/file/migration flows.
- CI/Pages workflows updated to checkout@v6, setup-node@v6, configure-pages@v6, upload-pages-artifact@v4, deploy-pages@v5; CI now runs tests and browser smoke.
- `scripts/serve.mjs` now binds 127.0.0.1 by default, supports ephemeral `PORT=0`, GET/HEAD only, and safer path containment.

### Security

- Fixed v1 public-metadata key-space collapse in the current format: public metadata alone had 12,825 preimages for a reproduced sample (2,187–27,128 across tested sets) versus 2^69.42 total color triples. v2 removes the cheap verifier; existing v1 artifacts can be migrated.
- Fixed export-page HTML/CSS injection through unvalidated packet metadata by enforcing strict validation and escaping.
- Fixed batch export path traversal (`..` prefixes and filenames) in filename sanitizer, ZIP entry guard, and CLI pages-directory containment.
- Fixed ZIP UTF-8 filename flag omission (bit 11) and added name/size/count limits.
- Fixed missing `parseDecryptSource` import in `app.js` that broke browser decryption in 1.0.0.
- Added iteration floors/ceilings (v2 600,000–2,000,000; legacy v1 100,000–2,000,000) and strict base64/byte-length validation.
- File and migration outputs refuse overwrite without `--force`; decrypted file metadata rejects path separators/control characters.
- Independent review follow-ups: `migrate --pages-dir` honors `--force` with exclusive-create writes; `--force` is propagated to the core and v2 input is re-encrypted with fresh salt/IV when forced; batch KDF work is bounded; v2 batch metadata/membership/order is MAC-authenticated; CLI rejects unknown options and missing values; file reads are size-checked before loading; decrypted filename metadata is sanitized; ZIP cumulative size is guarded against 4 GiB overflow.
- Second review follow-ups: bare v2 packet arrays are rejected to prevent `batchMac` bypass; legacy v1 batches keep separate 200-item / 50,000,000-iteration compatibility limits and split into `.part-N` v2 envelopes when migrating over 50 items; stdin is decoded from concatenated Buffers so UTF-8 characters spanning pipe chunks are preserved; `encrypt` and `batch` also require `--force` to overwrite existing outputs; legacy v1 encryption enforces the same plaintext size floor as v2.
- Final review follow-up: split migration part titles keep their `Part N` suffix inside the 64-character sanitized directory name, so long legacy prefixes produce unique directories; CLI batch page export rejects duplicate target paths before writing.

### Tests

- `npm test` — 36 tests passing locally.
- `npm run validate` — legacy integration validation still passes.
- `npm run build` — Pages artifact builds.
- `npm run smoke:browser` — headless Chrome/Edge passes single, batch, decrypt, and file flows with no page errors.

## [1.0.0] - 2026-04-12

### Added

- Initial open-source release of PrismSeal as a GitHub-ready static project.
- Brand-oriented release UI with shared color-key sidebar and live mixed-color preview.
- Single-packet encryption flow with exportable standalone HTML decryption pages.
- Batch encryption flow for multi-line input, batch JSON output, and multi-page export.
- ZIP export for batch HTML pages plus batch envelope JSON.
- Unified decryption flow for single packets, batch containers, and exported HTML pages.
- Zero-dependency validation and GitHub Pages build scripts.
- GitHub issue templates, PR template, release notes config, CI workflow, Pages workflow, custom-domain template, and contributor docs.
