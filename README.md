<p align="center">
  <img src="./assets/logo.svg" alt="PrismSeal logo" width="140">
</p>

# Three-Color-Encryption

<p align="center">
  <strong>PrismSeal</strong><br>
  A tri-color, order-free encryption workbench with an optional fourth-secret
  passphrase, Argon2id, streaming files, key rotation, and verifiable releases.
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
  <img src="https://img.shields.io/badge/npm%20deps-none-efba70.svg" alt="No npm runtime dependencies">
  <img src="https://img.shields.io/badge/cipher-v4%20Human%20Wall%20%C2%B7%20Argon2id%20%2B%20AES--GCM%20256-0b2434" alt="v4 Human Wall Cipher Suite">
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
  <img src="./docs/assets/prismseal-workbench.png" alt="PrismSeal v4 Human Wall workbench screenshot" width="100%">
</p>

## What This Project Is

PrismSeal is the branded application layer inside the `Three-Color-Encryption` repository.

It turns three original color codes into a canonical, order-independent key set, optionally combines them with a fourth-secret passphrase, and derives an encryption key with **Argon2id** (or an explicit PBKDF2-HMAC-SHA256 fallback) before protecting content with **AES-GCM-256**. The repository ships one shared cryptographic core with two application shapes:

- a human-facing browser UI published on GitHub Pages
- a machine-facing CLI and repository-distributed Agent skill

**v3 is the default packet, batch, and file format.** New ordinary encryptions default to `tri-color-cipher/v3`, `tri-color-cipher-batch/v3`, and `tri-color-file/v3`. Legacy **v1 and v2 artifacts remain decryptable** and can be upgraded with `node cli.js migrate`; existing keys can be rotated with `node cli.js rotate` and `rotate-file`.

**v4 adds the Human Wall (人类气闸), an opt-in human-gate format for the AI-agent era.** A v4 packet (`tri-color-cipher/v4`) wraps a random content key behind your three colors, optional passphrase, and an **offline Prism Card**; with quorum it splits that key into **k-of-n human shares**, each belonging to a different person with their own colors, passphrase, and Prism Card. Batch envelopes, files, and rotation remain v3 (v4 is a single-packet / quorum artifact). See [docs/HUMAN-WALL.md](./docs/HUMAN-WALL.md) for the vision, threat model, and honest limits.

## Highlights

- Order-free key logic based on three distinct color codes
- **Human Wall v4**: offline **Prism Card** (160-bit card code, printable QR card), single-card human gate, and **k-of-n human quorum** using Shamir secret sharing over GF(2^8)
- **Prism Card generator & scanner**: printable HTML card, card JSON, browser camera QR scanning via vendored jsQR (local frames only), and manual code entry fallback
- Optional **fourth-secret passphrase** (Unicode NFC-normalized, never stored in ciphertext metadata)
- **Argon2id** default KDF (19,456 KiB × 2 iterations × 1 lane) with explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations)
- AES-GCM-256 with structured, versioned AAD for packets, file-chunk records, and batch envelopes
- **v3 batch envelopes** with per-item encryption, `batchId`, color/passphrase-derived `batchMac` HMAC-SHA256, KDF-policy pinning, item and work budgets
- **v3 streaming `.pseal` containers**: chunked AES-GCM records, encrypted metadata, up to 16 GiB via `createFileEncryptor`/`createFileDecryptor`, CLI streaming, and browser `File.slice` streaming
- **Key rotation and migration**: Web UI "迁移 / 轮换" panel, `rotateCollection()`, `rotate` / `rotate-file` CLI commands, and v1/v2 → v3 `migrate`
- **Verifiable releases**: SHA-256 manifest, Ed25519 signing, offline verifier, reproducible ZIP packaging, and a release workflow
- Strict schema, KDF-cost, base64, size, ordering, and path validation; unified decryption failure messages
- Hardened export pages: validated metadata, HTML escaping, self-contained v3 runtime with inline vendored Argon2id (legacy pages keep the smaller v1/v2 runtime)
- Zero npm runtime dependencies (the Argon2id subset of `@noble/hashes@2.5.1` is vendored under MIT — see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md))
- Automated `node:test` suite, zero-dependency Chrome DevTools Protocol browser smoke test, and validation/build scripts

