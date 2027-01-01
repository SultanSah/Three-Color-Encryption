# Changelog

All notable changes to this project will be documented in this file.

The format is based on Keep a Changelog and the project follows Semantic Versioning.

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
