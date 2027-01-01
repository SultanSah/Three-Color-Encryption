# Cryptography Notes

## Purpose

This document explains the PrismSeal v2 cryptographic design and the legacy v1 compatibility path. It is a design note, not a formal security proof. See [THREAT_MODEL.md](./THREAT_MODEL.md) for the threat model and [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) for the audit that motivated v2.

## Version Status

| Format | Status | Use |
| --- | --- | --- |
| `tri-color-cipher/v2`, `tri-color-cipher-batch/v2`, `tri-color-file/v2` | Current | All new encryptions and file sealing |
| `tri-color-cipher/v1`, `tri-color-cipher-batch/v1` | Legacy decrypt-only | Existing packets/pages only; migrate before reuse |

**Do not create new secrets with v1.** Its public `triFingerprint` and `mixedColor` fields collapse the color-key search space; see "Legacy v1 Weakness" below.

## Input Secret

PrismSeal uses exactly three distinct user-provided color values. Each value is normalized to uppercase `#RRGGBB`; `#RGB` shorthand is expanded. The three colors are sorted numerically by RGB integer value:

```text
C1 < C2 < C3
```

This makes the key set order-independent while preserving the requirement that all three colors match exactly.

Each color is converted from its 24-bit RGB integer into a 16-digit base-3 string. The three segments joined by `-` form the 48-trit ternary skeleton. v2 keeps the skeleton as domain-separated key material even though the public `triFingerprint` is no longer published.

The total number of distinct unordered three-color sets is `C(2^24, 3) ≈ 2^69.42`. That is the hard entropy ceiling of the three-color secret. Treat the color set like a passphrase, not a 128-bit key.

## v2 Key Derivation

Password material:

```text
PrismSeal:v2|<C1>|<C2>|<C3>|<tri-skeleton>
```

The domain prefix separates v2 derivation from legacy `TriColorCipher:v1` derivation.

Key derivation:

1. Import the UTF-8 password material as a PBKDF2 base key.
2. Run PBKDF2-HMAC-SHA256 with:
   - a random 32-byte salt per packet/file,
   - default 600,000 iterations (CLI accepts 600,000–2,000,000; v2 validation enforces the floor),
   - 256 bits of output.
3. Import the 256-bit output as a non-extractable AES-GCM key with only the required encrypt or decrypt usage.

Encryption:

- AES-GCM with a random 12-byte IV per packet.
- 128-bit authentication tag (Web Crypto default).
- Ciphertext = AES-GCM ciphertext followed by the 16-byte tag.

The ciphertext and tag are encoded with standard padded base64 in JSON packets; `.pseal` files store raw bytes.

## v2 Public Surface and Packet ID

v2 removes the public ternary fingerprint. Instead:

- `packetId = first 16 lowercase hex chars of SHA-256("PrismSeal:v2:packet-id|" + base64(salt) + "|" + base64(iv))`.
  This depends only on public random material and is not a key verifier.
- `mixedColor` is derived from a SHA-256 digest over:
  `"PrismSeal:v2:surface|" + raw 256-bit PBKDF2 output + "|" + salt + "|" + iv`.
  The three digest bytes are mapped into an in-gamut RGB range (`48..159` per channel) and converted to `#RRGGBB`. `lightTone` and `darkTone` are presentation-only tints of that color.

Why this matters: computing `mixedColor` for a candidate color set requires the PBKDF2 output, so an offline attacker must pay the full 600,000-iteration cost per guess. The 24-bit surface cannot be used as a cheap pre-filter before key derivation. The server does not recompute `mixedColor` during decryption; instead it is part of AAD, so changing it invalidates AES-GCM authentication.

## v2 Authenticated Data

AAD is built as JSON so field boundaries are unambiguous even when titles, filenames, or MIME types contain punctuation:

- Packet: `["PrismSealAAD", "v2", "packet", title, createdAt, mixedColor, packetId, iterations]`
- File: `["PrismSealAAD", "v2", "file", fileVersion, mixedColor, packetId, iterations]`

AES-GCM authenticates the AAD along with the ciphertext. Changing title, timestamp, surface, packet ID, iterations (which also changes the derived key), IV, salt, or ciphertext causes decryption to fail. Error messages do not distinguish wrong colors from tampered data.

v2 validation rejects:

- unsupported packet versions,
- iteration counts outside the version range (v2: 600,000–2,000,000),
- salt/IV/ciphertext with wrong lengths or invalid base64,
- non-`#RRGGBB` colors,
- malformed packet/batch IDs,
- missing or oversized fields, empty titles, invalid dates.

## Batch Envelopes

Each item in a v2 batch is an independent packet with its own salt, IV, key derivation, and ciphertext. There is no shared batch key.

A v2 batch envelope contains:

```json
{
  "version": "tri-color-cipher-batch/v2",
  "batchTitle": "...",
  "createdAt": "...",
  "itemCount": 2,
  "batchId": "<16 hex>",
  "batchSalt": "<base64 of 32 bytes>",
  "batchMac": "<base64 of 32 bytes>",
  "packets": []
}
```

`batchId` is the first 16 hex characters of `SHA-256("PrismSeal:v2:batch-id|" + packetIds.join("|"))`. It is included in an HMAC-SHA256, so it cannot be changed without detection. The HMAC key is derived from the colors with a domain-separated PBKDF2 invocation (`PrismSeal:v2:batch-mac|...`, 600,000 iterations, random 32-byte `batchSalt`), and `batchMac` signs `["PrismSealBatchMAC","v2",batchTitle,createdAt,itemCount,batchId,[ordered packetIds]]`. This authenticates the batch title, timestamp, count, membership, and order; adding, removing, or reordering packets invalidates the MAC. Each packet still authenticates its own title and ciphertext.

Batch limits: at most 50 items and a combined PBKDF2 budget of 32,000,000 iterations (packet iterations plus the 600,000-iteration batch MAC derivation). Inputs that exceed the budget are rejected before bulk derivation. Legacy v1 batches retain separate compatibility limits of 200 items / 50,000,000 iterations; they have no HMAC. Bare JSON arrays are accepted only for legacy v1 packets. Bare v2 arrays are rejected because they would bypass `batchMac`; v2 packets must travel inside a signed v2 batch envelope.

Migrating a legacy batch with more than 50 items splits it into multiple v2 envelopes of at most 50 items each (titles gain `Part N`, with sanitized directory names kept unique within the 64-character limit; CLI file outputs use `.part-N` suffixes). Each part is independently signed and budget-checked.

## File Containers (`.pseal`)

A `.pseal` file has a public header and an encrypted payload:

```text
magic "PRISMSEALFILEv2\n"
4-byte big-endian header length
header JSON (version, iterations, salt, iv, mixedColor, lightTone, darkTone, packetId)
AES-GCM ciphertext of:
  4-byte big-endian metadata length
  metadata JSON (title, filename, mimeType, createdAt)
  raw file bytes
```

The filename, MIME type, title, and timestamp are encrypted and authenticated inside the AES-GCM payload; the public header does not reveal them. An observer can still see the approximate size and creation time of the container file on disk, and the ciphertext length reveals the plaintext file size (within AEAD/message overhead).

The file payload limit is 64 MiB (`MAX_FILE_BYTES`) in this release. File encryption loads the file into memory; streaming/chunked encryption is future work. File metadata and data are covered by the same GCM tag. Filenames are sanitized when written back to disk and unsafe path characters are rejected in decrypted metadata.

## Legacy v1 Compatibility

v1 decryption is retained for existing packets, batch envelopes, and exported HTML pages. The legacy path uses:

- password material `TriColorCipher:v1|C1|C2|C3|tri-skeleton`
- PBKDF2-HMAC-SHA256, 210,000 iterations, 16-byte salt
- AES-GCM with 12-byte IV
- AAD `TriColorCipherAAD|<mixedColor>|<title>`

### Legacy v1 Weakness

v1 publishes both `triFingerprint` and `mixedColor`:

- `triFingerprint` = first 12 trits of the sorted 48-trit skeleton + `...` + last 12 trits. Because the skeleton is ordered as C1, C2, C3, this reveals the high 12 trits of the smallest color and the low 12 trits of the largest color.
- `mixedColor` = rounded per-channel average of the three RGB values.

For a reproduced v1 packet using `#FF0033 / #00C853 / #2979FF`, public metadata alone matched **12,825** distinct color triples. Across four tested presets, preimage counts were 2,187–27,128, i.e. roughly 2^11.1–2^14.7 candidates instead of the full 2^69.42 key space. An attacker can enumerate those candidates and test each with PBKDF2/AES-GCM, reducing offline cost by roughly 55 bits.

Therefore v1 is **not safe for new secrets**. New encryptions default to v2; `--format v1` exists only for compatibility testing and prints a warning. Existing v1 data should be re-encrypted with `migrate` and old exported pages should be treated as compromised if their contents matter.

## Error Handling and Side Channels

- Decryption failures from wrong keys and tampered ciphertext/AAD are reported with the same generic message.
- Validation errors occur before expensive PBKDF2 work where possible (iteration bounds, field shapes, lengths).
- AES-GCM and PBKDF2 run in Web Crypto / Node's WebCrypto implementation; this project does not claim constant-time behavior at the JavaScript level.
- No plaintext, color, salt, or key is sent to a server; all operations run locally.

## Future Hardening

- Optional fourth secret/passphrase and Argon2id (requires a non-WebCrypto or WASM-backed implementation; would be a new packet version)
- Streaming/chunked file encryption for files above 64 MiB
- Key rotation UI and explicit key-set identifiers (without introducing cheap verifiers)
- Signed releases and an independent cryptographic review
