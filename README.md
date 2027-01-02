<p align="center">
  <img src="./assets/logo.svg" alt="PrismSeal logo" width="140">
</p>

# Three-Color-Encryption

<p align="center">
  <strong>PrismSeal</strong><br>
  A tri-color, order-free encryption workbench with a minimal editorial UI, an optional
  fourth-secret passphrase, Argon2id, streaming files, a Prism Card Human Wall (optional passkey PRF),
  k-of-n quorum streaming files, **Prism Policy** OR-of-threshold-clause packets and streaming files,
  key rotation, and verifiable releases.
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
  <img src="https://img.shields.io/badge/cipher-v9.1%20Atelier%20%C2%B7%20Argon2id%20%2B%20AES--GCM%20256-0b2434" alt="v9.1 Atelier Cipher Suite">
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
  <img src="./docs/assets/prismseal-workbench.png" alt="PrismSeal Atelier workbench screenshot" width="100%">
</p>

## What This Project Is

PrismSeal is the branded application layer inside the `Three-Color-Encryption` repository.

It turns three original color codes into a canonical, order-independent key set, optionally combines them with a fourth-secret passphrase, and derives an encryption key with **Argon2id** (or an explicit PBKDF2-HMAC-SHA256 fallback) before protecting content with **AES-GCM-256**. The repository ships one shared cryptographic core with two application shapes:

- a human-facing browser UI published on GitHub Pages
- a machine-facing CLI and repository-distributed Agent skill

**v3 is the default packet, batch, and file format.** New ordinary encryptions default to `tri-color-cipher/v3`, `tri-color-cipher-batch/v3`, and `tri-color-file/v3`. Legacy **v1 and v2 artifacts remain decryptable** and can be upgraded with `node cli.js migrate`; existing keys can be rotated with `node cli.js rotate` and `rotate-file`.

