# FAQ

## What is the difference between v1, v2, and v3?

v3 is the current default for packets, batches, and `.pseal` files. It uses Argon2id by default (m=19456 KiB, t=2, p=1) with an explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), supports an optional fourth-secret passphrase, binds KDF parameters and passphrase mode into structured AAD, and uses a chunked streaming file container. v2 is legacy: PBKDF2-HMAC-SHA256 with 600,000 default iterations, 32-byte salt, AES-GCM-256, structured AAD, and no public ternary fingerprint, but no passphrase or Argon2id. v1 is retained for decryption and migration only.

## Why are there mixed-color previews?

The local preview is the visual surface for the three entered colors. In v2 and v3, the public packet/file surface is derived from the actual KDF output plus random salt/IV; computing it for a guessed color set requires the full KDF cost (Argon2id by default in v3). It is not a cheap key verifier.

## Is v1 still safe?

No. v1 publishes `triFingerprint` and `mixedColor`, which reduce the offline search from about 2^69.42 color triples to thousands of candidates in reproduced samples. Do not use v1 for new secrets. Migrate existing v1 artifacts with `node cli.js migrate ...`; treat old v1 exported pages as compromised if they protect something important.

## Does input order matter?

No. PrismSeal sorts the three colors into a canonical set before key derivation. Passphrases are Unicode NFC-normalized, so canonically equivalent input derives the same key.

## Is there an optional passphrase? How does it work?

Yes, in v3. A passphrase is a string (Unicode NFC-normalized, max 1024 characters). Empty or omitted means no passphrase (`hasPassphrase: false`); any non-empty string sets `hasPassphrase: true`, and decryption then requires the same passphrase. It is never stored in artifacts, and a missing or wrong passphrase fails decryption (a supplied passphrase is ignored when the artifact does not require one). A strong passphrase adds a real fourth secret; a weak one adds little to the ~69-bit color space. All packets in a v3 batch must share the same passphrase mode, and the batch MAC also depends on the passphrase when present.

## Why Argon2id, and when is PBKDF2 used?

Argon2id is the v3 default because it is memory-hard (m=19456 KiB, t=2, p=1 by default; memory 19456–262144 KiB, iterations 2–10, parallelism 1–4). The PBKDF2-HMAC-SHA256 fallback is explicit (KDF `pbkdf2`/`pbkdf2-sha256`, 600,000–2,000,000 iterations, default 600,000) and uses WebCrypto; it is not memory-hard and is never selected automatically. Both derive a 256-bit key from the same v3 key material with a fresh 32-byte salt and 12-byte IV. Argon2id comes from a vendored MIT-licensed `@noble/hashes` 2.5.1 subset and is pure JavaScript, so it is slower than native implementations and allocates memory proportional to `m`.

## Why upgrade from v2 to v3?

v3 adds Argon2id as the default KDF (raising offline guessing cost), an optional fourth-secret passphrase, a streaming chunked file container (up to 16 GiB, bounded by chunk count), v3 batch splitting, authenticated KDF parameters and passphrase mode, and color/passphrase rotation. `migrate` re-encrypts v1/v2 artifacts as v3 with fresh randomness (already-v3 artifacts are verified and reused unless forced or overridden). v2 remains decryptable, but it has no passphrase or Argon2id and should be migrated for new protection.

## Can I reuse one tri-color set for many messages?

Yes. Each packet gets a fresh salt, IV, and ciphertext, and v3 derives a fresh per-packet key with the optional passphrase. Batch mode packages independent packets and adds an authenticated batch envelope. If a set or passphrase is exposed, rotate to new credentials and re-encrypt; old ciphertext copies remain decryptable under the old credentials until destroyed.

## Can exported HTML pages decrypt without the main app?

Yes. Export pages are self-contained and include a validated embedded packet plus a decrypt runtime supporting v1, v2, and v3 packets. v3 pages inline the vendored Argon2id runtime (about 130 KB) and show a passphrase input only when the packet requires one. v1 and v2 pages are self-contained without the Argon2id runtime; v1 pages show a legacy warning and v2 pages show a legacy migration note.

## What is a `.pseal` file?

A PrismSeal file container. v3 uses magic `PRISMSEALFILEv3\n`, a public header (KDF parameters, random salt/IV, derived surface, packet ID, chunk size), and encrypted records: record 0 holds metadata (title, filename, MIME type, timestamp) and records 1..N hold file chunks. Filename, MIME type, title, timestamp, and content are not public. v3 files can be up to 16 GiB with streaming APIs (also limited by 16,384 chunks × chunkSize; default 1 MiB chunks; empty files supported). Legacy v2 `.pseal` files remain decryptable (64 MiB limit).

## How large can encrypted files be?

v3 supports plaintext files up to 16 GiB with `chunkSize` from 64 KiB to 4 MiB (default 1 MiB), but at most 16,384 data chunks, so the effective limit is `min(16 GiB, 16,384 × chunkSize)` (for example 1 GiB at 64 KiB chunks). The streaming APIs (`createFileEncryptor`/`createFileDecryptor`, used by the CLI file commands and the browser file mode) process chunks incrementally; the in-memory helpers `encryptFileBytes`/`decryptFileBytes` hold the whole file in memory, so prefer streaming for large files. Legacy v2 `.pseal` files are limited to 64 MiB.

## How do I rotate the colors or passphrase?

Use `rotateCollection()` in the core or the CLI `rotate` (packets, batches, exported pages) and `rotate-file` (`.pseal` containers). It requires the old colors and old passphrase (if any), verifies source MACs, and re-encrypts every item as v3 with the new colors and new passphrase and fresh randomness. The new color set may equal the old one, so you can change only the passphrase (or add/remove it); you can also change colors while keeping the passphrase. Batches are split by the 20-item and KDF-budget rules. Rotation cannot help if you have lost the old credentials, and it does not delete or invalidate old ciphertext copies.

## Can I overwrite output files by accident?

No. All CLI commands refuse to overwrite existing outputs unless you pass `--force`.

## Is this a replacement for enterprise secret management?

No. PrismSeal is a client-side application-layer container, not an independently audited enterprise key management platform. Three colors have only about 2^69.42 possible sets; treat them as a passphrase-like secret, and use a strong optional passphrase for high-value data. No independent third-party security audit has been performed.

## What happens if I lose the original three colors or passphrase?

The encrypted content becomes unrecoverable. There is no recovery, escrow, or backdoor. Rotation requires the old colors and old passphrase; if they are lost, rotation and decryption fail. Back up credentials out of band.

## Has PrismSeal been audited?

No independent third-party security audit has been performed. The v2-era report ([ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md)) is an internal review/self-assessment, not a substitute for an independent audit; v3 has not been independently audited either. Release artifacts include SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), which checks artifact integrity and provenance, not code security.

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

## Can I publish PrismSeal on GitHub Pages?

Yes. The repository includes a GitHub Pages workflow and a static build script.
