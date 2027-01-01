# FAQ

## What is the difference between v1, v2, v3, and v4?

v3 is the current default for ordinary packets, batches, and `.pseal` files. It uses Argon2id by default (m=19456 KiB, t=2, p=1) with an explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), supports an optional fourth-secret passphrase, binds KDF parameters and passphrase mode into structured AAD, and uses a chunked streaming file container.

v4 is the opt-in **Human Wall** format (`tri-color-cipher/v4`) for single-card and k-of-n quorum human-gate packets. It encrypts the payload with a random per-packet content key (CEK), splits the CEK with Shamir secret sharing over GF(2^8), and wraps each share under that human's three colors + optional passphrase + offline Prism Card secret. It does not replace v3: batch envelopes, `.pseal` files, migration, and rotation reject v4. See [HUMAN-WALL.md](./HUMAN-WALL.md).

v2 is legacy: PBKDF2-HMAC-SHA256 with 600,000 default iterations, 32-byte salt, AES-GCM-256, structured AAD, and no public ternary fingerprint, but no passphrase or Argon2id. v1 is retained for decryption and migration only. None of v1–v4 has an independent third-party security audit.

## What is the Human Wall and what is a Prism Card?

The Human Wall is a "human gate", not a proof of humanity or an AI detector. A v4 packet's payload is encrypted with a random 32-byte CEK; the CEK is split into up to 16 shares with threshold k, and each share is wrapped with AES-GCM-256 under a key derived from that human's three colors, optional passphrase, and offline Prism Card. A 1-of-1 packet is a single human; a quorum packet needs any k valid shares. v4 is opt-in for single/quorum text packets; v3 remains the default elsewhere.

A **Prism Card** (`prism-card/v1`) is an offline possession factor generated with the platform CSPRNG: a random 20-byte (160-bit) secret encoded as a `PSPC1-…` card code (50 characters with hyphens: prefix + 9 groups of 4; 32 payload characters + a 4-character CRC32 checksum for typo detection, not security). The printable HTML card contains the printed code, a QR SVG, a public `PC-…` card ID, and 12 color/glyph swatches; the CLI can also write a card JSON. Card HTML, JSON, and QR all contain the secret code and must be kept offline. Manual code entry is case-insensitive and ignores spaces/hyphens; I/L/O are mapped by the Base32 decoder, but checksum comparison happens first, so substituting those letters for printed 1/0 digits in the payload normally fails checksum. In the web workbench, the active card is held only in page memory (not localStorage); refreshing/closing the page requires re-generating or re-importing. You can paste a code, import a card `.json/.html/.htm/.txt` file (≤ 2 MiB), or optionally scan the QR with the local camera (vendored jsQR; frames stay in the browser, camera permission required), with manual entry always available. Scanning stops after a successful decode and is not liveness.

## Is it really impossible for an AI to decrypt a v4 packet?

No. Do not rely on a claim that "AI can never decrypt". The design assumes a remote autonomous agent, scraper, or multimodal model does not possess the offline Prism Card, the human's colors/passphrases, and cannot physically coerce the human. Under those assumptions it has no practical way to derive a share key from the packet alone; the card secret is 160 bits and the color set remains ~2^69.42 entropy, so passphrase strength still matters. If the agent is given or finds the card code/colors/passphrase, photographs or exfiltrates the card, controls the human's browser/device, or the human is coerced, the gate can be bypassed. There is no liveness check, WebAuthn/hardware binding, or proof of personhood, and JavaScript/UA gates are not security boundaries.

## What if my Prism Card is photographed, copied, or lost?

- **Photographed/copied/exfiltrated**: the card code is a bearer credential; a copy can supply the card secret. Treat that share as compromised. Replace the card and re-encrypt with new colors/passphrase (v4 has no rotation command: decrypt with the old required shares, then create a new v4 packet). Merely seeing the public card ID or swatches is not the same as having the card code, but the card prints all of them together.
- **Lost**: there is no recovery, escrow, or revocation. A 1-of-1 v4 packet is unrecoverable without the card; a k-of-n packet can still be opened if k other valid shares remain. Back up cards physically and separately from the decryption factors (do not store card + colors + passphrase together online).

## How does k-of-n quorum work, and what are the caveats?