**v9.1.0 "Prism Atelier / 极简工坊" is the current release (latest stable baseline: v9.0.0 "Quorum Gate / 阈值工作台") and is a UI/UX redesign only — no format, crypto, AAD, key-material, CLI, core API, invariant-harness, or test-behavior changes.** The live site now uses the Obsidian Prism / Atelier design: a near-black obsidian background (#05060a), warm ivory text, rose/mint/azure/champagne prism accents, subtle auroras and fine grain, system-only serif display + refined sans UI + mono data wells, no external fonts/CDNs/assets, an inline SVG hero prism with three converging beams and a spectral exit fan respecting `prefers-reduced-motion`, glass panels, hairlines, and generous whitespace. A slim topbar carries the prism mark + `PRISMSEAL` + `v9.1.0` chip + `使用方法` / `工作台` / `安全边界` anchor navigation + GitHub; the hero (`#top`) headline is **“三色为钥。/ 人为闸。/ 光为证。”** with **“开始使用 →”** (`#workbench`) and **“了解使用方法”** (`#how-to`) CTAs, 3 trust chips (`本地计算` / `零上传` / `零账户`), and the live **LIVE PREVIEW** glass card (`#previewPanel` with all required IDs); `#how-to` is **“三步，封存你的秘密。”** (`01 设钥` / `02 加封` / `03 共享`); `#workbench` has a minimal header + compact key dock and console; the footer (`#boundary`) has minimal brand/links plus a collapsed **“安全边界与版本”**. All human-card controls and IDs remain; technical prose is moved into **10 collapsed `<details class="spec-details">` blocks** (not deleted; these docs retain the full details). All **147 existing IDs** (0 missing), 6 tab order, smoke contracts, v3–v8 functionality, and WebAuthn flows are preserved. Measured at initial load (default single tab, all details closed, 1320/1440 viewport): `document.body.innerText` **5,895 → 1,023** chars (−82.6%), visible CJK **2,238 → 348** (−84.4%), full DOM `textContent` **35,439 → 22,874** (−35.5%; technical prose preserved in collapsed details), initial page height **5,189 → 2,630 px** (−49.3%); visible copy on the human tab is ~**2,247 chars** (was ~19,516). Browser smoke adds the v9.1 design contract (hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 how-to steps `01/02/03`, 3 topbar anchors + GitHub, `svg.prism-art`, hero preview, 10 collapsed `details.spec-details` initially closed, 4 footer links, visible-copy budget ≤1,100 chars / ≤380 CJK) and retains all v3–v8/real-WebAuthn flows with no page errors. The screenshot is now **1440 × 2390 px** (1,492,414 bytes); `assets/social-preview.svg` was updated. `npm test` remains **91 tests** and `npm run verify:invariants` is unchanged.

**Previous stable baseline — v9.0.0 "Quorum Gate / 阈值工作台"** completed the v6 Quorum Stream workbench and added a repeatable core invariant verification harness. v6 quorum streaming files (`tri-color-file/v6`, magic `PRISMSEALFILEv6`, 1–16 shares, threshold 1..total, optional per-share passkey, header JSON ≤64 KiB, encrypted metadata ≤16 KiB, up to 16 GiB / 16,384 chunks) are no longer CLI/core-only: the Human Wall k-of-n card adds `#quorumFileInput` / `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”) / `#quorumFileStatus` (at least 2 complete participants, threshold 1..count, fixed 1 MiB chunks via `File.slice` (the workbench UI fixes 1 MiB; CLI/core and the core API support 64 KiB–4 MiB, default 1 MiB), `<original>.pseal` download, metadata title = selected filename, no active Prism Card, sequential WebAuthn passkeys only for checked rows, `validateQuorumFileSetup` validation before any WebAuthn, no v6 JSON/HTML export), and the Human Wall decrypt card's `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”) imports **both** v6 quorum files and v8 policy files by magic (≤65,556-byte header prefix) and streams decryption to a restored-file download (any k valid shares unlock; PRFs only for filled passkey rows; k card-only rows decrypt with 0 PRFs; exact core errors; `#quorumDecryptOutput` stays empty). The File panel still handles v3/v5/v2 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section. The new core export `validateQuorumFileSetup(participants, options)` validates the v6 quorum-file setup synchronously (participants, threshold, KDF budget, duplicate-factor guard, chunk size) without deriving keys; `createFileEncryptorV6` shares the same internal setup helper and CLI behavior is unchanged. `npm run verify:invariants` (`scripts/verify-invariants.mjs`) adds a repeatable public-API property harness (v7/v8 policy truth table 16/16 subsets, v6 2-of-3 matrix 8/8 subsets, policy structure guards + v6 setup duplicate-factor/threshold-out-of-range/KDF-budget guards (all negative assertions check specific error messages and reject TypeError/RangeError), magic separation, v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes (header JSON, metadata record, non-final data, final data, truncation, trailing-byte append)) to CI, Deploy Pages, and Release; it supplements the 91 tests and is **not** an independent audit or formal proof. v8 Prism Policy Stream files (`tri-color-file/v8`, policy schema `prism-policy/v1`, OR of 1–8 threshold clauses over 1–16 human shares) remain supported and unchanged, as do v7 Prism Policy packets (`tri-color-cipher/v7`), v6/v5 files and packets, v4 packets, and the v3 default. The browser workbench handles **v4/v5 quorum packets, v6 quorum streaming files, v7 Prism Policy packets, and v8 Prism Policy Stream files**. v4/v5/v7 packets are rejected by batch/migrate/rotate; `rotate-file` rejects v5/v6/v8 and accepts v2/v3 only; v6/v8 files stay single containers (no export page/batch/migrate/rotate/rotation/re-wrap/resumable path). See [docs/HUMAN-WALL.md](./docs/HUMAN-WALL.md) for the vision, threat model, and honest limits.

## Highlights

- **Prism Atelier / 极简工坊 UI redesign (v9.1.0, current release)**: usage-first minimal editorial page — slim topbar, three-step guide, compact key dock/console, live preview card, inline SVG prism hero, no external fonts/CDNs/assets, and technical prose preserved in collapsed `details.spec-details` blocks; **147 existing IDs**, 6 tab order, v3–v8 controls/WebAuthn flows, 91 tests, and the invariant harness are unchanged. Initial-load visible copy drops from 5,895 to 1,023 chars (−82.6%) and visible CJK from 2,238 to 348 (−84.4%); screenshot 1440 × 2390 px (1,492,414 bytes).
- Order-free key logic based on three distinct color codes
- **Human Wall 2.0 (v5)**: offline **Prism Card** (160-bit card code, printable QR card), optional per-share **WebAuthn Passkey PRF** user verification (32-byte PRF, descriptor `{credentialId, salt, rpId}` stored, PRF never stored; origin/RP ID bound in the browser), single-card human gate, and **k-of-n human quorum** using Shamir secret sharing over GF(2^8). v5 quorum works in the core/CLI/export pages and in the browser workbench (v4 + v5 quorum packets; per-participant passkey option); v4 Human Wall packets remain decryptable
- **Prism Policy Stream (v8, new in 8.0.0)**: opt-in `tri-color-file/v8` streaming `.pseal` files (`PRISMSEALFILEv8\n`) with **1–8 OR threshold clauses** over **1–16 human shares** (≤64 clause-member slots, every human referenced at least once) and the `prism-policy/v1` schema. Each human's v8 KEK (three colors + optional passphrase + Prism Card + optional passkey PRF) is derived once; each clause independently Shamir-splits the same random 32-byte CEK over GF(2^8) into threshold-of-members 32-byte sub-shares, wrapped AES-GCM-256 with fresh `wrapIv` and v8 clause AAD; metadata/data records are AES-GCM-256 encrypted once under the CEK with v8 chunk AAD binding the full header, policy, wrapped shares, human descriptors, and record position/final flag. Any one satisfied clause unlocks. Public header ≤64 KiB, encrypted metadata ≤16 KiB, up to 16 GiB / 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB). Core APIs `parseFileHeaderV8`, `createFileEncryptorV8`, `createFileDecryptorV8`, `encryptPolicyFileBytes`, v8-aware `encryptFileBytes`/`decryptFileBytes`; CLI `encrypt-file --format v8` / `decrypt-file --credential-file`; browser Prism Policy file encrypt controls and Human Wall policy-file decrypt (`#policyFileInput`, `#policyFileRunBtn`, `#policyFileStatus`, `#quorumPolicyFileInput`); tests `tests/v8.test.mjs` + v8 CLI test; v8 is file-only (no packet/export page/batch/migrate/rotate)
- **Prism Policy (v7, 7.0.0 baseline)**: opt-in `tri-color-cipher/v7` packets with **1–8 OR threshold clauses** over **1–16 human shares** (≤64 clause-member slots). Each clause is an independent Shamir GF(2^8) split of the same random CEK with per-human AES-GCM-256 wrapping (three colors + optional passphrase + Prism Card + optional passkey PRF, KEK derived once per supplied human); payload encrypted once; any one satisfied clause unlocks. Policy definition JSON (`prism-policy/v1`) validated by `validatePrismPolicy`; duplicate-factor guard applied per clause with threshold > 1; `policyId` public identifier bound in AAD; self-contained v7 export pages; CLI `encrypt --format v7` / `decrypt --credential-file`; Web UI Prism Policy packet composer and v4/v5/v7 quorum/policy decrypt; `policyId` is not a signature or key verifier; no NOT/veto/time/ordered/weighted policy; packet-only
- **Prism Card generator & scanner**: printable HTML card, card JSON, browser camera QR scanning via vendored jsQR (local frames only), and manual code entry fallback
- Optional **fourth-secret passphrase** (Unicode NFC-normalized, never stored in ciphertext metadata)
- **Argon2id** default KDF (19,456 KiB × 2 iterations × 1 lane) with explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations)
- AES-GCM-256 with structured, versioned AAD for packets, file-chunk records, and batch envelopes
- **v3 batch envelopes** with per-item encryption, `batchId`, color/passphrase-derived `batchMac` HMAC-SHA256, KDF-policy pinning, item and work budgets
- **v3 streaming `.pseal` containers**: chunked AES-GCM records, encrypted metadata, up to 16 GiB via `createFileEncryptor`/`createFileDecryptor`, CLI streaming, and browser `File.slice` streaming
- **v5 single-share human-gate files**: opt-in `tri-color-file/v5` (`PRISMSEALFILEv5\n`) with Prism Card, optional passphrase and optional passkey; chunked up to 16 GiB / 16,384 chunks, per-record AAD binding the gate; `rotate-file` rejects v5; no quorum/resumable v5 files
- **v6 quorum streaming files ("Quorum Stream")**: opt-in `tri-color-file/v6` (`PRISMSEALFILEv6\n`) with 1–16 human shares in one container, threshold 1..total, per-share colors/passphrase/Prism Card/optional passkey, random 32-byte CEK split with Shamir over GF(2^8), v6 key-material/AAD/surface/`fileId` domains, encrypted metadata, per-record v6 chunk AAD binding the full gate and passkey descriptors; chunked up to 16 GiB / 16,384 chunks; max header JSON 64 KiB; any k valid shares decrypt. Full browser workbench UI: encrypt with `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` in the k-of-n card (≥2 complete participants, threshold 1..count, fixed 1 MiB chunks, `<original>.pseal` download, metadata title = selected filename, no active Prism Card, `validateQuorumFileSetup` validation before WebAuthn, sequential passkeys only for checked rows, no JSON/HTML export) and decrypt via the generalized `#quorumPolicyFileInput` (v6+v8 `.pseal` import; PRFs only for filled passkey rows; k card-only rows decrypt with 0 PRFs; restored file downloads with the textarea empty). `validateQuorumFileSetup(participants, options)` is exported from the core (synchronous setup validation returning `{threshold, total, chunkSize}` without key derivation); CLI commands are unchanged; v6 still has no export page, batch, migrate/rotate, rotation/re-wrap, resumable/seekable path, or `rotate-file`
- **Key rotation and migration**: Web UI rotation tab (轮换), `rotateCollection()`, `rotate` / `rotate-file` CLI commands, and v1/v2 → v3 `migrate`
- **Verifiable releases**: SHA-256 manifest, Ed25519 signing, offline verifier, reproducible ZIP packaging, and a release workflow
- Strict schema, KDF-cost, base64, size, ordering, and path validation; unified decryption failure messages; streaming encryptors reject re-encrypting the same `(kind, index)` on one instance (nonce-reuse guard: `File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.`); CLI strict JSON rejects unknown fields, non-string colors/base64 fields, and conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`)
- Hardened export pages: validated metadata, HTML escaping, self-contained v3 runtime with inline vendored Argon2id (legacy pages keep the smaller v1/v2 runtime)
- Zero npm runtime dependencies (the Argon2id subset of `@noble/hashes@2.5.1` is vendored under MIT — see [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md))
- Automated `node:test` suite (**91 tests**), a repeatable core invariant harness (`npm run verify:invariants`, also run in CI/Pages/Release; not part of the 91 count and not an independent audit or formal proof), zero-dependency Chrome DevTools Protocol browser smoke test, and validation/build scripts

## Security Evolution (v1 → v2 → v3 → v4 → v5 → v6 → v7 → v8 → v9 → v9.1)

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

**v5 (Human Wall 2.0)** strengthens the presence layer and extends the gate to single-share files:

- **Optional per-share Passkey PRF**: a v5 share may carry a passkey descriptor `{credentialId, salt, rpId}`; the share's key material includes the 32-byte WebAuthn PRF output (`prf.eval.first` with the 32-byte salt) or JSON `null`. The PRF output is never stored in the packet, file, or export page. Browser flows use `navigator.credentials.create`/`get` with the PRF extension, a user gesture, `userVerification: "required"`, and RP ID/origin binding (`rpId === location.hostname`; `127.0.0.1` fails WebAuthn RP ID validation — use `localhost` or HTTPS). The CLI accepts a precomputed `passkey.json` (`{credentialId, salt, rpId, prf}`) for automation.
- **v5 packets (`tri-color-cipher/v5`, gate `prism-seal-human-gate/v2`)**: v4's CEK/Shamir/AES-GCM construction with v5 key material and AAD binding every share's passkey descriptor (or `null`) alongside KDF, passphrase mode, wrap material, and wrapped share. Single and quorum packets; passkey optional per share and mixable in a quorum; any k valid shares decrypt (a passkey share is only needed if it is among the k used).
- **v5 streaming files (`tri-color-file/v5`)**: a single human share only (threshold=1, total=1), three colors + Prism Card + optional passphrase + optional passkey, up to 16 GiB / 16,384 chunks; public header has the gate and fileId but no filename; metadata encrypted; each record authenticated with v5 chunk AAD.
- **Export pages**: v5 pages inline the Argon2id and v5 decrypt runtimes and show a `.share-prf` base64 input for passkey-required shares (exported pages cannot call WebAuthn; the user pastes a PRF obtained on the matching origin or via CLI). Card codes, passphrases, plaintext, and PRF outputs are not embedded.
- **Scope**: batch envelopes, `migrate`, and `rotate` reject v4/v5 packets; `rotate-file` rejects v5, v6, and v8 (v2/v3 only); v4 packets remain fully decryptable. v3 remains the default for ordinary content.
- **Honest boundary**: a synced passkey may replicate across devices; a compromised authenticator/OS/browser/extension, a local agent triggering WebAuthn with user approval, a leaked PRF, a photographed card, coercion, or a human sharing factors can break the gate. WebAuthn user verification is authenticator-local, provides no liveness, and v5 has no attestation verification or authenticator trust policy. There is no independent third-party audit.

**v6 (Quorum Stream, 6.0.0)** extends the human gate from single-share files to k-of-n quorum streaming files while leaving the packet formats and ordinary defaults unchanged:

- **v6 quorum streaming files (`tri-color-file/v6`, magic `PRISMSEALFILEv6\n`)**: a single `.pseal` container holds 1–16 human shares and gate schema `prism-seal-human-gate/v2`; `threshold` is 1..total. Each share has its own colors, optional passphrase, a required Prism Card, and an optional passkey descriptor `{credentialId, salt, rpId}` with a 32-byte PRF. A random 32-byte CEK encrypts the file and is Shamir-split over GF(2^8) into `total` 32-byte shares; each share is wrapped with AES-GCM-256 under a v6-derived per-human KEK (Argon2id/PBKDF2 per share, same KDF bounds and aggregate gate budgets as v5).
- **v6 domain separation**: key material is `JSON.stringify(["PrismSeal:key-material","v6",...canonicalColors,triSkeleton,normalizedPassphrase,cardSecretBase64,prfBase64OrNull])`; AAD uses `["PrismSealAAD","v6",context,...fields]`; the public surface uses `PrismSeal:v6:surface|`; `fileId` is the first 16 hex characters of `SHA-256("PrismSeal:v6:file-id|" + base64(packetSalt) + "|" + base64(iv))`.
- **Header and records**: public header `{version, gate:{schema,threshold,total,shares}, packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}` (JSON ≤ 64 KiB, so up to 16 large passkey descriptors fit); filename/title/MIME/timestamp stay in the encrypted metadata record (≤ 16 KiB plaintext). Record framing and nonces match v3/v5; record 0 is metadata, records 1..N are data chunks, and the v6 chunk AAD binds the header, full gate (including every wrapped share and passkey descriptor), kind, index, and `isFinal`. Limits: up to 16 GiB, 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB); an empty file has one empty final data chunk.
- **Decryption**: any k valid unwrapped shares recover the CEK; the decryptor takes the first k valid shares by index and reconstructs the CEK with Lagrange interpolation over GF(2^8). Missing card/passphrase/passkey and credentialId mismatch are explicit (single vs multi-share wording); wrong factors or tamper give generic `File decryption failed...`; too few valid shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`
- **Scope and compatibility**: v5 packets (`tri-color-cipher/v5`) and v5 single-share files (`tri-color-file/v5`) are unchanged and decryptable; v3 remains the default for ordinary packets, batches, files, migration, and rotation; v4 packets remain decryptable. v4/v5/v7 packets are rejected by batch/migrate/rotate; `rotate-file` rejects v5, v6, and v8. v6 quorum files have full workbench support since 9.0.0 (k-of-n v6 file encrypt controls + generalized .pseal import/decrypt); the browser workbench handles v4/v5 quorum packets, v6 quorum streaming files, v7 Prism Policy packets, and v8 Prism Policy Stream files.
- **Duplicate-factor guard**: v4/v5/v6 quorum creation rejects reusing the same Prism Card secret or identical human factor material across two shares when `threshold > 1`, preventing a repeated participant file/card from silently collapsing a 2-of-2 gate into one person's factors. Threshold-1 quorums and distinct cards with shared colors/passphrase remain allowed.
- **Honest boundary**: v6 inherits every Human Wall 2.0 limit (bearer Prism Cards, optional synced/compromised PRF, no liveness/attestation/trust policy, no independent audit) and adds the usual quorum caveat: k-of-n is a threshold of shares, not proof of k distinct people. v6 quorum files are a single container (not resumable, no rotation/migration), have no batch/migrate/rotate path, and have no audit.

**v7 (Prism Policy / 棱镜条款, 7.0.0)** generalizes the human gate from one threshold to a disjunction of threshold clauses, while leaving v3–v6 artifacts and their defaults intact:

- **Monotone access structure as threshold clauses**: a policy is `{schema:"prism-policy/v1", clauses:[{id, label?, threshold, members:[...]}]}` with 1–8 clauses over 1–16 human shares. Clause ids are 1–32 chars (`[A-Za-z0-9][A-Za-z0-9_-]*`) and unique; labels default to the id and are ≤64 chars without control characters; `members` are distinct human indices in 1..total (array order defines Shamir positions 1..m); `threshold` is 1..members.length; total clause-member slots ≤64; every human 1..N must be referenced at least once. Clauses may share humans. A single clause is classic quorum; e.g. `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`; `Alice AND (Bob OR Carol)` is expressed as two clauses `[Alice,Bob]` and `[Alice,Carol]` (not one clause); a threshold-1 clause is allowed.
- **What is encrypted**: for each clause, the same random 32-byte CEK is independently Shamir-split over GF(2^8) (AES polynomial `0x11b`) into `m` 32-byte shares with threshold `t`, evaluated at x=1..m in `members` order. Each clause-member share is wrapped with AES-GCM-256 under that human's v7 KEK (three colors + optional passphrase + 160-bit Prism Card secret + optional 32-byte PRF; Argon2id/PBKDF2 with per-human KDF bounds and aggregate budgets Argon2id `Σ(m×t) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σiterations ≤ 64,000,000`). The KEK is derived once per supplied human and reused for every clause that human belongs to. The payload is encrypted **once** under the CEK — clauses wrap only CEK sub-shares, not ciphertext copies (unlike "multi-encrypt the payload per branch"). Any threshold of a clause's member shares reconstructs the CEK via Lagrange; combining shares from different clauses does not reconstruct it (independent random polynomials; clause/member positions are bound in AAD).
- **Packet format (`tri-color-cipher/v7`)**: `{version, title, createdAt, humans:[{index,label,kdf,hasPassphrase,passkey:{credentialId,salt,rpId}|null}], policyId, policy:{schema:"prism-policy/v1", clauses:[{id,label,threshold,members:[{index,wrapIv,wrappedShare}]}]}, packetSalt, iv, mixedColor, lightTone, darkTone, packetId, cipherText}`. No `.gate` field and no top-level `kdf`/`passphrase`/`passkey`. Domains: key material `["PrismSeal:key-material","v7",...canonicalColors,triSkeleton,normalizedPassphrase,cardSecretBase64,prfBase64OrNull]`; AAD `["PrismSealAAD","v7",context,...fields]`; surface `PrismSeal:v7:surface|`; `packetId` = first 16 hex of `SHA-256("PrismSeal:v7:packet-id|" + b64(packetSalt) + "|" + b64(iv))`; `policyId` = first 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify([schema, clauses.map([id,label,threshold,memberIndices])]))`, validated as 16 hex and bound in AAD (not recomputed synchronously at decryption; tampering breaks AAD). Clause-member wrap AAD (`context "clause"`): `[packetId, policyId, policy.schema, clause.id, clause.label, clause.threshold, clause.members.map(m=>m.index), position, ...humanDescriptorFields, wrapIv]` (wrappedShare omitted from its own wrap AAD); payload AAD (`context "packet"`): `[version, title, createdAt, packetId, policyId, policy.schema, clauses.map(c=>[c.id,c.label,c.threshold,c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]), humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone]` with `humanDescriptorFields = [index,label,...kdfAadFields,hasPassphrase, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]`.
- **Decryption**: `decryptPacket`/`decryptCollection` dispatch v7. Credentials are an array (`{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}`) or a single credential (`shareIndex` defaults to 1 only when `humans.length === 1`; multi-human requires `shareIndex`). Per supplied human: derive KEK once (already-resolved humans skipped), unwrap every clause-member wrap for that index; missing card/passphrase/passkey are tracked; wrong factors/tamper fail unwrap; extra malformed credentials are ignored once a clause is satisfied. For each clause in stored order with at least `threshold` unwrapped member shares, combine the first `threshold` by member position via Lagrange to a candidate CEK and try payload decrypt; first success returns. Errors: missing card `A Prism Card is required to decrypt this v7 policy packet.` (single) / `A Prism Card is required for one or more human shares of this v7 policy packet.`; missing passkey `Passkey verification is required to decrypt ...` / `...for one or more human shares...`; missing passphrase `A passphrase is required to decrypt ...` / `...for one or more human shares...`; insufficient valid shares `Not enough valid human shares to satisfy any policy clause.`; enough shares but payload failure `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.` A passkey-required human needs a PRF only when that human's share is used in the satisfied clause; clauses made of card-only humans decrypt with 0 PRFs (e.g. `board` members 2+3).
- **Duplicate-factor guard and limits**: the v4/v5/v6 creation-time duplicate guard (same Prism Card secret or identical factor material among participants) is applied **per clause with threshold > 1**; threshold-1 clauses may repeat factors, distinct cards sharing colors/passphrase remain allowed, and a card may be reused across different clauses as long as no threshold>1 clause contains both duplicates. This is a misconfiguration guard, not proof of distinct people. Limits: 1–8 clauses, ≤64 total clause-member slots, ≤16 humans, 1–64 char human/clause labels, packet payload ≤64 MiB − 16 bytes, per-human KDF bounds + aggregate budgets. `v7` is **packet-only**: no v7 file containers, batch envelopes, `migrate`/`rotate`, rotation/re-wrap, or resumable path; v4/v5/v7 packets are rejected by batch/migrate/rotate and bare packet arrays; `rotate-file` is unchanged (v2/v3 only, rejects v5/v6). `v6` quorum files have full workbench support since 9.0.0; v7 export pages exist and are self-contained, with manual PRF inputs for passkey humans (exported pages cannot call WebAuthn).
- **Theoretical framing and honest boundary**: Prism Policy is a project-specific rule system implementing a monotone access structure (DNF of threshold gates / OR of threshold clauses) with independent Shamir GF(2^8) sharings of the same CEK per clause and Human Wall factors. It is related to known monotone access-structure secret sharing (Ito–Saito–Nishizeki / Benaloh–Leichter style threshold-DNF constructions); the project does not claim to have invented secret sharing. There is no formal proof and no independent audit of v1–v9, including cross-clause independence. Policy structure, clause/human labels, thresholds, members, KDF parameters, passphrase modes, passkey descriptors, packet title/`createdAt`, `policyId`, and `packetId` are public and authenticated — no hiding of policy structure. No NOT/veto/ordered/time/weighted policies, no policy evaluation beyond OR-of-threshold clauses, no policy signature, witness, audit log, or liveness/attestation/trust policy. One human holding enough cards/passkeys for a clause can satisfy it; copied cards, synced/compromised passkeys, leaked/replayed PRFs, a compromised device/browser/extension, a local agent triggering WebAuthn with user approval, coercion, and weak colors/passphrases remain outside the guarantee.

**v8 (Prism Policy Stream / 棱镜策略流, 8.0.0)** extends Prism Policy from packets to streaming `.pseal` files, while leaving v3–v7 artifacts and their defaults intact:

- **Format and policy**: `tri-color-file/v8` with 16-byte magic `PRISMSEALFILEv8\n`; the policy schema remains `prism-policy/v1` with the v7 rules unchanged (1–8 OR threshold clauses, 1–16 humans, ≤64 clause-member slots, every human referenced, unique clause ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`, optional label ≤64 chars defaulting to id, distinct members in positional order, threshold 1..members.length). A single clause is the classic k-of-n case. Public header: `{version, policyId, humans, policy, packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}`; header JSON ≤64 KiB; filename/title/MIME/`createdAt` are only in the encrypted metadata record (≤16 KiB plaintext). A v8 file is a single streaming container, not resumable/seekable.
- **Key hierarchy and clause wrapping**: each human's v8 KEK is derived once from canonical colors/tri-skeleton, optional passphrase, required 160-bit Prism Card secret, optional 32-byte PRF, and per-human Argon2id/PBKDF2-SHA256 KDF using key-material domain `["PrismSeal:key-material","v8",...]`. Each clause independently Shamir-splits the same random 32-byte CEK over GF(2^8) into `m` 32-byte sub-shares with threshold `t` (x=1..m in `members` order). Each clause-member sub-share is wrapped with AES-GCM-256 under that human's v8 KEK with a fresh 12-byte `wrapIv` and clause AAD `["PrismSealAAD","v8","clause",...]` binding `fileId`, `policyId`, policy schema, clause id/label/threshold, ordered member indices, clause position, human descriptor fields, and `wrapIv`. The KEK is derived once per supplied human and reused across clauses that human belongs to. The metadata and data records are encrypted **once** under the CEK; clauses wrap only CEK sub-shares, not ciphertext copies. Cross-clause sub-shares cannot be combined.
- **v8 domains and AAD**: AAD domain `["PrismSealAAD","v8",...]`; surface domain `PrismSeal:v8:surface|`; `fileId` = first 16 hex of `SHA-256("PrismSeal:v8:file-id|" + base64(packetSalt) + "|" + base64(iv))`; `policyId` = first 16 hex of `SHA-256("PrismSeal:v8:policy-id|" + JSON.stringify(canonicalPolicyDefinition))` with canonical `[schema, clauses.map([id,label,threshold,memberIndices])]`. All domains are distinct from v6/v7. Record nonces derive from header `iv` XOR big-endian counter (meta 0, data `1+index`); each record is framed as 4-byte BE ciphertext length + AES-GCM ciphertext+tag. `buildV8ChunkAad` (`context "chunk"`) binds file marker, version, `fileId`, `policyId`, policy schema, every clause with member positions/index/`wrapIv`/`wrappedShare`, all human descriptors, `packetSalt`, `iv`, `mixedColor`, `lightTone`, `darkTone`, `chunkSize`, `kind`, `index`, and `isFinal`. Policy/header/wrap/human/record substitution, truncation, trailing data, and reordering therefore fail.
- **Validation and limits**: `validateV8FileHeader` checks version, humans 1–16, 16-hex `policyId`/`fileId`, v7 policy schema/rules, 32-byte `packetSalt`, 12-byte `iv`, three hex surface colors, `chunkSize` 64 KiB–4 MiB, and KDF work budgets via human validation; `createFileDecryptorV8` also validates the header. The creator path validates policy setup, aggregate KDF budget, and the per-clause duplicate-factor guard before deriving keys. File data up to 16 GiB, 16,384 chunks, default 1 MiB chunks; header JSON 64 KiB; metadata ≤16 KiB. The 64 KiB header has the same cap as v6 and is larger than v5's 16 KiB header; it exposes policy structure, wrapped shares, and labels (no filename/title/MIME/`createdAt`).
- **Decryption and errors**: any one satisfied clause yields the CEK. Credentials come from `options.credentials` or a single credential (colors + options); `shareIndex` is required for multi-human files and defaults to 1 only for single-human files. Missing card/passkey/passphrase errors are explicit (single vs multi-human wording), insufficient/wrong factors throw `Not enough valid human shares to satisfy any policy clause for this v8 file.`, and a bad record throws `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.` A passkey PRF is needed only when that human's share is used in the satisfied clause; card-only clauses decrypt with 0 PRFs; extra malformed/duplicate credentials are ignored once a clause is satisfied. Core APIs: `parseFileHeaderV8`, `createFileEncryptorV8`, `createFileDecryptorV8`, `encryptPolicyFileBytes`, and v8-aware `encryptFileBytes`/`decryptFileBytes`. `decryptPacket`/`validatePacket` remain packet-only; there is no v8 packet or export page.
- **Scope and honest boundary**: v8 is file-only. `encrypt-file --format v8` requires 1–16 participant JSON files plus exactly one `--policy-file` and no `--threshold`; `decrypt-file` auto-detects v8 and requires repeated `--credential-file` JSON; top-level factor flags are rejected for v8 (factors live in JSON). `rotate-file` rejects v5/v6/v8 and accepts v2/v3 only; v8 has no batch/migrate/rotate/re-wrap/resumable path. The browser workbench supports v8 policy-file encryption in the Prism Policy card and policy-file decryption in the Human Wall multi-human/policy decrypt section (real WebAuthn PRF for checked/filled passkey rows; 0-PRF card-only clauses; neutral prompt for passkey-required normal decrypt). v6 quorum files are supported in the workbench (k-of-n v6 file block + generalized `.pseal` import). v8 inherits all Human Wall and Prism Policy cautions: policy structure/labels/human descriptors/`policyId` are public; duplicate guard is per clause and not proof of distinct humans; no NOT/veto/time/order/weighted/hidden policy; no audit log or clause-satisfaction witness; passkey is a ceremony + user-verification factor, not AI-proof, liveness, or attestation; synced passkeys, PRF leakage, compromised devices/browsers/extensions, coercion, and one human holding enough cards/passkeys for a clause remain risks; the CLI cannot perform WebAuthn and accepts PRF files/pasted PRFs (sensitive). No formal proof or independent third-party audit exists for v1–v9.