## Security Evolution (v1 → v2 → v3 → v4)

**v1 was weak by design.** It published `triFingerprint` (12 trits from each end of the 48-trit skeleton) and `mixedColor` (rounded RGB average). Public metadata alone reduced the effective color-key search space to **12,825** candidate triples in a reproduced sample (2,187–27,128 across tested sets) versus approximately **2^69.42** total triples. v1 is retained for decryption and migration only.

**v2** removed `triFingerprint`, derived a public surface from the PBKDF2 output plus salt/IV, introduced PBKDF2-SHA256 (600,000 default iterations), 32-byte salts, AES-GCM-256, structured AAD, per-packet IDs, and signed batch envelopes (`batchSalt`/`batchMac`).

**v3** raises the bar further:

- **Argon2id** is the default KDF (memory-hard, m=19,456 KiB, t=2, p=1, dkLen=32); PBKDF2-SHA256 remains an explicit fallback. KDF name/parameters are encoded in the packet and authenticated.
- **Optional passphrase** as a fourth secret; `hasPassphrase` is authenticated in AAD and batch MAC derivation. The passphrase is never written to public metadata.
- **Batch v3**: at most 20 items, one shared passphrase mode and KDF policy, Argon2id work budget Σ(memoryKiB × iterations) ≤ 1,000,000 KiB-iterations, PBKDF2 budget Σ iterations + 600,000 ≤ 32,000,000; `batchMac` key material includes canonical colors, skeleton, and the passphrase.
- **Streaming file v3**: header binds KDF, passphrase mode, public surface, chunk size, and packet ID; every record uses a distinct nonce and AAD binding kind, index, and `isFinal`. Truncation, reordering, duplication, trailing data, and record tampering are rejected.
- **Rotation & migration**: `rotateCollection` always decrypts with the old colors/passphrase and re-encrypts v3 with fresh randomness; already-v3 artifacts are verified and reused by `migrate` unless forced or overridden.
- **Release provenance**: `scripts/release-manifest.mjs`, `scripts/verify-release.mjs`, `scripts/package-release.mjs`, and `.github/workflows/release.yml` produce and verify signed artifacts.

**v4 (Human Wall)** adds a human-presence dimension on top of the cryptography:

- **Offline Prism Card**: a random 20-byte (160-bit) card secret printed as a `PSPC1-…` code plus QR and 12 verification swatches. It never appears in v4 packets; a remote AI agent that does not possess the physical card cannot derive the wrapping key.
- **v4 packet (`tri-color-cipher/v4`)**: random 256-bit content key (CEK) encrypts the payload with AES-GCM-256; the CEK is split with Shamir secret sharing and each share is wrapped under a per-human Argon2id/PBKDF2 key derived from that human's three colors + optional passphrase + Prism Card secret. The payload AAD binds the gate schema, threshold, total, all share descriptors (including wrapped shares), KDF parameters, passphrase modes, packet salt, IV, surface, and packet id; the ciphertext is authenticated by the AES-GCM tag.
- **k-of-n human quorum**: up to 16 shares; any k valid human shares recover the CEK; fewer than k cannot. Each human can have distinct colors, passphrase, KDF, and card. Single-card v4 is simply 1-of-1.
- **Scope**: v4 applies to single packets, quorum packets, exported HTML pages, CLI, and the web "人类气闸" panel; batch envelopes, `.pseal` files, rotate, and migrate remain v3-only and reject v4.
- **Honest boundary**: the card is a bearer possession factor (if photographed/copied it can be used), and the human gate is not a proof of biology. It raises the cost for remote autonomous agents and makes human consent explicit; it does not protect a compromised local device or a coerced human. No independent third-party audit has been performed.

See [Cryptography Notes](./docs/CRYPTOGRAPHY.md), [Threat Model](./docs/THREAT_MODEL.md), [Schema](./docs/SCHEMA.md), and [Release Verification](./release/README.md) for the full design and limitations.

## Application Shapes

### 1. Human UI

Use the browser application when a person wants to:

- enter three colors manually, preview their mixed color, optionally set a fourth-secret passphrase, and choose Argon2id or PBKDF2-SHA256
- generate/import/scan **Prism Cards** and use the **人类气闸 / Human Wall** panel for v4 single-card or k-of-n quorum encryption/decryption
- encrypt or decrypt single packets and batch envelopes
- download standalone HTML pages or ZIP bundles
- encrypt/decrypt binary files through the `.pseal` file mode (v3 streaming up to 16 GiB; legacy v2 `.pseal` up to 64 MiB)
- migrate legacy v1/v2 artifacts to v3 and rotate colors/passphrases in the "迁移 / 轮换" panel
- detect and decrypt legacy v1/v2 artifacts (the UI labels them as legacy)

Launch from GitHub Pages or locally with `npm run dev`.

### 2. Agent Interface

Use the CLI and repository skill when an AI agent or automation wants to:

- encrypt one note programmatically (with optional passphrase and KDF tuning)
- batch-encrypt a text file into a signed v3 envelope
- decrypt packets, batch envelopes, exported pages, or `.pseal` files
- migrate legacy v1/v2 packets, batches, and pages to v3
- rotate keys and passphrases for packets, batches, and files
- generate Prism Cards, encrypt/decrypt single-card v4 packets, and create/decrypt k-of-n quorum v4 packets
- stream-encrypt/decrypt large files and rotate file containers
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

1. Enter three distinct colors in the shared key sidebar; optionally add a passphrase and pick a KDF.
2. Choose single encryption, batch processing, decryption, file mode, or "迁移 / 轮换".
3. Generate a v3 JSON packet, batch envelope, standalone HTML page, ZIP package, or `.pseal` file.
4. Re-enter the original three colors (and passphrase, if set) to decrypt. Input order does not matter, but the key set must match exactly.
5. For old v1/v2 packets or exported pages, run `node cli.js migrate` to re-encrypt them as v3. To change colors or passphrase, use the rotate command or UI panel.
6. For a human-gated secret, open the "人类气闸 / Human Wall" tab: generate an offline Prism Card, import/scan it, then create a v4 single-card packet or a k-of-n quorum packet. Decryption requires the matching card code for each supplied human share.

## Project Structure

```text
.
|- .github/
|  |- ISSUE_TEMPLATE/
|  `- workflows/
|     |- ci.yml
|     |- pages.yml
|     `- release.yml          # tag-triggered signed release assets
|- assets/
|- docs/
|  |- assets/                 # README screenshot(s)
|  |- ANALYSIS-2027-01.md     # Deep audit report (v2) and v3 follow-up notes
|  |- THREAT_MODEL.md
|  `- ...
|- release/
|  |- README.md               # release provenance and verification steps
|  `- public-key.pem          # Ed25519 release signing public key
|- shared/
|  |- tri-color-core.js       # Single source of truth for v1–v4 packets, batches, files, migration, rotation
|  |- argon2-runtime.js       # Generated inline Argon2id runtime for v3/v4 export pages
|  `- prism-card.js           # Prism Card generation/parsing and printable QR card page
|- vendor/
|  |- noble-hashes/           # Minimal MIT-licensed @noble/hashes 2.5.1 subset (+ LICENSE)
|  |- qrcode-generator/       # MIT QR generator for printable Prism Cards
|  `- jsqr/                   # Apache-2.0 local QR scanner for camera card import
|- skills/
|  `- three-color-encryption-agent/
|- tests/
|  |- core.test.mjs
|  |- export-page.test.mjs
|  |- zip.test.mjs
|  |- cli.test.mjs
|  |- v3.test.mjs
|  |- v4.test.mjs
|  `- release.test.mjs
|- scripts/
|  |- serve.mjs
|  |- build-pages.mjs
|  |- validate.mjs
|  |- validate-skill.mjs
|  |- smoke-browser.mjs
|  |- vendor-argon2.mjs
|  |- release-manifest.mjs
|  |- verify-release.mjs
|  `- package-release.mjs
|- 404.html
|- app.js
|- cli.js
|- index.html
|- package.json
|- style.css
`- ...
```

## Local Usage

The project has **no npm runtime dependencies**. Node.js 22+ is recommended; the browser smoke test requires Node 22+ and an installed Chrome/Chromium/Edge (core and CLI work on Node 20+; the release workflow uses Node 24).