Encryption generates a random 32-byte CEK and splits it byte-wise with Shamir secret sharing over GF(2^8) using the AES polynomial `0x11b`: share i is the polynomial evaluated at x=i, for i=1..n (n≤16), with threshold k. Each share gets its own wrapped share, KDF, label, and optional passphrase; shares may use different Argon2id/PBKDF2 parameters within aggregate budgets (Argon2id Σ(m×t) ≤ 16,000,000 KiB-iterations; PBKDF2 Σiterations ≤ 64,000,000). Decryption tries each supplied credential only against its targeted share index (no all-shares KDF loop), and any k valid shares reconstruct the CEK; the implementation uses the first k valid shares by index. Fewer than k valid shares cannot reconstruct the CEK in the standard Shamir model, though the GF(2^8) code is compact and has not been formally verified or independently audited.

Caveats: k-of-n is a threshold of **valid shares**, not of distinct humans. One person holding k cards/passphrases can clear the gate, and k cardholders can collude by design. Distribute one card per human and keep cards/passphrases separate. Threshold/total, share labels, KDF parameters, passphrase modes, wrap metadata, and packet ID are public and authenticated, so do not put secrets in labels. There is no identity proof, liveness, revocation, or escrow. A quorum that cannot collect enough valid shares reports `Not enough valid human shares to decrypt this v4 packet (k of n required).` (or a card-required message if a supplied credential lacked a card); a 1-of-1 packet reports missing card/passphrase explicitly and otherwise gives a generic failure for wrong factors.

## Should I use v4 or v3?

Use **v3** for ordinary packets, batches, `.pseal` files, rotation, and long-lived secrets unless you specifically want the Human Wall ceremony. v4 is only for single/quorum packets where requiring offline card possession (and optionally a k-of-n human quorum) is intended. v4 is not a general security upgrade: it adds a bearer card to protect, has no batch/file/migrate/rotate support, has no liveness/WebAuthn/hardware binding, and has not been independently audited. If you use v4, plan card custody and backups, remember that a copied card is compromised, and keep the v4 human gate's assumptions in mind (see HUMAN-WALL.md).

## Why is there no liveness check or WebAuthn yet?

v4.0.0 implements layers L0–L3: base cryptography, per-human colors/passphrase, offline Prism Card possession, and k-of-n quorum. L4 — WebAuthn PRF/passkeys, hardware wallets/secure elements, platform-bound keys, biometrics/liveness, or remote attestation — is **future roadmap only and not implemented**. Optional camera QR scanning just reads the printed card code; it is not liveness, and manual entry is always available. JavaScript gates and user-agent checks are not security boundaries. Adding L4 would require its own design, privacy/accessibility analysis, false-accept/false-reject evaluation, and independent review.

## Can I use v4 for files, batches, migration, or rotation?

No. v4 is a single-packet / quorum-packet text format only (payload ciphertext ≤ 64 MiB, plaintext ≤ 64 MiB − 16 bytes UTF-8). Batch envelopes, `.pseal` files, `migrateCollection`, and `rotateCollection` reject v4 with clear errors; CLI `batch` rejects `--format v4`, CLI `encrypt-file` accepts only v2/v3, and `migrate`/`rotate` reject v4. There is no v4 `.pseal` container, batch schema, or rotation/migration path. To change v4 factors, decrypt with the required human shares and create a new v4 packet. v4 export pages, v4 decrypt, CLI single/quorum, and the web workbench Human Wall panel are supported where implemented.

## Why are there mixed-color previews?

The local preview is the visual surface for the three entered colors. In v2 and v3, the public packet/file surface is derived from the actual KDF output plus random salt/IV; computing it for a guessed color set requires the full KDF cost (Argon2id by default in v3). It is not a cheap key verifier. In v4, `mixedColor` is derived from the random CEK plus `packetSalt`/IV, so it requires the required human factors (k shares for a quorum) and is not a cheap verifier for an individual share; it is bound by the payload AAD rather than recomputed at decryption.

## Is v1 still safe?

No. v1 publishes `triFingerprint` and `mixedColor`, which reduce the offline search from about 2^69.42 color triples to thousands of candidates in reproduced samples. Do not use v1 for new secrets. Migrate existing v1 artifacts with `node cli.js migrate ...`; treat old v1 exported pages as compromised if they protect something important.

## Does input order matter?

