# Security Policy

## Supported Versions

PrismSeal is maintained on the latest default branch (current release line 4.x). The 3.x line remains supported for v3 formats, which are still the default for ordinary packets, batches, `.pseal` files, and export pages; 2.x and 1.x are legacy migration/decrypt lines.

| Version | Status | Notes |
| --- | --- | --- |
| 4.x | Supported (current) | v3 remains the default for ordinary packets, batches, `.pseal` files, and export pages; opt-in v4 Human Wall (single-card and k-of-n quorum packets, Prism Card, export pages, CLI/UI); v1/v2 decrypt and migrate compatibility |
| 3.x | Supported (v3 formats) | v3 packets, batches, `.pseal` files, rotation, and migration remain fully supported and are still the default for non-gate artifacts; no v4 Human Wall features; v1/v2 decrypt and migrate compatibility |
| 2.x | Legacy (migration) | v2 packets, batches, and `.pseal` files remain decryptable; no passphrase or Argon2id; migrate or rotate to v3 |
| 1.x | Legacy decrypt-only | v1 packet/batch decrypt and import compatibility; **do not use v1 for new secrets** |
| < 1.0 | Not supported | Pre-release |

### Important v1 Security Notice

v1 packets, batch envelopes, and exported HTML pages publish `triFingerprint` and `mixedColor` derived from the three-color key. This leaks enough information to reduce the offline search space from about `2^69.42` distinct color triples to thousands of candidates in reproduced samples (2,187–27,128 across tested sets). v1 is therefore **not safe for new secrets**.

- New ordinary encryptions default to v3: Argon2id (m=19456 KiB, t=2, p=1 by default) or an explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), optional fourth-secret passphrase, structured AAD binding version/KDF parameters/passphrase mode, and no public ternary fingerprint.
- v4 (`tri-color-cipher/v4`) is an opt-in Human Wall format for single-card and k-of-n quorum packets. It adds an offline 160-bit Prism Card secret per human share, a random per-packet content key split with Shamir secret sharing over GF(2^8) and wrapped per share with Argon2id/PBKDF2 + AES-GCM-256. It is not a default and does not replace v3 for ordinary packets, batches, files, or rotation. It is a human gate, not proof of humanity or an AI detector; the card is a bearer credential if copied; there is no liveness, WebAuthn, or hardware binding; v4 packets are rejected by batch, file, migrate, and rotate paths. See [docs/HUMAN-WALL.md](./docs/HUMAN-WALL.md).
- Existing v1/v2 artifacts should be re-encrypted with `node cli.js migrate ...` (targets v3); old exported v1 HTML pages should be treated as compromised if their contents matter. Use `rotate` to change colors and/or passphrase.
- `--format v1` remains only for compatibility testing and prints a warning.
- v2 is legacy: it has no passphrase and no Argon2id, and its `.pseal` containers are limited to 64 MiB in memory. Migrate v2 data to v3 when practical.

See [docs/CRYPTOGRAPHY.md](./docs/CRYPTOGRAPHY.md), [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md), [docs/SCHEMA.md](./docs/SCHEMA.md), and [docs/ANALYSIS-2027-01.md](./docs/ANALYSIS-2027-01.md) for details.

## Audit Status

**No independent third-party security audit has been performed for v1, v2, v3, or v4.** The v2-era report in [docs/ANALYSIS-2027-01.md](./docs/ANALYSIS-2027-01.md) is an internal review/self-assessment that motivated v2; it is not an independent audit and is not a substitute for one. The v3 design and implementation (Argon2id, optional passphrase, streaming file container, rotation) have likewise not been independently audited. The v4 Human Wall design and implementation (offline Prism Card, per-share AES-GCM wrapping, Shamir secret sharing over GF(2^8), k-of-n quorum handling, v4 export pages, and the vendored QR generation/scanning/UI path) have not been independently audited or formally verified either. Automated tests, browser smoke tests, and release signing/verification improve confidence in behavior and artifact integrity, but do not replace independent cryptographic and security review.

## Reporting a Vulnerability

Please do not disclose security issues in public issues.

When reporting a vulnerability, include:

- a short summary
- affected files or flow (v1/v2/v3/v4 packet or quorum, batch, export page, `.pseal` file, Prism Card generation/scanning, v4 gate/quorum logic, CLI, UI, migration/rotation, release tooling)
- reproduction steps and, if possible, a minimal non-sensitive test vector
- impact assessment
- proposed mitigation if known

Preferred handling:

1. Open a private security advisory on GitHub if repository settings allow it.
2. If not available, contact maintainers through a private channel tied to the repository.
3. Wait for triage before public disclosure.

