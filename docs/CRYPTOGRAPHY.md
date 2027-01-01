# Cryptography Notes

## Purpose

This document explains the PrismSeal v4 "Human Wall" human-gate design, the v3 cryptographic design (still the default for ordinary packets, batches, and files), and the legacy v1/v2 compatibility paths. It is a design note, not a formal security proof. **No independent third-party security audit has been performed** for v1, v2, v3, or v4; the v2-era analysis in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) is an internal review/self-assessment, not a substitute for an independent audit. See [HUMAN-WALL.md](./HUMAN-WALL.md) for the design rationale and honest limits, [THREAT_MODEL.md](./THREAT_MODEL.md) for the threat model, and [SCHEMA.md](./SCHEMA.md) for exact field layouts.

## Version Status

| Format | Status | Use |
| --- | --- | --- |
| `tri-color-cipher/v4` (gate `prism-seal-human-gate/v1`) | Current (opt-in Human Wall) | Single-card and k-of-n quorum human-gate packets only; not batches, files, migration, or rotation |
| `tri-color-cipher/v3`, `tri-color-cipher-batch/v3`, `tri-color-file/v3` | Current (default) | All ordinary single packets, batches, and file sealing |
| `tri-color-cipher/v2`, `tri-color-cipher-batch/v2`, `tri-color-file/v2` | Legacy (decrypt-compatible; migrate to v3) | Existing artifacts only; migrate or rotate to v3 |
| `tri-color-cipher/v1`, `tri-color-cipher-batch/v1` | Legacy decrypt-only | Existing packets/pages only; migrate before reuse |

**v3 remains the default** for ordinary packets, batches, `.pseal` files, and export pages. v4 is an opt-in "human gate" for single packets and quorum packets; it is deliberately rejected by batch, file, migration, and rotation paths. **Do not create new secrets with v1.** Its public `triFingerprint` and `mixedColor` fields collapse the color-key search space (see "Legacy v1 Weakness"). v2 is also legacy: it has no optional passphrase, no Argon2id, and no streaming file container. Use v3 for new ordinary secrets, use v4 only when a human-gate/human-quorum ceremony is intended, and migrate v1/v2 artifacts.

## Input Secret

PrismSeal uses three distinct user-provided color values, plus an optional fourth-secret passphrase in v3.

### Colors

Each value is normalized to uppercase `#RRGGBB`; `#RGB` shorthand is expanded. The three colors must be distinct and are sorted numerically by RGB integer value:

```text
C1 < C2 < C3
```

This makes the key set order-independent while preserving the requirement that all three colors match exactly. Each color is converted from its 24-bit RGB integer into a 16-digit base-3 string; the three segments joined by `-` form the 48-trit ternary skeleton.

The number of distinct unordered three-color sets is `C(2^24, 3) ≈ 2^69.42` (about 7.9 × 10^20). That is the hard entropy ceiling of the three-color secret. Treat the color set like a passphrase, not a 128-bit key.

### Optional Passphrase (v3)

A passphrase is an optional string, Unicode NFC-normalized before use, at most 1024 characters. An empty or omitted passphrase means "no passphrase" (`hasPassphrase: false` on the artifact). A non-empty passphrase gives `hasPassphrase: true`, and decryption then requires the same passphrase. The passphrase is never stored in the artifact; a missing or wrong passphrase fails decryption. Because input is NFC-normalized before entering key material, canonically equivalent strings derive the same key. Passphrase strength matters: a weak passphrase adds little to the ~69-bit color space.

### Human Wall Factors (v4)

v4 keeps the three colors and optional passphrase, and adds an offline possession factor, the **Prism Card**:

- **Prism Card secret**: 20 random bytes (160 bits) from `crypto.getRandomValues`, never stored in the v4 packet. It is printed as a card code (see "Prism Card Format" below). Any copy of the card code is a bearer credential: photographing, copying, or exfiltrating the card compromises that factor.
- **Per-share credentials**: every human share has its own three colors, its own optional passphrase, and its own Prism Card secret. These are never stored in the packet; only KDF parameters, passphrase mode, labels, and wrapped material are public.
- **No liveness, WebAuthn, or hardware binding**: v4.0.0 does not implement L4 presence/hardware attestation. Camera QR scanning in the workbench, where available, is only a local convenience for reading the card code, not a biometric check. JavaScript gates/user-agent checks are not security boundaries. See [HUMAN-WALL.md](./HUMAN-WALL.md).

## v3 Key Material and Key Derivation

Key material is a JSON array string:

```text
JSON.stringify(["PrismSeal:key-material", "v3", C1, C2, C3, triSkeleton, passphrase])
```

`C1..C3` are canonical uppercase colors, `triSkeleton` is the 48-trit skeleton, and `passphrase` is the NFC-normalized string (`""` when absent). The domain prefix separates v3 material from legacy v2 (`PrismSeal:v2|...`) and v1 (`TriColorCipher:v1|...`).

