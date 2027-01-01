# FAQ

## What is the difference between v1, v2, v3, v4, and v5?

**v3** is the current default for ordinary packets, batches, and `.pseal` files. It uses Argon2id by default (m=19456 KiB, t=2, p=1) with an explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), supports an optional fourth-secret passphrase, binds KDF parameters and passphrase mode into structured AAD, and uses a chunked streaming file container.

**v4** is the earlier opt-in **Human Wall** format (`tri-color-cipher/v4`, gate `prism-seal-human-gate/v1`) for single-card and k-of-n quorum packets. It encrypts the payload with a random per-packet content key (CEK), splits the CEK with Shamir secret sharing over GF(2^8), and wraps each share under that human's three colors + optional passphrase + offline Prism Card secret. v4 has no passkey factor and no file container.

**v5** is the current **Human Wall 2.0** format (`tri-color-cipher/v5`, gate `prism-seal-human-gate/v2`, and single-share file `tri-color-file/v5`). It keeps v4's factors and adds an optional per-share **WebAuthn Passkey PRF** factor: a 32-byte PRF output from a passkey credential after browser user verification, folded into that share's KEK, with only the descriptor `{credentialId, salt, rpId}` stored in the packet/file. v5 adds single/quorum packets, v5 export pages, and single-share streaming `.pseal` files. v4 packets remain fully decryptable. Neither v4 nor v5 replaces v3: batch envelopes, migration, and rotation reject v4/v5; `rotate-file` accepts only v2/v3 and rejects v5. See [HUMAN-WALL.md](./HUMAN-WALL.md).

**v2** is legacy: PBKDF2-HMAC-SHA256 with 600,000 default iterations, 32-byte salt, AES-GCM-256, structured AAD, and no public ternary fingerprint, but no passphrase or Argon2id. **v1** is retained for decryption and migration only. None of v1–v5 has an independent third-party security audit.

## What is the Human Wall and what is a Prism Card?

The Human Wall is a "human gate", not a proof of humanity or an AI detector. A v4/v5 packet's payload is encrypted with a random 32-byte CEK; the CEK is split into up to 16 shares with threshold k, and each share is wrapped with AES-GCM-256 under a key derived from that human's three colors, optional passphrase, and offline Prism Card. A 1-of-1 packet is a single human; a quorum packet needs any k valid shares. v5 may additionally require a WebAuthn Passkey PRF for any share. v3 remains the default for ordinary content.

A **Prism Card** (`prism-card/v1`) is an offline possession factor generated with the platform CSPRNG: a random 20-byte (160-bit) secret encoded as a `PSPC1-…` card code (50 characters with hyphens: prefix + 9 groups of 4; 32 payload characters + a 4-character CRC32 checksum for typo detection, not security). The printable HTML card contains the printed code, a QR SVG, a public `PC-…` card ID, and 12 color/glyph swatches; the CLI can also write a card JSON. Card HTML, JSON, and QR all contain the secret code and must be kept offline. Manual code entry is case-insensitive and ignores spaces/hyphens; I/L/O are mapped by the Base32 decoder, but checksum comparison happens first, so substituting those letters for printed 1/0 digits in the payload normally fails checksum. In the web workbench, the active card is held only in page memory (not localStorage); refreshing/closing the page requires re-generating or re-importing. You can paste a code, import a card `.json/.html/.htm/.txt` file (≤ 2 MiB), or optionally scan the QR with the local camera (vendored jsQR; frames stay in the browser, camera permission required), with manual entry always available. Scanning stops after a successful decode and is not liveness. Prism Card semantics are unchanged in v5.

## What is the v5 passkey PRF factor, and how do I use it?