**v9.0.0 (Quorum Gate / 阈值工作台, previous stable baseline)** adds no new artifact format; it delivers the v6 Quorum Stream workbench and a repeatable invariant harness while leaving v3–v8 formats and defaults unchanged:

- **v6 file UI**: the Human Wall k-of-n card adds `#quorumFileInput` / `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”) / `#quorumFileStatus` (≥2 complete participants, threshold 1..count, fixed 1 MiB `File.slice` chunks, metadata title = selected filename, no active Prism Card, sequential WebAuthn passkeys only for checked rows, `validateQuorumFileSetup` before any WebAuthn, no JSON/HTML export). The Human Wall decrypt section's `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”) routes v6/v8 files by magic after reading ≤65,556 header bytes; v6 renders share rows/passkey notes and streams decryption to a download with `#quorumDecryptOutput` empty; any k valid shares unlock, PRFs are requested only for filled passkey rows, and k card-only rows decrypt with 0 PRFs. All Human Wall encrypt flows share one busy/source-lock guard; v6/v8 file snapshots are verified across WebAuthn; v6/v8 and JSON/HTML packet states clear each other. The File panel still handles v3/v5/v2 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section.
- **Core setup validator**: `validateQuorumFileSetup(participants, options)` is exported from `shared/tri-color-core.js`; it synchronously validates the v6 quorum-file setup (1–16 participants, threshold default total or 1..total, colors/card/passphrase/KDF bounds, aggregate KDF budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1, chunk size 64 KiB–4 MiB default 1 MiB) and returns `{threshold, total, chunkSize}` without deriving keys. `createFileEncryptorV6` shares `prepareQuorumFileSetupV6`; CLI behavior is unchanged.
- **Invariant verification harness**: `scripts/verify-invariants.mjs` (`npm run verify:invariants`, also run in `ci.yml`, `pages.yml`, and `release.yml`) checks the v7/v8 4-human 2-clause truth table (16/16 subsets), the v6 2-of-3 threshold matrix (8/8 subsets), policy structure guards (unreferenced human, duplicate member, duplicate clause id) and v6 setup guards (`validateQuorumFileSetup` valid setup, duplicate-card threshold>1 rejection, threshold=1 allowance, threshold out-of-range rejection, Argon2id aggregate budget rejection; all negative assertions check specific error messages and reject TypeError/RangeError), cross-format magic separation, and v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes (header JSON, metadata record, non-final data, final data, truncation, trailing-byte append) using only public core APIs and PBKDF2 600k. It supplements the 91-test suite and is **not** an independent audit or machine-checked formal proof.
- **Honest boundary**: no independent third-party audit or formal proof exists for v1–v9; policy/header metadata is public and authenticated; the duplicate guard is not proof of distinct humans; v6/v8 files are single containers (not resumable/seekable) and the v6 UI still buffers chunks for Blob download (browser memory bounds practical size); one human with enough factors can satisfy a quorum/clause; there is no NOT/veto/time/order/weighted/hidden policy, audit log, liveness, or attestation/trust policy; WebAuthn prerequisites are unchanged.

**v9.1 (Prism Atelier / 极简工坊, 9.1.0, current release)** is a UI/UX redesign only on top of the v9.0.0 baseline; no format, crypto, AAD, key-material, CLI, core API, invariant-harness, or test-behavior changes:

- **Obsidian Prism / Atelier UI**: near-black obsidian background (#05060a), warm ivory text, rose/mint/azure/champagne accents, subtle auroras and fine grain, system-only serif display + sans UI + mono data wells, inline SVG hero prism with three converging beams and spectral exit fan, no external fonts/CDNs/assets, `prefers-reduced-motion` respected. A slim topbar, hero headline “三色为钥。/ 人为闸。/ 光为证。”, three-step `#how-to` (“三步，封存你的秘密。” 01 设钥 / 02 加封 / 03 共享), compact key dock/console, and minimal footer replace the previous walls of descriptive text.
- **Prose collapsed, not deleted**: human cards keep every control/ID and technical prose moves into 10 collapsed `<details class="spec-details">` blocks; the footer collapses “安全边界与版本”. All 147 existing IDs (0 missing), 6 tab order, smoke contracts, v3–v8 functionality, and WebAuthn flows are preserved.
- **Measured visible-copy reduction** (initial load, default single tab, details closed, 1320/1440 viewport): `document.body.innerText` 5,895 → 1,023 chars (−82.6%); visible CJK 2,238 → 348 (−84.4%); full DOM `textContent` 35,439 → 22,874 (−35.5%); initial page height 5,189 → 2,630 px (−49.3%); human-tab visible copy ~2,247 chars (was ~19,516). `app.js` changes are display copy/ARIA only (`getActiveModeText()` shortened labels/summaries, one-line `globalStatus`, shorter empty-card message, tab `aria-selected`/role semantics); no logic changes.
- **Verification**: browser smoke adds the design contract (hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 steps `01/02/03`, 3 topbar anchors + GitHub, `svg.prism-art`, hero preview, 10 collapsed details initially closed, 4 footer links, visible-copy budget ≤1,100 chars / ≤380 CJK) and all v3–v8/real-WebAuthn flows pass with no page errors; `npm test` remains 91 tests and `npm run verify:invariants` is unchanged. Screenshot `docs/assets/prismseal-workbench.png` is 1440 × 2390 px (1,492,414 bytes); `assets/social-preview.svg` matches the new brand.
- **Honest boundary**: no crypto/format/AAD/key-material/CLI/core-API change; the redesign is not independently audited or formally proven, and neither is v1–v9. Long technical/security prose remains in collapsed details and in the docs.

See [Cryptography Notes](./docs/CRYPTOGRAPHY.md), [Threat Model](./docs/THREAT_MODEL.md), [Schema](./docs/SCHEMA.md), and [Release Verification](./release/README.md) for the full design and limitations.

## Application Shapes

### 1. Human UI

The live page uses the v9.1.0 “Prism Atelier / 极简工坊” minimal Atelier design: hero + live preview + three-step guide, then the compact key dock and console tabs with technical prose in collapsed `<details class="spec-details">` blocks; all controls, IDs, and functional flows below remain; tab labels were shortened to 单条 / 批量 / 解密 / 文件 / 轮换 / 人类气闸.

Use the browser application when a person wants to:

- enter three colors manually, preview their mixed color, optionally set a fourth-secret passphrase, and choose Argon2id or PBKDF2-SHA256
- generate/import/scan **Prism Cards** and use the **人类气闸 / Human Wall** panel for v4 single-card and **v4/v5 k-of-n quorum** encryption/decryption (v5 quorum supports a per-participant Passkey PRF checkbox), plus v5 passkey single-packet and v5 single-share file flows
- use the **Prism Policy** card in the Human Wall panel to create **v7 Prism Policy** packets: edit `#policyText` (prefilled 2-human single-clause example), generate a single-clause template from the current complete participant count and current k with `#policyTemplateBtn` (“按当前参与者生成模板”), then click `#policyRunBtn` (“生成 v7 棱镜条款密文包”) to get `#policyOutput` JSON plus JSON/HTML downloads (`#policyDownloadJsonBtn`, `#policyDownloadHtmlBtn`). It reuses the quorum rows (`#quorumTitle`, `#quorumPlain`, `#quorumParticipants`), the per-row **Passkey PRF 用户验证（v5）** checkboxes and the KDF selector; it needs at least 1 complete participant (2+ recommended), skips empty rows, rejects incomplete rows, validates the policy JSON via `validatePrismPolicy` **before** any WebAuthn, registers fresh passkeys sequentially only for checked rows, and needs **no active Prism Card** (each row supplies its own card code). **For v8 Prism Policy Stream files**, the same Prism Policy card adds `#policyFileInput` (choose the file to protect), `#policyFileRunBtn` (“加密所选文件为 v8 策略流”) and `#policyFileStatus`; it reuses the same participant rows, policy JSON, and KDF selector, validates the policy setup including the per-clause duplicate-card guard before any WebAuthn, registers sequential WebAuthn passkeys only for checked rows, streams fixed 1 MiB chunks, downloads `<original>.pseal`, needs no active Prism Card, and offers no v8 JSON/HTML export. The policy/quorum decrypt section handles **v4/v5 quorum packets, v7 Prism Policy packets, and v8 policy files**; for v7, rows are per human (`Human x / N`), metadata shows the OR clause summaries, passkey-required humans show a descriptor note, and `#quorumPasskeyDecryptBtn` acquires PRFs only for filled passkey rows (a pure-card clause decrypts with 0 PRFs; other satisfied clauses decrypt as soon as their threshold is met). **For v8 files**, `#quorumPolicyFileInput` accepts `.pseal`, parses the public header (up to ~65,556 bytes), renders human rows plus clause details, requires PRF only for filled passkey rows, and streams decryption to a download; the normal `#quorumDecryptBtn` shows a neutral prompt when passkey humans exist, no-passkey policy files decrypt normally, and 0-PRF card-only clauses work. Passkey-required v7 packets show a neutral prompt on the normal `#quorumDecryptBtn`; no-passkey v7 packets decrypt normally. Loading a JSON/HTML packet source clears v8 loaded state and loading a v8 file clears packet state. The general Decrypt panel routes v7 packets (including single-human v7) here; **file mode redirects both v6 quorum and v8 policy `.pseal` files to the Human Wall decrypt section** via the generalized `#quorumPolicyFileInput` import. **v6 quorum streaming files are supported in the workbench** via the k-of-n card's `#quorumFileInput` / `#quorumFileRunBtn` / `#quorumFileStatus` (see the v6 UI bullet below).
- use v5 single-packet and single-share file flows with a passkey option (real WebAuthn PRF via `navigator.credentials.create`/`get`, user gesture and user verification; `localhost` or HTTPS for WebAuthn), and download a passkey JSON for CLI use. The workbench's single-packet v5 option requires the passkey checkbox (otherwise the Human Wall checkbox produces v4). For quorum packets, any checked **Passkey PRF 用户验证（v5）** participant row makes the packet v5 (a fresh passkey is created for each checked participant; unchecked participants remain card-only); with no checked passkey rows the workbench produces v4. The workbench quorum decrypt section accepts v4 and v5 quorum packets and exposes **使用 Passkey PRF 验证并解密** for passkey-requiring v5 packets. **v6 quorum streaming files, v6 quorum-file decryption, and v8 policy files are supported in the UI** (v6 via the k-of-n v6 file block + generalized `.pseal` import; v8 via the Prism Policy file controls + Human Wall policy-file decrypt section)
- encrypt/decrypt **v6 Quorum Stream files** in the Human Wall panel: keep the k-of-n participant rows and threshold `k`, choose any file in `#quorumFileInput`, and click `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”) to stream fixed 1 MiB chunks into `<original>.pseal` (at least 2 complete participants; `validateQuorumFileSetup` rejects duplicate cards / KDF budget / bad thresholds before any WebAuthn; no active Prism Card; no v6 JSON/HTML export). Decrypt a v6 `.pseal` in the multi-human/policy decrypt section via `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”): fill ≥k share rows, use “使用 Passkey PRF 验证并解密” when passkey shares exist (only filled passkey rows request PRFs; k card-only rows work with 0 PRFs) or “用人类份额解密” for no-passkey files; the restored file downloads while the textarea stays empty
- encrypt or decrypt single packets and batch envelopes
- download standalone HTML pages or ZIP bundles
- encrypt/decrypt binary files through the `.pseal` file mode (v3 streaming up to 16 GiB; legacy v2 `.pseal` up to 64 MiB)
- migrate legacy v1/v2 artifacts to v3 and rotate colors/passphrases in the 轮换 (rotation) tab
- detect and decrypt legacy v1/v2 artifacts (the UI labels them as legacy)

