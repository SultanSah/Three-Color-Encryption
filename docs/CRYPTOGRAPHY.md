# Cryptography Notes

## Purpose

This document explains the PrismSeal v9.1.0 "Prism Atelier / 极简工坊" release (a UI/UX-only redesign with no cryptographic or format changes) and the v9.0.0 "Quorum Gate / 阈值工作台" workbench and invariant-harness additions, the v8 "Prism Policy Stream / 棱镜策略流" design (Prism Policy extended from packets to streaming `.pseal` files in `tri-color-file/v8`, policy schema `prism-policy/v1`), the v7 "Prism Policy / 棱镜条款" packet design (OR of 1–8 threshold ceremony clauses over 1–16 human shares in `tri-color-cipher/v7`), the v6 "Quorum Stream" design (k-of-n quorum streaming files in `tri-color-file/v6`), the v5 "Human Wall 2.0" design (optional per-share WebAuthn Passkey PRF factor and single-share v5 streaming files), the v4 Human Wall design (still decrypt-compatible, unchanged), the v3 cryptographic design (still the default for ordinary packets, batches, and files), and the legacy v1/v2 compatibility paths. It is a design note, not a formal security proof. **No independent third-party security audit has been performed** for v1–v9, and there is no formal proof of the Prism Policy access-structure construction, cross-clause share independence, v6/v8 header/record binding, or v8 chunk/AAD binding; the repeatable `scripts/verify-invariants.mjs` harness (`npm run verify:invariants`) supplements tests but is not an independent audit or formal proof; the v2-era analysis in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) is an internal review/self-assessment, not a substitute for an independent audit. See [HUMAN-WALL.md](./HUMAN-WALL.md) for the design rationale and honest limits, [THREAT_MODEL.md](./THREAT_MODEL.md) for the threat model, and [SCHEMA.md](./SCHEMA.md) for exact field layouts. **v9.1.0 "Prism Atelier / 极简工坊"** is a UI-only redesign: it adds no cryptography, format, AAD, key-material, CLI, core API, or invariant-harness changes; all constructions in this document are unchanged.

## Version Status

| Format | Status | Use |
| --- | --- | --- |
| `tri-color-file/v8` (policy schema `prism-policy/v1`) | Introduced in 8.0.0 (opt-in, file-only; workbench UI since 8.0.0) | **Prism Policy Stream files**: OR of 1–8 threshold clauses over 1–16 human shares (≤64 member slots), per-clause Shamir GF(2^8) splits of one CEK, per-human v8 KEK, clause/chunk AAD, streaming `.pseal`; core APIs, CLI `encrypt-file`/`decrypt-file`, workbench Prism Policy file encrypt + Human Wall policy-file decrypt |
| `tri-color-cipher/v7` (policy schema `prism-policy/v1`) | Supported since 7.0.0 (opt-in, packet-only) | **Prism Policy packets**: OR of 1–8 threshold ceremony clauses over 1–16 human shares (≤64 member slots), per-clause Shamir GF(2^8) splits of one CEK, per-human KEK, policy definition files, per-clause duplicate-factor guards; export pages; CLI; workbench composer + quorum/policy decrypt |
| `tri-color-cipher/v5` (gate `prism-seal-human-gate/v2`) | Supported Human Wall 2.0 packets (opt-in) | Single and k-of-n quorum human-gate packets (Prism Card + optional passkey PRF); export pages; core/CLI and workbench quorum UI (v4+v5 packets, v6 files, v7 packets, v8 files) |
| `tri-color-file/v5` (gate `prism-seal-human-gate/v2`) | Supported (opt-in) | Single-share streaming files; unchanged in v6/v7; core/CLI/workbench file mode |
| `tri-color-file/v6` (gate `prism-seal-human-gate/v2`, v6 domains) | Supported since 6.0.0 (opt-in; full workbench UI since 9.0.0) | **k-of-n quorum streaming files** (1–16 shares, threshold 1..total, optional per-share passkey; header JSON ≤ 64 KiB; core/CLI + workbench k-of-n v6 file encrypt controls and generalized `.pseal` import/decrypt; `validateQuorumFileSetup` validates setup before WebAuthn); unchanged in v7/v8/v9 |
| `tri-color-cipher/v4` (gate `prism-seal-human-gate/v1`) | Supported legacy Human Wall (opt-in) | Existing single-card and k-of-n quorum packets remain decryptable; no passkey PRF; no v4 files |
| `tri-color-cipher/v3`, `tri-color-cipher-batch/v3`, `tri-color-file/v3` | Current (default) | All ordinary single packets, batches, and file sealing |
| `tri-color-cipher/v2`, `tri-color-cipher-batch/v2`, `tri-color-file/v2` | Legacy (decrypt-compatible; migrate to v3) | Existing artifacts only; migrate or rotate to v3 |
| `tri-color-cipher/v1`, `tri-color-cipher-batch/v1` | Legacy decrypt-only | Existing packets/pages only; migrate before reuse |