A v5 share may set `passkey` to `null` or `{credentialId, salt, rpId}`. The packet stores only that descriptor; the actual factor is a 32-byte **PRF output** (`prf.eval.first`) derived by a WebAuthn passkey credential with the stored 32-byte `salt`. In the browser workbench, passkey creation/use calls `navigator.credentials.create`/`get` with the PRF extension, requires a user gesture and user verification (`userVerification: "required"`, i.e. the authenticator's PIN/biometric), and requires `rpId === location.hostname` for decryption. The PRF output enters the share's key material as base64 (or JSON `null` when the share has no passkey); it is never stored in the packet, file, or export page. In the workbench single-packet panel, v5 is produced only when the v5 Passkey PRF checkbox is checked (the Human Wall checkbox without it produces v4); the workbench file panel can produce v5 card-only or v5+passkey files. The CLI cannot call WebAuthn, so it accepts a precomputed `--passkey-file passkey.json` (or `passkey`/`passkeyFile` in participant/credential JSON) with `{credentialId, salt, rpId, prf}` where `prf` is 32-byte standard base64. That file is a sensitive factor; handle it offline. The core checks the optional `credentialId` against the share descriptor and uses the 32-byte PRF, but does not verify origin or user verification itself.

## Is it really impossible for an AI to decrypt a v5 packet?

No. Do not rely on a claim that "AI can never decrypt". The design assumes a remote autonomous agent, scraper, or multimodal model does not possess the offline Prism Card, the human's colors/passphrases, and cannot obtain a matching passkey PRF after user verification. Under those assumptions it has no practical way to derive a share key from the packet alone; the card secret is 160 bits, the PRF output is 32 bytes (security depends on the authenticator's PRF implementation), and the color set remains ~2^69.42 entropy, so passphrase strength still matters. If the agent is given or finds the card code/colors/passphrase/PRF, photographs or exfiltrates the card, gets a synced passkey or compromised authenticator, controls the human's browser/device, or triggers a WebAuthn prompt that the user approves, the gate can be bypassed. There is no liveness check, attestation/trust policy, or proof of personhood, and JavaScript/UA gates are not security boundaries.

## Why does WebAuthn / passkey not work on 127.0.0.1, and why can't an exported page use my passkey?

WebAuthn RP IDs must be valid domain hostnames; `127.0.0.1` is rejected as an RP ID by WebAuthn. Use `localhost` or an HTTPS origin. Passkeys are bound to the origin/RP ID that created them. Exported v5 HTML pages are usually opened from `file://` or another origin, so they cannot call WebAuthn for the original passkey. For passkey-required shares, the page renders a `share-prf` input; obtain the 32-byte base64 PRF on the origin that created the passkey (the PrismSeal workbench at that origin) or via CLI/another WebAuthn PRF tool, then paste it into the page. Pasting a PRF into an untrusted page or extension exposes it; handle it offline and on a trusted page. The exported page does not embed the PRF, card code, passphrase, or plaintext.

## Are synced/cloud passkeys or attestation handled?

Synced passkeys may be copied across a user's devices by the platform/provider; v5 does not prevent that and does not require hardware binding. A synced passkey can therefore satisfy the passkey share on another device (with the user's UV), and it is not a guarantee of "one physical person". v5 does not verify authenticator attestation, AAGUID allow-lists, device trust, or any attestation policy. WebAuthn user verification is authenticator-local and is not a liveness check. A local agent can invoke WebAuthn and ask the user to approve; if the user approves, the PRF can be released. A leaked PRF output is a reusable 32-byte factor for that share.

## What if my Prism Card or passkey is photographed, copied, or lost?

- **Card photographed/copied/exfiltrated**: the card code is a bearer credential; a copy can supply the card secret. Treat that share as compromised. Replace the card and re-encrypt with new factors (v4/v5 have no rotation command: decrypt with the required shares, then create a new packet/file). Merely seeing the public card ID or swatches is not the same as having the card code, but the card prints all of them together.
- **Passkey/PRF leaked**: a leaked PRF is a reusable factor; together with the card, colors, and passphrase it unwraps the share without WebAuthn. Rotate by decrypting and recreating with a new passkey/salt/share. A compromised authenticator or synced-credential store can release the PRF.
- **Lost**: there is no recovery, escrow, or revocation. A 1-of-1 v4/v5 packet/file is unrecoverable without the required factors; a k-of-n packet can still be opened if k other valid shares remain. Back up cards/authenticators out of band and separately from the other factors (do not store card + colors + passphrase + PRF together online).

## How does k-of-n quorum work, and what are the caveats?

