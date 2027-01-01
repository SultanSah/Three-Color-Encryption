<p align="center">
  <img src="./assets/logo.svg" alt="PrismSeal logo" width="140">
</p>

# Three-Color-Encryption

<p align="center">
  <strong>PrismSeal</strong><br>
  A tri-color, order-free encryption project with one shared core and two application shapes.
</p>

<p align="center">
  <img src="./assets/social-preview.svg" alt="PrismSeal social preview">
</p>

<p align="center">
  <a href="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/ci.yml"><img src="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/pages.yml"><img src="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/pages.yml/badge.svg" alt="Pages"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption/releases"><img src="https://img.shields.io/github/v/release/SultanSah/Three-Color-Encryption" alt="GitHub Release"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption/blob/main/LICENSE"><img src="https://img.shields.io/github/license/SultanSah/Three-Color-Encryption" alt="MIT License"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption"><img src="https://img.shields.io/badge/repository-SultanSah%2FThree--Color--Encryption-24292f?logo=github" alt="Repository"></a>
  <img src="https://img.shields.io/badge/deps-Zero-efba70.svg" alt="Zero Dependencies">
  <img src="https://img.shields.io/badge/cipher-v2%20%C2%B7%20AES--GCM%20256-0b2434" alt="v2 Cipher Suite">
</p>

Repository URL:

```text
https://github.com/SultanSah/Three-Color-Encryption
```

Published GitHub Pages URL:

```text
https://sultansah.github.io/Three-Color-Encryption/
```

<p align="center">
  <img src="./docs/assets/prismseal-workbench.png" alt="PrismSeal v2 workbench screenshot" width="100%">
</p>

## What This Project Is

PrismSeal is the branded application layer inside the `Three-Color-Encryption` repository.

It turns three original color codes into a canonical, order-independent key set, derives a ternary fingerprint from those colors, and uses `PBKDF2-SHA256 + AES-GCM` to encrypt content. The repository ships one shared cryptographic core with two application shapes:

- a human-facing browser UI published on GitHub Pages
- an AI-facing CLI and repository-distributed Agent skill

**v2 is the current packet and file format.** New encryptions use PBKDF2-SHA256 with 600,000 iterations, 32-byte salts, AES-GCM-256, structured authenticated metadata, and a key-derived public surface that does not provide a cheap offline key check. Legacy **v1 packets remain decryptable** and can be upgraded with `node cli.js migrate`.

## Highlights

- Order-free key logic based on three distinct color codes
- Single-item encryption and decryption workflow
- Batch encryption for multiple messages under one tri-color key set
- Standalone exportable HTML pages for each encrypted packet
- ZIP export for batch HTML pages and batch envelope JSON
- Unified decrypt flow for v1/v2 packets, batch envelopes, and exported HTML pages
- **v1 → v2 migration** with `migrate` / `migrateCollection`
- **Encrypted binary file containers** (`.pseal`, metadata encrypted inside the payload)
- Strict schema, KDF-cost, base64, size, and path validation
- Hardened export-page rendering and ZIP filename handling
- Shared cryptographic core used by the web UI, CLI, and Agent skill
- Zero runtime dependencies, zero build step, and zero-dependency tests
- Automated `node:test` suite plus Chrome DevTools Protocol browser smoke test

## v2 Security Changes

The first public release used v1 packets with two public, key-derived fields:

- `triFingerprint` exposed 12 trits from each end of the 48-trit skeleton
- `mixedColor` exposed the rounded RGB average

Together these fields collapse the effective color-key search space. In a reproduced sample, public metadata alone had **12,825** candidate color triples (tested presets ranged from 2,187 to 27,128) versus approximately **2^69.42** total triples. v1 is therefore **legacy decrypt-only** and must not be used for new secrets.

v2 removes `triFingerprint` from packets and decouples the public surface from a cheap metadata check:

- Key derivation: `PBKDF2-HMAC-SHA256`, 600,000 iterations by default (configurable upward in CLI), 32-byte salt
- Cipher: AES-GCM-256 with a fresh 12-byte IV per packet
- AAD: JSON-structured, unambiguous array binding version, title, timestamp, surface, packet ID, and iteration count
- Public `mixedColor`: derived from a SHA-256 digest over the PBKDF2 output plus salt/IV, so testing a candidate requires paying the full PBKDF2 cost
- Public `packetId`: random-material-derived identifier, not a key verifier
- Batch envelopes: `batchId` derived from packet IDs plus a color-derived HMAC-SHA256 (`batchSalt` + `batchMac`) authenticating title, timestamp, ordered packet IDs, count, and batchId; no shared key fingerprint or mixed color
- `.pseal` files: title, filename, MIME type, and content live inside the AES-GCM payload

