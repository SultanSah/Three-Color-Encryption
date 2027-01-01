# Security Policy

## Supported Versions

PrismSeal is maintained on the latest default branch only.

| Version | Status | Notes |
| --- | --- | --- |
| 2.x | Supported | Default v2 format; legacy v1 decryption compatibility |
| 1.x | Legacy only | Decrypt/import compatibility; **do not use v1 for new secrets** |
| < 1.0 | Not supported | Pre-release |

### Important v1 Security Notice

v1 packets, batch envelopes, and exported HTML pages publish `triFingerprint` and `mixedColor` derived from the three-color key. This leaks enough information to reduce the offline search space from about `2^69.42` distinct triples to thousands of candidates in reproduced samples (2,187–27,128 across tested sets). v1 is therefore **not safe for new secrets**.

- New encryptions default to v2 (`PBKDF2-HMAC-SHA256 600,000` + `AES-GCM-256`, structured AAD, no public ternary fingerprint).
- Existing v1 artifacts should be re-encrypted with `node cli.js migrate ...`; old exported v1 HTML pages should be treated as compromised if their contents matter.
- `--format v1` remains only for compatibility testing and prints a warning.

See [docs/CRYPTOGRAPHY.md](./docs/CRYPTOGRAPHY.md), [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md), and [docs/ANALYSIS-2027-01.md](./docs/ANALYSIS-2027-01.md) for details.

## Reporting a Vulnerability

Please do not disclose security issues in public issues.

When reporting a vulnerability, include:

- a short summary
- affected files or flow (v1/v2 packet, batch, export page, `.pseal` file, CLI, UI)
- reproduction steps and, if possible, a minimal non-sensitive test vector
- impact assessment
- proposed mitigation if known

Preferred handling:

1. Open a private security advisory on GitHub if repository settings allow it.
2. If not available, contact maintainers through a private channel tied to the repository.
3. Wait for triage before public disclosure.

## Scope Notes

PrismSeal is a client-side encryption tool and should not be treated as a replacement for enterprise-grade secret management or audited cryptographic protocols.

Security reports are especially useful for:

- weaknesses in key derivation assumptions (v2 or legacy)
- packet/batch/file container tampering edge cases
- export page injection paths
- ZIP/filename/path handling issues
- unexpected plaintext or metadata exposure
- browser compatibility issues that weaken cryptographic guarantees
- regressions in the v1 compatibility path or migration flow

## Current Hardening Summary

- Strict packet/batch/file schema validation (versions, KDF bounds, base64, byte lengths, color format, identifiers)
- Structured JSON AAD binding metadata to AES-GCM ciphertext
- v2 public surface derived only after the PBKDF2 step; public packet IDs are not key verifiers
- Export-page metadata validation and escaping; embedded JSON escapes `< > &` and line separators
- ZIP path guards, UTF-8 filename flags, size/count limits; CLI pages-directory containment checks
- `.pseal` metadata encrypted inside the payload (filename/MIME/title/timestamp not public)
- Automated core/export/ZIP/CLI tests plus a real headless browser smoke test