Encryption generates a random 32-byte CEK and splits it byte-wise with Shamir secret sharing over GF(2^8) using the AES polynomial `0x11b`: share i is the polynomial evaluated at x=i, for i=1..n (n≤16), with threshold k. Each share gets its own wrapped share, KDF, label, optional passphrase, and (v5) optional passkey descriptor; shares may use different Argon2id/PBKDF2 parameters within aggregate budgets (Argon2id Σ(m×t) ≤ 16,000,000 KiB-iterations; PBKDF2 Σiterations ≤ 64,000,000). Decryption tries each supplied credential only against its targeted share index (no all-shares KDF loop), and any k valid shares reconstruct the CEK; the implementation uses the first k valid shares by index. Fewer than k valid shares cannot reconstruct the CEK in the standard Shamir model, though the GF(2^8) code is compact and has not been formally verified or independently audited.

Caveats: k-of-n is a threshold of **valid shares**, not of distinct humans. One person holding k cards/passkeys can clear the gate, and k cardholders can collude by design. In v5, a passkey is optional per share; a quorum can decrypt with k valid shares that omit a passkey-required share unless the threshold/policy forces that share to be used (a particular share is in every k-subset only when k=n). Distribute one card/passkey per human and keep factors separate. Threshold/total, share labels, KDF parameters, passphrase modes, wrap metadata, passkey descriptors (credential ID, salt, rpId), and packet ID are public and authenticated, so do not put secrets in labels. There is no identity proof, liveness, attestation, revocation, or escrow. A quorum that cannot collect enough valid shares reports `Not enough valid human shares to decrypt this v5 packet (k of n required).` (or a card-required/passkey-required message when applicable); a 1-of-1 packet reports missing card/passphrase/passkey explicitly and otherwise gives a generic failure for wrong factors. In the browser workbench, quorum encryption/decryption sections remain v4-only; create v5 quorums with the CLI (`quorum-encrypt`) or core API, and decrypt them with the CLI (`decrypt --credential-file`), core API, or v5 exported HTML pages (pasting PRFs for passkey shares).

## Should I use v5, v4, or v3?

Use **v3** for ordinary packets, batches, `.pseal` files, rotation, and long-lived secrets unless you specifically want the Human Wall ceremony. Use **v5** when you want the Human Wall plus optional passkey user verification, and/or a single human-gated `.pseal` file. Use **v4** only for compatibility with existing v4 packets/flows; v4 packets remain decryptable. v5/v4 are not general security upgrades: they add bearer cards (and, for v5 passkey shares, synced/compromised authenticator and PRF-leakage concerns) to protect; v4/v5 packets have no batch/migrate/rotate support, v5 files are single-share only with no rotation, and nothing has been independently audited. If you use the Human Wall, plan card/passkey custody and backups, remember that copied cards or leaked PRFs are compromised, and keep the gate's assumptions in mind (see [HUMAN-WALL.md](./HUMAN-WALL.md)).

## Why is there no liveness check, and what about attestation / WebAuthn?

v5.0.0 implements L0–L3 (base cryptography, per-human colors/passphrase, offline Prism Card, k-of-n quorum) and a **partial L4**: an optional per-share WebAuthn Passkey PRF factor with authenticator-local user verification (`userVerification: "required"`) and browser-enforced RP ID/origin binding. It does **not** implement liveness/biometric gesture detection, hardware-wallet attestation, remote attestation, authenticator trust/attestation policy, or a proof of unique personhood. Tested PRF behavior uses Chrome headless via CDP with a virtual authenticator configured with `hasPrf: true`; real hardware/browser coverage is limited. Optional camera QR scanning just reads the printed card code; it is not liveness, and manual entry is always available. JavaScript gates and user-agent checks are not security boundaries.

## Can I use v4/v5 for files, batches, migration, or rotation?

- **v4**: no. v4 is a single-packet / quorum-packet format only. Batch envelopes, `.pseal` files, `migrateCollection`, and `rotateCollection` reject v4; there is no v4 `.pseal` container, batch schema, or rotation/migration path. To change v4 factors, decrypt with the required human shares and create a new v4 packet.
- **v5 packets**: single/quorum packets only; batch, `migrate`, and `rotate` reject v5. To change v5 factors, decrypt with the required human shares (and PRF) and create a new v5 packet.
- **v5 files**: yes, single human share only (`tri-color-file/v5`, magic `PRISMSEALFILEv5\n`, threshold=1, total=1). CLI `encrypt-file --format v5` requires a Prism Card and accepts optional `--passphrase` and `--passkey-file`; `decrypt-file` auto-detects v2/v3/v5; `rotate-file` rejects v5 (decrypt and re-encrypt manually). No quorum files, no resumable files, no v5 `migrate`/`rotate`.
- v4/v5 export pages, v4/v5 decrypt, v5 CLI single/quorum/file, and the workbench v5 single passkey and v5 single-share file flows are supported; the workbench quorum sections remain v4-only (v5 quorum uses the CLI or v5 exported pages). See [USAGE.md](./USAGE.md).

