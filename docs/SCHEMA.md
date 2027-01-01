# Packet, Batch, and File Schema

## Versioning Overview

| Artifact | Current version | Legacy version |
| --- | --- | --- |
| Single packet | `tri-color-cipher/v2` | `tri-color-cipher/v1` (decrypt-only) |
| Batch envelope | `tri-color-cipher-batch/v2` | `tri-color-cipher-batch/v1` (decrypt-only) |
| File container | `tri-color-file/v2` | — |
| Export page | Self-contained HTML embedding one packet | Same (v1 runtime still supported) |

Readers must inspect `version` before interpreting fields. v2 encryption is the default for every new artifact. v1 artifacts remain accepted by `decrypt`, `migrate`, and the UI import flow.

## Single Packet v2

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

### Field Notes

- `version`: `tri-color-cipher/v2`; required.
- `title`: non-empty UTF-8 string, at most 512 characters; authenticated in AAD and visible publicly.
- `createdAt`: ISO-8601 timestamp, at most 64 characters; authenticated in AAD.
- `iterations`: integer from `600000` to `2000000`; authenticated in AAD and used as PBKDF2 cost.
- `salt`: standard padded base64 decoding to exactly 32 bytes.
- `iv`: standard padded base64 decoding to exactly 12 bytes.
- `mixedColor`, `lightTone`, `darkTone`: uppercase `#RRGGBB`; `mixedColor` is key-derived (requires PBKDF2 output), tones are presentation-only. `mixedColor` is authenticated in AAD.
- `packetId`: 16 lowercase hex characters derived from public salt/IV; an identifier, not a key verifier.
- `cipherText`: standard padded base64, at least 16 bytes (GCM tag), at most 64 MiB, authenticated in AAD and encrypted with AES-GCM-256.
- `triFingerprint` is intentionally **absent** in v2.

## Batch Envelope v2

```json
{
  "version": "tri-color-cipher-batch/v2",
  "batchTitle": "Batch Demo",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "itemCount": 2,
  "batchId": "0123456789abcdef",
  "batchSalt": "<base64 of 32 random bytes>",
  "batchMac": "<base64 of 32-byte HMAC-SHA256>",
  "packets": [
    { "...single v2 packet..." : "..." }
  ]
}
```

### Field Notes

- `version`: `tri-color-cipher-batch/v2`.
- `batchTitle`: non-empty UTF-8 string, at most 512 characters; shown publicly and used as the export directory name after sanitization.
- `createdAt`: ISO-8601 timestamp.
- `itemCount`: integer equal to `packets.length`, from 1 to 50; combined PBKDF2 work (packet iterations + 600,000 for the batch MAC) must not exceed 32,000,000. Legacy v1 batches retain separate compatibility limits: 200 items and 50,000,000 combined iterations.
- `batchId`: 16 lowercase hex characters derived from packet IDs; display identifier included in the MAC input.
- `batchSalt`: standard padded base64 decoding to exactly 32 random bytes.
- `batchMac`: 32-byte HMAC-SHA256 over `["PrismSealBatchMAC","v2",batchTitle,createdAt,itemCount,batchId,[ordered packetIds]]`. The HMAC key is derived from the colors with domain-separated PBKDF2 (`PrismSeal:v2:batch-mac|...`, 600,000 iterations, `batchSalt`). This authenticates the batch title, timestamp, count, ordered packet list, and batchId; changing, adding, removing, or reordering packets invalidates the MAC.
- `packets`: non-empty array of v2 single packets. Every packet must have the same version. Each packet authenticates its own title and ciphertext.
- There is no top-level `triFingerprint` or `mixedColor` in v2 batch envelopes.

## Export Page Embedding

Standalone export pages embed the normalized packet in:

```html
<script id="tri-color-packet" type="application/json">...</script>
```

The embedded JSON escapes `<`, `>`, `&`, and line separators. The page validates the packet before generating CSS variables and HTML; metadata is rejected if fields are not valid `#RRGGBB` colors, bounded strings, valid base64 with expected lengths, or an expected fingerprint/ID format. The exported runtime is self-contained and decrypts both v1 and v2 embedded packets. v1 export pages carry a visible legacy warning.

## Legacy v1 Packet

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

Legacy batches use `tri-color-cipher-batch/v1` with `batchTitle`, `createdAt`, `itemCount`, `triFingerprint`, `mixedColor`, and `packets`.

Bare JSON arrays are accepted only for legacy v1 packets (up to 200 items / 50,000,000 iterations). Bare v2 packet arrays are rejected; v2 packets must be supplied inside a signed v2 batch envelope so `batchMac` cannot be bypassed.

**v1 is legacy decrypt-only.** Its `triFingerprint` and `mixedColor` collapse the public key-search space to thousands of candidates in reproduced samples (see [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md#legacy-v1-weakness)). Do not create new secrets with v1. Re-encrypt with:

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file legacy.json --out legacy.v2.json
```

## `.pseal` File Container v2

Binary layout (big-endian lengths):

```text
offset  size   field
0       var    magic: "PRISMSEALFILEv2\n" (17 bytes)
magic   4      headerLength (uint32 BE)
...     var    header JSON (UTF-8)
...     var    ciphertext (AES-GCM output + 16-byte tag)
```

Public header JSON:

```json
{
  "version": "tri-color-file/v2",
  "iterations": 600000,
  "salt": "<base64 of 32 bytes>",
  "iv": "<base64 of 12 bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "0123456789abcdef"
}
```

The public header is limited to 16 KiB and contains no filename, title, MIME type, or content. The encrypted plaintext payload is:

```text
4-byte big-endian metadataLength
metadata JSON (UTF-8):
  {
    "title": "...",
    "filename": "...",
    "mimeType": "...",
    "createdAt": "..."
  }
raw file bytes
```

- The AAD is `["PrismSealAAD", "v2", "file", version, mixedColor, packetId, iterations]`.
- File content limit is 64 MiB; metadata is limited to 16 KiB.
- Filenames are sanitized when encrypting and again when writing decrypted output. Path separators and control characters in decrypted metadata are rejected.
- The file container is a v2-only format; v1 has no file-container equivalent.

## Compatibility and Migration Rules

- Decryption supports v1 single packets, v1 batch envelopes, v2 single packets, v2 batch envelopes, exported pages containing any supported packet, and `.pseal` containers.
- Legacy batches larger than 50 items remain decryptable but cannot fit in one v2 envelope; migration splits them into multiple v2 envelopes with `Part N` titles whose sanitized directory names stay unique within the 64-character limit (CLI file output paths get `.part-N` suffixes).
- Encryption defaults to v2. `--format v1` is explicitly legacy and prints a warning.
- `migrate` decrypts v1 artifacts with the original colors and re-encrypts them as v2. Already-v2 packets are verified and reused unless `--force` is supplied.
- Migration preserves titles and batch prefix (unless `--prefix` is provided) and generates fresh salts, IVs, IDs, and timestamps.
- Readers should reject unknown versions instead of guessing field layouts.
