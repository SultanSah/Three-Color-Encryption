# Packet Schema

## Single Packet

Single-item encryption produces a JSON object with this shape:

```json
{
  "version": "tri-color-cipher/v1",
  "title": "Example title",
  "createdAt": "2026-04-12T00:00:00.000Z",
  "iterations": 210000,
  "salt": "<base64>",
  "iv": "<base64>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "triFingerprint": "000000000000...222222222222",
  "cipherText": "<base64>"
}
```

### Field Notes

- `version`: packet schema version
- `title`: user-facing title
- `createdAt`: ISO timestamp
- `iterations`: PBKDF2 iteration count
- `salt`: PBKDF2 salt
- `iv`: AES-GCM IV
- `mixedColor`: public mixed-color surface
- `lightTone` and `darkTone`: presentation-only derived tones
- `triFingerprint`: shortened display fingerprint, not the full secret
- `cipherText`: encrypted payload

## Batch Envelope

Batch mode wraps multiple single packets:

```json
{
  "version": "tri-color-cipher-batch/v1",
  "batchTitle": "Batch Demo",
  "createdAt": "2026-04-12T00:00:00.000Z",
  "itemCount": 2,
  "triFingerprint": "000000000000...222222222222",
  "mixedColor": "#557799",
  "packets": [
    { "...single packet..." : "..." }
  ]
}
```

### Field Notes

- `version`: batch envelope schema version
- `batchTitle`: shared batch title
- `createdAt`: ISO timestamp
- `itemCount`: packet count
- `triFingerprint`: shortened fingerprint for UI display
- `mixedColor`: current shared mixed color
- `packets`: array of single packet objects

## Export Page Embedding

Standalone export pages embed one single packet in:

```html
<script id="tri-color-packet" type="application/json">...</script>
```

The decrypt UI in the exported page reads that embedded JSON and performs the same key derivation logic client-side.

## Compatibility Guidance

- Readers should always inspect `version`
- Future versions should preserve backward compatibility where possible
- If compatibility cannot be preserved, migration logic should be explicit and documented