## Why are there mixed-color previews?

The local preview is the visual surface for the three entered colors. In v2 and v3, the public packet/file surface is derived from the actual KDF output plus random salt/IV; computing it for a guessed color set requires the full KDF cost (Argon2id by default in v3). It is not a cheap key verifier. In v4 and v5, `mixedColor` is derived from the random CEK plus `packetSalt`/IV using the version's domain (`PrismSeal:v4:surface|` or `PrismSeal:v5:surface|`), so it requires the required human factors (k shares for a quorum) and is not a cheap verifier for an individual share; it is bound by the payload AAD rather than recomputed at decryption.

## Is v1 still safe?

No. v1 publishes `triFingerprint` and `mixedColor`, which reduce the offline search from about 2^69.42 color triples to thousands of candidates in reproduced samples. Do not use v1 for new secrets. Migrate existing v1 artifacts with `node cli.js migrate ...`; treat old v1 exported pages as compromised if they protect something important.

## Does input order matter?

No. PrismSeal sorts the three colors into a canonical set before key derivation. Passphrases are Unicode NFC-normalized, so canonically equivalent input derives the same key. In v4/v5, each share's colors and passphrase are canonicalized independently. Passkey descriptor fields/PRF are not reordered.

## Is there an optional passphrase? How does it work?

Yes, in v3, and per share in v4/v5. A passphrase is a string (Unicode NFC-normalized, max 1024 characters). Empty or omitted means no passphrase (`hasPassphrase: false`); any non-empty string sets `hasPassphrase: true`, and decryption then requires the same passphrase. It is never stored in artifacts, and a missing or wrong passphrase fails decryption (a supplied passphrase is ignored when the artifact or that v4/v5 share does not require one). A strong passphrase adds a real fourth secret; a weak one adds little to the ~69-bit color space. All packets in a v3 batch must share the same passphrase mode, and the batch MAC also depends on the passphrase when present. In v4/v5 there is no top-level `hasPassphrase`: each share has its own `hasPassphrase`, so one quorum can mix passphrase-protected and passphrase-free shares; a 1-of-1 packet/file missing its required passphrase reports an explicit error. The v5 passkey factor is independent of the passphrase.

## Why Argon2id, and when is PBKDF2 used?

Argon2id is the v3 default because it is memory-hard (m=19456 KiB, t=2, p=1 by default; memory 19456–262144 KiB, iterations 2–10, parallelism 1–4). The PBKDF2-HMAC-SHA256 fallback is explicit (KDF `pbkdf2`/`pbkdf2-sha256`, 600,000–2,000,000 iterations, default 600,000) and uses WebCrypto; it is not memory-hard and is never selected automatically. Both derive a 256-bit key from the same v3 key material with a fresh 32-byte salt and 12-byte IV. Argon2id comes from a vendored MIT-licensed `@noble/hashes` 2.5.1 subset and is pure JavaScript, so it is slower than native implementations and allocates memory proportional to `m`. v4 uses the same KDF bounds per share; v5 uses the same bounds with v5 key material (including the optional PRF); mixed KDFs are allowed with per-share 32-byte salts and aggregate gate budgets (Argon2id Σ(m×t) ≤ 16,000,000 KiB-iterations; PBKDF2 Σiterations ≤ 64,000,000, the latter non-binding under the ≤16-share × 2,000,000 current maximum). Each v4 data share derives a 32-byte KEK from its own color set + optional passphrase + card secret; each v5 share additionally includes the base64 PRF output or `null`.

## Why upgrade from v2 to v3?

v3 adds Argon2id as the default KDF (raising offline guessing cost), an optional fourth-secret passphrase, a streaming chunked file container (up to 16 GiB, bounded by chunk count), v3 batch splitting, authenticated KDF parameters and passphrase mode, and color/passphrase rotation. `migrate` re-encrypts v1/v2 artifacts as v3 with fresh randomness (already-v3 artifacts are verified and reused unless forced or overridden). v2 remains decryptable, but it has no passphrase or Argon2id and should be migrated for new protection.

