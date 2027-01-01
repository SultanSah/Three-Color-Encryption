# Packet, Batch, and File Schema

## Versioning Overview

| Artifact | Current version | Legacy versions |
| --- | --- | --- |
| Single packet | `tri-color-cipher/v3` | `tri-color-cipher/v2`, `tri-color-cipher/v1` (decrypt/migrate) |
| Batch envelope | `tri-color-cipher-batch/v3` | `tri-color-cipher-batch/v2`, `tri-color-cipher-batch/v1` (decrypt/migrate) |
| File container | `tri-color-file/v3` | `tri-color-file/v2` (decrypt/migrate) |
| Export page | Self-contained HTML embedding one packet | v1/v2 packets still render and decrypt |

Readers must inspect `version` before interpreting fields. v3 encryption is the default for every new packet, batch, and file. v1 and v2 artifacts remain accepted by `decrypt`, `migrate`, `rotate`, and the UI import flow. Unknown versions are rejected. Bare JSON arrays are accepted only for legacy v1 packets or for arrays of signed batch envelopes (≤200 packets total, duplicate packets rejected, aggregate PBKDF2 work ≤450,000,000 iterations and aggregate Argon2id work ≤200,000,000 KiB-iterations).

## Single Packet v3

```json
{
  "version": "tri-color-cipher/v3",
  "title": "Example title",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "kdf": {
    "name": "argon2id",
    "salt": "<base64 of 32 random bytes>",
    "memoryKiB": 19456,
    "iterations": 2,
    "parallelism": 1
  },
  "hasPassphrase": false,
  "iv": "<base64 of 12 random bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "0123456789abcdef",
  "cipherText": "<base64 ciphertext || 16-byte GCM tag>"
}
```

PBKDF2 fallback KDF object:

```json
{ "name": "pbkdf2-sha256", "salt": "<base64 of 32 random bytes>", "iterations": 600000 }
```

### Field Notes

- `version`: `tri-color-cipher/v3`; required.
- `title`: non-empty UTF-8 string, at most 512 characters; authenticated in AAD and visible publicly.
- `createdAt`: ISO-8601 timestamp string, at most 64 characters; authenticated in AAD.
- `kdf`: object; `salt` is standard padded base64 decoding to exactly 32 bytes. `name` is `argon2id` (with `memoryKiB` 19456–262144, `iterations` 2–10, `parallelism` 1–4, and `memoryKiB ≥ 8 × parallelism`) or `pbkdf2-sha256` (with `iterations` 600000–2000000). All KDF fields are authenticated in AAD. Defaults: Argon2id with `memoryKiB: 19456, iterations: 2, parallelism: 1`; PBKDF2 fallback with `iterations: 600000`.
- `hasPassphrase`: boolean. `true` means encryption used a non-empty passphrase; decryption requires it. `false` means the passphrase slot in the key material is the empty string. Authenticated in AAD.
- `iv`: standard padded base64 decoding to exactly 12 bytes; authenticated in AAD.
- `mixedColor`, `lightTone`, `darkTone`: uppercase `#RRGGBB`; `mixedColor` is key-derived (requires the KDF output), tones are presentation-only. `mixedColor` is authenticated in AAD.
- `packetId`: 16 lowercase hex characters derived from public salt/IV; an identifier included in AAD, not a key verifier.
- `cipherText`: standard padded base64, at least 16 bytes (GCM tag), at most 64 MiB decoded; AES-GCM-256 ciphertext || tag.
- v3 has no top-level `salt`, `iterations`, or `triFingerprint` fields; KDF parameters live only under `kdf`.

Passphrase input is a string normalized with Unicode NFC and limited to 1024 characters. An empty or omitted passphrase means no passphrase; any non-empty value produces `hasPassphrase: true`. On decryption, supplying a passphrase for an artifact whose `hasPassphrase` is false has no effect.

### v3 AAD

```text
Argon2id:
["PrismSealAAD","v3","packet","tri-color-cipher/v3","argon2id",salt,memoryKiB,iterations,parallelism,null,hasPassphrase,title,createdAt,mixedColor,packetId,iv]
PBKDF2:
["PrismSealAAD","v3","packet","tri-color-cipher/v3","pbkdf2-sha256",salt,null,iterations,null,null,hasPassphrase,title,createdAt,mixedColor,packetId,iv]
```