Launch from GitHub Pages or locally with `npm run dev`.

### 2. Agent Interface

Use the CLI and repository skill when an AI agent or automation wants to:

- encrypt one note programmatically (with optional passphrase and KDF tuning)
- batch-encrypt a text file into a signed v3 envelope
- decrypt packets, batch envelopes, exported pages, or `.pseal` files
- migrate legacy v1/v2 packets, batches, and pages to v3
- rotate keys and passphrases for packets, batches, and files
- generate Prism Cards, encrypt/decrypt v4/v5 single-card packets, and create/decrypt k-of-n quorum packets (v5 auto-selected when any participant has `passkey`/`passkeyFile`)
- use v5 passkey JSON files (`{credentialId, salt, rpId, prf}`) with `--passkey-file` or `passkey`/`passkeyFile` in participant/credential JSON
- create and decrypt **v6 k-of-n quorum streaming files** with `encrypt-file --format v6 --threshold <k> --participant-file ...` and `decrypt-file --credential-file ...` (factors live in participant/credential JSON; at least two participant files for encryption)
- create and decrypt **v7 Prism Policy packets** with `node cli.js encrypt --format v7 --participant-file <json> ... --policy-file <json> ...` (1–16 participant files + a `prism-policy/v1` policy definition file; top-level colors/card/passkey/passphrase rejected) and `node cli.js decrypt --credential-file <json> ...` (repeated, one per supplied human, `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); `--out`/`--html-out` write the packet JSON and a self-contained v7 export page; `--stdin`, `--input-file`, and exported HTML work for decryption
- create and decrypt **v8 Prism Policy Stream files** with `node cli.js encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` (1–16 participant files + exactly one policy file; no `--threshold`; top-level colors/card/passkey/passphrase rejected) and `node cli.js decrypt-file --credential-file <json> ... --input-file <file.pseal> --out <file>` (repeated credential JSON; top-level factor flags rejected for v8); any satisfied clause unlocks; outputs include `policyId`, `clauses`, `humans`, `chunks`, and `packetId` (= `fileId`)
- stream-encrypt/decrypt large files (v3, opt-in v5 single-share human-gated files, opt-in v6 k-of-n quorum files, or opt-in v8 Prism Policy Stream files) and rotate v2/v3 file containers (`rotate-file` rejects v5/v6/v8)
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

1. Enter three distinct colors in the shared key dock (三色密钥); optionally add a passphrase and pick a KDF.
2. Choose 单条 (single), 批量 (batch), 解密 (decrypt), 文件 (file), 轮换 (rotate), or 人类气闸.
3. Generate a v3 JSON packet, batch envelope, standalone HTML page, ZIP package, or `.pseal` file.
4. Re-enter the original three colors (and passphrase, if set) to decrypt. Input order does not matter, but the key set must match exactly.
5. For old v1/v2 packets or exported pages, run `node cli.js migrate` to re-encrypt them as v3. To change colors or passphrase, use the rotate command or UI panel.
6. For a human-gated secret, open the "人类气闸 / Human Wall" tab: generate an offline Prism Card, import/scan it, then create a v4 single-card packet or a k-of-n quorum packet. Decryption requires the matching card code for each supplied human share.
7. For Human Wall 2.0, enable the v5 passkey option where available (Prism Card + optional passphrase + optional passkey), or use CLI `--format v5` / `--passkey-file`; for a single-share file use `encrypt-file --format v5`. For passkey-required shares, WebAuthn needs `localhost` or HTTPS and a PRF-capable authenticator with user verification; exported v5 pages require a pasted PRF for passkey shares.
8. In the browser workbench, v4/v5 quorum packets are handled in the Human Wall quorum panels: check **Passkey PRF 用户验证（v5）** on one or more participant rows to create a v5 quorum packet (fresh passkey per checked participant; mixed passkey/card-only allowed), or leave all unchecked for v4. Decrypt v4/v5 quorum packets in the quorum decrypt section; v5 packets with passkey shares use **使用 Passkey PRF 验证并解密** (PRFs are requested only for filled passkey rows), while k card-only shares can still clear the gate when the threshold is met. For **v6 quorum streaming files**, fill at least 2 complete participant rows and threshold `k`, choose a file in `#quorumFileInput`, and click `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”) to download `<original>.pseal`; decrypt it in the Human Wall multi-human/policy decrypt section via `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”), filling ≥k share rows. The CLI (`encrypt-file --format v6 ...` / `decrypt-file --credential-file ...`) and core API remain available.
9. For **Prism Policy (v7)**, fill the quorum rows (labels, colors, optional passphrase, Prism Card codes, optional passkey checkboxes), edit the policy JSON in the Prism Policy card (for example `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`), and click **生成 v7 棱镜条款密文包**. At least one satisfied clause unlocks the packet: e.g. pure-card humans 2+3 satisfy `board` with 0 PRFs, while humans 1+4 need Alice's passkey PRF + Dave's card for `chair-legal`. Decrypt v7 packets and v7 export pages in the Human Wall quorum/policy decrypt section (the general Decrypt panel routes v7 there); v6 quorum files are decrypted through the generalized `.pseal` import in the same Human Wall decrypt section.
10. For **Prism Policy Stream (v8)** in the browser workbench, keep the same participant rows and policy JSON, choose a file in the Prism Policy card's `#policyFileInput`, and click `#policyFileRunBtn` to stream-encrypt it into `<original>.pseal` (default 1 MiB chunks, real WebAuthn PRF only for checked rows, no active Prism Card needed). Decrypt v8 (and v6) `.pseal` files by choosing them in the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”) in the Human Wall multi-human/policy decrypt section: the header is parsed, human rows and clauses are rendered, PRFs are requested only for filled passkey rows, and a satisfied clause streams the restored file to a download. A 0-PRF card-only clause works; the normal decrypt button shows a neutral prompt when passkey humans exist. Loading a JSON/HTML packet source clears the v8 loaded state and vice versa. The File panel redirects both v6 and v8 `.pseal` files to this section.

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
|  |- tri-color-core.js       # Single source of truth for v1–v9 packets, v7 policy packets, v8 policy stream files, batches, files, migration, rotation
|  |- argon2-runtime.js       # Generated inline Argon2id runtime for v3/v4/v5/v7 export pages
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
|  |- v5.test.mjs
|  |- v6.test.mjs
|  |- v7.test.mjs
|  |- v8.test.mjs
|  `- release.test.mjs
|- scripts/
|  |- serve.mjs
|  |- build-pages.mjs
|  |- validate.mjs
|  |- verify-invariants.mjs   # Repeatable core invariant harness (npm run verify:invariants; not an audit/formal proof)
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
npm run verify:invariants
npm run build
npm run smoke:browser
npm run dev
```

`npm test` runs **91 tests** locally; `npm run verify:invariants` is a separate repeatable core invariant harness (not part of the 91 count and not an independent audit or formal proof). `npm run validate` is unchanged.

Then open the local preview URL printed by the server:

```text
http://127.0.0.1:4173
```

`npm run smoke:browser` drives a real headless browser through the single, batch, decrypt, file, rotate/migrate, Prism Card, v4 single-card, and k-of-n quorum flows, plus v5 single passkey, **v5 k-of-n quorum passkey** (real WebAuthn PRF create/get, JSON/HTML export, passkey-button decrypt with 1 passkey + 1 card-only share, card-only-only decrypt with 0 PRFs, insufficient-share and origin-mismatch rejection, decrypt-panel routing, v5 quorum without passkeys), v5 single-share file passkey flows, **v7 Prism Policy composer/decrypt**, **v8 Prism Policy Stream file encrypt/decrypt**, and **v6 Quorum Stream file encrypt/decrypt**, using a CDP virtual authenticator configured with `hasPrf: true`. The v7 coverage includes default+template policy; invalid policy rejected before WebAuthn with downloads disabled; 4-human 2-clause encryption with Alice passkey-only and no active card; JSON/HTML validity and no secrets; passkey-button decrypt with 1 PRF; pure-card clause decrypt with 0 PRFs; insufficient-share rejection; no-passkey v7 normal decrypt; Decrypt-panel routing for passkey and single-human v7; replacement-packet re-render. The v8 coverage includes invalid policy and duplicate-card rejection before WebAuthn (0 PRFs, 0 credentials, no download); 2 MiB+333 B 3-chunk real WebAuthn PRF encryption with fixed 1 MiB slices and metadata title = selected filename; 1-PRF (humans 1+2) decrypt; 0-PRF pure-card clause (humans 2+3); insufficient-clause (2+4) rejection with no download; neutral normal-button prompt; no-passkey policy normal decrypt; replacement-file re-render; non-v8/bad-header state clearing; v7 JSON clearing v8 state and vice versa; File-panel v6/v8 redirect; and prior regressions. The v6 coverage includes missing file / fewer than 2 complete participants / threshold > count / duplicate Prism Card at threshold>1 rejected before WebAuthn (0 new credentials, 0 PRFs, no download); 4-human 2-of-4 encryption of a 2 MiB + 333 B file in 3 chunks via `File.slice` with only Alice's passkey (+1 credential) and no active Prism Card; busy-state mutual exclusion/restoration of the Human Wall encrypt buttons; `PRISMSEALFILEv6\n` magic, 64 KiB-bounded public header with no filename/title/MIME/plaintext/card/passphrase/`prf`, encrypted metadata, and data record lengths `[1048592, 1048592, 349]`; decrypt import reading only the 65,556-byte header prefix and rendering 4 share rows; `解析密文包` keeping the loaded file/rows; normal-button neutral prompt; Alice+Bob decrypt (1 PRF) matching SHA-256 and downloading the restored file with the textarea empty; Bob+Carol card-only decrypt (0 new PRFs); single-share rejection with the exact core insufficient-shares message and no download; missing Prism Card surfacing the exact core error; replacement-file re-render; non-v6/v8 and malformed v6 headers clearing rows/buttons; v7 JSON clearing v6 state; a v8 file loading after v6; no-passkey v6 file decrypting with the normal button (0 WebAuthn); and File-panel redirect for v6 and v8 without downloading. The final v9.1.0 UI passed `npm run build` + `npm run smoke:browser` with no page errors (screenshot 1440×2390 px / 1,492,414 bytes). Set `CHROME_PATH` to choose a browser; set `REQUIRE_BROWSER=1` to fail rather than skip when no browser is found. The v9.1.0 design contract additionally asserts the hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 how-to steps 01/02/03, 3 topbar anchors + GitHub, `svg.prism-art`, hero preview, 10 collapsed `details.spec-details` initially closed, 4 footer links, and the initial visible-copy budget (≤1,100 chars / ≤380 CJK).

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

Create and decrypt a **v5 Human Wall 2.0** single packet with an optional passkey PRF (Prism Card required; passphrase optional; `passkey.json` is a sensitive factor file):

```bash
# passkey.json: {"credentialId":"...","salt":"<32-byte base64>","rpId":"localhost","prf":"<32-byte base64>"}
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --format v5 --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "fourth secret" --title "Human Wall 2.0 note" \
  --text "only the card + passkey holder can open this" \
  --out "./note.v5.json" --html-out "./note.v5.html"
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "fourth secret" --input-file "./note.v5.json"
```

v5 quorum is auto-selected when any participant JSON has `passkey` (inline `{credentialId, salt, rpId, prf}`) or `passkeyFile`; otherwise the existing v4 quorum is created. v5 credential JSON for decrypt accepts `passkey`/`passkeyFile` inside each credential file (top-level `--passkey-file` is rejected with `--credential-file`).

Encrypt and decrypt a **v5 single-share human-gated file**:

```bash
node cli.js encrypt-file --format v5 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" --passphrase "fourth secret"
node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" --passphrase "fourth secret"
```

Create and decrypt a **v6 k-of-n quorum streaming file** (participant JSON: `{label?, colors:[3], passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; credential JSON for decrypt: `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`):

```bash
# Participant JSON files look like the quorum-encrypt shapes; passkey is optional per participant.
node cli.js encrypt-file --format v6 --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --input-file "./secret.pdf" --out "./secret.v6.pseal" \
  --title "Board-only file" --kdf pbkdf2 --iterations 600000

node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.v6.pseal" --out "./secret.restored.pdf"
```

The v6 CLI requires at least two participant files and an explicit `--threshold` (1..participants.length), reads every participant's colors/passphrase/card/passkey from its participant JSON, and rejects top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`). `decrypt-file` auto-detects v6, requires repeated `--credential-file` JSON, and rejects top-level colors/card/passkey/global passphrase for v6. `--credential-file` is v6-only for file decryption; `--participant-file`/`--threshold` are v6-only for `encrypt-file`. The output summary includes `version: "tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`).