## Can I reuse one tri-color set for many messages?

Yes. Each packet gets a fresh salt, IV, and ciphertext, and v3 derives a fresh per-packet key with the optional passphrase. Batch mode packages independent packets and adds an authenticated batch envelope. v4/v5 use a fresh random CEK, `packetSalt`, IV, per-share salts, and per-share wrapped shares for each packet, so reusing a color set/card across v4/v5 packets does not reuse the CEK; however, if a card, passkey/PRF, or credentials are exposed, the affected shares are compromised — create new packets with new factors (there is no v4/v5 rotate command). A v5 passkey PRF is deterministic for the same credential+salt; use a fresh salt when creating a new share so a leaked old PRF does not directly apply. Old ciphertext copies remain decryptable under the old credentials until destroyed.

## Can exported HTML pages decrypt without the main app?

Yes. Export pages are self-contained and include a validated embedded packet plus a decrypt runtime supporting v1, v2, v3, v4, and v5 packets. v3 pages inline the vendored Argon2id runtime (about 130 KB) and show a passphrase input only when the packet requires one. v1 and v2 pages are self-contained without the Argon2id runtime; v1 pages show a legacy warning and v2 pages show a legacy migration note. v4 pages use a separate layout: inline Argon2id runtime plus v4 decrypt runtime (about 174–175 KB measured), one credential section per share with colors, optional passphrase, and Prism Card code inputs, letting the user fill any k shares; no external assets or QR libraries are loaded, and card codes are not embedded in the page. v5 pages use a dedicated layout with the inline Argon2id runtime and v5 decrypt runtime, one section per share with colors, optional passphrase, Prism Card code, and — for passkey-required shares — a `.share-prf` base64 input plus the credential ID/`rpId` note. Exported pages cannot call WebAuthn (origin-bound), so the user must paste a PRF obtained on the matching origin or via CLI/other tool. The page does not embed card codes, passphrases, plaintext, or PRF output. PRF inputs are sensitive; use a trusted page.

## What is a `.pseal` file?

A PrismSeal file container. v3 uses magic `PRISMSEALFILEv3\n`, a public header (KDF parameters, random salt/IV, derived surface, packet ID, chunk size), and encrypted records: record 0 holds metadata (title, filename, MIME type, timestamp) and records 1..N hold file chunks. Filename, MIME type, title, timestamp, and content are not public. v3 files can be up to 16 GiB with streaming APIs (also limited by 16,384 chunks × chunkSize; default 1 MiB chunks; empty files supported). Legacy v2 `.pseal` files remain decryptable (64 MiB limit). v5 `.pseal` files (`PRISMSEALFILEv5\n`) are single-human-share human-gated containers: the public header contains gate v2 (one share, including the optional passkey descriptor), packetSalt/IV, surface, `fileId`, and chunk size — no filename — and each record is authenticated with v5 chunk AAD; the file requires the Prism Card, optional passphrase, and optional passkey PRF. v5 files are single share only, up to 16 GiB / 16,384 chunks, not resumable, and `rotate-file` rejects them.

## How large can encrypted files be?

v3 and v5 support plaintext files up to 16 GiB with `chunkSize` from 64 KiB to 4 MiB (default 1 MiB), but at most 16,384 data chunks, so the effective limit is `min(16 GiB, 16,384 × chunkSize)` (for example 1 GiB at 64 KiB chunks). The streaming APIs (`createFileEncryptor`/`createFileDecryptor` for v3, `createFileEncryptorV5`/`createFileDecryptorV5` for v5, used by the CLI file commands and the browser file mode) process chunks incrementally; the in-memory helpers `encryptFileBytes`/`decryptFileBytes` hold the whole file in memory, so prefer streaming for large files. Legacy v2 `.pseal` files are limited to 64 MiB. v4 is not a file format: a v4 packet's ciphertext is at most 64 MiB (plaintext at most 64 MiB − 16 bytes in UTF-8); v5 packets have the same packet limits.

## How do I rotate the colors or passphrase?