`salt` and `iv` are the stored base64 strings.

## Batch Envelope v3

```json
{
  "version": "tri-color-cipher-batch/v3",
  "batchTitle": "Batch Demo",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "itemCount": 2,
  "batchId": "0123456789abcdef",
  "batchSalt": "<base64 of 32 random bytes>",
  "batchMac": "<base64 of 32-byte HMAC-SHA256>",
  "packets": [
    { "...single v3 packet..." : "..." }
  ]
}
```

### Field Notes

- `version`: `tri-color-cipher-batch/v3`.
- `batchTitle`: non-empty UTF-8 string, at most 512 characters; shown publicly and used (sanitized) for export directory names.
- `createdAt`: ISO-8601 timestamp.
- `itemCount`: integer equal to `packets.length`, from 1 to 20.
- Every packet must be v3 and share the same `hasPassphrase` value and the same KDF policy key: `argon2id|memoryKiB|iterations|parallelism` or `pbkdf2-sha256|iterations`. Each packet still has its own salt, IV, derivation, and ciphertext.
- Work budget: Argon2id `Σ(memoryKiB × iterations) ≤ 1,000,000` KiB-iterations; PBKDF2 fallback `Σ(iterations) + 600,000 (batch MAC) ≤ 32,000,000`. Packets that would exceed the budget are rejected before derivation; a single packet whose own Argon2id cost exceeds 1,000,000 cannot be placed in a batch.
- `batchId`: 16 lowercase hex characters, the first 16 hex of `SHA-256("PrismSeal:v3:batch-id|" + packetIds.join("|"))`.
- `batchSalt`: standard padded base64 decoding to exactly 32 random bytes, fresh per envelope.
- `batchMac`: 32-byte HMAC-SHA256 over `["PrismSealBatchMAC","v3",batchTitle,createdAt,itemCount,batchId,kdfPolicyKey,hasPassphrase,[ordered packetIds]]`, where `kdfPolicyKey` is `argon2id|memoryKiB|iterations|parallelism` or `pbkdf2-sha256|iterations`. The key is PBKDF2-HMAC-SHA256 with 600,000 iterations and salt `batchSalt` over `JSON.stringify(["PrismSeal:v3:batch-mac", C1, C2, C3, triSkeleton, passphrase])`, where `passphrase` is the effective passphrase (empty when `hasPassphrase` is false; required when true). This authenticates batch title, timestamp, count, batchId, KDF policy, passphrase mode, membership, and order.
- `packets`: non-empty array of v3 packets; each packet authenticates its own title and ciphertext.
- Splitting: legacy/forced migrations and rotations split larger collections into multiple v3 envelopes by the 20-item limit and the KDF budget. Split titles are `<sanitized prefix> Part N` (N from 1), kept unique and within 64 characters; CLI file outputs use `.part-N` suffixes. Each part is independently signed and budget-checked.

## Export Page Embedding

Standalone export pages embed the normalized packet in:

```html
<script id="tri-color-packet" type="application/json">...</script>
```

The embedded JSON escapes `<`, `>`, `&`, and line/paragraph separators. The page validates the packet before generating CSS variables and HTML; invalid field shapes are rejected and text fields are HTML-escaped. The exported runtime is self-contained and decrypts the embedded v1, v2, or v3 packet without the main app.

- v3 pages inline the vendored Argon2id runtime (about 130 KB) and render a passphrase input only when `hasPassphrase` is true.
- v1 and v2 pages are self-contained without the Argon2id runtime. v1 pages show the legacy `triFingerprint` and a warning; v2 pages show a legacy v2 migration note.
- The visible public facts are the mixed color, `createdAt`, and packet ID (v1: `triFingerprint` instead of packet ID).

## `.pseal` File Container v3

v3 is a streaming, chunked container. Binary layout (big-endian lengths):

```text
offset  size   field
0       16     magic: "PRISMSEALFILEv3\n"
16      4      headerLength (uint32 BE)
...     var    header JSON (UTF-8)
...     var    records; each record is:
                 4-byte BE ciphertextLength
                 ciphertextLength bytes of AES-GCM ciphertext (includes 16-byte tag)
```

Public header JSON:

```json
{
  "version": "tri-color-file/v3",
  "kdf": {
    "name": "argon2id",
    "salt": "<base64 of 32 bytes>",
    "memoryKiB": 19456,
    "iterations": 2,
    "parallelism": 1
  },
  "hasPassphrase": false,
  "iv": "<base64 of 12 bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "0123456789abcdef",
  "chunkSize": 1048576
}
```

The public header is limited to 16 KiB and contains no filename, title, MIME type, or timestamp. `kdf` follows the v3 packet KDF rules (PBKDF2 fallback: `{name:"pbkdf2-sha256", salt, iterations}`).

Records:

- Record 0: kind `"meta"`, index `0`, `isFinal: false`; plaintext is UTF-8 metadata JSON `{title, filename, mimeType, createdAt}` (≤ 16 KiB), validated on encrypt and decrypt. Filenames are sanitized; path separators and control characters in metadata filenames are rejected.
- Records 1..N: kind `"data"`, index `0..N-1`; plaintext is the next ≤ `chunkSize` bytes of the file; `isFinal: true` only on the last data record. An empty file has one empty final data record.
- Framing: 4-byte BE `ciphertextLength`, then AES-GCM ciphertext + tag. `ciphertextLength` must equal the remaining record bytes and be at least 16.
- Nonce = base IV with its last 4 bytes XORed with the big-endian record counter (meta counter `0`; data counter `1 + index`). Every record uses a unique counter within the container.
- AAD = `JSON.stringify(["PrismSealAAD","v3","chunk","file", version, kdf.name, kdf.salt, memoryKiB_or_null, iterations, parallelism_or_null, null, hasPassphrase, packetId, mixedColor, lightTone, darkTone, iv, chunkSize, kind, index, isFinal])`.

Limits and APIs:

- Plaintext up to 16 GiB, also bounded by 16,384 chunks × `chunkSize`; `chunkSize` 65,536–4,194,304 bytes (default 1,048,576); at most 16,384 data chunks; header and metadata ≤ 16 KiB. The high-level decryptor enforces the 16 GiB plaintext bound.
- `createFileEncryptor(colors, options)` / `createFileDecryptor(header, colors, options)` expose `encryptRecord(kind, index, isFinal, plaintext)` and `decryptRecord(kind, index, isFinal, framedRecord)` for streaming callers. `encryptFileBytes` / `decryptFileBytes` are in-memory helpers; encryption defaults to v3 and decryption auto-detects v2/v3 magic.
- The decryptor requires a metadata record followed by ordered data records ending in a final data record. Missing metadata/data, truncated records, trailing bytes, wrong order or indices, and wrong key/passphrase/tampered records are rejected (structural failures may use distinct validation errors; AEAD failures share a generic message).

## Legacy Formats

### v2 Packet

```json
{
  "version": "tri-color-cipher/v2",
  "title": "Example title",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "iterations": 600000,
  "salt": "<base64 of 32 random bytes>",
  "iv": "<base64 of 12 random bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "0123456789abcdef",
  "cipherText": "<base64 ciphertext || 16-byte GCM tag>"
}
```

- `iterations`: 600000–2000000, authenticated in AAD; `salt` 32 bytes; `iv` 12 bytes; title ≤ 512 characters; `cipherText` 16 bytes–64 MiB.
- AAD: `["PrismSealAAD","v2","packet",title,createdAt,mixedColor,packetId,iterations]`. No public `triFingerprint`. No passphrase.

### v2 Batch Envelope

```json
{
  "version": "tri-color-cipher-batch/v2",
  "batchTitle": "Batch Demo",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "itemCount": 2,
  "batchId": "0123456789abcdef",
  "batchSalt": "<base64 of 32 random bytes>",
  "batchMac": "<base64 of 32-byte HMAC-SHA256>",
  "packets": []
}
```

- 1–50 v2 packets; combined PBKDF2 work (packet iterations + 600,000 for the batch MAC) ≤ 32,000,000. Every packet has version v2.
- `batchId` = first 16 hex of `SHA-256("PrismSeal:v2:batch-id|" + packetIds.join("|"))`.
- `batchMac` = HMAC-SHA256 over `["PrismSealBatchMAC","v2",batchTitle,createdAt,itemCount,batchId,[ordered packetIds]]`; the key is PBKDF2-HMAC-SHA256 with 600,000 iterations and salt `batchSalt` over `PrismSeal:v2:batch-mac|C1|C2|C3|tri-skeleton`.