See [Cryptography Notes](./docs/CRYPTOGRAPHY.md) and [Threat Model](./docs/THREAT_MODEL.md) for the full design and limitations.

## Application Shapes

### 1. Human UI

Use the browser application when a person wants to:

- enter three colors manually and preview their mixed color
- encrypt or decrypt single packets and batch envelopes
- download standalone HTML pages or ZIP bundles
- encrypt/decrypt binary files through the `.pseal` file mode (up to 64 MB)
- detect and decrypt legacy v1 artifacts (the UI labels them as legacy)

Launch from GitHub Pages or locally with `npm run dev`.

### 2. Agent Interface

Use the CLI and repository skill when an AI agent or automation wants to:

- encrypt one note programmatically
- batch-encrypt a text file
- decrypt packets, batch envelopes, exported pages, or `.pseal` files
- migrate legacy v1 packets to v2
- generate HTML pages or ZIP bundles without opening the browser

CLI entry:

```bash
node cli.js help
```

Skill path:

```text
./skills/three-color-encryption-agent
```

## Demo Workflow

1. Enter three distinct colors in the shared key sidebar.
2. Choose single encryption, batch processing, decryption, or file mode.
3. Generate a v2 JSON packet, batch envelope, standalone HTML page, ZIP package, or `.pseal` file.
4. Re-enter the original three colors to decrypt. Input order does not matter, but the color set must match exactly.
5. For old v1 packets or exported pages, run `node cli.js migrate` to re-encrypt them as v2.

## Project Structure

```text
.
|- .github/
|  |- ISSUE_TEMPLATE/
|  `- workflows/
|- assets/
|- docs/
|  |- assets/                 # README screenshot(s)
|  |- ANALYSIS-2027-01.md     # Deep audit report
|  |- THREAT_MODEL.md
|  `- ...
|- shared/
|  `- tri-color-core.js       # Single source of truth for v1/v2/file/migration
|- skills/
|  `- three-color-encryption-agent/
|- tests/
|  |- core.test.mjs
|  |- export-page.test.mjs
|  |- zip.test.mjs
|  `- cli.test.mjs
|- scripts/
|  |- serve.mjs
|  |- build-pages.mjs
|  |- validate.mjs
|  |- validate-skill.mjs
|  `- smoke-browser.mjs
|- 404.html
|- app.js
|- cli.js
|- index.html
|- package.json
|- style.css
`- ...
```

## Local Usage

This project has no runtime dependencies. Node.js 22+ is recommended; the browser smoke test requires Node 22+ and an installed Chrome/Chromium/Edge (core and CLI work on Node 20+).

```bash
npm test
npm run validate
npm run smoke:browser
npm run dev
```

Then open the local preview URL printed by the server:

```text
http://127.0.0.1:4173
```

`npm run smoke:browser` drives a real headless browser through the single, batch, decrypt, and file flows. Set `CHROME_PATH` to choose a browser; set `REQUIRE_BROWSER=1` to fail rather than skip when no browser is found.

## CLI Usage

Show CLI help:

```bash
node cli.js help
```

Encrypt one item (v2 by default):

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "hello world"
```

Batch-encrypt a file:

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./inputs/batch.txt"
```

Decrypt a packet, batch, or exported HTML page:

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/packet.json"
```