No. PrismSeal sorts the three colors into a canonical set before key derivation. Passphrases are Unicode NFC-normalized, so canonically equivalent input derives the same key. In v4, each share's colors and passphrase are canonicalized independently.

## Is there an optional passphrase? How does it work?

Yes, in v3, and per share in v4. A passphrase is a string (Unicode NFC-normalized, max 1024 characters). Empty or omitted means no passphrase (`hasPassphrase: false`); any non-empty string sets `hasPassphrase: true`, and decryption then requires the same passphrase. It is never stored in artifacts, and a missing or wrong passphrase fails decryption (a supplied passphrase is ignored when the artifact or that v4 share does not require one). A strong passphrase adds a real fourth secret; a weak one adds little to the ~69-bit color space. All packets in a v3 batch must share the same passphrase mode, and the batch MAC also depends on the passphrase when present. In v4 there is no top-level `hasPassphrase`: each share has its own `hasPassphrase`, so one quorum can mix passphrase-protected and passphrase-free shares; a 1-of-1 packet missing its required passphrase reports an explicit error.

## Why Argon2id, and when is PBKDF2 used?

Argon2id is the v3 default because it is memory-hard (m=19456 KiB, t=2, p=1 by default; memory 19456–262144 KiB, iterations 2–10, parallelism 1–4). The PBKDF2-HMAC-SHA256 fallback is explicit (KDF `pbkdf2`/`pbkdf2-sha256`, 600,000–2,000,000 iterations, default 600,000) and uses WebCrypto; it is not memory-hard and is never selected automatically. Both derive a 256-bit key from the same v3 key material with a fresh 32-byte salt and 12-byte IV. Argon2id comes from a vendored MIT-licensed `@noble/hashes` 2.5.1 subset and is pure JavaScript, so it is slower than native implementations and allocates memory proportional to `m`. v4 uses the same KDF bounds per share (Argon2id default, explicit PBKDF2 fallback; mixed KDFs allowed) with per-share 32-byte salts and aggregate gate budgets (Argon2id Σ(m×t) ≤ 16,000,000 KiB-iterations; PBKDF2 Σiterations ≤ 64,000,000, the latter non-binding under the ≤16-share × 2,000,000 current maximum). Each v4 share derives a 32-byte KEK from its own color set + optional passphrase + card secret.

## Why upgrade from v2 to v3?

v3 adds Argon2id as the default KDF (raising offline guessing cost), an optional fourth-secret passphrase, a streaming chunked file container (up to 16 GiB, bounded by chunk count), v3 batch splitting, authenticated KDF parameters and passphrase mode, and color/passphrase rotation. `migrate` re-encrypts v1/v2 artifacts as v3 with fresh randomness (already-v3 artifacts are verified and reused unless forced or overridden). v2 remains decryptable, but it has no passphrase or Argon2id and should be migrated for new protection.

## Can I reuse one tri-color set for many messages?

Yes. Each packet gets a fresh salt, IV, and ciphertext, and v3 derives a fresh per-packet key with the optional passphrase. Batch mode packages independent packets and adds an authenticated batch envelope. v4 uses a fresh random CEK, `packetSalt`, IV, per-share salts, and per-share wrapped shares for each packet, so reusing a color set/card across v4 packets does not reuse the CEK; however, if the card or credentials are exposed, the affected shares are compromised — create new packets with new factors (v4 has no rotate command). Old ciphertext copies remain decryptable under the old credentials until destroyed.

## Can exported HTML pages decrypt without the main app?

Yes. Export pages are self-contained and include a validated embedded packet plus a decrypt runtime supporting v1, v2, v3, and v4 packets. v3 pages inline the vendored Argon2id runtime (about 130 KB) and show a passphrase input only when the packet requires one. v1 and v2 pages are self-contained without the Argon2id runtime; v1 pages show a legacy warning and v2 pages show a legacy migration note. v4 pages use a separate layout: inline Argon2id runtime plus v4 decrypt runtime (about 174–175 KB measured), one credential section per share with colors, optional passphrase, and Prism Card code inputs, letting the user fill any k shares; no external assets or QR libraries are loaded, and card codes are not embedded in the page.

## What is a `.pseal` file?