v3 defaults to Argon2id:

- memory `m = 19456 KiB` (~19 MiB), iterations `t = 2`, parallelism `p = 1`, output `dkLen = 32` bytes (256 bits).
- Accepted range: `memoryKiB` 19456–262144 KiB, `iterations` 2–10, `parallelism` 1–4, with `memoryKiB ≥ 8 × parallelism`.
- A random 32-byte salt is generated per packet, batch item, or file; a random 12-byte IV is generated per packet or file.

An explicit PBKDF2-HMAC-SHA256 fallback is available (`kdf.name = "pbkdf2-sha256"`):

- iterations 600,000–2,000,000, default 600,000; output 256 bits with the same 32-byte salt.
- It uses the same v3 JSON key material and must be selected explicitly (`kdf: "pbkdf2"` or `"pbkdf2-sha256"`); it is never chosen automatically. PBKDF2 is not memory-hard and uses WebCrypto.

Implementation:

- Argon2id is the vendored MIT-licensed subset of `@noble/hashes` 2.5.1 in `vendor/noble-hashes/` (`argon2.js`, `blake2.js`, `_blake.js`, `_md.js`, `_u64.js`, `utils.js`; license in `vendor/noble-hashes/LICENSE`). `shared/argon2-runtime.js` is the same runtime bundled as a string by `scripts/vendor-argon2.mjs` for self-contained export pages. The project has no npm runtime dependencies.
- PBKDF2 fallback, AES-GCM, HMAC, and SHA-256 use the platform Web Crypto API (browser WebCrypto; Node's WebCrypto in the CLI).
- Argon2id test vector: password `"password"`, salt `"somesalt12345678"` (a 16-byte test salt), `m = 19456`, `t = 2`, `p = 1`, `dkLen = 32` → `0c4c0b6db219194b6006e078818a24eabea136f7af619a31930310e7f2d749a5`; cross-checked against hash-wasm.

The 256-bit output is imported as a non-extractable AES-GCM-256 key with only encrypt or decrypt usage. Encryption uses AES-GCM with a random 12-byte IV and a 128-bit tag (ciphertext || tag; padded base64 in JSON packets, raw framing in `.pseal` files).

## v3 Public Surface and Packet ID

- `packetId = first 16 lowercase hex chars of SHA-256("PrismSeal:v3:packet-id|" + base64(salt) + "|" + base64(iv))`. It depends only on public random material and is not a key verifier.
- `mixedColor` is derived from `SHA-256("PrismSeal:v3:surface|" + rawKey + "|" + salt + "|" + iv)` (raw key/salt/IV bytes between the ASCII prefix and separators). The first three digest bytes map to `48 + (byte % 112)` per RGB channel (range 48..159) and are formatted as uppercase `#RRGGBB`. `lightTone` and `darkTone` are presentation-only tints (`mixWithWhite(mixedColor, 0.28)` and `mixWithBlack(mixedColor, 0.5)`).

Computing `mixedColor` for a guessed key set requires the full Argon2id/PBKDF2 derivation, so the 24-bit surface is not a cheap pre-filter. Decryption does not recompute it; it is bound through AAD, so changing it invalidates AES-GCM authentication.

## v3 Authenticated Data

AAD is a compact JSON array, so field boundaries are unambiguous. For packets, v3 binds the version, KDF parameters, passphrase mode, title, timestamp, surface, packet ID, and IV:

```text
Argon2id:
["PrismSealAAD","v3","packet","tri-color-cipher/v3","argon2id",salt,memoryKiB,iterations,parallelism,null,hasPassphrase,title,createdAt,mixedColor,packetId,iv]

PBKDF2 fallback:
["PrismSealAAD","v3","packet","tri-color-cipher/v3","pbkdf2-sha256",salt,null,iterations,null,null,hasPassphrase,title,createdAt,mixedColor,packetId,iv]
```

`salt` and `iv` are the stored base64 strings. Changing title, timestamp, colors, packet ID, KDF parameters, passphrase mode, IV, or ciphertext causes authentication to fail. Decryption failures from wrong keys/passphrases and tampered ciphertext/AAD share generic messages.

Validation rejects unsupported packet versions, malformed KDF objects, out-of-range parameters, salts that are not 32 bytes, IVs that are not 12 bytes, invalid base64, non-`#RRGGBB` colors, malformed packet IDs, missing or oversized fields, empty titles, and invalid dates.

## v3 Batch Envelopes

Every item is an independent v3 packet with its own salt, IV, KDF derivation, and ciphertext. A v3 batch envelope adds:

```json
{
  "version": "tri-color-cipher-batch/v3",
  "batchTitle": "...",
  "createdAt": "...",
  "itemCount": 2,
  "batchId": "<16 hex>",
  "batchSalt": "<base64 of 32 bytes>",
  "batchMac": "<base64 of 32 bytes>",
  "packets": []
}
```

- Limits: 1–20 items, all v3, all sharing the same `hasPassphrase` mode and the same KDF policy (`argon2id|memoryKiB|iterations|parallelism` or `pbkdf2-sha256|iterations`).
- Work budget: Argon2id `Σ(memoryKiB × iterations) ≤ 1,000,000` KiB-iterations; PBKDF2 fallback `Σ(iterations) + 600,000 ≤ 32,000,000`. Inputs that exceed the budget are rejected before bulk derivation. A single high-cost Argon2id packet (for example maximum memory and iterations) can exceed the batch budget and cannot be batched.
- `batchId` = first 16 lowercase hex chars of `SHA-256("PrismSeal:v3:batch-id|" + packetIds.join("|"))`. It is included in the MAC.
- The batch MAC key is derived by PBKDF2-HMAC-SHA256 with 600,000 iterations and a random 32-byte `batchSalt` over:
  `JSON.stringify(["PrismSeal:v3:batch-mac", C1, C2, C3, triSkeleton, passphrase])`.
- `batchMac` = HMAC-SHA256 over `JSON.stringify(["PrismSealBatchMAC","v3", batchTitle, createdAt, itemCount, batchId, kdfPolicyKey, hasPassphrase, orderedPacketIds])`, where `kdfPolicyKey` is `argon2id|memoryKiB|iterations|parallelism` or `pbkdf2-sha256|iterations`.

The MAC authenticates the batch title, timestamp, count, batchId, KDF policy, passphrase mode, membership, and order; adding, removing, reordering packets, changing the KDF policy across all packets, or flipping the passphrase mode invalidates it. Each packet still authenticates its own title and ciphertext. Batch MAC verification runs before packet decryption; `migrate`/`rotate` also decrypt every packet before reporting an already-v3 batch as verified/reused. For v3 packets with `hasPassphrase: true`, the passphrase is required for the batch MAC key; with `hasPassphrase: false`, the empty-string passphrase is used.

When a v3 batch must be split (item limit or KDF budget), `migrateCollection` and `rotateCollection` create multiple v3 envelopes: titles gain ` Part N` (N starting at 1), with sanitized directory names kept unique within the 64-character limit, and CLI file outputs use `.part-N` suffixes. Each part is independently signed and budget-checked.

Legacy limits remain: v2 batches allow 50 items and 32,000,000 combined PBKDF2 iterations (including the 600,000-iteration batch MAC); v1 batches allow 200 items and 50,000,000 iterations and have no MAC. Bare JSON arrays are accepted only for legacy v1 packets or for arrays of signed batch envelopes (v1/v2/v3 envelopes, each validated and MAC-verified independently, at most 200 packets total, duplicate packets rejected, aggregate PBKDF2 work ≤450,000,000 iterations and aggregate Argon2id work ≤200,000,000 KiB-iterations); bare v2 and v3 packet arrays are rejected because they would bypass `batchMac`. Multi-part JSON arrays produced by `migrate`/`rotate` are therefore re-consumable by `decrypt`, `migrate`, and `rotate`.

## v3 File Containers (`.pseal`)

A v3 `.pseal` container is a streaming, chunked format:

```text
magic "PRISMSEALFILEv3\n" (16 bytes)
4-byte big-endian header length
header JSON:
  {version:"tri-color-file/v3", kdf, hasPassphrase, iv, mixedColor, lightTone, darkTone, packetId, chunkSize}
records, each: 4-byte big-endian ciphertext length + AES-GCM ciphertext (incl. 16-byte tag)
  record 0: metadata (kind "meta", index 0, isFinal false)
  records 1..N: data chunks (kind "data", index 0..N-1, isFinal true only on the last)
```

- The public header carries only KDF parameters, random salt/IV, derived surface colors, packet ID, and `chunkSize`; no filename, title, MIME type, or created time. Record 0's plaintext is UTF-8 JSON metadata `{title, filename, mimeType, createdAt}`.
- Limits: plaintext file up to 16 GiB, additionally bounded by 16,384 chunks × `chunkSize`; `chunkSize` 64 KiB–4 MiB (default 1 MiB); header JSON and metadata plaintext each ≤ 16 KiB. An empty file has one empty final data record.
- Nonce: the 12-byte base IV with its last 4 bytes XORed with the big-endian record counter (metadata counter 0; data record counter `1 + index`). Counter values are unique within the container (1..16384).
- AAD for each record:
  `["PrismSealAAD","v3","chunk","file", version, kdf.name, kdf.salt, memoryKiB_or_null, iterations, parallelism_or_null, null, hasPassphrase, packetId, mixedColor, lightTone, darkTone, iv, chunkSize, kind, index, isFinal]`
  (the PBKDF2 fallback uses `null` for Argon2-only slots, and `salt`/`iv` are the stored base64 strings).
- Each record is independently authenticated; binding kind, index, and `isFinal` to the AAD (and the ciphertext to the nonce) rejects reordering, duplication, truncation, trailing bytes, and a missing final record. The decryptor requires a metadata record followed by ordered data records ending in a final data record, and rejects missing metadata/data records, wrong order or indices, and wrong key/passphrase/tampering.
- Streaming APIs: `createFileEncryptor(colors, options)` returns `{header, headerBytes, packetId, chunkSize, encryptRecord(kind, index, isFinal, plaintext)}`; `createFileDecryptor(header, colors, options)` returns `{header, chunkSize, packetId, decryptRecord(kind, index, isFinal, framedRecord)}`. Framed records are `4-byte BE ciphertext length + ciphertext + tag`. `encryptFileBytes` and `decryptFileBytes` are in-memory helpers: encryption defaults to v3 (`version: "v2"` writes the legacy container), and decryption dispatches on the magic, accepting v2 and v3. The helpers buffer the whole file in memory; use the streaming APIs for large files.

Legacy v2 `.pseal` containers (`PRISMSEALFILEv2\n`, exact 16-byte magic) remain decryptable: header `{version:"tri-color-file/v2", iterations, salt, iv, mixedColor, lightTone, darkTone, packetId}`; a single AES-GCM ciphertext over `4-byte metadata length + metadata JSON + raw bytes`; AAD `["PrismSealAAD","v2","file", version, mixedColor, packetId, iterations]`; 64 MiB limit (`MAX_FILE_BYTES`), 16 KiB header/metadata limit. v1 has no file container.

## Migration and Rotation

- `migrateCollection` targets v3. It verifies batch MACs and decrypts source packets with the original colors (plus the passphrase for v3 input), then re-encrypts legacy v1/v2 content as v3 with fresh salt, IV, timestamp, and packet ID. Already-v3 input is verified and reused unless `force` is set or a title/prefix override requires a rebuild. Batches are split into multiple v3 envelopes by the 20-item and KDF-budget rules (titles gain ` Part N`; CLI outputs use `.part-N`).
- `rotateCollection(source, oldColors, newColors, options)` always decrypts with the old colors and old passphrase, verifies the source MAC (v2/v3), and re-encrypts every item as v3 with the new colors and new passphrase using fresh randomness and the same splitting rules. The new color set may equal the old one, which allows passphrase-only rotation; passphrases can be added, changed, or removed. Rotation re-encrypts only the artifacts passed to it — old ciphertext copies remain decryptable under the old credentials, and the old passphrase/ciphertext cannot be revoked retroactively. No recovery or escrow exists.
- **v4 is out of scope for migration and rotation.** Both `migrateCollection` and `rotateCollection` reject v4 packets with a clear error; CLI `migrate`/`rotate` do the same through the core, and there is no v4 `rotate-file` path. To change v4 factors, decrypt with the required human shares and create a new v4 packet. Old v4 ciphertext copies remain decryptable under the old factors until destroyed.

## v4 Human Wall (tri-color-cipher/v4)

### Scope

v4 is an opt-in, single-packet / quorum-packet format. It is accepted by `encryptPacket(..., {version:"v4", ...})` (1-of-1), `encryptQuorumPacket(...)` (k-of-n), `decryptPacket`, `decryptCollection`, `buildExportPage`, the CLI single/quorum encrypt/decrypt commands, and the web workbench Human Wall panel. It is **rejected** by `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText`, bare packet arrays in `resolvePacketCollection`, `migrateCollection`, and `rotateCollection`. CLI `batch` rejects `--format v4`; CLI `encrypt-file` accepts only v2/v3; CLI `migrate`/`rotate` reject v4 via the core. There are no v4 batches, no v4 `.pseal` files, and no v4 rotation/migration.

A v4 packet has exactly these fields (no top-level `kdf`, `hasPassphrase`, `salt`, `iterations`, or `triFingerprint`):

```text
version:"tri-color-cipher/v4", title, createdAt,
gate:{schema:"prism-seal-human-gate/v1", threshold, total,
      shares:[{index:1..total, label, kdf:{name,salt,...}, hasPassphrase,
               wrapIv, wrappedShare}]},
packetSalt, iv, mixedColor, lightTone, darkTone, packetId, cipherText
```

`gate.total` is 1–16; `gate.threshold` is 1..total; shares are ordered by index 1..total. Each share's `kdf` uses the v3 KDF shapes and bounds: Argon2id `{name, salt, memoryKiB, iterations, parallelism}` (memory 19456–262144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism) or PBKDF2-SHA256 `{name, salt, iterations}` (600,000–2,000,000), with a 32-byte salt. The aggregate gate budget is Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`; both are validated. Mixed Argon2id/PBKDF2 shares are allowed within those budgets. (With the current 16-share cap and 2,000,000 per-share PBKDF2 maximum, the PBKDF2 aggregate can reach at most 32,000,000; the 64,000,000 check is therefore not binding today. The Argon2id budget can bind.) Labels are non-empty, at most 64 characters, and contain no C0 control characters or DEL.

### Prism Card Format (prism-card/v1)

`shared/prism-card.js` implements the offline card:

- **Secret**: 20 bytes (160 bits).
- **Code**: Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`) of the 20-byte secret (32 characters), followed by a 4-character checksum, formatted as `PSPC1-` + 9 groups of 4. Total length is 50 characters with hyphens; the compact form has 36 data characters after `PSPC1` (32 payload + 4 checksum).
- **Checksum**: `crc32(payloadChars) & 0xFFFFF`, encoded as four 5-bit Base32 characters (high 5 bits first). It detects typos; it is not a cryptographic integrity or security check.
- **Parsing/normalization**: manual input is uppercased and spaces/hyphens are ignored; `PSPC1` prefix, 36-character length, allowed alphabet (including `I`/`L`/`O` in the raw check), and checksum are validated. The Base32 decoder maps `I`/`L` → `1` and `O` → `0`, but the checksum is compared before that mapping; substituting those letters for printed digits in the payload normally fails the checksum. Users should enter the printed code (case/spacing flexible).
- **Card ID**: `"PC-"` + uppercase hex of the first 4 bytes of `SHA-256("PrismSeal:prism-card:id|" + base64(secret))`. It is a public label (32 bits), not a key verifier and not guaranteed unique.
- **Swatches**: 12 human-verification swatches derived from `SHA-256("PrismSeal:prism-card:visual|" + base64(secret))`. For index `i` 0..11: `r = 32 + digest[(i*3)%32] % 192`, `g = 32 + digest[(i*3+1)%32] % 192`, `b = 32 + digest[(i*3+2)%32] % 192`, and glyph `PRISM_CARD_GLYPHS[digest[(i*5+7)%32] % 12]`. They aid visual verification and accessibility; they are not an additional secret or key beyond the card code.
- **Card page/JSON**: `buildPrismCardPage` produces a script-free HTML page with the printed code, QR SVG (vendored `qrcode-generator` 2.0.4, error-correction level M), swatches, card ID, and offline warning. The card JSON contains `{schema, id, label, code, swatches, createdAt}`. Both the HTML and JSON contain the secret card code and must be kept offline. The CLI stdout summary never prints the code.
- **QR scanning**: the workbench optionally scans the card QR with vendored `jsQR` 1.4.0 as a classic script; frames stay local in the browser, and manual code entry is always available. Scanning is convenience, not liveness or a biometric.

### Key Hierarchy and Key Wrapping

1. Generate a random 32-byte **content encryption key (CEK)** per packet.
2. Split the CEK into `total` Shamir shares with threshold `threshold` (see "Shamir Secret Sharing" below).
3. For each share:
   - Generate a fresh 32-byte KDF salt and 12-byte `wrapIv`.
   - Resolve that share's Argon2id or PBKDF2 configuration under the v3 bounds; per-share configurations may differ.
   - Derive the 32-byte key-encryption key (KEK) from:

     ```text
     JSON.stringify(["PrismSeal:key-material","v4",C1,C2,C3,triSkeleton,
                     normalizePassphrase(passphrase),base64(cardSecret)])
     ```

     where `C1<C2<C3` are the canonical uppercase colors, `triSkeleton` is the 48-trit skeleton, `passphrase` is NFC-normalized (empty string when absent/not required), and `base64(cardSecret)` is the standard base64 of the 20-byte Prism Card secret. The domain prefix and version separate v4 material from v2/v3/v1.
   - Wrap the 32-byte share with AES-GCM-256 using the KEK, `wrapIv`, and the share wrap AAD. `wrappedShare` is base64 of 48 bytes: 32-byte encrypted share + 16-byte GCM tag.
4. Generate a fresh 32-byte `packetSalt` and 12-byte payload `iv`.
5. Derive the public surface and `packetId` (below).
6. Encrypt the UTF-8 plaintext with AES-GCM-256 under the CEK, using the payload `iv` and payload AAD. `cipherText` is base64 of ciphertext || 16-byte tag.

Passphrase handling is per share: `gate.shares[i].hasPassphrase` is `true` when the share was encrypted with a non-empty passphrase; decryption requires it for that share. When `hasPassphrase` is false, the effective passphrase is the empty string and any supplied passphrase for that share is ignored. Missing-card and missing-passphrase errors are described under "v4 Decryption and Failure Behavior".

### Shamir Secret Sharing over GF(2^8)

The 32-byte CEK is split byte-position-wise using Shamir secret sharing over GF(2^8) with the AES irreducible polynomial `0x11b` (multiplication reduces with `0x1B`). For each byte position, the constant term is the CEK byte and coefficients for degrees 1..k−1 are random bytes from the platform CSPRNG (`crypto.getRandomValues`). Share `i` (`i = 1..n`) is the polynomial evaluated at `x = i`. Reconstruction uses Lagrange interpolation at `x = 0` with any k distinct indexes; more than k valid shares are not needed (the implementation takes the first k valid shares by index). For `k = 1`, no random coefficients are generated and every share equals the CEK, so any one share suffices by design.

In the standard secret-sharing model, fewer than k shares reveal no information about the CEK. This implementation is compact and directly written; it has **not** been formally verified or independently audited. GF inverse uses exponentiation (`x^254`), so duplicate indexes are rejected.

### v4 Authenticated Data

v4 uses structured JSON AAD with stored base64 strings. KDF AAD fields reuse the v3 layout:

```text
Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2:   [name, salt, null, iterations, null, null]
```

**Share wrap AAD** (`context = "share"`):

```json
["PrismSealAAD","v4","share",packetId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv]
```

**Payload AAD** (`context = "packet"`):

```json
["PrismSealAAD","v4","packet","tri-color-cipher/v4",title,createdAt,packetId,packetSalt,iv,mixedColor,lightTone,darkTone,gate.schema,gate.threshold,gate.total,[[share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,share.wrappedShare],...]]
```

In the last field, the shares are in their validated index order 1..total, and each inner array is the share descriptor. `wrappedShare` is not inside the share wrap AAD (it is the ciphertext being authenticated by GCM), but it is committed by the payload AAD along with every other share descriptor. As a result, changing `title`, `createdAt`, `packetId`, `packetSalt`, `iv`, the surface fields, gate schema, threshold, total, share order/count, labels, KDF name/parameters/salts, passphrase modes, `wrapIv`, `wrappedShare`, or ciphertext invalidates share unwrapping and/or payload authentication. Some malformed edits fail structural validation before any KDF.

### v4 Public Surface and Packet ID

- `packetId` = first 16 lowercase hex characters of `SHA-256("PrismSeal:v4:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. It depends only on public random material and is not a key verifier.
- `mixedColor` = `SHA-256("PrismSeal:v4:surface|" + CEK + "|" + packetSalt + "|" + iv)` (raw CEK/salt/IV bytes with ASCII `|` separators), mapping the first three digest bytes to `48 + (byte % 112)` per RGB channel as uppercase `#RRGGBB`. `lightTone` and `darkTone` are presentation-only (`mixWithWhite(mixedColor, 0.28)` / `mixWithBlack(mixedColor, 0.5)`).
- Because `mixedColor` requires the CEK, recomputing it from a guessed credential requires the required human factors (k shares for a quorum). It is not a cheap verifier for an individual share. Decryption does not recompute it; it is bound by the payload AAD.

### v4 Decryption and Failure Behavior

1. Validate the packet structurally (version, gate schema, counts, ordering, labels, KDF bounds, lengths, aggregate budgets, base64, colors, packet ID).
2. Build credentials: callers may pass an array of `{colors, passphrase, cardCode|cardSecret, shareIndex}` objects, or for a 1-of-1 packet a single `{colors, passphrase, cardCode|cardSecret}` with optional `shareIndex`. A missing `shareIndex` is inferred as 1 only when `gate.total === 1`; multi-share packets require it. An out-of-range index is a structural error.
3. For each credential: resolve its colors, skip duplicates of an already-unwrapped index, note a missing card, require a passphrase if the targeted share has `hasPassphrase: true`, derive the KEK with that share's KDF and salt, and unwrap the share with the share AAD. Wrong credentials fail unwrap and are ignored. Only one KDF is performed per distinct target index supplied — there is no all-shares KDF loop.
4. If fewer than `threshold` shares unwrap:
   - 1-of-1 packet: explicit `A Prism Card is required to decrypt this v4 packet.` for a missing card; explicit `A passphrase is required for this v4 packet.` for a missing required passphrase; otherwise the generic single-packet failure.
   - Multi-share packet: if any supplied credential lacked a card, `A Prism Card is required for each human share of this v4 packet.`; otherwise `Not enough valid human shares to decrypt this v4 packet (k of n required).` This reveals only that fewer than k valid shares were supplied (threshold/total are public).
5. Otherwise combine the first `threshold` valid shares by index using Lagrange interpolation at 0 to recover the 32-byte CEK, then decrypt the payload with the payload AAD and payload IV. A payload tamper or wrong reconstructed key fails with the generic payload decryption message.

Wrong card/passphrase/colors or a tampered share on a 1-of-1 packet produce a generic failure; on a multi-share packet, invalid credentials reduce the count of valid shares and surface as the insufficient-shares message unless a missing card triggers the card-required message. Structural validation errors may be more specific than cryptographic failures.

### v4 Limits and Validation Summary

- `title`: non-empty, ≤ 512 characters; `createdAt`: parseable ISO-8601 date string, ≤ 64 characters.
- `gate.total` 1–16; `gate.threshold` 1..total; `gate.shares.length === total`; indexes exactly 1..total in order.
- Per-share label: 1–64 characters, no C0 controls or DEL. Per-share KDF bounds as above; `hasPassphrase` boolean; `wrapIv` 12 bytes; `wrappedShare` 48 bytes.
- Aggregate budgets: Argon2id Σ(m×t) ≤ 16,000,000 KiB-iterations; PBKDF2 Σ iterations ≤ 64,000,000 (see the non-binding note above).
- `packetSalt` 32 bytes; `iv` 12 bytes; `mixedColor`/`lightTone`/`darkTone` uppercase `#RRGGBB`; `packetId` 16 lowercase hex chars; `cipherText` 16 bytes–64 MiB base64. Encryption requires non-empty plaintext (UTF-8) of at most 64 MiB − 16 bytes.
- v4 rejects unsupported gate schemas, mismatched totals, out-of-order shares, duplicate/missing indexes, invalid KDFs, oversized inputs, invalid base64, and malformed packet IDs. Unknown versions are rejected.

### v4 Export Pages

`buildExportPage` builds a self-contained v4 page with the validated packet embedded as JSON, the inline vendored Argon2id runtime, and the v4 decrypt runtime (the page is roughly 174–175 KB). It renders one credential section per share (`data-share-index`) with the share label, three color inputs, a passphrase input only when that share requires one, and a Prism Card code input. The user can fill any k share sections; unneeded sections may be left blank. Everything runs locally; the page loads no external assets and needs no QR library. v1/v2/v3 export page generation is unchanged (v3 pages still inline the Argon2id runtime).

## Legacy v2

v2 packets, batches, and files remain decrypt-compatible. v2 key material is `PrismSeal:v2|C1|C2|C3|tri-skeleton`; PBKDF2-HMAC-SHA256 with 600,000–2,000,000 iterations (default 600,000), 32-byte salt, 256-bit output; AES-GCM with a 12-byte IV. `packetId` and `mixedColor` use `PrismSeal:v2:packet-id|` and `PrismSeal:v2:surface|` with the same layout as v3. v2 packet AAD is `["PrismSealAAD","v2","packet", title, createdAt, mixedColor, packetId, iterations]`; v2 file AAD is `["PrismSealAAD","v2","file", fileVersion, mixedColor, packetId, iterations]`. v2 batches use a 600,000-iteration PBKDF2 batch-MAC key with domain `PrismSeal:v2:batch-mac|C1|C2|C3|skeleton` and payload `["PrismSealBatchMAC","v2",...]`. v2 has no passphrase and no Argon2id. See [SCHEMA.md](./SCHEMA.md) for fields and limits.

## Legacy v1 Compatibility

v1 decryption is retained for existing packets, batch envelopes, and exported HTML pages. The legacy path uses `TriColorCipher:v1|C1|C2|C3|tri-skeleton`, PBKDF2-HMAC-SHA256 with 210,000 iterations (accepted validation range 100,000–2,000,000), a 16-byte salt, AES-GCM with a 12-byte IV, and AAD `TriColorCipherAAD|<mixedColor>|<title>`.

### Legacy v1 Weakness

v1 publishes both `triFingerprint` and `mixedColor`:

- `triFingerprint` = first 12 trits of the sorted 48-trit skeleton + `...` + last 12 trits. Because the skeleton is ordered as C1, C2, C3, this reveals the high 12 trits of the smallest color and the low 12 trits of the largest color.
- `mixedColor` = rounded per-channel average of the three RGB values.

For a reproduced v1 packet using `#FF0033 / #00C853 / #2979FF`, public metadata alone matched **12,825** distinct color triples. Across four tested presets, preimage counts were 2,187–27,128, i.e. roughly 2^11.1–2^14.7 candidates instead of the full 2^69.42 key space. An attacker can enumerate those candidates and test each with PBKDF2/AES-GCM, reducing offline cost by roughly 55 bits.

Therefore v1 is **not safe for new secrets**. Existing v1 data should be re-encrypted with `migrate` (which targets v3); old exported v1 pages should be treated as compromised if their contents matter. `--format v1` exists only for compatibility testing and prints a warning.

## Export Pages

`buildExportPage` validates the packet, escapes HTML text, and embeds the normalized packet as JSON with `<`, `>`, `&`, U+2028, and U+2029 escaped. The visible public facts are the mixed color, `createdAt`, and the public packet ID (v1 exposes `triFingerprint` instead of a packet ID, plus a legacy warning). v3 pages inline the vendored Argon2id runtime (about 130 KB of runtime source) so they decrypt without the main app, and render an optional passphrase input only when `hasPassphrase` is true. v1 and v2 pages remain self-contained without the Argon2id runtime; v2 pages display a legacy migration note. Metadata is validated before HTML/CSS is generated; title and timestamp are escaped.

v4 pages are a separate self-contained layout: they embed the validated v4 packet, inline the same Argon2id runtime and a dedicated v4 decrypt runtime (about 174–175 KB total in measured single/quorum pages), and render one section per share with its label, three colors, an optional passphrase field (only when that share requires one), and a Prism Card code field. The user can fill any k share sections; processing is local and the page loads no external assets or QR libraries. The visible public facts are the mixed color, `createdAt`, human gate threshold/total, share labels and passphrase-mode notices, and packet ID. Share labels and title/timestamp are escaped; packet fields were validated before HTML/CSS generation. Wrong card/passphrase/colors or insufficient shares are shown as local status text.

## Error Handling and Side Channels

- Decryption failures from wrong keys/passphrases and tampered ciphertext/AAD are reported with generic messages; malformed containers may fail with structural validation errors before cryptographic checks. v4 adds specific messages for a missing card and (for a 1-of-1 packet) a missing required passphrase; a multi-share packet that cannot collect enough valid shares reports `Not enough valid human shares...` (or the quorum card-required message if a supplied credential had no card), while payload tampering after k valid shares yields a generic payload failure.
- Validation errors occur before expensive KDF work where possible (version, bounds, field shapes, lengths, batch work budgets, and the v4 gate aggregate budget). v4 decryption performs at most one KDF per distinct supplied credential/share index, rather than trying every share in the packet; the gate budget still protects validators/decryptors from accepting unbounded declared KDF costs. KDF parameters and labels are public and authenticated.
- PBKDF2, AES-GCM, HMAC, and SHA-256 use WebCrypto. Argon2id runs in the vendored pure-JavaScript implementation: it is slower than native Argon2, blocks the caller's thread in browsers, allocates memory proportional to `m`, and is not claimed to be constant-time or side-channel-hardened like a native library. This project does not claim constant-time behavior at the JavaScript level and does not wipe secrets from memory.
- No plaintext, color, passphrase, card code, salt, or key is sent to a server; all operations run locally. In the web workbench, camera frames used for optional QR scanning are processed locally in the browser and are not uploaded; QR generation (`qrcode-generator` 2.0.4) and decoding (`jsQR` 1.4.0) are vendored and run locally. Card IDs and swatches are public derivations of the card secret; the printed card/QR/JSON contain the secret code and must be treated as offline credentials. The card secret is a bearer credential if copied.

## Security Status and Future Work

- **No independent third-party security audit has been performed.** Internal review and automated tests are not a substitute for an independent audit. Release artifacts include SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), which authenticates artifact integrity/provenance, not the correctness or security of the code.
- The three-color set stays at ~2^69.42 entropy; the optional passphrase is the main way to add user-chosen entropy beyond the colors. Its strength matters.
- v4's Human Wall adds a 160-bit random offline card secret per share, a random per-packet CEK, per-share AES-GCM wrapping, and Shamir k-of-n threshold sharing over GF(2^8). It is a possession/knowledge gate, **not** a proof of humanity or an AI detector. The card is a bearer credential; there is no liveness/biometric check, no WebAuthn/passkey or hardware-bound key support, no protection from a compromised device/extension/virtual camera or a coerced human, and no recovery/escrow. A single human holding k cards can satisfy k-of-n. v4 packets are single/quorum artifacts only; batch, file, migrate, and rotate paths reject them. None of the v4-specific code (Prism Card, GF(2^8) sharing, quorum handling, export-page runtime, QR vendor code/UI path) has been independently audited or formally verified.
- Known limitations: pure-JS Argon2id performance, memory, and side-channel caveats; no secure memory wiping; large files depend on available memory (use the streaming APIs); XSS in the host page can capture keys; no formal verification; v4 card/quorum assumptions and bearer-card risk as above.
- Possible future hardening: independent cryptographic/security audit (including v4/GF(2^8) sharing and AAD coverage), native or WASM Argon2id, secure memory handling, richer rotation/migration UX, v4 WebAuthn PRF/hardware-wallet or other L4 presence/hardware binding, optional v4 streaming files/batch gates, and a deliberate v4 share-replacement/re-wrap ceremony. Liveness, WebAuthn, and hardware-bound keys are **not implemented today**.