Create and decrypt a **v7 Prism Policy packet** (policy definition file, participant JSON files, and repeated credential JSON files):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

```bash
# Participant JSON: {label?, colors:[3], passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}
# Credential JSON:   {colors:[3], passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}
node cli.js encrypt --format v7 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --title "Board or Chair+Legal" --text "any one clause unlocks this" \
  --out "./memo.v7.json" --html-out "./memo.v7.html" \
  --kdf pbkdf2 --iterations 600000

# Option A: pure-card board clause (humans 2+3) -> 0 PRFs
node cli.js decrypt \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.json"

# Option B: chair-legal clause (humans 1+4) -> Alice needs her passkey PRF (passkey/passkeyFile inside her credential JSON)
node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./memo.v7.json"
```

`--format v7` requires `--policy-file` and 1–16 `--participant-file` inputs; factors (colors, Prism Card, passphrase, passkey) belong in participant JSON (top-level `--color`/`--colors`, card flags, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected; KDF flags are allowed as defaults). `decrypt` requires repeated `--credential-file` JSON for v7 (top-level card/passkey/passphrase flags are rejected with credentials; top-level colors are optional/ignored; `--input-file`, exported HTML, and `--stdin` are accepted). `batch --format v7`, `migrate` on v7, and `rotate` on v7 are rejected; `rotate-file` is unchanged (v2/v3 only). v7 is packet-only and has a self-contained export page. Policy rules: clauses 1–8; unique ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`; optional label (≤64 chars, no control chars, defaults to id); distinct members 1..totalHumans; threshold 1..members.length; ≤64 clause-member slots; every human 1..total referenced at least once. Examples: `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`; `Alice AND (Bob OR Carol)` as two clauses `[Alice,Bob]` and `[Alice,Carol]` (not one clause); single-clause threshold-1 policies are allowed.

Create and decrypt a **v8 Prism Policy Stream file** (same policy definition and participant/credential JSON shapes as v7, but streaming `.pseal` output and `encrypt-file`/`decrypt-file` commands):

```bash
# Encrypt a file: 1-16 participant JSON files + exactly one policy file, no --threshold.
node cli.js encrypt-file --format v8 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" \
  --title "Board or Chair+Legal file" --mime "application/pdf" \
  --kdf pbkdf2 --iterations 600000 --chunk-size 1048576

# Decrypt with any humans satisfying one clause. Credentials are repeated JSON files.
node cli.js decrypt-file \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"

# Alternative clause: Alice's credential carries passkeyFile/passkey inside her JSON.
node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

