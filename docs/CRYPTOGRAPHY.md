# Cryptography Notes

## Purpose

This document explains the PrismSeal v3 cryptographic design and the legacy v1/v2 compatibility paths. It is a design note, not a formal security proof. **No independent third-party security audit has been performed**; the v2-era analysis in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) is an internal review/self-assessment, not a substitute for an independent audit. See [THREAT_MODEL.md](./THREAT_MODEL.md) for the threat model and [SCHEMA.md](./SCHEMA.md) for exact field layouts.

## Version Status

| Format | Status | Use |
| --- | --- | --- |
| `tri-color-cipher/v3`, `tri-color-cipher-batch/v3`, `tri-color-file/v3` | Current (default) | All new encryptions, batches, and file sealing |
| `tri-color-cipher/v2`, `tri-color-cipher-batch/v2`, `tri-color-file/v2` | Legacy (decrypt-compatible; migrate to v3) | Existing artifacts only; migrate or rotate to v3 |
| `tri-color-cipher/v1`, `tri-color-cipher-batch/v1` | Legacy decrypt-only | Existing packets/pages only; migrate before reuse |

**Do not create new secrets with v1.** Its public `triFingerprint` and `mixedColor` fields collapse the color-key search space (see "Legacy v1 Weakness"). v2 is also legacy: it has no optional passphrase, no Argon2id, and no streaming file container. Use v3 for new secrets and migrate v1/v2 artifacts.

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

## Error Handling and Side Channels

- Decryption failures from wrong keys/passphrases and tampered ciphertext/AAD are reported with generic messages; malformed containers may fail with structural validation errors before cryptographic checks.
- Validation errors occur before expensive KDF work where possible (version, bounds, field shapes, lengths, batch work budgets).
- PBKDF2, AES-GCM, HMAC, and SHA-256 use WebCrypto. Argon2id runs in the vendored pure-JavaScript implementation: it is slower than native Argon2, blocks the caller's thread in browsers, allocates memory proportional to `m`, and is not claimed to be constant-time or side-channel-hardened like a native library. This project does not claim constant-time behavior at the JavaScript level and does not wipe secrets from memory.
- No plaintext, color, passphrase, salt, or key is sent to a server; all operations run locally.

## Security Status and Future Work

- **No independent third-party security audit has been performed.** Internal review and automated tests are not a substitute for an independent audit. Release artifacts include SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), which authenticates artifact integrity/provenance, not the correctness or security of the code.
- The three-color set stays at ~2^69.42 entropy; the optional passphrase is the main way to add user-chosen entropy beyond the colors. Its strength matters.
- Known limitations: pure-JS Argon2id performance, memory, and side-channel caveats; no secure memory wiping; large files depend on available memory (use the streaming APIs); XSS in the host page can capture keys; no formal verification.
- Possible future hardening: independent cryptographic/security audit, native or WASM Argon2id, secure memory handling, and richer rotation/migration UX.