**v3 remains the default** for ordinary packets, batches, `.pseal` files, and export pages. v5 "Human Wall 2.0" is the opt-in human gate for single/quorum packets and single-share v5 `.pseal` files; **v6 "Quorum Stream"** provides k-of-n quorum streaming files (`tri-color-file/v6`); **v7 "Prism Policy"** adds policy packets (`tri-color-cipher/v7`); **v8 "Prism Policy Stream"** extends the same policy schema to streaming files (`tri-color-file/v8`) — file-only, with no packet format or export page. v4 remains decrypt-compatible and is still accepted for v4 single/quorum packets. v4/v5/v7 packets are deliberately rejected by batch, migration, and rotation paths; `rotate-file` accepts v2/v3 only and rejects v5, v6, and v8. v8 has no batch/migrate/rotate/re-wrap path. **Do not create new secrets with v1.** Its public `triFingerprint` and `mixedColor` fields collapse the color-key search space (see "Legacy v1 Weakness"). v2 is also legacy: it has no optional passphrase, no Argon2id, and no streaming file container. Use v3 for new ordinary secrets, use v5 when a human-gate/human-quorum packet ceremony (optionally with passkey user verification) is intended, use v6 when a k-of-n human-gated streaming file is intended without a policy (full workbench UI since 9.0.0), use v7 when an OR of threshold ceremony clauses is intended for a packet, use v8 when an OR of threshold ceremony clauses is intended for a streaming file, and migrate v1/v2 artifacts. v9.0.0 "Quorum Gate / 阈值工作台" adds no new format: it delivers the v6 file workbench UI, the synchronous `validateQuorumFileSetup` core export, and the repeatable invariant harness (`scripts/verify-invariants.mjs` / `npm run verify:invariants`). **v9.1.0 "Prism Atelier / 极简工坊"** is the current release (latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台") and is a UI/UX-only redesign: no format/crypto/AAD/key-material/CLI/core-API/invariant-harness changes; the v9.0.0 workbench UI, `validateQuorumFileSetup`, and invariant harness are unchanged.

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

### Human Wall Factors (v4/v5/v6/v7/v8)

v4 keeps the three colors and optional passphrase, and adds an offline possession factor, the **Prism Card**. v5 keeps all of these and adds an optional per-share **WebAuthn Passkey PRF** factor; v6 quorum files, v7 Prism Policy packets, and v8 Prism Policy Stream files use the same per-share/per-human factors as v5:

- **Prism Card secret**: 20 random bytes (160 bits) from `crypto.getRandomValues`, never stored in the v4/v5/v7 packet or v5/v6/v8 file. It is printed as a card code (see "Prism Card Format" below). Any copy of the card code is a bearer credential: photographing, copying, or exfiltrating the card compromises that factor.
- **Per-share credentials**: every human share has its own three colors, its own optional passphrase, and its own Prism Card secret. These are never stored in the packet; only KDF parameters, passphrase mode, labels, and wrapped material are public.
- **Optional passkey PRF (v5/v6/v7/v8)**: a share/human may additionally be bound to a 32-byte WebAuthn PRF output derived from a passkey credential and a random 32-byte evaluation salt. The packet/file stores only the public descriptor `{credentialId, salt, rpId}` (or `null`); the PRF output is never stored. Browser flows (v5 packets, v5 quorum workbench UI, v7 packet composer/decrypt, and v8 policy-file encrypt/decrypt flows) invoke WebAuthn with `userVerification: "required"` and RP ID/origin binding; v6/v8 passkey PRF values and CLI v7/v8 passkey values are supplied through participant/credential JSON. The CLI/core accept a precomputed PRF as an opaque factor. Synced passkeys may replicate across devices; there is no liveness check, attestation verification, or authenticator trust policy. See [HUMAN-WALL.md](./HUMAN-WALL.md).
- **v4 has no passkey**: v4.0.0 does not implement L4 presence/hardware attestation. Camera QR scanning in the workbench, where available, is only a local convenience for reading the card code, not a biometric check. JavaScript gates/user-agent checks are not security boundaries.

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
- **v4/v5/v7 packets and v5/v6 files are out of scope for migration and rotation.** Both `migrateCollection` and `rotateCollection` reject v4/v5/v7 packets with a clear error; CLI `migrate`/`rotate` do the same through the core, and `rotate-file` rejects v5, v6, and v8 (v2/v3 only). To change v4/v5/v6/v7 factors, decrypt with the required human shares/clause and create a new packet/file. Old ciphertext copies remain decryptable under the old factors until destroyed. v7 is packet-only; there is no v7 file format, rotation, re-wrap, batch, or migration path.

## v4 Human Wall (tri-color-cipher/v4)

### Scope

v4 is an opt-in, single-packet / quorum-packet format. It is accepted by `encryptPacket(..., {version:"v4", ...})` (1-of-1), `encryptQuorumPacket(...)` (k-of-n), `decryptPacket`, `decryptCollection`, `buildExportPage`, the CLI single/quorum encrypt/decrypt commands, and the web workbench Human Wall panel. It is **rejected** by `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText`, bare packet arrays in `resolvePacketCollection`, `migrateCollection`, and `rotateCollection`. CLI `batch` rejects `--format v4`; CLI `encrypt-file` accepts v2/v3/v5/v6/v8 and rejects v4/v7 (there is no v4/v7 file container); CLI `migrate`/`rotate` reject v4/v7 via the core. There are no v4 batches, no v4 `.pseal` files, and no v4 rotation/migration.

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
3. For each credential: resolve its colors, skip indexes that have already unwrapped successfully, note a missing card, require a passphrase if the targeted share has `hasPassphrase: true`, derive the KEK with that share's KDF and salt, and unwrap the share with the share AAD. Wrong credentials fail unwrap and are ignored. Each credential performs one KDF for its explicit target index only (there is no all-shares KDF loop); supplying the same not-yet-unwrapped index again with another credential can repeat the KDF.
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

## v5 Human Wall 2.0 (tri-color-cipher/v5, tri-color-file/v5)

### Scope

v5 is an opt-in human-gate format. It is accepted for:

- single packets: `encryptPacket(..., {version:"v5", cardCode|cardSecret, passphrase?, passkey?})` (1-of-1);
- quorum packets: `encryptQuorumPacketV5(plainText, title, participants, {threshold?, ...})`; the CLI `quorum-encrypt` auto-selects v5 when any participant has `passkey` or `passkeyFile`, otherwise it keeps v4;
- decryption of v5 singles/quorums through `decryptPacket`/`decryptCollection`, CLI `decrypt`, v5 export pages, and the web workbench (single v5 packets, v5 single-share files, v4/v5 quorum packets, and v7 Prism Policy packets; v5 quorum passkey shares use the explicit Passkey button, and k card-only rows can decrypt with 0 PRFs when the threshold is met);
- streaming files: `encryptFileBytes(..., {version:"v5", cardCode|cardSecret, passphrase?, passkey?, ...})`, `createFileEncryptorV5`/`createFileDecryptorV5`, CLI `encrypt-file --format v5` and `decrypt-file` auto-detection.

v5 packets are **rejected** by `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText`, bare packet arrays in `resolvePacketCollection`, `migrateCollection`, and `rotateCollection`, with clear errors. CLI `batch` rejects `--format v4/v5/v7`; CLI `migrate`/`rotate` reject v4/v5/v7 via the core; `rotate-file` rejects v5, v6, and v8 and accepts only v2/v3. v5 files support a single human share only (`threshold=1, total=1`); a v5 header claiming more shares is rejected. There are no v5 batches, no v5 quorum files (v6 is the separate quorum-file format), no v5 migration/rotation, and no resumable v5 files. v4/v7 remain unchanged and decrypt-compatible (v7 is packet-only).

### Key Material and Key Schedule (v5)

A v5 packet has exactly these fields (no top-level `kdf`, `hasPassphrase`, or `passkey`):

```text
version:"tri-color-cipher/v5", title, createdAt,
gate:{schema:"prism-seal-human-gate/v2", threshold, total,
      shares:[{index:1..total, label, kdf:{name,salt,...}, hasPassphrase,
               wrapIv, wrappedShare, passkey:{credentialId,salt,rpId}|null}]},
packetSalt, iv, mixedColor, lightTone, darkTone, packetId, cipherText
```

`gate.total` is 1–16; `gate.threshold` is 1..total; shares are ordered 1..total. KDF shapes and bounds are the same as v4/v3: Argon2id `{name:"argon2id", salt, memoryKiB, iterations, parallelism}` (32-byte salt; memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism) or PBKDF2-SHA256 `{name:"pbkdf2-sha256", salt, iterations}` (600,000–2,000,000). Aggregate gate budgets are the same as v4: Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`; mixed KDFs are allowed.

For each share, derive the 32-byte KEK from:

```text
JSON.stringify(["PrismSeal:key-material","v5",C1,C2,C3,triSkeleton,
                normalizePassphrase(passphrase),base64(cardSecret),prfBase64OrNull])
```

where `C1<C2<C3` are the canonical uppercase colors, `triSkeleton` is the 48-trit skeleton, `passphrase` is NFC-normalized (empty string when absent/not required), `base64(cardSecret)` is the standard base64 of the 20-byte Prism Card secret, and `prfBase64OrNull` is either the standard base64 of the 32-byte PRF output or JSON `null` when the share has no passkey. Derivation uses that share's salt and Argon2id/PBKDF2 configuration, `dkLen = 32`. The domain/version separates v5 material from v2/v3/v4/v1.

Then:

1. Generate a random 32-byte CEK, split it with Shamir secret sharing over GF(2^8) into `total` shares with threshold `threshold` (see the v4 Shamir section; the same implementation and caveats apply).
2. For each share, wrap the 32-byte share with AES-GCM-256 under its KEK, using a fresh random 12-byte `wrapIv` and the v5 share AAD. `wrappedShare` is standard base64 of 48 bytes (32-byte encrypted share + 16-byte tag).
3. Generate a fresh random 32-byte `packetSalt` and 12-byte payload `iv`; derive the surface and `packetId` (below).
4. Encrypt the UTF-8 plaintext with AES-GCM-256 under the CEK, using the payload `iv` and payload AAD. `cipherText` is base64 of ciphertext + 16-byte tag.
5. For v5 files, the CEK is the content key and is wrapped directly as the single share; records use the CEK with derived nonces and chunk AAD (below).

Passphrase handling is per share exactly as in v4: `hasPassphrase` is true when encrypted with a non-empty passphrase and decryption then requires it; when false the effective passphrase is `""` and a supplied passphrase is ignored for that share. Passkey presence is independent and per share: a share with `passkey: null` ignores any supplied passkey; a share with a descriptor requires a 32-byte PRF.

### Passkey Descriptor and PRF Handling

- **Descriptor validation**: `passkey` is either `null` or `{credentialId, salt, rpId}`. `credentialId` must be a string of 8–1366 unpadded base64url characters (`[A-Za-z0-9_-]`) that decodes to 8–1024 bytes; `salt` must be standard base64 of exactly 32 bytes; `rpId` must be a hostname 1–253 characters (`[A-Za-z0-9.-]`, no leading/trailing dot, no `..`). Malformed descriptors fail structural validation.
- **PRF validation**: supplied PRF values may be bytes (`Uint8Array`/`ArrayBuffer`/views) or standard base64 text; they must decode to exactly 32 bytes. The PRF is normalized to standard base64 for the key material. It is never stored in the packet, file, or export page; only the descriptor is stored.
- **Credential matching**: when a supplied credential includes a non-empty `credentialId`, it must equal the share's stored `credentialId`; otherwise decryption rejects with `Passkey credentialId does not match this share.` (or the file variant prefixed `Passkey verification failed:`). Supplying no `credentialId` is allowed in the core; the PRF alone still must match the share key.
- **Core/CLI semantics**: the core treats the PRF as an opaque static factor. It does not perform WebAuthn, check user verification, check the origin, or check the supplied `rpId`/`salt` against the descriptor; it only uses the stored descriptor in AAD and uses the supplied PRF in key derivation. Origin/RP ID binding and UV are enforced by the browser's WebAuthn call (the workbench checks `rpId === location.hostname` before calling `navigator.credentials.get`; WebAuthn enforces the RP ID/origin). There is no attestation verification or authenticator trust policy.
- **PRF entropy and assumptions**: PRF output is 32 bytes. Treating it as a uniformly random 256-bit factor assumes the authenticator's PRF extension behaves as a secure PRF for the credential/salt and is not compromised; entropy in practice depends on the authenticator implementation, credential protection, and user verification. WebAuthn user verification is authenticator-local; synced passkeys may replicate the credential across devices via the platform/provider; the PRF output is deterministic per credential+salt and is a reusable secret. A passkey-protected share therefore cannot be unwrapped from the packet alone without a matching 32-byte PRF.
- **Browser protocol (tested path)**: `navigator.credentials.create` with a discoverable credential and the PRF extension (`prf.eval.first` with a 32-byte salt), then `navigator.credentials.get` with the same salt and credential; decrypt invokes `get` with the stored credentialId/salt/rpId and requires `userVerification: "required"` and `rpId === location.hostname`. Creation/use requires a user gesture and authenticator UV (PIN/biometric). This was tested in Chrome headless via CDP with a virtual authenticator configured with `hasPrf: true`. `127.0.0.1` fails WebAuthn RP ID validation; use `localhost` or HTTPS. Authenticators without PRF support fail clearly.

### v5 Authenticated Data

v5 uses structured JSON AAD with the domain tuple `["PrismSealAAD","v5",context,...fields]` and stored base64 strings as-is. KDF AAD fields reuse v3:

```text
Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2:   [name, salt, null, iterations, null, null]
```

**Share wrap AAD** (`context = "share"`, `containerId` is `packetId` for packets or `fileId` for files):

```json
["PrismSealAAD","v5","share",containerId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null]
```

**Payload AAD** (`context = "packet"`):

```json
["PrismSealAAD","v5","packet","tri-color-cipher/v5",title,createdAt,packetId,packetSalt,iv,mixedColor,lightTone,darkTone,gate.schema,gate.threshold,gate.total,[[share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,share.wrappedShare,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null],...]]
```

The payload AAD commits to every share descriptor in validated index order, including all `wrappedShare` values and all passkey descriptor fields (or `null`). `wrappedShare` is not in its own share wrap AAD (it is the GCM ciphertext) but is committed by the payload AAD. Changing the gate schema/threshold/total, share order/count, labels, KDF name/parameters/salts, `hasPassphrase`, `wrapIv`, `wrappedShare`, `passkey` presence or any descriptor field (`credentialId`, `salt`, `rpId`), `packetSalt`, `iv`, surface fields, `packetId`, `title`, `createdAt`, or ciphertext invalidates share unwrapping and/or payload authentication. Some malformed edits fail structural validation before any KDF.

### v5 Public Surface and Packet ID

- `packetId` = first 16 lowercase hex characters of `SHA-256("PrismSeal:v5:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. It is an identifier, not a key verifier.
- `mixedColor` = `SHA-256("PrismSeal:v5:surface|" + CEK + "|" + packetSalt + "|" + iv)` (raw CEK/salt/IV bytes with ASCII `|` separators), mapping the first three digest bytes to `48 + (byte % 112)` per RGB channel as uppercase `#RRGGBB`. `lightTone`/`darkTone` are presentation-only `mixWithWhite(mixedColor, 0.28)` / `mixWithBlack(mixedColor, 0.5)`.
- Computing the surface requires the CEK, hence the required human factors (and PRF where required); it is not a cheap per-share verifier. Decryption does not recompute it; it is bound by the payload AAD.

### v5 Decryption and Failure Behavior

1. Validate the packet structurally (version, gate schema `prism-seal-human-gate/v2`, counts/order, labels, KDF bounds, aggregate budgets, lengths, base64, colors, packet ID, passkey descriptors, PRF length when supplied).
2. Build credentials: for 1-of-1, `{colors, passphrase, cardCode|cardSecret, passkey?}` with share index defaulting to 1; for multi-share, each credential requires `shareIndex` unless `total === 1`. A v5 credential's `passkey` is an object with `prf` (32-byte base64 or bytes) and optional `credentialId`.
3. For each credential: skip indexes that have already unwrapped successfully; note missing card; for a passkey-required share, if no passkey object was supplied, note missing passkey and skip; require a passphrase if that share has `hasPassphrase: true`; validate the PRF and optional credentialId; derive the KEK with the v5 key material using the base64 PRF or `null`; unwrap with the share wrap AAD. Wrong credentials are ignored. Each credential is tried only against its explicit target share index (never against all shares); supplying the same index again with another credential may repeat the KDF until that share unwraps. Callers should avoid unbounded duplicate credential lists.
4. If fewer than `threshold` shares unwrap:
   - 1-of-1: missing card → `A Prism Card is required to decrypt this v5 packet.`; missing required passphrase → `A passphrase is required for this v5 packet.`; missing passkey → `Passkey verification is required for this v5 packet.`; malformed PRF → `Passkey PRF output must be exactly 32 bytes.`; credentialId mismatch → specific mismatch error; otherwise the generic single-packet failure.
   - Multi-share: any supplied credential lacking a card → `A Prism Card is required for each human share of this v5 packet.`; otherwise if a passkey-required share was supplied without a passkey → `Passkey verification is required for one or more human shares of this v5 packet.`; otherwise `Not enough valid human shares to decrypt this v5 packet (k of n required).` These reveal only that fewer than k valid shares were supplied (threshold/total are public).
5. If at least `threshold` shares unwrap, take the first k valid shares by index, reconstruct the CEK via Lagrange interpolation at 0, and decrypt the payload with the payload AAD and payload IV. A payload tamper or wrong reconstructed key fails with the generic payload decryption message. For quorums, a passkey-required share is only needed if it is among the k shares used; dropping it in favor of k other valid shares succeeds.

CLI v5 decryption: single packets use `--card-code`/`--card-file` + optional `--passphrase` + optional `--passkey-file`; quorum packets use repeated `--credential-file` JSON (inline `passkey` or `passkeyFile`), and a top-level `--passkey-file` is rejected with `--credential-file`. `--passkey-file` is rejected for non-v5 `encrypt` formats, for `decrypt` inputs with no passkey-protected v5 share, and together with `--credential-file`; card flags are rejected for v1/v2/v3 `decrypt` input, and top-level passphrase (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) or card flags are rejected with `--credential-file`.

### v5 File Container (tri-color-file/v5)

A v5 `.pseal` container is a single-human-share streaming, chunked format:

```text
magic "PRISMSEALFILEv5\n" (16 bytes)
4-byte big-endian header JSON length
header JSON:
  {version:"tri-color-file/v5",
   gate:{schema:"prism-seal-human-gate/v2", threshold:1, total:1,
         shares:[{index:1, label, kdf, hasPassphrase, wrapIv, wrappedShare,
                  passkey:{credentialId, salt, rpId}|null}]},
   packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}
records: each is 4-byte BE ciphertextLength + AES-GCM ciphertext (incl. 16-byte tag)
  record 0: metadata (kind "meta", index 0, isFinal false)
  records 1..N: data chunks (kind "data", index 0..N-1, isFinal true only on the last)
```

- The public header carries the gate (with one share), random 32-byte `packetSalt`, random 12-byte `iv`, derived surface colors, `fileId`, and `chunkSize`; it has **no filename, title, MIME type, or createdAt**. Those are in the encrypted metadata record (UTF-8 JSON `{title, filename, mimeType, createdAt}` validated on encrypt/decrypt). Header and metadata plaintext are each ≤ 16 KiB.
- `fileId` = first 16 lowercase hex of `SHA-256("PrismSeal:v5:file-id|" + base64(packetSalt) + "|" + base64(iv))`. It is the container identifier in share wrap AAD and chunk AAD.
- The single share wraps the random 32-byte content key (CEK) with AES-GCM-256 under the per-human KEK from the v5 key material (including `prfBase64OrNull`), using the share wrap AAD with `fileId` as `containerId`. The header's gate is validated as a v5 gate and must have `threshold=1, total=1`; otherwise `v5 file containers support a single human share only.` A v5 file header claiming more shares is rejected.
- Limits: plaintext up to 16 GiB, additionally bounded by 16,384 chunks × `chunkSize`; `chunkSize` 64 KiB–4 MiB (default 1 MiB); at most 16,384 data chunks; header/metadata each ≤ 16 KiB. An empty file has one empty final data record.
- Nonce: the 12-byte base IV with its last 4 bytes XORed with the big-endian record counter (metadata counter 0; data record counter `1 + index`). Counter values are unique within the container (1..16384).
- Record AAD (`context = "chunk"`; `...gate fields` is `[schema, threshold, total, [[share.index, share.label, ...kdfAadFields, share.hasPassphrase, share.wrapIv, share.wrappedShare, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]]]`):

  ```text
  ["PrismSealAAD","v5","chunk","file", version, fileId, packetSalt, iv,
   mixedColor, lightTone, darkTone, chunkSize, ...gate fields, kind, index, isFinal]
  ```

  where `version` is `tri-color-file/v5`, `packetSalt`/`iv`/`wrapIv`/`wrappedShare` are stored base64 strings, and `kind`/`index`/`isFinal` bind each record. The same base64 fields are used in the share wrap AAD.
- Each record is independently authenticated; binding the header/gate/passkey descriptor, kind, index, and `isFinal` to the AAD (and the ciphertext to the nonce) rejects reordering, duplication, truncation, trailing bytes, missing final record, and header/record tampering. The decryptor requires a metadata record followed by ordered data records ending in a final data record, and rejects missing metadata/data records, wrong order or indices, wrong key/passphrase/card/PRF, and tampering. Error messages are explicit for missing Prism Card, missing required passphrase, missing passkey, malformed PRF, and credentialId mismatch, and generic (`File decryption failed...`) for wrong factors/tampering; structural container errors may be distinct.
- Streaming APIs: `createFileEncryptorV5(colors, options)` returns `{header, headerBytes, fileId, packetId, chunkSize, encryptRecord(kind, index, isFinal, plaintext)}` (where `packetId` equals `fileId`); `createFileDecryptorV5(header, colors, options)` returns `{header, fileId, packetId, chunkSize, decryptRecord(kind, index, isFinal, framedRecord)}`. `encryptFileBytes(..., {version:"v5", ...})` and `decryptFileBytes` (auto-detecting v2/v3/v5 magic) are in-memory helpers; `parseFileHeaderV5` parses/validates the header. The helpers buffer the whole file; use the streaming APIs for large files (the CLI streams; browser v5 file mode processes chunks).
- CLI: `encrypt-file --format v5` requires `--card-code`/`--card-file`; accepts `--passphrase`, KDF flags, `--chunk-size`, and `--passkey-file`. `decrypt-file` auto-detects v2/v3/v5/v6/v8; `--card-code`/`--card-file`/`--passkey-file` apply only to v5 (rejected for v2/v3/v6/v8; v6/v8 use `--credential-file`). `rotate-file` rejects v5, v6, and v8 with a clear message and accepts v2/v3 only. v5 cards/passkeys are not supported for v2/v3/v4 files (no v4 file format exists).

### v5 Export Pages

`buildExportPage` dispatches v5 packets to a dedicated self-contained page that embeds the validated packet (JSON escaped), the inline vendored Argon2id runtime, and a v5 decrypt runtime (including `decryptPacketV5` and the v5 AAD/key helpers). It renders one credential section per share (`data-share-index`) with the label, three colors, an optional passphrase field only when that share requires one, a Prism Card code field, and — when `share.passkey` is present — a `.share-prf` input for the 32-byte base64 PRF plus the credential ID and `rpId` as public facts. For passkey shares the page cannot call WebAuthn directly because passkeys are origin-bound; the user must obtain the PRF on the origin that created the passkey (workbench) or via CLI/other tool and paste it. The exported page does not embed card codes, passphrases, plaintext, or PRF output. Processing is local; no external assets or QR libraries are loaded. The visible public facts include the mixed color, `createdAt`, human gate threshold/total, share labels, passphrase/passkey-mode notices, credential ID/`rpId` for passkey shares, and packet ID. Title, labels, timestamps, and descriptor strings are escaped; packet fields were validated before HTML/CSS generation. Wrong/missing factors show local status text (missing PRF → `Passkey verification is required...`; wrong PRF → `Decryption failed...`).

## v6 Quorum Stream (`tri-color-file/v6`)

### Scope

v6 is an opt-in **k-of-n quorum streaming file** format (`tri-color-file/v6`, magic `PRISMSEALFILEv6\n`), introduced in PrismSeal 6.0.0. It is accepted by:

- `parseFileHeaderV6(containerBytes)` → `{header, headerLength}`;
- `createFileEncryptorV6(participants, options)` (participants 1–16, each `{label?, colors, passphrase?, cardCode|cardSecret, passkey?, kdf?/iterations?/memoryKiB?/parallelism?}`; options `{threshold?, kdf defaults, chunkSize?}`, threshold defaults to total) → `{header, headerBytes, fileId, packetId, chunkSize, encryptRecord(kind, index, isFinal, plaintext)}`;
- `createFileDecryptorV6(header, colors, options)` (options.credentials array, or a single credential built from `colors`/options) → `{header, chunkSize, fileId, packetId, decryptRecord(kind, index, isFinal, framedRecord)}`;
- `encryptQuorumFileBytes(fileBytes, filename, mimeType, participants, options)`;
- `encryptFileBytes(fileBytes, filename, mimeType, colors, {version:"v6", participants?, threshold?, ...})`: with a `participants` array it is a quorum file; without one, the 4th `colors` argument + options form a **1-participant** gate (single-share convenience);
- `decryptFileBytes` auto-detection of v2/v3/v5/v6 magic;
- `validateQuorumFileSetup(participants, options)` (since 9.0.0; synchronous setup validation returning `{threshold, total, chunkSize}` without deriving keys — see below);
- CLI `encrypt-file --format v6 --threshold <k> --participant-file <json> ...` and `decrypt-file --credential-file <json> ...` (see below);
- the workbench UI (k-of-n v6 file encrypt controls + generalized Human Wall `.pseal` import/decrypt; since 9.0.0).

v6 has **no** batch envelope, `migrate`/`rotate`, `rotate-file`, export-page format, or resumable/seekable path; since 9.0.0 it has a workbench UI (k-of-n v6 file encrypt controls + generalized `.pseal` import/decrypt in the Human Wall decrypt section; `validateQuorumFileSetup` validates setup before WebAuthn). `rotate-file` rejects v5, v6, and v8 with clear messages; `--credential-file` on `decrypt-file` applies to v6/v8 only; `--participant-file` applies to v6/v8 (`--policy-file` v8 only) and `--threshold` to v6 only on `encrypt-file`. v5 packets and v5 single-share files are unchanged and decryptable; v4 packets remain unchanged and decryptable; v3 remains the default for ordinary packets, batches, and files.

### File layout and header

```text
magic "PRISMSEALFILEv6\n" (16 bytes)
4-byte big-endian header JSON length
header JSON:
  {version:"tri-color-file/v6",
   gate:{schema:"prism-seal-human-gate/v2", threshold, total, shares:[...]},
   packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}
records: each is 4-byte BE ciphertextLength + AES-GCM ciphertext (incl. 16-byte tag)
  record 0: metadata (kind "meta", index 0, isFinal false)
  records 1..N: data chunks (kind "data", index 0..N-1, isFinal true only on the last)
```

- `gate.total` is 1–16, `gate.threshold` is 1..total, and `gate.shares` has exactly `total` entries ordered by index 1..total. Each share has `{index, label, kdf, hasPassphrase, wrapIv, wrappedShare, passkey}` with the same validation as a v5 share: per-share Argon2id `{name, salt, memoryKiB, iterations, parallelism}` (salt 32 bytes; memory 19,456–262,144 KiB; iterations 2–10; parallelism 1–4; memory ≥ 8 × parallelism) or PBKDF2-SHA256 `{name, salt, iterations}` (salt 32 bytes; iterations 600,000–2,000,000); aggregate gate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`; `wrapIv` 12 bytes; `wrappedShare` 48 bytes; `passkey` is `null` or `{credentialId, salt, rpId}` with the v5 bounds. Mixed KDFs and mixed passkey/card-only shares are allowed.
- **The header JSON is limited to 64 KiB** (`MAX_V6_FILE_HEADER_BYTES = 65536`) to accommodate up to 16 large passkey descriptors (the v5 file header cap remains 16 KiB). `parseFileHeaderV6` rejects headers shorter than 2 bytes, longer than 64 KiB, or extending past the container before parsing JSON, then validates the header structure.
- `packetSalt` is standard base64 of 32 random bytes; `iv` is standard base64 of 12 random bytes; `chunkSize` is 65,536–4,194,304 bytes (default 1,048,576); plaintext is up to 16 GiB and at most 16,384 data chunks (`min(16 GiB, 16,384 × chunkSize)`). Metadata plaintext is ≤ 16 KiB and is encrypted in record 0; the public header contains **no filename, title, MIME type, or createdAt**.

### v6 key material and domain separation

Per-share key-encryption key (KEK) material:

```text
JSON.stringify(["PrismSeal:key-material","v6",...canonicalColors,triSkeleton,
                normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])
```

`canonicalColors` are `C1<C2<C3` uppercase `#RRGGBB`, `triSkeleton` is the 48-trit skeleton, `passphrase` is NFC-normalized (≤1024 characters; `""` when absent/not required), `cardSecretBase64` is standard base64 of the 20-byte Prism Card secret, and `prfBase64OrNull` is standard base64 of the 32-byte WebAuthn PRF output or JSON `null`. The KEK is derived with that share's salt and Argon2id/PBKDF2 configuration (`dkLen = 32`), then imported as an AES-GCM-256 key.

Other v6 domains:

- AAD builder: `JSON.stringify(["PrismSealAAD","v6",context,...fields])`.
- Surface: `SHA-256("PrismSeal:v6:surface|" + rawCEK + "|" + rawPacketSalt + "|" + rawIV)` (raw bytes with ASCII `|` separators); the first three digest bytes map to `48 + (byte % 112)` per RGB channel as uppercase `#RRGGBB`; `lightTone`/`darkTone` are presentation-only `mixWithWhite(mixedColor, 0.28)` / `mixWithBlack(mixedColor, 0.5)`. Computing it requires the CEK and therefore k valid shares; it is not a cheap per-share verifier and is not recomputed at decryption (bound by chunk AAD).
- `fileId` = first 16 lowercase hex of `SHA-256("PrismSeal:v6:file-id|" + base64(packetSalt) + "|" + base64(iv))`; `packetId` = `fileId`. It depends only on public randomness and is not a key verifier.

### Key hierarchy and share wrapping

1. Generate a random 32-byte CEK, a random 32-byte `packetSalt`, and a random 12-byte `iv`; compute `fileId` and the public surface.
2. Split the CEK with Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) into `total` 32-byte shares with threshold `threshold` (same routine/caveats as v4/v5; for k=1 every share equals the CEK; shares use x=1..total).
3. For each share, generate a fresh random 32-byte KDF salt and 12-byte `wrapIv`; derive the v6 KEK with that share's KDF; wrap the 32-byte share with AES-GCM-256 under the KEK, `wrapIv`, and the v6 share wrap AAD. Stored `wrappedShare` is standard base64 of 48 bytes (32-byte ciphertext + 16-byte tag).
   - **Duplicate-factor guard (v4/v5/v6 quorum creation)**: when `threshold > 1`, the quorum creators reject duplicate Prism Card secrets and identical human factor material (canonical colors, normalized passphrase, card secret, passkey descriptor/PRF where applicable) across participants. Reusing one participant file/card is therefore a creation error rather than a silent threshold collapse. Threshold-1 quorums and distinct-card shares with repeated colors/passphrase remain allowed. This is an input sanity check, not proof that the holders are different people.
4. Record-level (metadata and data) encryption uses the CEK, derived per-record nonces, and v6 chunk AAD as below.

**Share wrap AAD** (`context = "share"`; `fileId` is the container identifier):

```json
["PrismSealAAD","v6","share",fileId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null]
```

where `kdfAadFields` reuse v3:

```text
Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2:   [name, salt, null, iterations, null, null]
```

`wrappedShare` is not in its own wrap AAD (it is the GCM ciphertext) but is committed by every chunk AAD. The share wrap AAD binds the fileId, gate schema/threshold/total, share index/label, KDF salt/parameters, passphrase mode, `wrapIv`, and passkey descriptor fields (or nulls); changing any of these breaks unwrapping.

### Record nonce and chunk AAD

- Record 0: kind `"meta"`, index 0, `isFinal: false`; plaintext is validated UTF-8 JSON metadata `{title, filename, mimeType, createdAt}` (≤16 KiB).
- Records 1..N: kind `"data"`, index `0..N-1`; plaintext is the next ≤ `chunkSize` bytes; `isFinal: true` only on the last data record. An empty file has one empty final data record.
- Framing: 4-byte big-endian `ciphertextLength`, then AES-GCM ciphertext + 16-byte tag (`ciphertextLength` ≥16).
- Nonce: the 12-byte base IV with its last 4 bytes XORed with the big-endian record counter (meta 0; data `1 + index`). Counter values are unique within the container (1..16384).
- Chunk AAD (`context = "chunk"`):

  ```json
  ["PrismSealAAD","v6","chunk","file",version,fileId,packetSalt,iv,mixedColor,lightTone,darkTone,chunkSize,...gate fields,kind,index,isFinal]
  ```

  where `version` = `"tri-color-file/v6"`, `gate fields` = `[schema, threshold, total, [[index, label, ...kdfAadFields, hasPassphrase, wrapIv, wrappedShare, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null], ...]]` in index order, and all base64 fields are the stored strings. Every record therefore authenticates the full header, every share descriptor (including every wrapped share and passkey descriptor), and its own kind/index/isFinal; tampering with the header/gate/wrapped shares/descriptors/record metadata or reordering/truncating/duplicating/appending data is rejected by structural checks and/or AEAD authentication.

### Decryption and failure behavior

1. `parseFileHeaderV6` validates magic, header length (≤64 KiB), JSON, version, gate v2 schema, share counts/order, labels, KDF bounds and aggregate budgets, passkey descriptors, base64 lengths, colors, fileId format, and chunkSize.
2. `createFileDecryptorV6` requires human credentials: `options.credentials` array or a single credential from `colors` + `options`. A missing `shareIndex` defaults to 1 only for `total === 1`; multi-share files require `shareIndex`. Credentials are tried only against their target share index; indexes already unwrapped are skipped; missing cards/passphrases/passkeys are recorded while other credentials continue; wrong factors simply fail unwrap. Extra malformed credentials are ignored once k valid shares are available.
3. Explicit errors:
   - no credentials → `A v6 human-gate file requires human credentials.`;
   - single share (`total === 1`): missing card → `A Prism Card is required to decrypt this v6 file.`; missing required passphrase → `A passphrase is required to decrypt this v6 file.`; missing passkey → `Passkey verification is required to decrypt this v6 file.`; credentialId mismatch → the core's `Passkey credentialId does not match this share.`; wrong factors/tampered share → generic `File decryption failed...`;
   - multi-share: missing card on a supplied credential (and fewer than k shares) → `A Prism Card is required for each human share of this v6 file.`; a passkey-required supplied share lacking a passkey (and fewer than k shares) → `Passkey verification is required for one or more human shares of this v6 file.`; otherwise insufficient valid shares → `Not enough valid human shares to decrypt this v6 file (k of n required).` A malformed/missing `shareIndex` or malformed credential can surface its structural error when no share unwrapped.
4. If at least `threshold` shares unwrap, the decryptor takes the **first k valid shares by index** (ascending), reconstructs the CEK with Lagrange interpolation at 0, checks the CEK is 32 bytes, and decrypts records. Wrong keys or record tampering give the generic `File decryption failed. Check that the three colors, passphrases, Prism Cards, and passkey verifications match the container and it has not been modified.` message; structural container/record errors (bad magic, header length/JSON, record length, missing final record, trailing data, metadata JSON) are distinct.
5. A passkey-required share is only needed if it is among the k shares used: k other valid (card-only) shares can decrypt without any PRF; missing passkey material on an unused share does not block decryption.

### CLI v6 details

- **Encrypt**: `encrypt-file --format v6 --threshold <k> --participant-file <json> ... --input-file <file> --out <file.pseal>`. Requires ≥2 participant files and an explicit `--threshold` (1..participants.length). Participant JSON: `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; `cardFile`/`passkeyFile` paths resolve from cwd; `passkey` is optional per participant and `passkey`/`passkeyFile` may be mixed. KDF flags, `--chunk-size`, `--title`, `--mime`, `--force` work. Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected for v6. Output summary includes `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`).
- **Decrypt**: `decrypt-file` auto-detects v6; requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`; paths from cwd). Top-level colors, card flags, `--passkey-file`, and global passphrase are rejected for v6. Output summary includes `threshold`/`total` for v6. `--credential-file` on `decrypt-file` is rejected for v2/v3/v5 containers; `--participant-file`/`--threshold` on `encrypt-file` are rejected for non-v6 formats; `rotate-file` rejects v5, v6, and v8.