`encrypt-file --format v8` requires at least one and at most 16 `--participant-file` inputs plus exactly one `--policy-file`, and rejects `--threshold`; `--policy-file` is v8-only for `encrypt-file` (v6 still requires `--threshold` and rejects `--policy-file`). Participant JSON is strict (`label?`, `colors`/`color`, `passphrase`, `cardCode|cardFile`, `passkey?|passkeyFile?`, `kdf?`, `iterations?`, `memoryKiB?`, `parallelism?`): unknown fields, non-string values, non-array colors, and conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) are rejected (`<label> must use either <X> or <Y>, not both: <path>`), and non-string base64 fields are rejected with `<field> must be valid base64.` (applies across formats). Top-level `--color`/`--colors`, card flags, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` are rejected for v8, while KDF flags, `--title`, `--mime`, `--chunk-size`, and `--force` work as defaults. `decrypt-file` auto-detects v8 magic and requires repeated `--credential-file` JSON (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); top-level colors/card/passkey/passphrase are rejected for v8; missing `shareIndex` on a multi-human file fails. Encrypt summaries include `version`, `filename`, `mimeType`, `bytes`, `encryptedBytes`, `chunks`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, and `out`; decrypt summaries include `version`, `packetId`, `policyId`, `clauses`, `humans`, `title`, `filename`, `mimeType`, `bytes`, `chunks`, and `out`. The CLI `help` usage splits v2/v3/v5 single-factor flags from v6 quorum (`--threshold` + participant/credential JSON) and v8 policy (`--policy-file` + participant JSON / credential JSON), and Notes state top-level color/card/passkey/passphrase flags are rejected for v6/v8. `rotate-file` rejects v8 (and v5/v6), accepting v2/v3 only; v8 has no batch/migrate/rotate/re-wrap path and no packet or export-page format. File limits: header JSON ≤64 KiB, metadata ≤16 KiB, data ≤16 GiB, 16,384 chunks, chunk size 64 KiB–4 MiB. Error examples: no credentials → `A v8 policy file requires human credentials.`; insufficient/wrong shares → `Not enough valid human shares to satisfy any policy clause for this v8 file.`; record failure → `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.`

CLI notes:

- v3 encryption is default. `--format v1` / `--format v2` exist for deliberate compatibility testing only; v1 prints a warning.
- v3 KDF flags: `--kdf argon2id|pbkdf2`; for Argon2id `--iterations` is `t` (2–10), `--memory-kib` is `m` (19,456–262,144 KiB), `--parallelism` is `p` (1–4); for PBKDF2 `--iterations` is 600,000–2,000,000.
- `encrypt-file` streams v3 files up to 16 GiB in 1 MiB chunks (`--chunk-size` 65,536–4,194,304; at most 16,384 chunks). `--format v2` writes the legacy in-memory container (64 MiB limit). `--format v5` writes a single-share human-gated v5 container and requires `--card-code`/`--card-file`; optional `--passphrase` and `--passkey-file`. `--format v6` writes a k-of-n quorum container (`tri-color-file/v6`) and requires `--threshold` plus at least two `--participant-file` JSON files; every factor comes from the participant files. `--format v8` writes a policy-controlled streaming container (`tri-color-file/v8`) and requires one or more (≤16) `--participant-file` inputs plus exactly one `--policy-file`, with no `--threshold`. `decrypt-file` auto-detects v2/v3/v5/v6/v8; `rotate-file` rejects v5, v6, and v8 and accepts v2/v3 only.
- All commands that write files refuse to overwrite existing outputs unless `--force` is passed. Streaming file outputs are written to a temporary path and renamed on success; failed decryptions leave no partial output.
- Batch v3: at most 20 items and a KDF work budget (Argon2id: Σ memoryKiB × iterations ≤ 1,000,000; PBKDF2: Σ iterations + 600,000 MAC ≤ 32,000,000). Legacy v2: 50 items / 32,000,000 PBKDF2 iterations; legacy v1: 200 items / 50,000,000 iterations.
- Oversized/legacy batches are split into multiple v3 envelopes with `Part N` titles; CLI file outputs use `.part-N` suffixes and stdout becomes a JSON array of envelopes.
- Arrays of signed batch envelopes (such as multi-part JSON output) are accepted by `decrypt`, `migrate`, and `rotate` and by the web UI import flow; each envelope is validated and MAC-verified independently. Bare v2/v3 packet arrays remain rejected.
- v4 Human Wall: `--format v4` requires `--card-code`/`--card-file` and is single-packet only; `quorum-encrypt` builds k-of-n packets (2–16 participants). `decrypt` accepts v4 single packets with `--card-code`/`--card-file`, or quorum packets with repeated `--credential-file` (top-level colors may be omitted for quorum). Batch, file, migrate, and rotate commands reject v4. Card HTML/JSON contain the secret card code; keep them offline, and prefer files/environment variables over shell history for secrets.
- v5 Human Wall 2.0: `--format v5` requires `--card-code`/`--card-file`; optional `--passphrase` and `--passkey-file` (`{credentialId, salt, rpId, prf}`, prf 32-byte base64; `--passkey-file` is rejected for non-v5 `encrypt` formats and is used for v5 single-packet `decrypt`). `decrypt` rejects `--passkey-file` unless the input contains a passkey-protected v5 share, rejects card flags for v1/v2/v3, and rejects top-level `--passkey-file`/`--card-code`/`--card-file`/global passphrase (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) together with `--credential-file`. v5 quorum is auto-selected when any participant has `passkey`/`passkeyFile`. v5 single packets, quorum packets, export pages (passkey rows need a pasted PRF because exported pages cannot call WebAuthn), and single-share files are supported; batch/migrate/rotate reject v4/v5, `rotate-file` rejects v5, v6, and v8. WebAuthn requires a user gesture, UV, a PRF-capable authenticator, and `localhost`/HTTPS (`127.0.0.1` fails RP ID validation). Synced passkeys may replicate; PRF files/pasted PRFs are sensitive factors; no liveness/attestation/trust policy and no independent audit.
- v6 quorum files: `encrypt-file --format v6 --threshold <k> --participant-file <json> ...` (≥2 participant files; threshold 1..count; participant JSON `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; `cardFile`/`passkeyFile` resolve from cwd; top-level colors/card/passkey/passphrase rejected). `decrypt-file` auto-detects v6 and requires repeated `--credential-file` JSON (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`; top-level colors/card/passkey/global passphrase rejected). `--credential-file` on file decryption applies to v6/v8 only (rejected for v2/v3/v5); `--participant-file`/`--threshold` apply to v6 (and `--participant-file` to v8). v6 files are a single container (not resumable), have no batch/migrate/rotate path, and `rotate-file` rejects them; the browser workbench handles v6 files through the k-of-n v6 file encrypt block and the generalized Human Wall `.pseal` import/decrypt flow; CLI behavior is unchanged. Missing card/passphrase/passkey/credentialId mismatch are explicit; wrong factors/tamper are generic; too few shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`
- v7 Prism Policy: `encrypt --format v7 --participant-file <json> ... --policy-file <json>` (1–16 participants; policy definition `{schema:"prism-policy/v1", clauses:[{id,label?,threshold,members:[...]}]}`; top-level colors/card/passkey/passphrase rejected; KDF flags are defaults; missing participant/policy files and invalid policy definitions fail clearly before KDF/WebAuthn). `decrypt` v7 requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); without credential files it reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Any one satisfied clause decrypts; passkey PRFs are required only for passkey humans used in the satisfied clause (a pure-card clause decrypts with 0 PRFs). Missing card/passphrase/passkey and insufficient shares produce explicit v7 messages; with enough shares but a failed payload decrypt the generic v7 failure lists colors/passphrases/Prism Cards/passkey verifications/policy clauses. v7 is packet-only: `batch`/`migrate`/`rotate` reject v7, `rotate-file` rejects v5/v6/v8 and accepts v2/v3 only, and v6/v7/v8 work in the UI (v6 via k-of-n file encrypt + generalized `.pseal` decrypt; v7 composer/decrypt; v8 Prism Policy file controls/decrypt). Participant/credential JSON files are strict: unknown fields (for example a misspelled `passPhrase`), non-string `passphrase`/`label`/`cardCode`/`cardFile` values, or a non-array `colors` value fail instead of being silently ignored; conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) are rejected with `<label> must use either <X> or <Y>, not both: <path>`, and non-string base64 fields are rejected with `<field> must be valid base64.` Streaming encryptors (`createFileEncryptor`/`V5`/`V6`/`V8`) also reject re-encrypting the same `(kind, index)` on one instance with `File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.`
- v8 Prism Policy Stream: `encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` (1–16 participant files, exactly one policy file, ≥1 participant, no `--threshold`; `--policy-file` is v8-only for `encrypt-file` and v6 rejects it). Factors come only from participant JSON (top-level colors/card/passkey/passphrase and `PRISMSEAL_PASSPHRASE` rejected; KDF/title/mime/chunk/force flags allowed). `decrypt-file --credential-file <json> ...` auto-detects v8 and requires repeated credential JSON; top-level factor flags rejected for v8; `--credential-file` applies to v6/v8 only on `decrypt-file`. Any one satisfied clause decrypts; passkey PRFs are needed only for passkey humans used in the satisfied clause (0-PRF card-only clauses work). `rotate-file` rejects v8 (and v5/v6); `encrypt`/`batch`/`decrypt` packet commands reject v8; there is no v8 export page or batch/migrate/rotate path. Encrypt summaries include `filename`/`mimeType`/`bytes`/`encryptedBytes`/`out` plus `policyId`/`clauses`/`humans`/`chunks`/`packetId`; decrypt summaries additionally include `title`. Header JSON ≤64 KiB, metadata record ≤16 KiB, data ≤16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB.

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

Each item receives its own random salt, IV, and ciphertext. v3 uses per-item Argon2id derivations (or PBKDF2 fallback) and one batch MAC. Legacy v1 packet arrays remain accepted; bare v2 and v3 packet arrays are rejected to prevent batch-MAC bypass. Arrays of signed batch envelopes are accepted (≤200 packets, duplicate packets rejected, aggregate work budgets enforced) so multi-part outputs can be re-imported. v4/v5/v7 human-gate packets are single artifacts and cannot be placed in batch envelopes.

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
- **v5 Human Wall 2.0**: each v5 packet/file uses a random 256-bit CEK; the payload/v5 file records are AES-GCM-256 encrypted under the CEK, and for packets the CEK is Shamir-split (GF(2^8)) into k-of-n shares (v5 files: one share, 1-of-1). Each share is wrapped under a per-human Argon2id/PBKDF2 key derived from the v5 key material including the human's three colors, optional passphrase, 160-bit Prism Card secret, and the base64 32-byte WebAuthn PRF output or `null`. The share stores only the passkey descriptor `{credentialId, salt, rpId}` or `null`; the PRF is never stored. v5 AAD binds the gate v2 schema, threshold, total, all share descriptors (including wrappedShare and passkey descriptor fields), KDF parameters, passphrase modes, packetSalt/fileId, IV, surface, packet/file ID; v5 file chunk AAD additionally binds the full gate, chunk size, kind, index, and `isFinal`. The card and PRF are never stored in packets/files/export pages; exported v5 pages process shares locally and require a pasted PRF for passkey shares.
- **v6 Quorum Stream**: each v6 file uses a random 256-bit CEK; the metadata and data records are AES-GCM-256 encrypted under the CEK. The CEK is Shamir-split (GF(2^8)) into k-of-n 32-byte shares (1–16 participants, threshold 1..total), and each share is wrapped under a per-human Argon2id/PBKDF2 key derived from the v6 key material including that human's three colors, optional passphrase, 160-bit Prism Card secret, and the base64 32-byte WebAuthn PRF output or `null`; only the passkey descriptor `{credentialId, salt, rpId}` or `null` is stored. The public header carries the full gate, packetSalt/IV, surface, fileId, and chunkSize (no filename/title/MIME/timestamp; max header JSON 64 KiB); metadata (≤16 KiB plaintext) is encrypted in record 0. Every record uses AES-GCM-256 with a nonce derived from the base IV XOR BE counter (meta 0, data 1+index) and v6 chunk AAD binding the header, full gate (all wrapped shares and passkey descriptors), kind, index, and `isFinal`. Any k valid shares decrypt; missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper are generic; insufficient shares reports `Not enough valid human shares...`.
- **v7 Prism Policy**: each v7 packet uses a random 256-bit CEK; the payload is AES-GCM-256 encrypted **once** under the CEK with a random 12-byte IV and payload AAD. For each policy clause, the same CEK is independently Shamir-split (GF(2^8)) into `m` 32-byte sub-shares with threshold `t` (x=1..m in `members` order); each sub-share is wrapped with AES-GCM-256 under that human's v7 Argon2id/PBKDF2 KEK (three colors + optional passphrase + 160-bit Prism Card secret + optional base64 32-byte PRF or `null`), with a fresh 12-byte `wrapIv` and a clause-member wrap AAD binding `packetId`, `policyId`, policy schema, clause id/label/threshold, the ordered member indices, member position, human descriptor fields, and `wrapIv` (`wrappedShare` is committed by the payload AAD). Only the passkey descriptor `{credentialId, salt, rpId}` or `null` is stored. Any one clause whose threshold of member shares is supplied reconstructs the CEK; shares from different clauses are not combinable (independent random polynomials), and clause order/member positions are authenticated. The payload AAD binds version, title, createdAt, packetId, policyId, policy schema, every clause (id/label/threshold/member entries `[position, index, wrapIv, wrappedShare]`), every human descriptor, packetSalt, IV, and surface fields. Missing card/passphrase/passkey errors, insufficient-clause error (`Not enough valid human shares to satisfy any policy clause.`), and generic payload failure are explicit; `policyId` is a public identifier bound in AAD, not a key verifier or signature.
- **v8 Prism Policy Stream**: each v8 file uses a random 256-bit CEK; the encrypted metadata record and every data chunk are AES-GCM-256 encrypted under the CEK. Each human's v8 KEK is derived once from the v8 key material (three colors, tri-skeleton, optional passphrase, required 160-bit Prism Card secret, optional base64 32-byte PRF or `null`) with Argon2id/PBKDF2-SHA256 and per-human KDF bounds + aggregate budgets; only the passkey descriptor `{credentialId, salt, rpId}` or `null` is stored. For each threshold clause, the same CEK is independently Shamir-split over GF(2^8) into `m` 32-byte sub-shares with threshold `t` (x=1..m in `members` order), and each sub-share is wrapped with AES-GCM-256 under that human's v8 KEK with a fresh 12-byte `wrapIv` and clause AAD binding `fileId`, `policyId`, policy schema, clause id/label/threshold, ordered member indices, member position, human descriptor fields, and `wrapIv`. Any one clause whose threshold of member shares is supplied reconstructs the CEK; cross-clause shares are not combinable. The public header (≤64 KiB) carries `version`, `policyId`, humans, policy (with `wrapIv`/`wrappedShare` per member), `packetSalt`, `iv`, surface fields, `fileId`, and `chunkSize`; filename/title/MIME/`createdAt` are only in the encrypted metadata record (≤16 KiB plaintext). Record framing is 4-byte BE ciphertext length + ciphertext+tag; nonce = header `iv` with BE counter (meta 0, data `1+index`); v8 chunk AAD binds the full header, policy, humans, salt/IV/surface, chunk size, kind, index, and `isFinal`. Missing card/passphrase/passkey errors, insufficient-clause error (`Not enough valid human shares to satisfy any policy clause for this v8 file.`), and generic record failure are explicit; the decryptor validates the header and autodetects v2/v3/v5/v6/v8 magic in `decryptFileBytes`.