Use `rotateCollection()` in the core or the CLI `rotate` (packets, batches, exported pages) and `rotate-file` (v2/v3 `.pseal` containers). It requires the old colors and old passphrase (if any), verifies source MACs, and re-encrypts every item as v3 with the new colors and new passphrase and fresh randomness. The new color set may equal the old one, so you can change only the passphrase (or add/remove it); you can also change colors while keeping the passphrase. Batches are split by the 20-item and KDF-budget rules. Rotation cannot help if you have lost the old credentials, and it does not delete or invalidate old ciphertext copies. v4/v5 packets are rejected by `migrate` and `rotate`; `rotate-file` rejects v5. Decrypt v4/v5 with the required human shares (and PRF) and create a new packet/file (new card/passkey/factors as needed).

## What about batch/migrate/rotate and bare arrays with v4/v5?

- Batch envelopes: v4/v5 packets are rejected by `buildBatchEnvelope`/`validateBatchEnvelope`; CLI `batch --format v4/v5` fails. Bare packet arrays accept only legacy v1 packets or arrays of signed batch envelopes; bare v2/v3/v4/v5 packet arrays are rejected.
- `migrate` and `rotate` target/verify v3 and reject v4/v5 packets with a clear error; there is no v4/v5 migration or rotation for packets or files.
- `rotate-file` supports v2/v3 only and rejects v5 with `rotate-file does not support v5 human-gate containers yet...`; decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format v5`.
- v5 files claiming more than one share in the header are rejected (`v5 file containers support a single human share only.`). There are no v5 quorum files, resumable files, or v5 batch envelopes.

## Can I overwrite output files by accident?

No. All CLI commands refuse to overwrite existing outputs unless you pass `--force`.

## Is this a replacement for enterprise secret management?

No. PrismSeal is a client-side application-layer container, not an independently audited enterprise key management platform. Three colors have only about 2^69.42 possible sets; treat them as a passphrase-like secret, and use a strong optional passphrase for high-value data. The v4/v5 Human Wall adds an offline Prism Card and k-of-n quorum, and v5 optionally adds WebAuthn Passkey PRF user verification. But the card is a bearer credential, a leaked PRF is a reusable factor, synced passkeys may replicate, one human holding k cards/passkeys defeats the distinct-person intent, there is no liveness/attestation/trust policy, and no independent third-party security audit has been performed for v1–v5. It is a human gate, not proof of humanity or an AI detector.

## What happens if I lose the original three colors, passphrase, card, or passkey?

The encrypted content becomes unrecoverable without the required factors. There is no recovery, escrow, or backdoor. Rotation requires the old colors and old passphrase; if they are lost, rotation and decryption fail. For v4/v5, losing the Prism Card (or a share's colors/passphrase, or a passkey/PRF) removes that share: a 1-of-1 packet/file is unrecoverable, while a k-of-n quorum may still open if k other valid shares remain. Back up cards and credentials out of band, and do not store card + colors + passphrase + PRF together in one online place. A v5 passkey PRF is deterministic for the credential+salt; losing the passkey/PRF for a share means that share cannot be unwrapped.

## Has PrismSeal been audited?

No independent third-party security audit has been performed for v1, v2, v3, v4, or v5. The v2-era report ([ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md)) is an internal review/self-assessment, not a substitute for an independent audit; v3 and the v4/v5 Human Wall (Prism Card, v5 passkey/PRF handling, WebAuthn/UV/origin binding, GF(2^8) sharing, quorum handling, export pages, v5 file format, QR vendor code/UI path) have not been independently audited or formally verified either. Release artifacts include SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), which checks artifact integrity and provenance, not code security.

## Can batch export produce one ZIP file instead of many separate downloads?

Yes. Batch mode supports ZIP export that bundles the batch envelope JSON together with all standalone HTML pages. ZIP filenames are UTF-8 flagged and traversal-checked. Batch mode only produces v3 content; v4/v5 human-gate artifacts are not batchable.

## How do I run the tests?

```bash
npm test
npm run validate
npm run build
npm run smoke:browser
```

`smoke:browser` needs Node.js 22+ and a Chrome/Chromium/Edge executable. Set `CHROME_PATH` to choose one. To check a release artifact set, run `npm run release:verify -- --dir dist --public-key release/public-key.pem --require-signature`.

`npm test` includes the v4 and v5 suites; you can run only them with `node --test tests/v4.test.mjs` and `node --test tests/v5.test.mjs`. See CI for the latest test count.

## Can I publish PrismSeal on GitHub Pages?

Yes. The repository includes a GitHub Pages workflow and a static build script.