## Release Verification

- Release artifacts ship with a SHA-256 manifest and an Ed25519 detached signature over the exact manifest bytes; see [release/README.md](./release/README.md) for the asset list and manual verification steps.
- From a checkout of the matching tag, verify a downloaded release with:

  ```bash
  node scripts/verify-release.mjs --dir dist --public-key release/public-key.pem --require-signature
  ```

  or `npm run release:verify -- --dir dist --public-key release/public-key.pem --require-signature`.
- The verifier runs offline and checks the manifest schema/version, every file's size and SHA-256, that no unlisted extra files exist, that `SHA256SUMS.txt` matches the manifest exactly, and (with `--require-signature`) the Ed25519 signature and signing-key fingerprint against the supplied public key.
- Verification authenticates artifact integrity and provenance only. Trust in the public key comes from how you obtained it (the repository at the signed tag, cross-checked with the published fingerprint); it does not prove the absence of bugs or vulnerabilities and is not a substitute for an independent audit.
- Release verification behavior is unchanged in 4.x: the verifier still checks the manifest/schema, file sizes/SHA-256, unlisted files, `SHA256SUMS.txt`, and (with `--require-signature`) the Ed25519 signature/key fingerprint. It does not audit the Human Wall or prove that v4 gates work as intended.

## Dependency and Vendoring Disclosure

- The project has no npm runtime dependencies. Tooling is plain Node.js scripts.
- Argon2id comes from a vendored subset of `@noble/hashes` 2.5.1 (MIT), files under `vendor/noble-hashes/` (`argon2.js`, `blake2.js`, `_blake.js`, `_md.js`, `_u64.js`, `utils.js`, plus `LICENSE` and `README.md`). `shared/argon2-runtime.js` is generated from these files by `scripts/vendor-argon2.mjs` and bundles the same runtime for self-contained export pages and Node import. Attribution is in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- QR generation for printable Prism Cards uses a vendored copy of `qrcode-generator` 2.0.4 (MIT; Copyright (c) 2009 Kazuhiko Arase), under `vendor/qrcode-generator/` (`qrcode.mjs`, `README.md`, and `LICENSE`). `qrcode.mjs` is an unmodified ES module build; the upstream `qrcode-generator@2.0.4` npm package declares MIT but does not ship a standalone license file, so the MIT text is included in `vendor/qrcode-generator/LICENSE` per the package's MIT declaration and the copyright/license header in `qrcode.mjs`.
- Optional browser camera QR scanning of Prism Cards uses a vendored copy of `jsQR` 1.4.0 (Apache-2.0), under `vendor/jsqr/` (`jsQR.js`, `README.md`, and `LICENSE`). `jsQR.js` is an unmodified browser UMD build loaded as a classic script in the web workbench and exposes the global `jsQR`. The full Apache-2.0 text is in `vendor/jsqr/LICENSE`; that file uses the standard appendix with the generic copyright placeholder and names no holder. Upstream package metadata lists contributors Cosmo Wolfe and "Jefff Nelson" (as spelled in the upstream `package.json`). Camera frames are processed locally in the browser and are not uploaded by PrismSeal; manual card-code entry is always available. `qrcode-generator` and `jsQR` are not audited by PrismSeal maintainers.
- The Argon2id test vector was cross-checked against hash-wasm during development; the vendored subset is not independently audited by PrismSeal maintainers.
- PBKDF2 fallback, AES-GCM, HMAC, and SHA-256 use the platform Web Crypto API (browser WebCrypto / Node.js WebCrypto). The implementation relies on the runtime's cryptographic correctness and random source (`crypto.getRandomValues`).
- Prism Cards and their HTML/JSON/QR contain the secret card code; the CLI stdout summary does not print it. The printed card page contains no scripts. v4 export pages are self-contained and load no external assets or QR libraries.
- To update the vendored Argon2 code, replace the six files with the matching upstream release, update the version notice, run `npm run vendor:argon2`, and re-run `npm test`. To update the QR libraries, replace `qrcode.mjs` or `jsQR.js` with the matching upstream release, update the README/version notice and license file, and re-run `npm test` (including the v4 card/QR tests) plus the browser smoke test.

## Scope Notes

PrismSeal is a client-side encryption tool and should not be treated as a replacement for enterprise-grade secret management or independently audited cryptographic protocols.

Security reports are especially useful for:

- weaknesses in key derivation assumptions (v3/v4 Argon2id/PBKDF2, passphrase handling, per-share key material, or legacy v1/v2)
- packet/batch/file container tampering edge cases (including streaming record boundaries, chunk reordering/truncation, batch MAC coverage, and v4 gate/share/AAD binding)
- v4 Human Wall issues: Prism Card code parsing/checksum, card-ID/swatch derivations, Shamir/GF(2^8) sharing and reconstruction, quorum credential selection/error handling, card-secret handling in CLI/UI/export pages, and QR generation/scanning paths (including local-only camera assumptions and manual-entry fallback)
- export page injection paths (including v3 and v4 pages that inline the Argon2id runtime and render share inputs)
- ZIP/filename/path handling issues
- unexpected plaintext or metadata exposure
- browser compatibility issues that weaken cryptographic guarantees
- regressions in legacy v1/v2 compatibility, migration, or rotation flows
- release manifest/signature verification issues

## Current Hardening Summary

- Strict packet/batch/file schema validation (versions, KDF bounds, base64, byte lengths, color format, identifiers, passphrase mode)
- v4 opt-in Human Wall: strict gate validation (total 1–16, threshold 1..total, ordered shares, 1–64 character labels without controls, per-share KDF bounds and aggregate budgets: Argon2id Σ(m×t) ≤ 16,000,000 KiB-iterations; PBKDF2 Σiterations ≤ 64,000,000), no top-level v4 `kdf`/`hasPassphrase`, and clear rejection in batch/file/migrate/rotate/bare-array paths while decrypt/export/UI/CLI support v4 single/quorum
- v4 random 32-byte CEK per packet; payload AES-GCM-256 with random 12-byte IV; CEK split by Shamir over GF(2^8) (AES polynomial `0x11b`) into 1–16 shares; each 32-byte share wrapped with AES-GCM-256 under a per-share Argon2id/PBKDF2 KEK derived from three colors + optional passphrase + 160-bit Prism Card secret (per-share 32-byte salt, 12-byte wrapIv, 48-byte wrappedShare)
- v4 structured AAD: share wrap AAD binds packetId/gate schema/threshold/total/index/label/KDF fields/hasPassphrase/wrapIv; payload AAD binds version/title/createdAt/packetId/packetSalt/IV/surface/gate metadata and every share descriptor including wrappedShare; mixing Argon2id/PBKDF2 shares is allowed within budgets; decryption tries each supplied credential only against its targeted share index (no all-shares KDF loop)
- Prism Card (`prism-card/v1`): 20-byte WebCrypto-random secret, Crockford Base32 `PSPC1-…` code (32 payload + 4 CRC32 checksum characters; typo detection only), public `PC-…` ID and 12 swatches as derivations, printable card HTML with HTML escaping/no scripts and QR SVG via vendored qrcode-generator; card HTML/JSON/QR contain the secret and are documented as offline credentials; optional local jsQR scan with manual entry always available
- v3 defaults to Argon2id (m=19456 KiB, t=2, p=1; bounded) with explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000); KDF parameters are authenticated in AAD
- Optional NFC-normalized passphrase (max 1024 characters) as a fourth secret; `hasPassphrase` authenticated; missing passphrase rejected; batch packets must share one passphrase mode
- Structured JSON AAD binding metadata, version, KDF parameters, passphrase mode, surface, packet ID, and IV to AES-GCM ciphertext
- v3 surface derived only after the KDF step; public packet IDs are not key verifiers
- v3 batch MAC (PBKDF2 600,000-iteration HMAC key + HMAC-SHA256) authenticating title, timestamp, count, batchId, and ordered packet IDs; item count and KDF work budgets enforced
- v3 streaming `.pseal`: per-record AES-GCM with IV-counter nonces and AAD binding kind/index/isFinal; metadata encrypted; missing, truncated, reordered, or trailing records rejected; 16 GiB and 16,384-chunk bounds
- Migration (`migrate`) to v3 and rotation (`rotate`/`rotate-file`, `rotateCollection`) requiring old credentials and re-encrypting with fresh randomness
- Export-page metadata validation and escaping; embedded JSON escapes `<`, `>`, `&`, and line separators; v3 pages inline the Argon2id runtime and only render a passphrase field when required
- ZIP path guards, UTF-8 filename flags, size/count limits; CLI pages-directory containment checks
- `.pseal` metadata encrypted inside the payload (filename, MIME type, title, and timestamp are not public)
- Automated core/export/ZIP/CLI/v3/v4/Argon2id/release tests plus a real headless browser smoke test; v4 tests cover card round-trip/typo/QR simulation, single/quorum encrypt-decrypt, tamper rejection, scope rejection, and simulated export-page decryption
- SHA-256 manifest and Ed25519 signing/verification tooling for release artifacts (`npm run release:verify`)