A PrismSeal file container. v3 uses magic `PRISMSEALFILEv3\n`, a public header (KDF parameters, random salt/IV, derived surface, packet ID, chunk size), and encrypted records: record 0 holds metadata (title, filename, MIME type, timestamp) and records 1..N hold file chunks. Filename, MIME type, title, timestamp, and content are not public. v3 files can be up to 16 GiB with streaming APIs (also limited by 16,384 chunks × chunkSize; default 1 MiB chunks; empty files supported). Legacy v2 `.pseal` files remain decryptable (64 MiB limit). There is no v4 file container; v4 is a single/quorum packet format.

## How large can encrypted files be?

v3 supports plaintext files up to 16 GiB with `chunkSize` from 64 KiB to 4 MiB (default 1 MiB), but at most 16,384 data chunks, so the effective limit is `min(16 GiB, 16,384 × chunkSize)` (for example 1 GiB at 64 KiB chunks). The streaming APIs (`createFileEncryptor`/`createFileDecryptor`, used by the CLI file commands and the browser file mode) process chunks incrementally; the in-memory helpers `encryptFileBytes`/`decryptFileBytes` hold the whole file in memory, so prefer streaming for large files. Legacy v2 `.pseal` files are limited to 64 MiB. v4 is not a file format: a v4 packet's ciphertext is at most 64 MiB (plaintext at most 64 MiB − 16 bytes in UTF-8).

## How do I rotate the colors or passphrase?

Use `rotateCollection()` in the core or the CLI `rotate` (packets, batches, exported pages) and `rotate-file` (`.pseal` containers). It requires the old colors and old passphrase (if any), verifies source MACs, and re-encrypts every item as v3 with the new colors and new passphrase and fresh randomness. The new color set may equal the old one, so you can change only the passphrase (or add/remove it); you can also change colors while keeping the passphrase. Batches are split by the 20-item and KDF-budget rules. Rotation cannot help if you have lost the old credentials, and it does not delete or invalidate old ciphertext copies. v4 packets are rejected by `migrate` and `rotate`; decrypt them with the required human shares and create a new v4 packet (new card/factors as needed).

## Can I overwrite output files by accident?

No. All CLI commands refuse to overwrite existing outputs unless you pass `--force`.

## Is this a replacement for enterprise secret management?

No. PrismSeal is a client-side application-layer container, not an independently audited enterprise key management platform. Three colors have only about 2^69.42 possible sets; treat them as a passphrase-like secret, and use a strong optional passphrase for high-value data. The v4 Human Wall adds an offline Prism Card and k-of-n quorum, but the card is a bearer credential, one human holding k cards defeats the intent, there is no liveness/WebAuthn/hardware binding, and no independent third-party security audit has been performed for v1–v4. It is a human gate, not proof of humanity or an AI detector.

## What happens if I lose the original three colors or passphrase?

The encrypted content becomes unrecoverable. There is no recovery, escrow, or backdoor. Rotation requires the old colors and old passphrase; if they are lost, rotation and decryption fail. For v4, losing the Prism Card (or a share's colors/passphrase) removes that share: a 1-of-1 packet is unrecoverable, while a k-of-n quorum may still open if k other valid shares remain. Back up cards and credentials out of band, and do not store card + colors + passphrase together in one online place.

## Has PrismSeal been audited?

No independent third-party security audit has been performed for v1, v2, v3, or v4. The v2-era report ([ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md)) is an internal review/self-assessment, not a substitute for an independent audit; v3 and the v4 Human Wall (Prism Card, GF(2^8) sharing, quorum handling, export pages, QR vendor code/UI path) have not been independently audited or formally verified either. Release artifacts include SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), which checks artifact integrity and provenance, not code security.

## Can batch export produce one ZIP file instead of many separate downloads?

Yes. Batch mode supports ZIP export that bundles the batch envelope JSON together with all standalone HTML pages. ZIP filenames are UTF-8 flagged and traversal-checked.

## How do I run the tests?

```bash
npm test
npm run validate
npm run build
npm run smoke:browser
```

`smoke:browser` needs Node.js 22+ and a Chrome/Chromium/Edge executable. Set `CHROME_PATH` to choose one. To check a release artifact set, run `npm run release:verify -- --dir dist --public-key release/public-key.pem --require-signature`.

`npm test` includes the v4 suite; you can run only it with `node --test tests/v4.test.mjs`. See CI for the latest test count.

## Can I publish PrismSeal on GitHub Pages?

Yes. The repository includes a GitHub Pages workflow and a static build script.
