# Security Policy

## Supported Versions

PrismSeal is maintained on the latest default branch (current release line 3.x) only.

| Version | Status | Notes |
| --- | --- | --- |
| 3.x | Supported | Current v3 formats by default: Argon2id (explicit PBKDF2 fallback), optional passphrase, streaming `.pseal` files, rotation; v1/v2 decrypt and migrate compatibility |
| 2.x | Legacy (migration) | v2 packets, batches, and `.pseal` files remain decryptable; no passphrase or Argon2id; migrate or rotate to v3 |
| 1.x | Legacy decrypt-only | v1 packet/batch decrypt and import compatibility; **do not use v1 for new secrets** |
| < 1.0 | Not supported | Pre-release |

### Important v1 Security Notice

v1 packets, batch envelopes, and exported HTML pages publish `triFingerprint` and `mixedColor` derived from the three-color key. This leaks enough information to reduce the offline search space from about `2^69.42` distinct color triples to thousands of candidates in reproduced samples (2,187–27,128 across tested sets). v1 is therefore **not safe for new secrets**.

- New encryptions default to v3: Argon2id (m=19456 KiB, t=2, p=1 by default) or an explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), optional fourth-secret passphrase, structured AAD binding version/KDF parameters/passphrase mode, and no public ternary fingerprint.
- Existing v1/v2 artifacts should be re-encrypted with `node cli.js migrate ...` (targets v3); old exported v1 HTML pages should be treated as compromised if their contents matter. Use `rotate` to change colors and/or passphrase.
- `--format v1` remains only for compatibility testing and prints a warning.
- v2 is legacy: it has no passphrase and no Argon2id, and its `.pseal` containers are limited to 64 MiB in memory. Migrate v2 data to v3 when practical.

See [docs/CRYPTOGRAPHY.md](./docs/CRYPTOGRAPHY.md), [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md), [docs/SCHEMA.md](./docs/SCHEMA.md), and [docs/ANALYSIS-2027-01.md](./docs/ANALYSIS-2027-01.md) for details.

## Audit Status

**No independent third-party security audit has been performed.** The v2-era report in [docs/ANALYSIS-2027-01.md](./docs/ANALYSIS-2027-01.md) is an internal review/self-assessment that motivated v2; it is not an independent audit and is not a substitute for one. The v3 design and implementation (Argon2id, optional passphrase, streaming file container, rotation) have likewise not been independently audited. Automated tests, browser smoke tests, and release signing/verification improve confidence in behavior and artifact integrity, but do not replace independent cryptographic and security review.

## Reporting a Vulnerability

Please do not disclose security issues in public issues.

When reporting a vulnerability, include:

- a short summary
- affected files or flow (v1/v2/v3 packet, batch, export page, `.pseal` file, CLI, UI, migration/rotation, release tooling)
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

## Dependency and Vendoring Disclosure

- The project has no npm runtime dependencies. Tooling is plain Node.js scripts.
- Argon2id comes from a vendored subset of `@noble/hashes` 2.5.1 (MIT), files under `vendor/noble-hashes/` (`argon2.js`, `blake2.js`, `_blake.js`, `_md.js`, `_u64.js`, `utils.js`, plus `LICENSE` and `README.md`). `shared/argon2-runtime.js` is generated from these files by `scripts/vendor-argon2.mjs` and bundles the same runtime for self-contained export pages and Node import. Attribution is in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- The Argon2id test vector was cross-checked against hash-wasm during development; the vendored subset is not independently audited by PrismSeal maintainers.
- PBKDF2 fallback, AES-GCM, HMAC, and SHA-256 use the platform Web Crypto API (browser WebCrypto / Node.js WebCrypto). The implementation relies on the runtime's cryptographic correctness and random source (`crypto.getRandomValues`).
- To update the vendored code, replace the six files with the matching upstream release, update the version notice, run `npm run vendor:argon2`, and re-run `npm test`.

## Scope Notes

PrismSeal is a client-side encryption tool and should not be treated as a replacement for enterprise-grade secret management or independently audited cryptographic protocols.

Security reports are especially useful for:

- weaknesses in key derivation assumptions (v3 Argon2id/PBKDF2, passphrase handling, or legacy v1/v2)
- packet/batch/file container tampering edge cases (including streaming record boundaries, chunk reordering/truncation, and batch MAC coverage)
- export page injection paths (including v3 pages that inline the Argon2id runtime)
- ZIP/filename/path handling issues
- unexpected plaintext or metadata exposure
- browser compatibility issues that weaken cryptographic guarantees
- regressions in legacy v1/v2 compatibility, migration, or rotation flows
- release manifest/signature verification issues

## Current Hardening Summary

- Strict packet/batch/file schema validation (versions, KDF bounds, base64, byte lengths, color format, identifiers, passphrase mode)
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
- Automated core/export/ZIP/CLI/v3/Argon2id/release tests plus a real headless browser smoke test
- SHA-256 manifest and Ed25519 signing/verification tooling for release artifacts (`npm run release:verify`)