Migrate legacy v1 packet/batch/exported page to v2:

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/legacy.json" --out "./outputs/legacy.v2.json"
```

Encrypt and decrypt a binary file:

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./secret.pdf" --out "./secret.pdf.pseal"
node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

File commands accept files up to 64 MiB and encrypt file metadata inside the `.pseal` payload. All commands that write files refuse to overwrite existing outputs unless `--force` is passed. `--iterations` accepts a v2 value between `600000` and `2000000`. v1 encryption remains available only through `--format v1` for compatibility testing and prints a warning.

## Build for GitHub Pages

```bash
npm run build
```

This generates a `dist/` directory containing the deployable static site.

This release does not enable a custom GitHub Pages domain. It uses the default GitHub Pages project address shown above.

## Batch Input Format

Batch mode accepts one item per line.

- `Title | Content`
- `Title :: Content`
- `Content only`

Example:

```text
Project Token | First message
Release Note | Second message
This third item has no custom title
```

Batch input is limited to 50 items and a combined PBKDF2 work budget of 32,000,000 iterations (including the batch HMAC derivation). Each item receives its own random salt, IV, and ciphertext. Legacy v1 batches retain their own 200-item / 50,000,000-iteration compatibility limits; migrating a legacy batch over 50 items splits it into multiple v2 envelope parts (CLI file outputs use `.part-N` suffixes).

For decrypt/migrate input, bare JSON arrays are accepted only for legacy v1 packets. v2 packets must be supplied inside a signed v2 batch envelope with `batchMac`; bare v2 packet arrays are rejected to prevent MAC bypass.

## Security Model

PrismSeal is an application-layer container for theme-driven secrecy, not a replacement for audited enterprise key management or a formally audited cryptographic protocol.

Current v2 model:

- Three original colors are normalized to `#RRGGBB` and sorted into a canonical set
- The canonical set plus ternary skeleton forms the PBKDF2 password material
- PBKDF2-SHA256 (600,000 iterations by default, 32-byte random salt) derives a 256-bit AES-GCM key
- AES-GCM uses a random 12-byte IV and structured AAD binding title, timestamp, surface, packet ID, and iterations
- v2 public metadata does not contain the v1 ternary fingerprint; `mixedColor` requires the PBKDF2 output to derive
- v1 packets are decrypt-compatible but have the public-metadata weakness above; re-encrypt with v2

Practical limits:

- Three colors provide at most about 2^69.42 distinct sets; this is below 128-bit security and should be treated as a passphrase-like secret
- The tool does not protect against a compromised endpoint, malicious browser extension, keylogger, or clipboard malware
- Batch envelopes and public packet metadata (title, timestamps) remain visible; only ciphertext and secrets are protected
- `.pseal` files have a 64 MiB limit and load the file into memory
- v2 batch metadata (title, timestamp, count, ordered packet IDs, batchId) is authenticated by a color-derived HMAC; legacy v1 batch metadata remains unprotected
- There is no key rotation flow, account system, server-side policy, recovery, or escrow

For production-grade usage, add audited key management, stronger passphrases/two-factor approval, release signing, and independent security review.

## Documentation

- [Usage Guide](./docs/USAGE.md)
- [Agent Skill Guide](./docs/AGENT_SKILL.md)
- [Project Whitepaper (ZH-CN)](./PROJECT_WHITEPAPER.zh-CN.md)
- [User Manual (ZH-CN)](./USER_MANUAL.zh-CN.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Cryptography Notes](./docs/CRYPTOGRAPHY.md)
- [Threat Model](./docs/THREAT_MODEL.md)
- [Deep Audit Report (2027-01)](./docs/ANALYSIS-2027-01.md)
- [Packet & File Schema](./docs/SCHEMA.md)
- [Deployment Guide](./docs/DEPLOYMENT.md)
- [FAQ](./docs/FAQ.md)
- [Open Source Release Checklist](./docs/OPEN_SOURCE_RELEASE.md)
- [Repository Skill](./skills/three-color-encryption-agent/SKILL.md)

## Open Source Files Included

- `LICENSE`
- `CHANGELOG.md`
- `CONTRIBUTING.md`
- `CODE_OF_CONDUCT.md`
- `SECURITY.md`
- `SUPPORT.md`
- GitHub issue templates
- Pull request template
- Dependabot config for GitHub Actions
- CI workflow
- GitHub Pages workflow
- deployment, usage, architecture, cryptography, threat-model, schema, audit, and FAQ docs
- shared core module, CLI interface, and repository-distributed Agent skill
- automated tests and zero-dependency browser smoke test
- branding assets, screenshot, favicon, manifest, robots, and 404 page
- release notes config and optional custom domain template

## Roadmap

- Optional fourth secret / passphrase and Argon2id support in a future packet version
- Streaming/chunked encryption for large files
- Web UI key rotation and migration controls
- Signed release artifacts and an independent security review

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## Support

For general help, read [SUPPORT.md](./SUPPORT.md).

## Security

If you find a security issue, follow [SECURITY.md](./SECURITY.md).

## License

This project is released under the [MIT License](./LICENSE).