Practical limits:

- Three colors provide at most about 2^69.42 distinct sets; the optional passphrase adds entropy, but the tool is still a passphrase-like secret and should be combined with strong operational hygiene.
- Argon2id here is a vendored pure-JavaScript implementation (MIT, `@noble/hashes`); it is cross-checked against an independent implementation, but it is slower than native code and does not claim constant-time side-channel resistance against a hostile local co-resident attacker.
- No independent third-party security audit or machine-checked formal proof has been performed for v1–v9. Internal reviews, the 91-test suite, browser smoke, and the repeatable `npm run verify:invariants` harness (v7/v8 policy truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards with exact-error checks, magic separation, v6/v8 multi-chunk tamper probes) are not substitutes for one; the invariant harness supplements tests but does not prove the cryptographic construction.
- The tool does not protect against a compromised endpoint, malicious browser extension, keylogger, or clipboard malware; nor does it wipe secrets from memory.
- Batch envelopes and packet metadata (title, timestamps, public IDs, public surface) remain visible; only ciphertext and secrets are protected.
- Browser file streaming uses `File.slice` and collects output `Blob` parts; very large files are bounded by browser memory even though the format supports up to 16 GiB with 1 MiB chunks (and at most 16,384 chunks).
- There is no account system, server-side policy, recovery, or escrow. Release signing is self-attestation, not external certification.
- The Prism Card is a **bearer possession factor**: anyone who photographs/copies the card code (and knows the colors/passphrase and, for a v5/v6/v7/v8 passkey share/human, the PRF) can satisfy that human share. A single human who holds k cards/passkeys can satisfy k-of-n or a policy clause; quorum/policy assumptions require cards/passkeys to be distributed one per human. v5/v6/v7/v8 passkeys add optional user verification and origin binding in browser flows, but synced passkeys may replicate across devices, compromised authenticators/devices/extensions or a user-approved malicious WebAuthn prompt can release the PRF, and a leaked PRF is a reusable factor. No liveness check, attestation/trust policy, formal proof, or independent audit exists. The human gate is not proof of biology, not liveness detection, and not protection against a compromised local device, malicious extension, virtual camera, or coerced human.
- **v6 quorum files** are supported in the workbench since 9.0.0 (k-of-n v6 file block: `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus`; generalized `#quorumPolicyFileInput` import; `validateQuorumFileSetup` before WebAuthn; PRFs only for filled passkey rows; k card-only rows decrypt with 0 PRFs) and are still a single container: not resumable/seekable, no rotation, migration, re-wrap, batch, export page, or audit path (`rotate-file` rejects v6). The browser buffers v6 output/decrypted chunks for Blob downloads, so browser memory still bounds practical size. The header is public (gate metadata including labels, KDF parameters, passkey descriptors, fileId, chunk size, and wrapped shares) and can be up to 64 KiB; the decryptor enforces that bound but metadata/credential lists can still reveal participant labels and credential IDs. v5–v8 rotation/migration/re-wrap, resumable/seekable v5–v8 files, authenticator attestation/trust policy, and broader real-device testing remain roadmap work; there is no independent audit or formal proof of v1–v9.
- **v7 Prism Policy** is packet-only: no v7 files, batch envelopes, `migrate`/`rotate`, rotation/re-wrap, or resumable path; v4/v5/v7 packets are rejected by batch/migrate/rotate and bare packet arrays; `rotate-file` accepts v2/v3 only and rejects v5/v6/v8. Policy structure (clause ids/labels/thresholds/members), human labels, KDF parameters, passphrase modes, passkey descriptors, packet title/`createdAt`, `policyId`, and `packetId` are public and authenticated; `policyId` is a public identifier, not a signature, not a key verifier, and not recomputed synchronously at decryption. There is no NOT/veto/ordered/time/weighted policy, no policy evaluation beyond OR-of-threshold clauses, no policy signature/witness/audit log, and no hiding of policy structure. One human holding enough cards/passkeys for a clause can satisfy it; the per-clause duplicate guard does not prove distinct people, and cards can be shared across clauses that never co-occur in a threshold>1 clause. Export pages cannot call WebAuthn (passkey humans need a pasted PRF from the matching origin); PRF inputs stay in page memory during UI encryption and no v7 passkey JSON download is offered. v6 quorum files and v8 policy files are supported in the UI. No formal proof or independent audit exists for v1–v9, including the access-structure construction and cross-clause share independence; no liveness/attestation/trust policy.
- **v8 Prism Policy Stream** is file-only: no v8 packet, export page, batch, `migrate`/`rotate`, rotation/re-wrap, or resumable/seekable path; `rotate-file` accepts v2/v3 only and rejects v5/v6/v8; `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; `--policy-file` is v8-only for `encrypt-file`. Policy structure (clause ids/labels/thresholds/members), human labels, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `fileId`, surface fields, and `chunkSize` are public and authenticated in a header of up to 64 KiB (same cap as v6, larger than v5's 16 KiB header; no filename/title/MIME/`createdAt`); no filename, title, or hidden policy structure. `policyId` is a public identifier bound in AAD; the v8 decryptor validates header structure and uses authenticated chunk AAD, but does not separately recompute `policyId` on every parse. There is no NOT/veto/ordered/time/weighted policy, no audit log/clause witness, no hiding of policy structure, and no proof of distinct humans. One human holding enough cards/passkeys for a clause can satisfy it; the per-clause duplicate guard is a creation-time sanity check only. The CLI cannot perform WebAuthn and accepts PRF JSON files/pasted PRFs (sensitive). v6 quorum files are supported in the workbench (since 9.0.0). Independent audit/formal verification (the invariant harness is not a substitute), WASM/native Argon2id, resumable/seekable v8 and legacy v5/v6/v7 files, v5–v8 rotation/migration/re-wrap, liveness/attestation policy, and broader device/browser testing remain roadmap work.

- **Workbench and verification (v9.0.0 baseline; presentation updated in v9.1.0)**: the v6 Quorum Stream file UI (`#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus`; generalized `#quorumPolicyFileInput` import for v6+v8; state separation; one shared Human Wall encrypt busy/source lock; snapshot verification across WebAuthn; File-panel redirect for v6 and v8) is a thin UI over the unchanged v6 core; `validateQuorumFileSetup(participants, options)` is a synchronous setup validator returning `{threshold, total, chunkSize}` without deriving keys. `npm run verify:invariants` is a repeatable public-API property harness (v7/v8 truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards (exact-error checks incl. threshold out-of-range), cross-format magic separation, v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes (header JSON, metadata record, non-final data, final data, truncation, trailing-byte append); PBKDF2 600k, ~25 s locally) run as a separate CI/Pages/Release step. It is **not** an independent audit and **not** machine-checked formal proof; the 91-test `npm test` suite remains unchanged in count. No independent third-party audit or formal proof exists for v1–v9. v9.1.0 adds only the Atelier UI/UX redesign (layout, display copy, collapsed technical details, ARIA tab state); all IDs, tabs, functionality, tests, and invariants are unchanged.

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
- automated tests (`core`, `export-page`, `zip`, `cli`, `v3`, `v4`, `v5`, `v6`, `v7`, `v8`, `release`; 91 tests), a repeatable core invariant harness (`scripts/verify-invariants.mjs` / `npm run verify:invariants`), and a zero-dependency browser smoke test
- branding assets, screenshot, favicon, manifest, robots, and 404 page
- release notes config and optional custom domain template

## Roadmap

- Independent third-party security audit for v1–v9 and publication of its findings
- Formal verification of the Prism Policy access-structure construction, cross-clause share independence, v6/v8 file header/record binding, and v8 chunk/AAD binding (no formal proof today; the repeatable `npm run verify:invariants` harness is testing, not a substitute)
- Native/WebAssembly Argon2id acceleration and benchmarking guidance for high-cost parameters
- Resumable/seekable v8 and legacy v5/v6/v7 authenticated streaming files
- v5–v8 rotation, migration, and deliberate re-wrap/share-replacement ceremonies (currently decrypt-and-recreate; `rotate-file` rejects v5/v6/v8)
- On-device liveness/biometric gesture ceremony and attestation policy / trust anchors (currently offline card + optional WebAuthn PRF user verification + k-of-n/OR-of-threshold clauses; passkey is a ceremony + user-verification factor, not liveness or attestation)
- Broader authenticator/browser/device testing (WebAuthn PRF, user verification, synced passkeys, cross-browser behavior)
- Batch gates for Human Wall / Prism Policy artifacts if ever needed (batch envelopes currently support v1/v2/v3 only)

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## Support

For general help, read [SUPPORT.md](./SUPPORT.md).

## Security

If you find a security issue, follow [SECURITY.md](./SECURITY.md).

## License

This project is released under the [MIT License](./LICENSE). Vendored `@noble/hashes` files remain under their MIT license (see `vendor/noble-hashes/LICENSE`).