```bash
npm test
npm run validate
npm run build
npm run smoke:browser
npm run dev
```

Then open the local preview URL printed by the server:

```text
http://127.0.0.1:4173
```

`npm run smoke:browser` drives a real headless browser through the single, batch, decrypt, file, rotate/migrate, Prism Card, v4 single-card, and k-of-n quorum flows. Set `CHROME_PATH` to choose a browser; set `REQUIRE_BROWSER=1` to fail rather than skip when no browser is found.

Regenerate the inline Argon2id runtime after updating the vendored noble-hashes files:

```bash
npm run vendor:argon2
```

## CLI Usage

Show CLI help:

```bash
node cli.js help
```

Encrypt one item (v3 + Argon2id by default):

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "hello world"
```

Encrypt with an optional fourth-secret passphrase and PBKDF2-SHA256 fallback:

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --text "hello world" --passphrase "fourth secret" \
  --kdf pbkdf2 --iterations 600000
```

Passphrases can be supplied with `--passphrase <text>`, `--passphrase-file <path>` (a single trailing newline is stripped), or `PRISMSEAL_PASSPHRASE`. For rotation use `--old-passphrase` / `--passphrase` for the source and `--new-passphrase` for the output (omitting `--new-passphrase` keeps the old passphrase).

Batch-encrypt a file:

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./inputs/batch.txt" --passphrase "fourth secret"
```

Decrypt a packet, batch, or exported HTML page:

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/packet.json" --passphrase "fourth secret"
```

Migrate legacy v1/v2 packet/batch/exported page to v3:

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/legacy.json" --out "./outputs/legacy.v3.json"
```

Rotate colors/passphrase for packets, batches, and exported pages:

```bash
node cli.js rotate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" \
  --passphrase "old secret" --new-passphrase "new secret" \
  --input-file "./outputs/packet.json" --out "./outputs/packet.rotated.json"
```

Encrypt, decrypt, and rotate binary files (v3 streaming):

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" --passphrase "fourth secret"
node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf" --passphrase "fourth secret"
node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" --old-passphrase "fourth secret" --new-passphrase "new secret" \
  --input-file "./secret.pdf.pseal" --out "./secret.pdf.rotated.pseal"
```

Generate an offline Prism Card and create/decrypt a single-card v4 Human Wall packet:

```bash
node cli.js card generate --out "./alice-card.html" --json-out "./alice-card.json" --label "Alice"
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --format v4 --card-file "./alice-card.json" --passphrase "fourth secret" \
  --title "Human-only note" --text "only the card holder can open this" \
  --out "./note.v4.json" --html-out "./note.v4.html"
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passphrase "fourth secret" \
  --input-file "./note.v4.json"
```

Create and decrypt a **k-of-n human quorum** packet (participants JSON: `{label, colors:[3], passphrase, cardFile|cardCode}`; credential JSON for decrypt: `{colors, passphrase, shareIndex, cardFile|cardCode}`):

```bash
node cli.js quorum-encrypt --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --title "Board-only memo" --text "requires two humans" --out "./memo.v4.json"
node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v4.json"
```

CLI notes:

- v3 encryption is default. `--format v1` / `--format v2` exist for deliberate compatibility testing only; v1 prints a warning.
- v3 KDF flags: `--kdf argon2id|pbkdf2`; for Argon2id `--iterations` is `t` (2–10), `--memory-kib` is `m` (19,456–262,144 KiB), `--parallelism` is `p` (1–4); for PBKDF2 `--iterations` is 600,000–2,000,000.
- `encrypt-file` streams v3 files up to 16 GiB in 1 MiB chunks (`--chunk-size` 65,536–4,194,304; at most 16,384 chunks). `--format v2` writes the legacy in-memory container (64 MiB limit).
- All commands that write files refuse to overwrite existing outputs unless `--force` is passed. Streaming file outputs are written to a temporary path and renamed on success; failed decryptions leave no partial output.
- Batch v3: at most 20 items and a KDF work budget (Argon2id: Σ memoryKiB × iterations ≤ 1,000,000; PBKDF2: Σ iterations + 600,000 MAC ≤ 32,000,000). Legacy v2: 50 items / 32,000,000 PBKDF2 iterations; legacy v1: 200 items / 50,000,000 iterations.
- Oversized/legacy batches are split into multiple v3 envelopes with `Part N` titles; CLI file outputs use `.part-N` suffixes and stdout becomes a JSON array of envelopes.
- Arrays of signed batch envelopes (such as multi-part JSON output) are accepted by `decrypt`, `migrate`, and `rotate` and by the web UI import flow; each envelope is validated and MAC-verified independently. Bare v2/v3 packet arrays remain rejected.
- v4 Human Wall: `--format v4` requires `--card-code`/`--card-file` and is single-packet only; `quorum-encrypt` builds k-of-n packets (2–16 participants). `decrypt` accepts v4 single packets with `--card-code`/`--card-file`, or quorum packets with repeated `--credential-file` (top-level colors may be omitted for quorum). Batch, file, migrate, and rotate commands reject v4. Card HTML/JSON contain the secret card code; keep them offline, and prefer files/environment variables over shell history for secrets.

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

Each item receives its own random salt, IV, and ciphertext. v3 uses per-item Argon2id derivations (or PBKDF2 fallback) and one batch MAC. Legacy v1 packet arrays remain accepted; bare v2 and v3 packet arrays are rejected to prevent batch-MAC bypass. Arrays of signed batch envelopes are accepted (≤200 packets, duplicate packets rejected, aggregate work budgets enforced) so multi-part outputs can be re-imported. v4 human-gate packets are single artifacts and cannot be placed in batch envelopes.

## Release Provenance

Releases are built from version tags by `.github/workflows/release.yml` and ship:

- `prismseal-v<version>.zip` (all `dist/` files including release metadata) + `.sha256` sidecar
- `release-manifest.json` with sizes and SHA-256 hashes of every release file
- `release-manifest.sig` — detached Ed25519 signature over the exact manifest bytes
- `SHA256SUMS.txt` and `release/public-key.pem`

Verify a download from a checkout of the matching tag:

```bash
node scripts/verify-release.mjs --dir dist --public-key release/public-key.pem --require-signature
```

The current release signing public key fingerprint (SHA-256 of SPKI DER) is published in [release/README.md](./release/README.md). The signature proves artifact integrity and key possession, not the absence of bugs, and is self-attestation by this project.

## Security Model

PrismSeal is an application-layer container for theme-driven secrecy, not a replacement for audited enterprise key management or a formally audited cryptographic protocol.

Current models:

- Three original colors are normalized to `#RRGGBB` and sorted into a canonical set.
- An optional passphrase (NFC-normalized; empty means "no passphrase") is combined with the canonical colors and ternary skeleton in a structured key-material string.
- Argon2id (default) or PBKDF2-SHA256 derives a 256-bit key using a per-artifact random 32-byte salt.
- AES-GCM-256 uses a fresh 12-byte IV and structured AAD binding version, KDF parameters, passphrase mode, title/timestamp, surface, packet ID, and IV.
- v3 batch envelopes authenticate title, timestamp, count, batch ID, ordered packet IDs, passphrase mode, and KDF policy with a color+passphrase-derived HMAC-SHA256.
- v3 files encrypt metadata and chunks as separate authenticated records with per-record nonces; every record binds kind, index, and final flag.
- v2/v1 artifacts remain decrypt-compatible; v1 has the public-metadata weakness above and must be migrated.
- **v4 Human Wall**: each v4 packet uses a random 256-bit content key (CEK); the payload is AES-GCM-256 encrypted under CEK, and CEK is Shamir-split (GF(2^8)) into k-of-n shares, each wrapped under a per-human Argon2id/PBKDF2 key derived from that human's three colors, optional passphrase, and offline Prism Card secret (160-bit card code). The payload AAD binds the entire gate (threshold, total, all share descriptors including wrapped shares, KDF parameters, passphrase modes), packet salt, IV, surface, and packet ID; the ciphertext is authenticated by the AES-GCM tag. The card secret is never stored in the packet; exported v4 pages process shares and cards locally and embed the Argon2id runtime.

Practical limits:

- Three colors provide at most about 2^69.42 distinct sets; the optional passphrase adds entropy, but the tool is still a passphrase-like secret and should be combined with strong operational hygiene.
- Argon2id here is a vendored pure-JavaScript implementation (MIT, `@noble/hashes`); it is cross-checked against an independent implementation, but it is slower than native code and does not claim constant-time side-channel resistance against a hostile local co-resident attacker.
- No independent third-party security audit has been performed. Internal reviews and tests are not a substitute for one.
- The tool does not protect against a compromised endpoint, malicious browser extension, keylogger, or clipboard malware; nor does it wipe secrets from memory.
- Batch envelopes and packet metadata (title, timestamps, public IDs, public surface) remain visible; only ciphertext and secrets are protected.
- Browser file streaming uses `File.slice` and collects output `Blob` parts; very large files are bounded by browser memory even though the format supports up to 16 GiB with 1 MiB chunks (and at most 16,384 chunks).
- There is no account system, server-side policy, recovery, or escrow. Release signing is self-attestation, not external certification.
- The Prism Card is a **bearer possession factor**: anyone who photographs/copies the card code (and knows the colors/passphrase) can satisfy that human share. A single human who holds k cards can satisfy k-of-n; quorum assumes cards are distributed one per human. The human gate is not proof of biology, not liveness detection, and not protection against a compromised local device, malicious extension, virtual camera, or coerced human. There is no hardware-bound/WebAuthn presence factor yet; that and v4 streaming/batch gates remain roadmap work.

For production-grade usage, add audited key management, strong passphrase/organizational controls, and independent security review.

## Documentation

- [Usage Guide](./docs/USAGE.md)
- [Human Wall Design & Threat Model](./docs/HUMAN-WALL.md)
- [Agent Skill Guide](./docs/AGENT_SKILL.md)
- [Project Whitepaper (ZH-CN)](./PROJECT_WHITEPAPER.zh-CN.md)
- [User Manual (ZH-CN)](./USER_MANUAL.zh-CN.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Cryptography Notes](./docs/CRYPTOGRAPHY.md)
- [Threat Model](./docs/THREAT_MODEL.md)
- [Deep Audit Report (2027-01)](./docs/ANALYSIS-2027-01.md)
- [Packet & File Schema](./docs/SCHEMA.md)
- [Release Provenance & Verification](./release/README.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)
- [Deployment Guide](./docs/DEPLOYMENT.md)
- [FAQ](./docs/FAQ.md)
- [Open Source Release Checklist](./docs/OPEN_SOURCE_RELEASE.md)
- [Repository Skill](./skills/three-color-encryption-agent/SKILL.md)

## Open Source Files Included

- `LICENSE`, `THIRD_PARTY_NOTICES.md`
- `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`
- GitHub issue templates, pull request template, Dependabot config
- CI, GitHub Pages, and release workflows
- deployment, usage, architecture, cryptography, threat-model, schema, audit, FAQ, and release-verification docs
- shared core module, Prism Card module, vendored Argon2id/qrcode-generator/jsQR subsets + generated inline runtime, CLI interface, and repository-distributed Agent skill
- automated tests (`core`, `export-page`, `zip`, `cli`, `v3`, `v4`, `release`) and zero-dependency browser smoke test
- branding assets, screenshot, favicon, manifest, robots, and 404 page
- release notes config and optional custom domain template

## Roadmap

- Independent third-party security audit and publication of its findings
- Hardware-bound human presence: WebAuthn/passkey PRF user verification and secure-element card custody
- v4 Human Wall for streaming `.pseal` files and batch envelopes (currently single/quorum packets only)
- On-device liveness/gesture ceremony and multi-party approval UX (currently offline card possession + k-of-n shares)
- Native/WebAssembly Argon2id acceleration and benchmarking guidance for high-cost parameters
- Additional authenticated streaming sinks (resumable/seekable random-access containers)

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## Support

For general help, read [SUPPORT.md](./SUPPORT.md).

## Security

If you find a security issue, follow [SECURITY.md](./SECURITY.md).

## License

This project is released under the [MIT License](./LICENSE). Vendored `@noble/hashes` files remain under their MIT license (see `vendor/noble-hashes/LICENSE`).