### v2 `.pseal` File Container

```text
magic "PRISMSEALFILEv2\n" (16 bytes)
4-byte big-endian header length
header JSON (version, iterations, salt, iv, mixedColor, lightTone, darkTone, packetId)
AES-GCM ciphertext of:
  4-byte big-endian metadata length
  metadata JSON (title, filename, mimeType, createdAt)
  raw file bytes
```

- AAD: `["PrismSealAAD","v2","file",version,mixedColor,packetId,iterations]`.
- Limits: 64 MiB file, 16 KiB header, 16 KiB metadata. The whole file is processed in memory. `iterations` 600000–2000000, `salt` 32 bytes, `iv` 12 bytes.

### v1 Packet and Batch

```json
{
  "version": "tri-color-cipher/v1",
  "title": "Legacy example",
  "createdAt": "2026-04-12T00:00:00.000Z",
  "iterations": 210000,
  "salt": "<base64 of 16 bytes>",
  "iv": "<base64 of 12 bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "triFingerprint": "000000000000...222222222222",
  "cipherText": "<base64>"
}
```

- `iterations` 100000–2000000; title up to 4096 characters; `triFingerprint` format `12 trits + "..." + 12 trits`; `salt` 16 bytes; `iv` 12 bytes.
- Batch `tri-color-cipher-batch/v1`: `batchTitle`, `createdAt`, `itemCount`, `triFingerprint`, `mixedColor`, `packets`; up to 200 items and 50,000,000 combined iterations; no HMAC.
- Bare JSON arrays are accepted only for legacy v1 packets (1–200 items, ≤ 50,000,000 iterations) or for arrays of signed batch envelopes (`tri-color-cipher-batch/v1|v2|v3`, at most 200 total packets; each envelope is validated and its MAC verified independently). Bare v2 and v3 packet arrays are rejected; v2/v3 packets must be supplied inside their signed batch envelopes so `batchMac` cannot be bypassed. Multi-part outputs from `migrate`/`rotate` (a JSON array of v3 envelopes) can therefore be fed back into `decrypt`, `migrate`, and `rotate`.

**v1 is legacy decrypt-only.** Its `triFingerprint` and `mixedColor` collapse the public key-search space to thousands of candidates in reproduced samples (see [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md#legacy-v1-weakness)). Do not create new secrets with v1.

## Compatibility and Migration Rules

- Decryption supports v1/v2/v3 single packets, v1/v2/v3 batch envelopes (including arrays of signed batch envelopes), exported pages containing any supported packet, and `.pseal` v2/v3 containers.
- Encryption defaults to v3 for packets, batches, and files. `--format v1`/`--format v2` (packets/batches) and `--format v2` (files) exist only for deliberate compatibility testing/output; v1 prints a warning. Legacy formats have no passphrase or Argon2id support, and creating v1/v2 packets or batches with passphrase or KDF options is rejected.
- `migrateCollection` targets v3. It verifies source MACs and decrypts every source packet (including already-v3 batches) before reusing anything. v1/v2 content is re-encrypted as v3 with fresh randomness. Already-v3 singles are verified and reused unless `force` or a title override applies; already-v3 batches (including arrays of v3 envelopes) are verified packet-by-packet and reused unless `force` or a prefix override applies (a prefix override rebuilds/splits envelopes, reusing packets unless forced). Legacy batches or envelope arrays larger than a v3 envelope allows (20 items or the KDF budget) are split into multiple v3 envelopes with `Part N` titles (sanitized directory names unique within 64 characters; CLI file outputs get `.part-N` suffixes).
- `rotateCollection` always verifies and decrypts with the old colors (and old passphrase for v3), and re-encrypts as v3 with new colors and/or a new passphrase using fresh randomness and the same splitting rules. It works on v1/v2/v3 inputs and always outputs v3; the new color set may equal the old set for passphrase-only rotation.
- Migration and rotation preserve titles and batch prefixes unless overridden (`--title`, `--prefix`).
- Re-encryption generates fresh salts, IVs, IDs, and timestamps. Old artifacts are not deleted or invalidated by rotation; they remain decryptable under the old credentials.
- Readers should reject unknown versions instead of guessing field layouts. Bare v2/v3 packet arrays are never accepted; only arrays of properly signed batch envelopes (or legacy v1 packets) are accepted.