### v9.0.0 baseline setup validation, workbench UI, and invariant harness (unchanged in v9.1.0)

- **`validateQuorumFileSetup(participants, options)`** is exported from `shared/tri-color-core.js`; it is synchronous and returns `{ threshold, total, chunkSize }` **without deriving keys**. It validates 1–16 participants, threshold default total / integer 1..total, participant colors/card/passphrase/KDF bounds, aggregate KDF work budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1 (threshold-1 duplicates allowed; distinct cards may share colors/passphrase), and chunkSize 64 KiB–4 MiB (default 1 MiB). `createFileEncryptorV6` now shares the internal `prepareQuorumFileSetupV6` helper, so behavior and errors are unchanged; the CLI still validates inside `createFileEncryptorV6`. The workbench calls `validateQuorumFileSetup` before any WebAuthn.
- **v6 workbench UI**: the Human Wall k-of-n card adds `#quorumFileInput`, `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”), and `#quorumFileStatus` (≥2 complete participants; threshold 1..count; fixed 1 MiB chunks via `File.slice`; metadata title = selected file name; `<original>.pseal` download; no active Prism Card; sequential WebAuthn passkeys only for checked rows; no JSON/HTML export). Decryption generalizes `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”, `.pseal`): reads ≤65,556 header bytes and routes by magic (`PRISMSEALFILEv6` → `parseFileHeaderV6` + gate rows; `PRISMSEALFILEv8` → v8 flow; others → error directing v3/v5 to the File panel). v6 renders share rows/passkey notes/origin-mismatch/threshold-total/local-filename/`fileId`/public-header-bytes metadata (no encrypted title), calls `createFileDecryptorV6(header, null, { credentials })`, streams meta/data records with framing/bounds checks (meta 16..16 KiB+16, data 16..chunkSize+16, final/trailing/no-final, 1..16,384 chunks, ≤16 GiB), validates metadata, downloads the restored file, and leaves `#quorumDecryptOutput` empty; exact core errors surface. Any k valid shares unlock; PRFs are requested only for filled passkey rows (k card-only rows → 0 PRFs); the normal decrypt button shows a neutral prompt when passkey shares exist and decrypts normally when none exist. All Human Wall encrypt flows (v4/v5 packets, v6/v7/v8 files) share one busy/source-lock guard; v6/v8 file snapshots are verified across WebAuthn; inputs lock during decrypt. Loading v6/v8 files clears textarea/packet rows/output; loading/pasting/importing JSON/HTML packets clears v6/v8 state; replacement/invalid/non-v6/v8 files clear rows/buttons; `解析密文包` keeps a loaded v6/v8 file/rows when the textarea is empty. The File panel still handles v3/v5/v2 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section. v6 still has no export page/batch/migrate/rotate/rotation/re-wrap/resumable path; `rotate-file` rejects v5/v6/v8; CLI unchanged. The v6 UI buffers chunks in a Blob for download, so browser memory still bounds practical size.
- **Invariant harness**: `scripts/verify-invariants.mjs` (`npm run verify:invariants`; separate CI/Pages/Release step, not part of the 91-test `npm test` count; ~25 s locally) uses only public core APIs and PBKDF2 600k. It checks the v7 policy packet + v8 policy file truth table for a 4-human 2-clause policy (`board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]) across all 16 subsets, the v6 2-of-3 quorum file threshold matrix across all 8 subsets, policy structure guards (unreferenced human, duplicate member, duplicate clause id), `validateQuorumFileSetup` (valid setup, duplicate-card threshold>1 rejection, threshold=1 allowance, threshold out-of-range rejection, Argon2id aggregate budget rejection), cross-format header parser magic separation (v6 rejects v8 and vice versa), and tamper probes on v6/v8 multi-chunk (2 chunks, 70,000 B) containers: header JSON tamper, metadata record tamper, non-final data chunk tamper, final data chunk tamper, truncation, and trailing-byte append. All negative assertions check the specific error message and reject TypeError/RangeError. It prints the documented pass lines plus an explicit note that this is a repeatable invariant harness, not an independent audit or formal proof.

- **v9.1.0 presentation-only update**: "Prism Atelier / 极简工坊" is a UI/UX redesign (minimal Atelier layout, display copy, collapsed technical prose in 10 `<details class="spec-details">`, ARIA tab state) with no changes to cryptography, formats, AAD, key material, CLI, core APIs, or the invariant harness. All 147 existing IDs, 6 tab order, v3–v8 functionality, and WebAuthn flows are preserved; `npm test` remains 91 tests; screenshot 1440 × 2390 px / 1,492,414 bytes.

### v6 security status

v6 inherits all v5 Human Wall assumptions and limits (bearer Prism Cards; optional passkey PRF with synced-passkey/PRF-leakage/compromised-authenticator risks; local-agent WebAuthn prompting; no liveness/attestation/trust policy; no independent audit), plus k-of-n quorum caveats (threshold of shares, not people; passkey share only required if among the k used). The v6 header is public metadata up to 64 KiB (labels, KDF parameters, passkey credential IDs/salts/rpIds, wrapped shares, fileId, chunk size); metadata is encrypted. v6 files are a single container with no rotation, migration, re-wrap, resumption, batch, or audit; since 9.0.0 they have a workbench UI (k-of-n v6 file block + generalized `.pseal` import/decrypt; chunks buffered for Blob download). The repeatable `npm run verify:invariants` harness supplements tests but is not an independent audit or formal proof. No v6-specific code (v6 key material, share/record AAD, 64 KiB header handling, Shamir wrapping, CLI participant/credential parsing, or the v5 quorum WebAuthn UI additions) has been independently audited or formally verified.

## v7 Prism Policy (`tri-color-cipher/v7`)

### Scope and theory

v7 is an opt-in **Prism Policy** packet format introduced in PrismSeal 7.0.0 (`tri-color-cipher/v7`, policy schema `prism-policy/v1`). It is accepted by:

- `validatePrismPolicy(policy, totalHumans)` → normalized policy definition `{schema, clauses:[{id,label,threshold,members}]}`;
- `encryptPolicyPacket(plainText, title, participants, policyDefinition, options)` (participants 1–16);
- `encryptPacket(plainText, title, colors, {version:"v7", participants, policy, ...kdf})`;
- `decryptPacket` / `decryptCollection` dispatch to `decryptPacketV7`;
- `validatePacket` / `buildExportPage` (v7 export page);
- CLI `encrypt --format v7 --participant-file <json> ... --policy-file <json> ...` and `decrypt --credential-file <json> ...`;
- the browser workbench Prism Policy composer and quorum/policy decrypt section.

v7 has **no** file container, batch envelope, `migrate`/`rotate`/rotation/re-wrap, resumable path, or passkey JSON download. `batch --format v7`, `migrate` on v7, and `rotate` on v7 are rejected; bare arrays reject v7; `rotate-file` is unchanged (v2/v3 only, rejects v5/v6). v5 packets and v5 single-share files, v6 quorum files, and v4 packets remain unchanged and decryptable; v3 remains the default for ordinary packets, batches, and files.

A Prism Policy is a **monotone access structure** over 1–16 human shares expressed as a **disjunction (OR) of 1–8 threshold ceremony clauses** — a DNF of threshold gates (OR of AND/threshold clauses). A single clause (e.g. 2-of-3) is classic quorum; multiple clauses express alternatives, fallback paths, or role+quorum recipes (e.g. `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`; `Alice AND (Bob OR Carol)` is two clauses `[Alice,Bob]` and `[Alice,Carol]`). This is related to known monotone access-structure secret sharing (Ito–Saito–Nishizeki / Benaloh–Leichter style threshold-DNF constructions); Prism Policy is a project-specific rule system integrating that theory with Human Wall factors, not a claim to have invented secret sharing. There is no NOT/veto/ordered/time/weighted threshold, no hiding of policy structure, and **no formal proof or independent audit** of the construction, including cross-clause share independence.

### Policy definition and packet schema

Policy definition (`prism-policy/v1`; CLI `--policy-file`, UI `#policyText`):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

Validation rules: `clauses` 1–8; clause `id` 1–32 chars matching `[A-Za-z0-9][A-Za-z0-9_-]*`, unique; `label` optional (defaults to id), ≤64 chars, no control characters; `members` distinct human indices 1..totalHumans (array order defines Shamir positions 1..m); `threshold` 1..members.length; ≤64 total clause-member slots; every human 1..total referenced at least once; humans 1–16. The policy definition file is **not** the packet format: the packet stores wrapped member objects instead of index arrays. The duplicate-factor guard (same card/factor material rule as v4/v5/v6) is applied **per clause with threshold > 1**; threshold-1 clauses may repeat factors, distinct cards sharing colors/passphrase are allowed, and cards may be reused across clauses if no threshold>1 clause contains both duplicates. This is a creation-time sanity check, not proof of distinct people.

The v7 packet has exactly these fields (no `.gate` field; no top-level `kdf`/`passphrase`/`passkey`):

```text
version:"tri-color-cipher/v7", title, createdAt,
humans:[{index:1..N, label, kdf:{name,salt,...}, hasPassphrase,
         passkey:{credentialId,salt,rpId}|null}],
policyId,
policy:{schema:"prism-policy/v1", clauses:[{id, label, threshold,
        members:[{index, wrapIv, wrappedShare}, ...]}]},
packetSalt, iv, mixedColor, lightTone, darkTone, packetId, cipherText
```

`humans` has 1–16 entries ordered by index 1..N. Each human's `kdf` uses the v3 shapes/bounds: Argon2id `{name, salt, memoryKiB, iterations, parallelism}` (32-byte salt, memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism) or PBKDF2-SHA256 `{name, salt, iterations}` (32-byte salt, iterations 600,000–2,000,000); mixed KDFs allowed; aggregate gate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`. `hasPassphrase` is per human; `passkey` is `null` or `{credentialId, salt, rpId}` with the v5 descriptor bounds (credentialId unpadded base64url 8–1366 chars / 8–1024 decoded bytes; salt 32 bytes; rpId hostname 1–253 chars). The PRF output is never stored.

### v7 key material and domains

Per-human key-encryption key (KEK) material:

```text
JSON.stringify(["PrismSeal:key-material","v7",...canonicalColors,triSkeleton,
                normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])
```

`canonicalColors` are `C1<C2<C3` uppercase `#RRGGBB`; `triSkeleton` is the 48-trit skeleton; `passphrase` is NFC-normalized (≤1024 chars; `""` when absent/not required); `cardSecretBase64` is standard base64 of the 20-byte Prism Card secret; `prfBase64OrNull` is standard base64 of the 32-byte WebAuthn PRF output or JSON `null`. The KEK is derived with that human's salt and Argon2id/PBKDF2 configuration (`dkLen = 32`), imported as AES-GCM-256, and **derived once per supplied human in decryption** (reused across every clause that human belongs to).

Other v7 domains:

- AAD builder: `JSON.stringify(["PrismSealAAD","v7",context,...fields])`.
- Surface: `SHA-256("PrismSeal:v7:surface|" + rawCEK + "|" + rawPacketSalt + "|" + rawIV)` (raw bytes with ASCII `|` separators); first three digest bytes map to `48 + (byte % 112)` per RGB channel as uppercase `#RRGGBB`; `lightTone`/`darkTone` are presentation-only `mixWithWhite(mixedColor, 0.28)` / `mixWithBlack(mixedColor, 0.5)`. Computing it requires the CEK; it is not a cheap per-share verifier and is bound by payload AAD rather than recomputed at decryption.
- `packetId` = first 16 lowercase hex of `SHA-256("PrismSeal:v7:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. Public identifier derived from public randomness, not a key verifier.
- `policyId` = first 16 lowercase hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify(canonicalPolicyDefinition))`, where `canonicalPolicyDefinition(policy) = [policy.schema, policy.clauses.map(clause => [clause.id, clause.label, clause.threshold, clause.members.map(member => memberIndex)])]` using the normalized (label-defaulted) definition. `policyId` is a **public identifier** derived from the normalized policy and bound in AAD; validation checks only its 16-hex format (**not recomputed synchronously at decryption**), and tampering with it breaks AAD. It is not a key verifier, not a signature, and not a proof of policy integrity beyond AAD.

### Per-clause Shamir sharing and key hierarchy

1. Validate plaintext (`non-empty`, ≤ `64 MiB − 16` bytes UTF-8), title (≤512 chars), participants (1–16), KDF bounds/aggregate budgets, and the policy definition (`validatePolicyDefinition`); apply the per-clause duplicate-factor guard to every clause with `threshold > 1`.
2. Generate the random 32-byte **CEK**, random 32-byte `packetSalt`, random 12-byte payload `iv`; derive `packetId`, `policyId`, and the v7 surface.
3. Generate one random 32-byte KDF salt per human, resolve each human's KDF (Argon2id/PBKDF2, per-human overrides or shared defaults), and derive each human's KEK **once** from the v7 key material (with that human's passphrase, card secret, and optional PRF).
4. For **each clause**, independently Shamir-split the same CEK over GF(2^8) (AES polynomial `0x11b`) into `m = members.length` 32-byte shares with threshold `t = clause.threshold` (the same `splitSecretBytes` routine as v4/v5/v6: fresh random coefficients per clause; evaluated at `x = 1..m` in `members` array order; for `t = 1` every share equals the CEK by design). For each member position 1..m: generate a fresh random 12-byte `wrapIv`; build the clause-member wrap AAD (below) using the member human's descriptor and the clause fields; wrap the 32-byte sub-share with AES-GCM-256 under that human's KEK → 48-byte `wrappedShare` (32-byte ciphertext + 16-byte tag).
5. Build the payload AAD (below) over the complete packet policy/humans/salt/IV/surface, then encrypt the UTF-8 plaintext **once** under the CEK with the payload `iv`. `cipherText` is base64 of ciphertext + 16-byte GCM tag.

Each clause uses its own independent random polynomial(s) for the same CEK, so sub-shares are bound to their clause and position; shares from different clauses are **not** interchangeable. The payload is not duplicated per clause ("multi-encryption"); each clause wraps only CEK sub-shares under per-human KEKs. Any `t` valid member shares of one clause reconstruct the CEK via Lagrange at 0; combining shares from different clauses does not reconstruct the CEK. The GF(2^8) routine and this cross-clause independence have **not** been formally verified or independently audited.

### v7 AAD

`humanDescriptorFields = [index, label, ...kdfAadFields, hasPassphrase, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]`, with `kdfAadFields` reusing v3 (`Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]`; `PBKDF2: [name, salt, null, iterations, null, null]`; stored base64 strings as-is).

**Clause-member wrap AAD** (`context = "clause"`):

```json
["PrismSealAAD","v7","clause",packetId,policyId,policy.schema,
 clause.id,clause.label,clause.threshold,
 clause.members.map(m=>m.index),position, ...humanDescriptorFields, wrapIv]
```

where `position` is 1..m in clause member order. `wrappedShare` is omitted from its own wrap AAD (it is the GCM ciphertext) but is committed in the payload AAD.

**Payload AAD** (`context = "packet"`):

```json
["PrismSealAAD","v7","packet",version,title,createdAt,packetId,policyId,policy.schema,
 clauses.map(c=>[c.id,c.label,c.threshold,
                  c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]),
 humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone]
```

where `version` is `"tri-color-cipher/v7"` and human descriptors are in index order 1..N. The clause-member wrap AAD binds the packet/policy identifiers, policy schema, clause id/label/threshold, the full ordered member-index list, member position, human descriptor (index/label/KDF/passphrase mode/passkey descriptor or nulls), and `wrapIv`; the payload AAD commits to the entire policy (all clauses and member entries including wrap IVs and wrapped shares), every human descriptor, salt/IV/surface, title, and `createdAt`. Changing any bound field invalidates unwrapping and/or payload authentication; malformed changes may fail structural validation first.

### v7 decryption and failure behavior

1. `validatePacket` validates the packet structurally (version, humans ordered 1..N with labels/KDF bounds/aggregate budgets/passkey descriptors, `policyId` 16-hex format, policy via `validateV7Policy`: schema, 1–8 clauses, unique ids, labels, distinct in-range members, thresholds, ≤64 slots, every human referenced, base64 lengths for wrapIv/wrappedShare, salt/IV/surface/packetId, cipherText). `policyId` is **not** recomputed synchronously; tampering is caught by AAD.
2. Build credentials: `options.credentials` array entries `{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}` or a single credential from `colors` + options. `shareIndex` defaults to 1 only when `humans.length === 1`; multi-human packets require it (`Provide shareIndex for each credential of a v7 policy packet.`); out-of-range → `Share index is out of range for this v7 policy packet.`; no credentials → `A v7 policy packet requires human credentials.` Malformed credential structural errors can surface as the first credential error when nothing resolved (`Each human credential must be an object.`, `Each human credential requires its three colors.`).
3. For each credential: skip humans already resolved; if the credential lacks card input, record missing card; if the human has a passkey descriptor and the credential lacks a passkey object, record missing passkey; if the human requires a passphrase and none is supplied, record missing passphrase; validate the PRF/credentialId against the human descriptor (v5 rules); derive the KEK **once**; unwrap every clause-member wrap for that human index (wrong factors/tamper simply fail unwrap). Mark the human resolved if at least one of their member wraps unwrapped. Extra malformed credentials are ignored once any clause is satisfied.
4. For each clause in stored order: collect unwrapped member shares by member position; if at least `threshold`, take the first `threshold` by member position (ascending) and combine via Lagrange at 0 to a candidate CEK; try AES-GCM payload decrypt with the payload `iv` and payload AAD. First success returns plaintext. A candidate that fails payload decrypt moves on to the next satisfied clause.
5. If no clause succeeds, report: missing card (single human `A Prism Card is required to decrypt this v7 policy packet.` / multi `A Prism Card is required for one or more human shares of this v7 policy packet.`); else missing passkey (`Passkey verification is required to decrypt ...` / `...for one or more human shares...`); else missing passphrase (`A passphrase is required to decrypt ...` / `...for one or more human shares...`); else if nothing resolved and a first credential structural error exists, that error; else if some clause reached threshold but payload decryption failed, `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`; else `Not enough valid human shares to satisfy any policy clause.` The PRF is required only for a passkey-descriptor human whose share is actually used in the satisfied clause; a card-only clause (for example board members 2+3) decrypts with 0 PRFs.

### CLI v7 details

- **Encrypt**: `node cli.js encrypt --format v7 --participant-file <json> ... --policy-file <json> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--kdf ...] [--out packet.json] [--html-out page.html] [--force]`. 1–16 participant files use the quorum/encrypt-file shape `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; the policy file is the policy definition JSON. Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7 (put factors in participant files; KDF flags are allowed as defaults). Missing participant/policy files give clear errors; policy validation errors surface before KDF/WebAuthn. `encryptPacket`/`encryptPolicyPacket` output the validated v7 packet; `--out` writes it as JSON and `--html-out` writes the v7 export page.
- **Decrypt**: `decrypt` v7 **requires repeated `--credential-file <json>`** (one per supplied human; fields `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`). V7 input with no credential files reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Existing strict checks reject top-level `--card-code`/`--card-file`, `--passkey-file`, and passphrase flags/`PRISMSEAL_PASSPHRASE` alongside credential files; top-level colors are optional/ignored with credential files. Works with `--input-file`, exported HTML, and `--stdin`.
- `batch --format v7`, `migrate` v7, and `rotate` v7 are rejected; `rotate-file` is unchanged (v2/v3 only). v7 is packet-only; file commands do not support it. `policyId`, clause metadata, human descriptors, and wrapped shares remain public in the packet.

### v7 export page and UI

`buildExportPage` dispatches v7 packets to a self-contained page embedding the validated packet (JSON-escaped), the inline vendored Argon2id runtime, and a v7 decrypt runtime (`decryptPacketV7`). The hero shows policy clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, and `createdAt`; one input section per human (`data-share-index`, `data-passkey`, `data-passkey-id`; `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, `.share-prf` for passkey humans) accepts manual PRF input. The handler validates the packet then calls `decryptPacketV7` with credentials. Exported pages cannot call WebAuthn (origin-bound); the note explains that passkey humans need a manually pasted PRF from the matching origin. No card codes, passphrases, plaintext, or PRF outputs are embedded; labels/title/clause labels/descriptors are escaped; wrong/missing factors or insufficient clauses surface locally; XSS tests are included.

The workbench Prism Policy composer (`#policyText`, `#policyTemplateBtn`, `#policyRunBtn`, `#policyStatus`, `#policyOutput`, `#policyDownloadJsonBtn`, `#policyDownloadHtmlBtn`; reusing quorum rows and KDF selector; `#quorumThreshold` only for the template) validates policy JSON via `validatePrismPolicy` before any WebAuthn, registers fresh passkeys sequentially only for checked rows, calls `encryptPolicyPacket(..., {kdf:getKdf()})`, needs no active Prism Card, disables controls while busy, and keeps PRFs in page memory (no v7 passkey JSON download). The quorum/policy decrypt section renders v7 rows per human, shows clause metadata/passkey notes, acquires PRFs only for filled passkey rows, decrypts any satisfied clause (including 0-PRF card-only clauses), shows a neutral prompt from the normal button when passkey humans exist, displays core errors, and re-renders on replacement packets using a fingerprint that includes version/packetId/policyId/full humans/full policy. The general Decrypt panel routes v7 packets (including single-human v7) to this section; the v5 single flow is unchanged; v6 quorum files are supported in the workbench (k-of-n v6 file block + generalized `.pseal` import/decrypt). UI locks/escaping and `sanitizeFilename` downloads are covered by browser smoke and unit tests.

### v7 security status

v7 inherits all v5 Human Wall assumptions and limits (bearer Prism Cards; optional passkey PRF with synced-passkey/PRF-leakage/compromised-authenticator risks; local-agent WebAuthn prompting; no liveness/attestation/trust policy; no independent audit), plus OR-of-threshold clause caveats: policy structure/clause/human labels/thresholds/members/passkey descriptors/packet title/`createdAt`/`policyId`/`packetId` are public and authenticated; there is no NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, and no policy evaluation beyond OR-of-threshold clauses. One human holding enough cards/passkeys for a clause can satisfy it; the per-clause duplicate guard (threshold>1) is a creation-time sanity check, not proof of distinct people; cards may be reused across clauses when not co-occurring in a threshold>1 clause. Any satisfied clause unlocks; a passkey-required human is only needed when their share is used in the satisfied clause. `policyId` is a public identifier bound in AAD, not recomputed synchronously, and not a key verifier/signature. v7 is packet-only: no v7 files/batch/migrate/rotate/rotation/re-wrap/resumable path; v6 quorum files have workbench support since 9.0.0. No v7-specific code (policy validation, per-clause Shamir schedules, clause/payload AAD, policyId derivation, export-page runtime, UI composer/decrypt, CLI participant/policy/credential handling) has been independently audited or formally verified, and there is no formal proof of the access-structure construction or cross-clause share independence.

## v8 Prism Policy Stream (`tri-color-file/v8`)

### Scope and format

v8 is an opt-in **Prism Policy Stream** file format introduced in PrismSeal 8.0.0 (`tri-color-file/v8`, magic `PRISMSEALFILEv8\n`, policy schema `prism-policy/v1`). It is accepted by:

- `parseFileHeaderV8(containerBytes)` → `{header, headerLength}`;
- `createFileEncryptorV8(participants, policyDefinition, options)` → `{header, headerBytes, fileId, packetId, policyId, chunkSize, encryptRecord(kind,index,isFinal,bytes)}`;
- `createFileDecryptorV8(header, colors, options)` → `{header, chunkSize, fileId, packetId, policyId, decryptRecord(kind,index,isFinal,framedBytes)}`;
- `encryptPolicyFileBytes(fileBytes, filename, mimeType, participants, policyDefinition, options)` (in-memory convenience; participants must be an array);
- `encryptFileBytes(..., colors, {version:"v8", participants?, policy?, ...})` (without `participants`/`policy`, a single-human convenience file with default policy `{schema:"prism-policy/v1", clauses:[{id:"single", label:"Single", threshold:1, members:[1]}]}`);
- `decryptFileBytes` (auto-detects v2/v3/v5/v6/v8 magic; v8 returns `{header, metadata, data}`);
- CLI `encrypt-file --format v8 ...` and `decrypt-file --credential-file ...`;
- the browser workbench Prism Policy file controls (`#policyFileInput`, `#policyFileRunBtn`, `#policyFileStatus`) and the Human Wall policy-file decrypt section (`#quorumPolicyFileInput`).

v8 is **file-only**: there is no v8 packet, `decryptPacket`/`validatePacket` are packet-only, there is no v8 export page, and v8 has no batch envelope, `migrate`/`rotate`, rotation/re-wrap, or resumable/seekable path. `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; `rotate-file` rejects v8 (and v5/v6) and accepts v2/v3 only. v7 packets, v6 quorum files, v5 packets/files, and v4 packets remain unchanged and decryptable; v3 remains the default for ordinary artifacts.

### Policy rules and public header

The policy rules are identical to v7: `{schema:"prism-policy/v1", clauses:[{id, label?, threshold, members:[...]}]}` with 1–8 clauses over 1–16 human shares, unique clause ids 1–32 chars matching `[A-Za-z0-9][A-Za-z0-9_-]*`, optional label defaulting to the id (≤64 chars, no control chars), distinct member indices in 1..totalHumans (array order gives Shamir positions 1..m), threshold 1..members.length, ≤64 total clause-member slots, and every human 1..total referenced at least once. The creator applies the duplicate-factor guard (same Prism Card secret or identical factor material among a clause's members) to every clause with `threshold > 1`; `threshold=1` clauses may repeat factors, distinct cards sharing colors/passphrase are allowed, and a human/card may be reused across clauses when the duplicates do not co-occur in a `threshold>1` clause. This remains a misconfiguration guard, not proof of distinct people.

The public header contains exactly:

```text
version:"tri-color-file/v8", policyId,
humans:[{index:1..N, label, kdf:{name,salt,...}, hasPassphrase,
         passkey:{credentialId,salt,rpId}|null}],
policy:{schema:"prism-policy/v1", clauses:[{id, label, threshold,
        members:[{index, wrapIv, wrappedShare}, ...]}]},
packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize
```

The header is encoded as 16-byte magic + 4-byte big-endian header length + UTF-8 JSON header, with a **64 KiB** JSON cap (`MAX_V8_FILE_HEADER_BYTES`). `filename`, `title`, `mimeType`, and `createdAt` exist only in the encrypted metadata record (≤16 KiB plaintext) — the public header has no filename, title, or creation time. Header JSON has the same 64 KiB cap as v6 and is larger than v5's 16 KiB header; it contains policy members, wrapped shares, and passkey descriptors; policy structure, clause/human labels, KDF parameters, passphrase modes, passkey descriptors `{credentialId, salt, rpId}`, `policyId`, `fileId`, surface colors, and `chunkSize` are public and authenticated. Human validation bounds, KDF shapes, aggregate budgets (Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations; PBKDF2 `Σiterations ≤ 64,000,000`), 32-byte `packetSalt`, 12-byte `iv`, 16-hex `policyId`/`fileId`, hex surface colors, and `chunkSize` 64 KiB–4 MiB are validated by `validateV8FileHeader`; `createFileDecryptorV8` also validates the header.

### v8 key material and domains

Per-human key-encryption key (KEK) material:

```text
JSON.stringify(["PrismSeal:key-material","v8",...canonicalColors,triSkeleton,
                normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])
```

`canonicalColors` are `C1<C2<C3` uppercase `#RRGGBB`; `triSkeleton` is the 48-trit skeleton; `passphrase` is NFC-normalized (≤1024 chars; `""` when absent/not required); `cardSecretBase64` is standard base64 of the 20-byte Prism Card secret; `prfBase64OrNull` is standard base64 of the 32-byte WebAuthn PRF output or JSON `null`. The KEK is derived with that human's salt and Argon2id/PBKDF2 configuration (`dkLen = 32`), imported as AES-GCM-256, and **derived once per supplied human in decryption** (reused across every clause that human belongs to).

Other v8 domains:

- AAD builder: `JSON.stringify(["PrismSealAAD","v8",context,...fields])`.
- Surface: `SHA-256("PrismSeal:v8:surface|" + rawCEK + "|" + rawPacketSalt + "|" + rawIV)` (raw bytes with ASCII `|` separators); first three digest bytes map to `48 + (byte % 112)` per RGB channel as uppercase `#RRGGBB`; `lightTone`/`darkTone` are presentation-only `mixWithWhite(mixedColor, 0.28)` / `mixWithBlack(mixedColor, 0.5)`. Computing it requires the CEK; it is bound by chunk AAD rather than recomputed at decryption.
- `fileId` (and `packetId` alias) = first 16 lowercase hex of `SHA-256("PrismSeal:v8:file-id|" + base64(packetSalt) + "|" + base64(iv))`. Public identifier derived from public randomness, not a key verifier.
- `policyId` = first 16 lowercase hex of `SHA-256("PrismSeal:v8:policy-id|" + JSON.stringify(canonicalPolicyDefinition))`, where `canonicalPolicyDefinition(policy) = [policy.schema, policy.clauses.map(clause => [clause.id, clause.label, clause.threshold, clause.members.map(member => memberIndex)])]` using the normalized definition. `policyId` is a **public identifier** derived from the normalized policy and bound in AAD; validation checks only its 16-hex format (**not recomputed synchronously at decryption**), and tampering with it breaks AAD. It is not a key verifier, signature, or proof of policy integrity beyond AAD.

### Per-clause Shamir sharing, wrapping, and records

1. The creator path resolves participants (1–16), KDF bounds/aggregate budgets, policy validation, and the per-clause duplicate-factor guard for `threshold > 1` before deriving any key (`preparePrismPolicySetup`). `encryptPolicyFileBytes` requires a participants array.
2. Generate the random 32-byte **CEK**, random 32-byte `packetSalt`, random 12-byte `iv`; derive `fileId`, `policyId`, and the v8 surface; validate the header and enforce the 64 KiB header cap.
3. Generate one random 32-byte KDF salt per human, resolve each human's KDF, and derive each human's KEK **once** from the v8 key material (with that human's passphrase, card secret, and optional PRF).
4. For **each clause**, independently Shamir-split the same CEK over GF(2^8) (AES polynomial `0x11b`) into `m = members.length` 32-byte sub-shares with threshold `t = clause.threshold` (fresh random coefficients per clause; evaluated at `x = 1..m` in `members` array order; for `t = 1` every sub-share equals the CEK by design). For each member position 1..m: generate a fresh random 12-byte `wrapIv`; build the v8 clause AAD (below) using the member human's descriptor and clause fields; wrap the 32-byte sub-share with AES-GCM-256 under that human's KEK → 48-byte `wrappedShare` (32-byte ciphertext + 16-byte tag).
5. Record 0 is the encrypted metadata record (`kind "meta"`, index 0, `isFinal false`, plaintext ≤16 KiB); records 1..N are data chunks (`kind "data"`, index 0..N−1, `isFinal true` only on the last; an empty file has one empty final data chunk). Each record is framed as 4-byte big-endian ciphertext length + AES-GCM ciphertext+tag. Nonce = 12-byte header `iv` with its last 4 bytes XORed with the big-endian counter (meta 0, data `1+index`). Each record is encrypted once under the CEK with the v8 chunk AAD below. Limits: data up to **16 GiB**, **16,384 chunks**, chunk size **64 KiB–4 MiB** (default **1 MiB**), metadata ≤16 KiB plaintext, header JSON ≤64 KiB. **Nonce-reuse guard (v3/v5/v6/v8)**: streaming encryptors (`createFileEncryptor`, `createFileEncryptorV5`, `createFileEncryptorV6`, `createFileEncryptorV8`) track issued records and reject a second `encryptRecord(kind, index, ...)` for the same `(kind, index)` on the same instance with `File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.` This prevents accidental AES-GCM nonce reuse (for example re-encrypting a chunk with a different `isFinal` flag); normal streaming calls that encrypt each record once are unchanged. `requireBase64Field` also requires string base64 fields, rejecting non-string values (for example arrays) with `<field> must be valid base64.` across header/descriptor validation.

Each clause uses its own independent random polynomial(s) for the same CEK, so sub-shares are bound to their clause and position; shares from different clauses are **not** interchangeable. The payload is not duplicated per clause; each clause wraps only CEK sub-shares under per-human KEKs. Any `t` valid member shares of one clause reconstruct the CEK via Lagrange at 0; combining shares from different clauses does not reconstruct the CEK. The GF(2^8) routine and this cross-clause independence have **not** been formally verified or independently audited.

### v8 AAD

`humanDescriptorFields = [index, label, ...kdfAadFields, hasPassphrase, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]`, with `kdfAadFields` reusing v3 (stored base64 strings as-is).

**Clause-member wrap AAD** (`context = "clause"`):

```json
["PrismSealAAD","v8","clause",fileId,policyId,policy.schema,
 clause.id,clause.label,clause.threshold,
 clause.members.map(m=>m.index),position, ...humanDescriptorFields, wrapIv]
```

where `position` is 1..m in clause member order. `wrappedShare` is omitted from its own wrap AAD (it is the GCM ciphertext) but is committed in every chunk AAD.

**Chunk AAD** (`context = "chunk"`, built by `buildV8ChunkAad`):

```json
["PrismSealAAD","v8","chunk","file",version,fileId,policyId,policy.schema,
 clauses.map(c=>[c.id,c.label,c.threshold,
                  c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]),
 humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone,
 chunkSize, kind, index, isFinal]
```

where `version` is `"tri-color-file/v8"` and human descriptors are in index order 1..N. The clause AAD binds `fileId`/`policyId`, policy schema, clause id/label/threshold, the full ordered member-index list, member position, human descriptor, and `wrapIv`; every chunk AAD commits to the entire public header (all clauses and member entries including wrap IVs and wrapped shares, every human descriptor, salt/IV/surface, chunk size) and the record's kind/index/`isFinal`. Changing any bound field invalidates unwrapping and/or record authentication; malformed changes may fail structural validation first. Truncation, trailing data, record reordering/duplication, and cross-file/cross-clause substitution fail.

### v8 decryption and failure behavior

1. `parseFileHeaderV8` checks magic/length/JSON and runs `validateV8FileHeader`; `createFileDecryptorV8` validates the header again. A malformed header fails with structural errors (`Invalid tri-color file header length.`, `Invalid tri-color file header JSON.`, `Unsupported or invalid tri-color file container.`, `File policyId has an invalid format.`, `File chunkSize ...`, policy validation errors, etc.).
2. Build credentials: `options.credentials` array entries `{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}` or a single credential from `colors` + options. `shareIndex` defaults to 1 only when `humans.length === 1`; multi-human files require it (`Provide shareIndex for each credential of a multi-human v8 file.`); out-of-range → `Share index is out of range for this v8 file.`; no credentials → `A v8 policy file requires human credentials.` Malformed credential structural errors can surface as the first credential error when nothing resolved (`Each human credential must be an object.`, `Each human credential requires its three colors.`).
3. For each credential: skip humans already resolved; if the credential lacks card input, record missing card; if the human has a passkey descriptor and the credential lacks a passkey object, record missing passkey; if the human requires a passphrase and none is supplied, record missing passphrase; validate the PRF/credentialId against the human descriptor (v5 rules); derive the KEK **once**; unwrap every clause-member wrap for that human index (wrong factors/tamper simply fail unwrap). Mark the human resolved if at least one of their member wraps unwrapped. Extra malformed/duplicate credentials are ignored once any clause is satisfied.
4. For each clause in stored order: collect unwrapped member shares by member position; if at least `threshold`, take the first `threshold` by member position (ascending) and combine via Lagrange at 0 to a candidate CEK; try AES-GCM payload decrypt with the record nonce/AAD. Unlike v7, there is no per-clause payload trial: once any clause reaches `threshold`, its candidate CEK is used for all records, and a wrong CEK/tampered record yields the generic record failure.
5. If no clause reaches threshold, report: missing card (single human `A Prism Card is required to decrypt this v8 policy file.` / multi `A Prism Card is required for one or more human shares of this v8 policy file.`); else missing passkey (`Passkey verification is required to decrypt this v8 policy file.` / `Passkey verification is required for one or more human shares of this v8 policy file.`); else missing passphrase (`A passphrase is required to decrypt this v8 policy file.` / `A passphrase is required for one or more human shares of this v8 policy file.`); else if nothing resolved and a first credential error exists, that error; else `Not enough valid human shares to satisfy any policy clause for this v8 file.` The PRF is required only for a passkey-descriptor human whose share is actually used in the satisfied clause; a card-only clause decrypts with 0 PRFs.
6. Record decryption errors: framing/length violations give `Invalid tri-color file record.`/`Invalid tri-color file record length.`; AES-GCM failure gives `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.` `decryptFileContainerV8` also rejects missing metadata/data records, trailing data, too many chunks, and oversized decrypted output.

### CLI and UI

- **Encrypt**: `node cli.js encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` accepts 1–16 participant JSON files (at least one) and exactly one policy file, with no `--threshold`. Participant JSON uses the strict v6/v7 shape `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; unknown fields/non-string values/non-array colors are rejected. Top-level `--color`/`--colors`, card flags, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` are rejected for v8 (factors live in participant JSON); KDF flags, `--title`, `--mime`, `--chunk-size`, and `--force` work as defaults. `--policy-file` is v8-only for `encrypt-file`; v6 still requires `--threshold` and rejects `--policy-file`; v8 rejects `--threshold`.
- **Decrypt**: `decrypt-file` auto-detects v8 and requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); top-level colors/card/passkey/global passphrase are rejected for v8. `--credential-file` applies to v6/v8 only on `decrypt-file`. Output summaries include `policyId`, `clauses`, `humans`, `chunks`, `packetId` (= `fileId`); decrypt summaries also include `title`/`filename`/`mimeType`/`bytes`.
- **Scope**: `rotate-file` rejects v8 (and v5/v6) and accepts v2/v3 only; `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; v8 has no export page, batch, migrate, rotate, or re-wrap path. Participant/credential JSON is strict; policy definition files are parsed as JSON objects and validated by the policy rules.
- **Web UI**: the Prism Policy card keeps the v7 packet composer and adds `#policyFileInput`, `#policyFileRunBtn`, `#policyFileStatus` for v8 files. It reuses participant rows/policy JSON/KDF, validates the policy setup including the per-clause duplicate-card guard before any WebAuthn, registers sequential WebAuthn passkeys only for checked rows, streams chunks at a 1 MiB default, downloads `<original>.pseal`, needs no active Prism Card, and has no v8 JSON/HTML export. The Human Wall multi-human/policy decrypt section adds `#quorumPolicyFileInput` (accepts `.pseal`), parses headers up to ~65,556 bytes, renders human rows and clauses, requires passkey PRF only for filled passkey rows, and streams decryption to a download; the normal button shows a neutral prompt when passkey humans exist, no-passkey policy files decrypt normally, and 0-PRF card-only clauses work. v4/v5/v7 packet textarea/import stays working; loading a JSON/HTML packet source clears v8 loaded state and vice versa. File mode redirects both v6 quorum and v8 policy `.pseal` files to the Human Wall decrypt section via the generalized `#quorumPolicyFileInput` import.

### v8 security status

v8 inherits all v5/v7 Human Wall and Prism Policy assumptions and limits (bearer Prism Cards; optional passkey PRF with synced-passkey/PRF-leakage/compromised-authenticator risks; local-agent WebAuthn prompting; no liveness/attestation/trust policy; no independent audit), plus file-specific caveats: the public header (up to 64 KiB) exposes policy structure, clause/human labels, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `fileId`, surface, and `chunkSize` (but not filename/title/MIME/`createdAt`, which stay encrypted in the metadata record); policy structure cannot be hidden; there is no NOT/veto/time/order/weighted policy, no policy signature/witness/audit log, and no proof of distinct humans. One human holding enough cards/passkeys for a clause can satisfy it; the per-clause duplicate guard is a creation-time sanity check only. v8 is a single container: no resumable/seekable path, no rotation/migration/re-wrap, no batch, and no export page. The CLI cannot perform WebAuthn and accepts PRF files/pasted PRFs (sensitive). v6 quorum files are supported in the workbench since 9.0.0 (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn). No v8-specific code (policy validation reuse, per-clause Shamir schedule, clause/chunk AAD, header validation, streaming CLI, workbench file encrypt/decrypt) has been independently audited or formally verified, and there is no formal proof of the access-structure construction, cross-clause share independence, or v8 chunk/AAD binding.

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

For v5, `buildExportPage` uses a dedicated self-contained page with the validated v5 packet embedded (JSON-escaped), the vendored Argon2id runtime, and a v5 decrypt runtime. It renders one credential section per share (`data-share-index`) with label, three colors, an optional passphrase field only when `hasPassphrase` is true, a Prism Card code field, and — for passkey-required shares — a `.share-prf` base64 input (with `data-passkey="true"`, `data-passkey-id`, and a public note showing the credential ID and `rpId`). The page cannot invoke WebAuthn directly (origin binding), so passkey shares require a pasted 32-byte base64 PRF obtained on the origin that created the passkey or via CLI/other tool. The page processes shares locally, loads no external assets or QR libraries, and does not embed card codes, passphrases, plaintext, or PRF output. Visible public facts include the mixed color, `createdAt`, gate threshold/total, share labels, passphrase/passkey-mode notices, passkey credential ID/`rpId`, and packet ID. Escaping/validation matches the other layouts; wrong/missing factors show local status text. PRF inputs are sensitive secrets and must be handled offline.

For v7, `buildExportPage` uses a dedicated self-contained page with the validated v7 packet embedded (JSON-escaped), the vendored Argon2id runtime, and a v7 decrypt runtime (`decryptPacketV7`). The hero shows policy clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, and `createdAt`. One credential section is rendered per human (`data-share-index`, `data-passkey`, `data-passkey-id`; classes `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, `.share-prf` for passkey humans) with a manual PRF input. Exported pages cannot invoke WebAuthn (origin-bound); passkey humans need a PRF pasted from the matching origin or CLI/other tool. The handler validates the packet and calls `decryptPacketV7` with credentials; processing is local, no external assets are loaded, and no card codes, passphrases, plaintext, or PRF outputs are embedded. Labels/title/clause labels/descriptors are escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, U+2029. Wrong/missing factors or insufficient clauses surface locally; XSS tests are included in `tests/v7.test.mjs`.

## Error Handling and Side Channels

- Decryption failures from wrong keys/passphrases and tampered ciphertext/AAD are reported with generic messages; malformed containers may fail with structural validation errors before cryptographic checks. v4 adds specific messages for a missing card and (for a 1-of-1 packet) a missing required passphrase; a multi-share packet that cannot collect enough valid shares reports `Not enough valid human shares...` (or the quorum card-required message if a supplied credential had no card), while payload tampering after k valid shares yields a generic payload failure. v5 adds the analogous explicit messages for a missing passkey (`Passkey verification is required for this v5 packet.` / `...for one or more human shares...`), malformed PRF (`Passkey PRF output must be exactly 32 bytes.`), and credentialId mismatch; wrong PRF/card/colors/passphrase/tampering remains generic. v5 files report missing card/passphrase/passkey explicitly and use a generic `File decryption failed...` for wrong factors/tampering. v6 files report missing card/passphrase/passkey explicitly (single `...to decrypt this v6 file.` vs multi `...for each human share...` / `...for one or more human shares...`), use `Not enough valid human shares to decrypt this v6 file (k of n required).` for insufficient shares, and use the generic `File decryption failed...` for wrong factors/tampering. **v7** adds single/multi explicit messages for missing card (`A Prism Card is required to decrypt this v7 policy packet.` / `A Prism Card is required for one or more human shares of this v7 policy packet.`), missing passkey (`Passkey verification is required to decrypt this v7 policy packet.` / `...for one or more human shares...`), and missing passphrase (`A passphrase is required to decrypt this v7 policy packet.` / `...for one or more human shares...`); insufficient valid shares reports `Not enough valid human shares to satisfy any policy clause.`; enough shares for a clause but payload failure reports `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.` Malformed PRF/credentialId mismatch follow v5 wording. `rotate-file` rejects v5, v6, and v8 with clear messages.
- **v8** file decryption adds explicit single/multi-human messages for missing card (`A Prism Card is required to decrypt this v8 policy file.` / `A Prism Card is required for one or more human shares of this v8 policy file.`), missing passkey (`Passkey verification is required to decrypt this v8 policy file.` / `...for one or more human shares...`), and missing passphrase (`A passphrase is required to decrypt this v8 policy file.` / `...for one or more human shares...`); no credentials gives `A v8 policy file requires human credentials.`; missing `shareIndex` on a multi-human file gives `Provide shareIndex for each credential of a multi-human v8 file.`; insufficient/wrong shares gives `Not enough valid human shares to satisfy any policy clause for this v8 file.`; a failed record gives `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.` Header length/JSON/version/policy errors surface structurally before KDF work.
- Validation errors occur before expensive KDF work where possible (version, bounds, field shapes, lengths, passkey descriptor/PRF length, batch work budgets, the v4/v5/v6/v7/v8 aggregate gate budgets, and v7/v8 policy shape/limits). The creator path for v8 validates participants, aggregate KDF budget, policy shape, and the per-clause duplicate-factor guard before deriving any key. The v9 `validateQuorumFileSetup` export performs the same v6 quorum-file validation synchronously without deriving keys (shared internal helper with `createFileEncryptorV6`); the workbench calls it before WebAuthn; the CLI still validates inside `createFileEncryptorV6`. v4/v5/v6 decryption performs one KDF per supplied credential attempt and targets only that credential's share index; **v7/v8 derive one KEK per supplied human** (skipping already-resolved humans) and attempt every clause-member wrap for that human, which may be several wraps per KDF, but still avoids an all-humans KDF loop; repeated attempts at an unresolved index can repeat the KDF. The gate budget still protects validators/decryptors from accepting unbounded declared KDF costs. KDF parameters, labels, policy structure, and v5/v6/v7/v8 passkey descriptors (credential ID, salt, rpId) are public and authenticated; v6/v8 headers may be up to 64 KiB.
- PBKDF2, AES-GCM, HMAC, and SHA-256 use WebCrypto. Argon2id runs in the vendored pure-JavaScript implementation: it is slower than native Argon2, blocks the caller's thread in browsers, allocates memory proportional to `m`, and is not claimed to be constant-time or side-channel-hardened like a native library. This project does not claim constant-time behavior at the JavaScript level and does not wipe secrets from memory.
- No plaintext, color, passphrase, card code, PRF output, salt, or key is sent to a server; all operations run locally. In the web workbench, camera frames used for optional QR scanning are processed locally in the browser and are not uploaded; QR generation (`qrcode-generator` 2.0.4) and decoding (`jsQR` 1.4.0) are vendored and run locally. Card IDs and swatches are public derivations of the card secret; the printed card/QR/JSON contain the secret code and must be treated as offline credentials. The card secret is a bearer credential if copied. Passkey PRF output and `--passkey-file` JSON are factors: never log, paste into untrusted pages, or send them with the packet; exported pages cannot invoke WebAuthn and require a pasted PRF for passkey shares.

## Security Status and Future Work

- **No independent third-party security audit has been performed for v1–v9.** Internal review and automated tests are not a substitute for an independent audit. Release artifacts include SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`), which authenticates artifact integrity/provenance, not the correctness or security of the code.
- The three-color set stays at ~2^69.42 entropy; the optional passphrase is the main way to add user-chosen entropy beyond the colors. Its strength matters.
- v4's Human Wall adds a 160-bit random offline card secret per share, a random per-packet CEK, per-share AES-GCM wrapping, and Shamir k-of-n threshold sharing over GF(2^8). It is a possession/knowledge gate, **not** a proof of humanity or an AI detector. The card is a bearer credential; the v4 design itself has no liveness/biometric check, no WebAuthn/passkey or hardware-bound key support, no protection from a compromised device/extension/virtual camera or a coerced human, and no recovery/escrow. A single human holding k cards can satisfy k-of-n. v4 packets are single/quorum artifacts only; batch, migrate, and rotate paths reject them, and there is no v4 file container. None of the v4-specific code (Prism Card, GF(2^8) sharing, quorum handling, export-page runtime, QR vendor code/UI path) has been independently audited or formally verified.
- v5 "Human Wall 2.0" adds an optional per-share 32-byte WebAuthn Passkey PRF factor on top of v4's factors, plus single-share v5 streaming files. The PRF descriptor (`credentialId`, 32-byte salt, `rpId`) is stored in the share and authenticated; the PRF output is never stored. Browser flows use WebAuthn create/get with the PRF extension, `userVerification: "required"`, a user gesture, and RP ID/origin binding (`rpId === location.hostname`; `127.0.0.1` fails RP ID validation; use `localhost` or HTTPS). The CLI/core accept a precomputed PRF as an opaque factor and do not verify origin or UV. Synced passkeys may replicate across devices; authenticator/OS/browser compromise, malicious extensions, local agents triggering WebAuthn with user approval, PRF leakage, coercion, and photographed cards remain outside the guarantee. There is no liveness, attestation/trust policy, or independent audit. v5 files are single-share only; v5 batch/migrate/rotate/quorum-file/rotate-file paths do not exist; v5 files are not resumable. The v5 workbench supports v4/v5 quorum packets (per-participant v5 passkeys via WebAuthn); v6 quorum files have full workbench support since 9.0.0 (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn).
- v6 "Quorum Stream" adds k-of-n quorum streaming files (`tri-color-file/v6`): a single container with 1–16 Shamir-split CEK shares, per-share v6 KEK wrapping, v6 key-material/AAD/surface/fileId domains, a 64 KiB header bound, encrypted metadata, and v6 chunk AAD committing to every share descriptor and wrapped share. Any k valid shares decrypt; a passkey-required share is only needed if it is among the k used. v6 files have full workbench UI support since 9.0.0 (encrypt controls + generalized `.pseal` decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered for Blob download), are single-container (not resumable/seekable), and have no batch/migrate/rotate/re-wrap/export-page path. The invariant harness `scripts/verify-invariants.mjs` (`npm run verify:invariants`, separate from the 91-test suite) is repeatable testing, not an independent audit or formal proof. They inherit every Human Wall 2.0 boundary (bearer cards, optional synced/compromised PRF, no liveness/attestation/trust policy, no audit) and the quorum caveat that k-of-n is threshold-of-shares, not distinct people.
- v7 "Prism Policy" adds policy packets (`tri-color-cipher/v7`, `prism-policy/v1`): an OR of 1–8 threshold ceremony clauses over 1–16 human shares (≤64 clause-member slots), each clause an independent Shamir GF(2^8) split of the same random CEK into per-member sub-shares wrapped AES-GCM-256 under per-human KEKs (derived once per supplied human), with clause-member wrap AAD and payload AAD binding the complete policy and human descriptors, `policyId`/`packetId` derivation, per-clause duplicate-factor guards for threshold>1, v7 export pages, CLI participant/policy/credential flows, and workbench composer + quorum/policy decrypt. Any one clause whose threshold of member shares is supplied unlocks the single payload; shares from different clauses are not combinable; passkey PRFs are needed only when a used share has a passkey descriptor (card-only clauses decrypt with 0 PRFs). v7 is packet-only with public policy metadata, no NOT/veto/time/order/weighted policy, no policy signature/witness/audit log, no hiding of policy structure, and no v7 files/batch/migrate/rotate/rotation. It inherits every Human Wall 2.0 boundary and the quorum caveat (one human with enough cards/passkeys for a clause can satisfy it; per-clause duplicate guard is not proof of distinct people). There is no formal proof or independent audit of v1–v9, including cross-clause share independence.
- v8 "Prism Policy Stream" adds policy streaming files (`tri-color-file/v8`, `prism-policy/v1`): the same OR-of-threshold clause structure over 1–16 human shares, per-clause independent Shamir GF(2^8) splits of one random CEK with per-member v8 KEK wrapping and fresh `wrapIv`, clause-member wrap AAD, and v8 chunk AAD binding the complete public header (policy structure, all wrapped shares, human descriptors, salt/IV/surface, chunk size) plus record kind/index/`isFinal`. Each human KEK is derived once; metadata and data records are encrypted once under the CEK with AES-GCM-256. Any one satisfied clause unlocks the file; passkey PRFs are needed only for passkey humans used in the satisfied clause; card-only clauses decrypt with 0 PRFs. The header is public and authenticated up to 64 KiB (policy structure/labels/human descriptors/`policyId`/`fileId`/surface/`chunkSize`; no filename/title/MIME/`createdAt`), metadata is encrypted (≤16 KiB plaintext), and the data limit is 16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB. v8 is file-only: no v8 packet/export page/batch/migrate/rotate/rotation/re-wrap/resumable path; `rotate-file` rejects v5/v6/v8. It inherits every Human Wall 2.0 boundary, the quorum caveat (one human with enough cards/passkeys for a clause can satisfy it; per-clause duplicate guard is not proof of distinct people), and has no NOT/veto/time/order/weighted/hidden policy, no audit log/clause witness, no liveness/attestation/trust policy, and no independent audit or formal proof (v1–v9). v6 quorum files have workbench support since 9.0.0.
- Known limitations: pure-JS Argon2id performance, memory, and side-channel caveats; no secure memory wiping; large files depend on available memory (use the streaming APIs); XSS in the host page can capture keys and pasted PRFs; no formal verification; v4 card/quorum assumptions, v5/v6/v7/v8 passkey/PRF assumptions, v7/v8 Prism Policy public policy metadata/OR-of-threshold semantics/per-clause duplicate guard scope, v6/v8 64 KiB public header exposure, v8 single-container non-resumable file design, v6 UI Blob buffering, and bearer-card/PRF-leakage risk as above; the invariant harness (`npm run verify:invariants`) is not an audit or formal proof.
- Possible future hardening: independent cryptographic/security audit and formal verification (including v5/v6/v7/v8 passkey/PRF handling, v6/v8 file key-material/AAD/header-bound handling, v7/v8 Prism Policy access-structure construction/cross-clause share independence/policyId binding, GF(2^8) sharing, AAD coverage, export-page runtimes, and UI flows), native or WASM Argon2id, secure memory handling, a deliberate v5/v6/v7/v8 share-replacement/re-wrap ceremony (v5/v6/v7/v8 rotation/migration), resumable/seekable v8 (and legacy v5/v6/v7) files, v5–v8 rotation/migration/re-wrap, authenticator attestation/trust policy, broader real-device/browser WebAuthn PRF testing, and liveness/biometric gesture; the v6 workbench UI and v9 invariant harness are implemented (the harness is not a formal proof). Liveness and attestation policy are **not implemented today**; passkey PRF user verification is implemented optionally for v5/v6/v7/v8, and v8 policy streaming is now implemented (no longer roadmap).
