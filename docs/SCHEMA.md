# Packet, Batch, and File Schema

## Versioning Overview

| Artifact | Current version | Legacy versions |
| --- | --- | --- |
| Single packet | `tri-color-cipher/v3` (default), `tri-color-cipher/v5` (opt-in Human Wall 2.0; single/quorum), or `tri-color-cipher/v7` (opt-in Prism Policy since 7.0.0, a disjunction of 1–8 threshold clauses over 1–16 humans; packet-only); `tri-color-cipher/v4` Human Wall packets remain decryptable | `tri-color-cipher/v2`, `tri-color-cipher/v1` (decrypt/migrate) |
| Batch envelope | `tri-color-cipher-batch/v3` | `tri-color-cipher-batch/v2`, `tri-color-cipher-batch/v1` (decrypt/migrate) |
| File container | `tri-color-file/v3` (default), `tri-color-file/v5` (opt-in Human Wall 2.0, single human share only), `tri-color-file/v6` (k-of-n quorum streaming files, 1–16 human shares), or `tri-color-file/v8` (**introduced in 8.0.0: opt-in Prism Policy Stream files**, OR of 1–8 threshold clauses over 1–16 humans; file-only) | `tri-color-file/v2` (decrypt/migrate) |
| Export page | Self-contained HTML embedding one packet (v1–v5 and v7; no v6/v8 export page) | v1/v2 packets still render and decrypt |
| Prism Card | `prism-card/v1` (offline human possession factor for v4/v5/v6/v7/v8) | None |

Readers must inspect `version` before interpreting fields. v3 encryption is the default for every ordinary packet, batch, and file. v5 "Human Wall 2.0" is the opt-in human-gate packet format for single packets and k-of-n quorum packets (and single-share streaming `.pseal` files); it adds an optional per-share WebAuthn Passkey PRF factor to v4's factors. **v6.0.0 "Quorum Stream"** provides `tri-color-file/v6` k-of-n quorum streaming files with its own v6 key-material/AAD/surface/fileId domains; unchanged in v7/v8. **v7.0.0 "Prism Policy / 棱镜条款" adds `tri-color-cipher/v7` packets** with policy schema `prism-policy/v1`: an OR of 1–8 threshold ceremony clauses over 1–16 human shares (≤64 clause-member slots), each clause an independent Shamir GF(2^8) split of the same CEK, per-human KEK, clause-member wrap AAD, payload AAD covering the whole policy, and `policyId`; v7 is packet-only. **v8.0.0 "Prism Policy Stream / 棱镜策略流" adds `tri-color-file/v8` files** with the same policy schema and rules: per-clause independent Shamir splits of one random CEK, per-human v8 KEK, clause-member wrap AAD, chunk AAD covering the full header and policy, streaming metadata/data records, and v8 domains; v8 is file-only. **v9.0.0 "Quorum Gate / 阈值工作台" adds no format**: it provides the full workbench UI for v6 quorum streaming files (encrypt controls in the k-of-n card; generalized `.pseal` import/decrypt for v6 and v8), the core export `validateQuorumFileSetup(participants, options)` (synchronous v6 quorum-file setup validation returning `{threshold, total, chunkSize}` without key derivation; shared with `createFileEncryptorV6`; CLI unchanged), and the repeatable invariant harness `npm run verify:invariants` (`scripts/verify-invariants.mjs`; run in CI/Pages/Release; not an independent audit or formal proof). `decrypt`, `decryptCollection`, the UI/export pages, and the CLI support v5 single/quorum packets and v7 Prism Policy packets; **the workbench UI supports v4 + v5 quorum packets, v6 quorum streaming files, v7 Prism Policy packets, and v8 Prism Policy Stream files** (v5 per-participant Passkey PRF; v6 quorum-file encrypt controls and generalized Human Wall `.pseal` decrypt; v7 composer and policy/quorum decrypt; v8 policy-file encrypt and Human Wall policy-file decrypt); v4 single/quorum packets remain decryptable. v4/v5/v7 packets are **rejected** by batch envelopes (`buildBatchEnvelope`/`validateBatchEnvelope`), `encryptBatchItems`, bare packet arrays, `migrateCollection`, and `rotateCollection`; CLI `batch`/`migrate`/`rotate` reject them, and `rotate-file` accepts only v2/v3 and rejects v5, v6, and v8. `encrypt-file` accepts v2/v3/v5/v6/v8 and rejects v4/v7 (v5 human-gate files are single human share only; v6 files are k-of-n quorum files with full workbench UI support since 9.0.0 — k-of-n v6 file encrypt controls + generalized `.pseal` import/decrypt and `validateQuorumFileSetup` before WebAuthn; v7 is packet-only; v8 is file-only and packet commands reject `--format v8`). v1 and v2 artifacts remain accepted by `decrypt`, `migrate`, `rotate`, and the UI import flow. Unknown versions are rejected. Bare JSON arrays are accepted only for legacy v1 packets or for arrays of signed batch envelopes (≤200 packets total, duplicate packets rejected, aggregate PBKDF2 work ≤450,000,000 iterations and aggregate Argon2id work ≤200,000,000 KiB-iterations); bare v4/v5/v7 arrays are rejected (there is no v6 packet version, no v7 batch schema, and no v8 packet version).

> **v9.1.0 "Prism Atelier / 极简工坊" (current release; latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台")** is a UI/UX-only redesign. It changes no format/schema, cryptographic behavior, AAD, key material, CLI, core API, or test behavior; all 147 existing IDs and v3–v8 workflows remain. Technical prose is collapsed into `<details class="spec-details">` in the workbench and remains in these docs.

## Prism Card (`prism-card/v1`)

Prism Cards are generated by `shared/prism-card.js` and the CLI `card generate` command. The card JSON shape is:

```json
{
  "schema": "prism-card/v1",
  "id": "PC-1A2B3C4D",
  "label": "Personal Prism Card",
  "code": "PSPC1-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX",
  "swatches": [
    { "hex": "#A1B2C3", "glyph": "●" }
  ],
  "createdAt": "2027-01-01T09:00:00.000Z"
}
```

### Card Code

- The card holds a 20-byte (160-bit) random secret. The code encodes it as Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`): 32 payload characters for the 20 bytes, plus 4 checksum characters.
- Format: `PSPC1-` + 9 groups of 4 characters, e.g. `PSPC1-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`. Total length is 50 characters including hyphens; the compact form has 41 characters including `PSPC1`, or 36 characters after the prefix.
- Checksum: `crc32(payloadChars) & 0xFFFFF` encoded as four 5-bit Base32 characters (high group first). It detects typos and is **not** a security check.
- Manual parsing is case-insensitive and ignores spaces and hyphens. The Base32 decoder treats `I`/`L` as `1` and `O` as `0`, but checksum comparison happens against the entered payload characters before that mapping; substituting those letters for printed `1`/`0` digits in the payload normally fails with a checksum mismatch. Invalid prefix, length, characters, or checksum are rejected with specific errors.
- `id`: `"PC-"` + the first 4 bytes of `SHA-256("PrismSeal:prism-card:id|" + base64(secret))` as 8 uppercase hex characters. It is a public label/identifier, not a key verifier and not guaranteed unique.
- `swatches`: exactly 12 objects generated by `derivePrismCardSwatches`: digest = `SHA-256("PrismSeal:prism-card:visual|" + base64(secret))`; for `i = 0..11`, `r/g/b = 32 + (digest[(i*3 + channel) % 32] % 192)`, and glyph = `PRISM_CARD_GLYPHS[digest[(i*5+7) % 32] % 12]` where the glyph list is `["●","▲","■","◆","★","✚","◐","◑","⬟","⬢","✦","◈"]`. They are visual/accessibility aids, not extra key material beyond the card code.
- `label`: trimmed to at most 80 characters; defaults to `Personal Prism Card` if empty. `createdAt`: ISO timestamp string. Both are display metadata, not authenticated by v4 packets.

### Card Page and Secrets

- `buildPrismCardPage(card)` validates the code, derives/uses the ID and swatches, HTML-escapes the label/ID/code, and outputs a printable self-contained HTML page with the printed code, a QR SVG of the code (vendored `qrcode-generator` 2.0.4, error correction level M, auto type), the 12 swatches, and an offline warning. The page contains no scripts.
- The card HTML, card JSON, and QR all contain the full secret card code. Keep them offline; do not upload or share them with decryption factors. The CLI stdout summary for `card generate` prints only schema, ID, label, output paths, and a warning, never the code.
- Optional camera QR scanning in the web workbench uses vendored `jsQR` 1.4.0; frames are processed locally and manual code entry is always available. Scanning is not liveness or a biometric check.
- A v4/v5/v7 packet or v5/v6/v8 file never contains the card code or secret; it stores only per-share/per-human wrapped material and KDF metadata, plus (v5+) the public passkey descriptor `{credentialId, salt, rpId}` or `null`. The passkey PRF output is never stored in an artifact or export page.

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

## Single Packet v4 (Human Wall)

```json
{
  "version": "tri-color-cipher/v4",
  "title": "Human-gated example",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "gate": {
    "schema": "prism-seal-human-gate/v1",
    "threshold": 2,
    "total": 3,
    "shares": [
      {
        "index": 1,
        "label": "Alice",
        "kdf": {
          "name": "argon2id",
          "salt": "<base64 of 32 random bytes>",
          "memoryKiB": 19456,
          "iterations": 2,
          "parallelism": 1
        },
        "hasPassphrase": true,
        "wrapIv": "<base64 of 12 random bytes>",
        "wrappedShare": "<base64 of 48 bytes: 32-byte wrapped share || 16-byte GCM tag>"
      }
    ]
  },
  "packetSalt": "<base64 of 32 random bytes>",
  "iv": "<base64 of 12 random bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "0123456789abcdef",
  "cipherText": "<base64 ciphertext || 16-byte GCM tag>"
}
```

### Field Notes

- `version`: `tri-color-cipher/v4`; required.
- `title`: non-empty UTF-8 string, at most 512 characters; authenticated in the payload AAD and public.
- `createdAt`: ISO-8601 timestamp string, at most 64 characters; authenticated in the payload AAD.
- `gate`: plain object:
  - `schema`: exactly `prism-seal-human-gate/v1`.
  - `total`: integer 1–16.
  - `threshold`: integer 1..total.
  - `shares`: array of exactly `total` share objects, ordered by `index` 1..total. Each share:
    - `index`: integer matching its 1-based position.
    - `label`: non-empty string, at most 64 characters, no C0 control characters (U+0000–U+001F) or DEL (U+007F); public and authenticated. Encryption uses `"Human <index>"` when a label is omitted/blank.
    - `kdf`: same object shapes and bounds as v3, with its own 32-byte salt. Argon2id: `{name:"argon2id", salt, memoryKiB, iterations, parallelism}` with `memoryKiB` 19456–262144, `iterations` 2–10, `parallelism` 1–4, `memoryKiB ≥ 8 × parallelism`. PBKDF2 fallback: `{name:"pbkdf2-sha256", salt, iterations}` with `iterations` 600000–2000000. Per-share KDFs may differ (Argon2id/PBKDF2 mix allowed).
    - `hasPassphrase`: boolean, per share. `true` means a non-empty NFC-normalized passphrase (≤ 1024 characters) was used for that share and is required to decrypt it; `false` means the passphrase slot in that share's key material is `""` and a supplied passphrase for it is ignored.
    - `wrapIv`: standard padded base64 decoding to exactly 12 bytes; per-share AES-GCM IV for share wrapping.
    - `wrappedShare`: standard padded base64 decoding to exactly 48 bytes (32-byte Shamir share encrypted under the share KEK, plus the 16-byte GCM tag).
  - Aggregate gate work budget: Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations; PBKDF2 `Σ(iterations) ≤ 64,000,000`. Both are validated. (With ≤16 shares and the 2,000,000 per-share PBKDF2 maximum, the PBKDF2 sum is at most 32,000,000; that budget is not binding under current limits.)
- `packetSalt`: standard padded base64 decoding to exactly 32 random bytes; authenticated in the payload AAD.
- `iv`: standard padded base64 decoding to exactly 12 random bytes; payload AES-GCM IV, authenticated in the payload AAD.
- `mixedColor`, `lightTone`, `darkTone`: uppercase `#RRGGBB`. `mixedColor` is derived from the CEK, `packetSalt`, and `iv` via `SHA-256("PrismSeal:v4:surface|" + rawCEK + "|" + rawSalt + "|" + rawIV)` (channels `48 + (byte % 112)`), so it requires the CEK / required human factors; tones are presentation-only. `mixedColor` and tones are authenticated in the payload AAD.
- `packetId`: 16 lowercase hex characters = first 16 hex chars of `SHA-256("PrismSeal:v4:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. Public identifier included in AAD, not a key verifier.
- `cipherText`: standard padded base64, 16 bytes (GCM tag) to 64 MiB decoded; AES-GCM-256 ciphertext || tag under the random 32-byte CEK. Encryption requires non-empty UTF-8 plaintext of at most 64 MiB − 16 bytes.
- **No top-level `kdf`, `hasPassphrase`, `salt`, `iterations`, or `triFingerprint`.** Per-share factors live only inside `gate.shares`.

### v4 Key Material and AAD

Each share's 32-byte key-encryption key is derived (Argon2id or PBKDF2 per that share's `kdf`) from:

```text
JSON.stringify(["PrismSeal:key-material","v4",C1,C2,C3,triSkeleton,
                normalizePassphrase(passphrase),base64(cardSecret)])
```

with the share's own salt and `dkLen = 32`. The 32-byte CEK is random per packet; it is split via Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) into `total` shares with threshold `threshold`, each wrapped with AES-GCM-256 under its share KEK. The payload is encrypted directly under the CEK.

KDF AAD fields reuse v3:

```text
Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2:   [name, salt, null, iterations, null, null]
```

Share wrap AAD:

```json
["PrismSealAAD","v4","share",packetId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv]
```

Payload AAD:

```json
["PrismSealAAD","v4","packet","tri-color-cipher/v4",title,createdAt,packetId,packetSalt,iv,mixedColor,lightTone,darkTone,gate.schema,gate.threshold,gate.total,[[share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,share.wrappedShare],...]]
```

`salt`, `iv`, `packetSalt`, `wrapIv`, and `wrappedShare` are the stored base64 strings. The share wrap AAD excludes `wrappedShare` itself (it is the GCM ciphertext), but the payload AAD commits to every share descriptor including all `wrappedShare` values in index order. See [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) for key hierarchy, surface/ID derivation, Shamir details, and failure behavior.

### v4 Decryption Credentials and Errors

- Core API: `decryptPacket(packet, colors, options)` accepts either `options.credentials` (array of `{colors, passphrase, cardCode|cardSecret, shareIndex}`) or a single credential made from `colors` plus `{passphrase, cardCode|cardSecret, shareIndex}`. `cardSecret` may be 20 bytes, a `Uint8Array`, or base64 text of 20 bytes; `cardCode` is the printable `PSPC1-...` code.
- `shareIndex` may be omitted (defaults to 1) only when `gate.total === 1`; multi-share packets require it. Out-of-range indexes and missing indexes for multi-share packets are rejected as structural errors.
- Each supplied credential is tried only against its target share index; duplicate indexes are skipped. Derivation is bounded by the supplied credentials, not by all shares in the gate.
- 1-of-1 missing card: `A Prism Card is required to decrypt this v4 packet.`; 1-of-1 missing required passphrase: `A passphrase is required for this v4 packet.`; wrong factors/tampered share on 1-of-1: generic decryption failure.
- Multi-share insufficient valid shares: if any supplied credential lacked a card, `A Prism Card is required for each human share of this v4 packet.`; otherwise `Not enough valid human shares to decrypt this v4 packet (k of n required).`
- After k valid shares are unwrapped, the first k by index reconstruct the CEK via Lagrange interpolation at 0; payload decryption failure (wrong reconstructed key or payload/AAD tamper) is generic.
- `decryptCollection` accepts a single v4 packet (and exported v4 pages parsed by `parseDecryptSource`) and forwards credentials; v4 batches do not exist.

### v4 Scope and Compatibility

- Accepted by: `encryptPacket` with `version:"v4"` (1-of-1; requires `cardCode` or `cardSecret`), `encryptQuorumPacket` (participants 1–16; per-participant `colors`, `cardCode|cardSecret`, optional `passphrase`, `label`, and KDF overrides; threshold defaults to all participants in the core API), `decryptPacket`, `decryptCollection`, `buildExportPage`, the CLI (`card generate`, `encrypt --format v4`, `decrypt`, `quorum-encrypt`), and the web workbench Human Wall panel.
- Rejected by: `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText` (`version:"v4"`), bare packet arrays (including `[v4Packet]`), `migrateCollection`, and `rotateCollection`, with clear errors. CLI `batch --format v4`, `migrate` on v4, and `rotate` on v4 fail; CLI `encrypt-file` accepts v2/v3/v5 and rejects v4. There is no v4 `.pseal` container and no v4 batch schema.
- v4 cannot be rotated or migrated: decrypt with the required shares and create a new v4 packet under the new factors. Old v4 ciphertext copies remain decryptable under the old factors.
- CLI quorum: `quorum-encrypt` requires an explicit `--threshold` and at least two `--participant-file` entries; participant JSON accepts `{label, colors, passphrase, cardCode|cardFile, kdf?, iterations?, memoryKiB?, parallelism?}`. Decrypting a quorum uses repeated `--credential-file` JSON entries `{colors, passphrase, shareIndex, cardCode|cardFile}`; top-level colors are optional when credential files are supplied. `cardFile` paths resolve from the current working directory. Card HTML/JSON contain the secret card code.

## Single Packet v5 (Human Wall 2.0)

```json
{
  "version": "tri-color-cipher/v5",
  "title": "Human Wall 2.0 example",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "gate": {
    "schema": "prism-seal-human-gate/v2",
    "threshold": 2,
    "total": 2,
    "shares": [
      {
        "index": 1,
        "label": "Alice",
        "kdf": {
          "name": "argon2id",
          "salt": "<base64 of 32 random bytes>",
          "memoryKiB": 19456,
          "iterations": 2,
          "parallelism": 1
        },
        "hasPassphrase": true,
        "wrapIv": "<base64 of 12 random bytes>",
        "wrappedShare": "<base64 of 48 bytes: 32-byte wrapped share || 16-byte GCM tag>",
        "passkey": {
          "credentialId": "<unpadded base64url, 8-1366 chars; decoded 8-1024 bytes>",
          "salt": "<base64 of 32 random bytes>",
          "rpId": "localhost"
        }
      },
      {
        "index": 2,
        "label": "Bob",
        "kdf": {
          "name": "pbkdf2-sha256",
          "salt": "<base64 of 32 random bytes>",
          "iterations": 600000
        },
        "hasPassphrase": false,
        "wrapIv": "<base64 of 12 random bytes>",
        "wrappedShare": "<base64 of 48 bytes>",
        "passkey": null
      }
    ]
  },
  "packetSalt": "<base64 of 32 random bytes>",
  "iv": "<base64 of 12 random bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "0123456789abcdef",
  "cipherText": "<base64 ciphertext || 16-byte GCM tag>"
}
```

### Field Notes

- `version`: `tri-color-cipher/v5`; required.
- `title`: non-empty UTF-8 string, at most 512 characters; authenticated in the payload AAD and public.
- `createdAt`: ISO-8601 timestamp string, at most 64 characters; authenticated in the payload AAD.
- `gate`: plain object:
  - `schema`: exactly `prism-seal-human-gate/v2`.
  - `total`: integer 1–16.
  - `threshold`: integer 1..total.
  - `shares`: array of exactly `total` share objects, ordered by `index` 1..total. Each share:
    - `index`, `label`, `kdf`, `hasPassphrase`, `wrapIv`, `wrappedShare`: same shapes, bounds, and validation as v4 share fields above (KDF per share, mixed Argon2id/PBKDF2 allowed, aggregate gate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`).
    - `passkey`: `null` or an object `{credentialId, salt, rpId}`:
      - `credentialId`: string, unpadded base64url `[A-Za-z0-9_-]`, 8–1366 characters, decoding to 8–1024 bytes. It is the WebAuthn credential ID (public, authenticated, may be identifying).
      - `salt`: standard padded base64 decoding to exactly 32 bytes; the PRF evaluation salt. Public and authenticated.
      - `rpId`: valid hostname, 1–253 characters, `[A-Za-z0-9.-]`, no leading/trailing dot and no `..`; the WebAuthn RP ID (for example `localhost`). Public and authenticated.
      - The PRF output is **not** part of the descriptor or any packet field.
  - Aggregate budgets are validated exactly as in v4.
- `packetSalt`: standard padded base64 decoding to exactly 32 random bytes; authenticated in the payload AAD.
- `iv`: standard padded base64 decoding to exactly 12 random bytes; payload AES-GCM IV, authenticated in the payload AAD.
- `mixedColor`, `lightTone`, `darkTone`: uppercase `#RRGGBB`. `mixedColor` is derived from the CEK, `packetSalt`, and `iv` via `SHA-256("PrismSeal:v5:surface|" + rawCEK + "|" + rawSalt + "|" + rawIV)` (channels `48 + (byte % 112)`), so it requires the CEK / required human factors; tones are presentation-only. `mixedColor` and tones are authenticated in the payload AAD.
- `packetId`: 16 lowercase hex characters = first 16 hex chars of `SHA-256("PrismSeal:v5:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. Public identifier included in AAD, not a key verifier.
- `cipherText`: standard padded base64, 16 bytes (GCM tag) to 64 MiB decoded; AES-GCM-256 ciphertext || tag under the random 32-byte CEK. Encryption requires non-empty UTF-8 plaintext of at most 64 MiB − 16 bytes.
- **No top-level `kdf`, `hasPassphrase`, `passkey`, `salt`, `iterations`, or `triFingerprint`.** Per-share factors live only inside `gate.shares`.

### v5 Key Material and AAD

Each share's 32-byte KEK is derived (Argon2id or PBKDF2 per that share's `kdf`) from:

```text
JSON.stringify(["PrismSeal:key-material","v5",C1,C2,C3,triSkeleton,
                normalizePassphrase(passphrase),base64(cardSecret),prfBase64OrNull])
```

with the share's own salt and `dkLen = 32`. `prfBase64OrNull` is the standard base64 of the 32-byte WebAuthn PRF output for a passkey share, or JSON `null` for a share with `passkey: null`. The 32-byte CEK is random per packet; it is split via Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) into `total` shares with threshold `threshold`, each wrapped with AES-GCM-256 under its share KEK. The payload is encrypted directly under the CEK.

KDF AAD fields reuse v3:

```text
Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2:   [name, salt, null, iterations, null, null]
```

Share wrap AAD:

```json
["PrismSealAAD","v5","share",packetId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null]
```

Payload AAD:

```json
["PrismSealAAD","v5","packet","tri-color-cipher/v5",title,createdAt,packetId,packetSalt,iv,mixedColor,lightTone,darkTone,gate.schema,gate.threshold,gate.total,[[share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,share.wrappedShare,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null],...]]
```

`salt`, `iv`, `packetSalt`, `wrapIv`, `wrappedShare` are the stored base64 strings. The share wrap AAD excludes `wrappedShare` itself (it is the GCM ciphertext), but the payload AAD commits to every share descriptor including all `wrappedShare` values and passkey descriptor fields (or `null`) in index order. See [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) for key hierarchy, surface/ID derivation, Shamir details, passkey/PRF assumptions, and failure behavior.

### v5 Decryption Credentials and Errors

- Core API: `decryptPacket(packet, colors, options)` accepts `options.credentials` (array of `{colors, passphrase, cardCode|cardSecret, shareIndex, passkey?}`) or a single credential made from `colors` plus `{passphrase, cardCode|cardSecret, shareIndex?, passkey?}`. `passkey` is an object `{prf, credentialId?}`; `prf` is 32 bytes (`Uint8Array`/`ArrayBuffer`/view or standard base64 text); `credentialId` is optional, and if supplied must equal the share's stored `credentialId` or decryption rejects with `Passkey credentialId does not match this share.` The supplied `salt`/`rpId` (if any) are not used by the core.
- `shareIndex` may be omitted (defaults to 1) only when `gate.total === 1`; multi-share packets require it. Out-of-range indexes and missing indexes for multi-share packets are rejected as structural errors.
- Each supplied credential is tried only against its target share index; duplicate indexes are skipped. Derivation is bounded by the supplied credentials, not by all shares in the gate.
- Passkey behavior: a share with `passkey: null` ignores a supplied passkey object. A share with a passkey descriptor requires a `passkey` object with a valid 32-byte PRF; a missing passkey gives the explicit passkey-required error for 1-of-1 or (for multi-share) when insufficient shares remain. For a quorum, a passkey-required share is only needed if it is among the k shares used; other k valid shares can decrypt without any PRF.
- 1-of-1 errors: missing card → `A Prism Card is required to decrypt this v5 packet.`; missing required passphrase → `A passphrase is required for this v5 packet.`; missing passkey → `Passkey verification is required for this v5 packet.`; malformed PRF → `Passkey PRF output must be exactly 32 bytes.`; credentialId mismatch → specific mismatch error; wrong factors/tampered share → generic decryption failure.
- Multi-share insufficient valid shares: if any supplied credential lacked a card → `A Prism Card is required for each human share of this v5 packet.`; else if a passkey-required supplied share lacked a passkey → `Passkey verification is required for one or more human shares of this v5 packet.`; else `Not enough valid human shares to decrypt this v5 packet (k of n required).`
- After k valid shares are unwrapped, the first k by index reconstruct the CEK via Lagrange interpolation at 0; payload decryption failure (wrong reconstructed key or payload/AAD tamper) is generic.
- `decryptCollection` accepts a single v5 packet/quorum (and exported v5 pages parsed by `parseDecryptSource`) and forwards credentials; v5 batches do not exist.

### v5 Scope and Compatibility

- Accepted by: `encryptPacket` with `version:"v5"` (1-of-1; requires `cardCode`/`cardSecret`; optional `passphrase` and `passkey` object `{credentialId, salt, rpId, prf}`); `encryptQuorumPacketV5` (participants 1–16 with per-participant `colors`, `cardCode|cardSecret`, optional `passphrase`, `label`, KDF overrides, and optional passkey); `decryptPacket`/`decryptCollection`; `buildExportPage`; CLI `encrypt --format v5`, `decrypt`, `quorum-encrypt` (auto-selects v5 when any participant has `passkey`/`passkeyFile`, else v4), `card generate`; and the web workbench (v5 single passkey/file flows, **v4 + v5 k-of-n quorum packets** with per-participant WebAuthn PRF, and v7 Prism Policy packets; see [USAGE.md](./USAGE.md)).
- Rejected by: `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText` (`version:"v5"`), bare packet arrays (including `[v5Packet]`), `migrateCollection`, and `rotateCollection`, with clear errors. CLI `batch --format v4/v5/v7`, `migrate` on v4/v5/v7, and `rotate` on v4/v5/v7 fail; CLI `encrypt-file` accepts v2/v3/v5/v6/v8 and rejects v4/v7; CLI `rotate-file` accepts v2/v3 only and rejects v5, v6, and v8. There is no v5 batch schema.
- v4/v5 packets cannot be rotated or migrated: decrypt with the required shares and create a new packet/file under the new factors. Old ciphertext copies remain decryptable under the old factors. v4 packets remain decryptable with their original factors; there is no automatic v4 → v5 upgrade. v5 remains the opt-in Human Wall 2.0 packet format; v6 is a separate quorum streaming file format (`tri-color-file/v6`, see below) and does not add v6 packets; v7 is a separate Prism Policy packet format (`tri-color-cipher/v7`, see below) and adds no files.
- CLI v5 single: `encrypt --format v5 --card-code|--card-file [--passphrase ...] [--passkey-file passkey.json]`; `decrypt --card-code|--card-file [--passphrase ...] [--passkey-file passkey.json]`. `passkey.json` = `{credentialId, salt, rpId, prf}` (prf 32-byte standard base64). `--passkey-file` is rejected for non-v5 `encrypt` formats (v1/v2/v3/v4) and for `decrypt` inputs without a passkey-protected v5 share; card flags are rejected for v1/v2/v3 `decrypt` input. A top-level `--passkey-file`, `--card-code`/`--card-file`, or global passphrase (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) is rejected when `--credential-file` is used.
- CLI v5 quorum: `quorum-encrypt` participant JSON accepts `{label, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; v5 is selected when any participant has `passkey` or `passkeyFile` (otherwise v4). Decrypt with repeated `--credential-file` JSON accepting `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`; top-level colors are optional when credential files are supplied. Do not combine `--credential-file` with top-level card flags or a global passphrase. `cardFile`/`passkeyFile` paths resolve from the current working directory. Participant/credential/passkey files contain secret factors (card codes, PRF outputs); keep them offline.

## Single Packet v7 (Prism Policy)

### Policy Definition (`prism-policy/v1`)

The policy definition is the input to `validatePrismPolicy`, CLI `--policy-file`, and UI `#policyText`. It is **not** the packet format (the packet stores wrapped member objects instead of index arrays):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

- `schema`: exactly `prism-policy/v1`.
- `clauses`: array of **1–8** clause objects.
- `id`: string 1–32 chars matching `[A-Za-z0-9][A-Za-z0-9_-]*`; unique across clauses.
- `label`: optional string; defaults to the `id`; at most 64 characters; no control characters (C0 or DEL).
- `members`: non-empty array of **distinct** human share indices (integers 1..totalHumans); array order defines Shamir positions 1..m. Humans are 1–16.
- `threshold`: integer 1..members.length.
- Total clause-member slots across all clauses ≤ **64** (`MAX_POLICY_MEMBERS`).
- Every human index 1..totalHumans must appear in at least one clause.
- Clauses may share humans; within a clause members are distinct.
- Per-clause duplicate-factor guard: for every clause with `threshold > 1`, creation rejects reusing the same Prism Card secret or identical factor material among that clause's members. Threshold-1 clauses may repeat; distinct cards sharing colors/passphrase remain allowed; cards may be reused across different clauses when no threshold>1 clause contains both duplicates. Not proof of distinct people.
- `validatePrismPolicy(policy, totalHumans)` returns the normalized definition `{schema, clauses:[{id,label,threshold,members}]}` with labels defaulted to ids.

Semantics: a **disjunction (OR) of threshold clauses** over human shares (a monotone access structure expressed as a DNF of threshold gates). Any one clause whose threshold of member shares is supplied unlocks the single payload; combining shares from different clauses does not reconstruct the CEK (each clause independently Shamir-splits the same CEK; clause/member positions are bound in AAD). Examples: `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`; `Alice AND (Bob OR Carol)` is two clauses `[1,2]` and `[1,3]` (not one clause); a threshold-1 clause is allowed; a card-only clause (no passkey-required humans) can decrypt with 0 PRFs. No NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy evaluation beyond OR-of-threshold clauses, no policy signature/witness/audit log.

### Packet Schema (`tri-color-cipher/v7`)

```json
{
  "version": "tri-color-cipher/v7",
  "title": "Board or Chair+Legal",
  "createdAt": "2027-01-02T09:00:00.000Z",
  "humans": [
    {
      "index": 1,
      "label": "Alice",
      "kdf": { "name": "argon2id", "salt": "<base64 of 32 bytes>", "memoryKiB": 19456, "iterations": 2, "parallelism": 1 },
      "hasPassphrase": true,
      "passkey": { "credentialId": "<unpadded base64url 8-1366 chars>", "salt": "<base64 of 32 bytes>", "rpId": "localhost" }
    },
    {
      "index": 2,
      "label": "Bob",
      "kdf": { "name": "pbkdf2-sha256", "salt": "<base64 of 32 bytes>", "iterations": 600000 },
      "hasPassphrase": false,
      "passkey": null
    },
    {
      "index": 3,
      "label": "Carol",
      "kdf": { "name": "pbkdf2-sha256", "salt": "<base64 of 32 bytes>", "iterations": 600000 },
      "hasPassphrase": false,
      "passkey": null
    },
    {
      "index": 4,
      "label": "Dave",
      "kdf": { "name": "pbkdf2-sha256", "salt": "<base64 of 32 bytes>", "iterations": 600000 },
      "hasPassphrase": true,
      "passkey": null
    }
  ],
  "policyId": "0123456789abcdef",
  "policy": {
    "schema": "prism-policy/v1",
    "clauses": [
      {
        "id": "board",
        "label": "Board",
        "threshold": 2,
        "members": [
          { "index": 1, "wrapIv": "<base64 of 12 bytes>", "wrappedShare": "<base64 of 48 bytes>" },
          { "index": 2, "wrapIv": "<base64 of 12 bytes>", "wrappedShare": "<base64 of 48 bytes>" },
          { "index": 3, "wrapIv": "<base64 of 12 bytes>", "wrappedShare": "<base64 of 48 bytes>" }
        ]
      },
      {
        "id": "chair-legal",
        "label": "Chair + Legal",
        "threshold": 2,
        "members": [
          { "index": 1, "wrapIv": "<base64 of 12 bytes>", "wrappedShare": "<base64 of 48 bytes>" },
          { "index": 4, "wrapIv": "<base64 of 12 bytes>", "wrappedShare": "<base64 of 48 bytes>" }
        ]
      }
    ]
  },
  "packetSalt": "<base64 of 32 bytes>",
  "iv": "<base64 of 12 bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "fedcba9876543210",
  "cipherText": "<base64 ciphertext || 16-byte GCM tag>"
}
```

### Field Notes (v7)

- `version`: exactly `tri-color-cipher/v7`. **No `.gate` field and no top-level `kdf`, `passphrase`, `passkey`, `salt`, `iterations`, or `triFingerprint`.**
- `title`: non-empty UTF-8 string ≤512 characters; authenticated in payload AAD and public. `createdAt`: ISO-8601 timestamp string ≤64 characters; authenticated in payload AAD and public.
- `humans`: array of **1–16** human objects ordered by `index` 1..N. Each human:
  - `index`: integer 1..N matching array position.
  - `label`: 1–64 characters, no C0 controls or DEL; defaulted at creation when omitted; public and authenticated.
  - `kdf`: per-human Argon2id `{name:"argon2id", salt, memoryKiB, iterations, parallelism}` (32-byte salt; memory 19,456–262,144 KiB; iterations 2–10; parallelism 1–4; memory ≥ 8 × parallelism) or PBKDF2-SHA256 `{name:"pbkdf2-sha256", salt, iterations}` (32-byte salt; iterations 600,000–2,000,000). Mixed KDFs are allowed. Aggregate gate budgets: Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations; PBKDF2 `Σ(iterations) ≤ 64,000,000`.
  - `hasPassphrase`: boolean. When true a non-empty passphrase is required for that human; when false the effective passphrase is `""` and a supplied passphrase is ignored.
  - `passkey`: `null` or `{credentialId, salt, rpId}` with the v5 descriptor bounds (`credentialId` unpadded base64url `[A-Za-z0-9_-]` 8–1366 chars decoding to 8–1024 bytes; `salt` standard base64 of exactly 32 bytes; `rpId` valid hostname 1–253 chars `[A-Za-z0-9.-]`, no leading/trailing dot, no `..`). The 32-byte PRF output is **not** stored. A passkey-required human needs a PRF only when that human's share is used in the satisfied clause.
- `policyId`: 16 lowercase hex characters. First 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify(canonicalPolicyDefinition))`, where canonical = `[schema, clauses.map(clause => [id, label, threshold, memberIndices])]` from the normalized (label-defaulted) policy. Public identifier bound in AAD; validation checks the 16-hex format only (not recomputed synchronously at decryption); tampering breaks AAD. It is not a key verifier or signature.
- `policy`: `{schema:"prism-policy/v1", clauses:[{id,label,threshold,members:[{index,wrapIv,wrappedShare}]}]}`. The full definition rules above apply to the normalized clause fields (labels defaulted, ids unique, members distinct in range, threshold 1..members.length, 1–8 clauses, ≤64 slots, every human referenced, per-clause duplicate-factor guard enforced at creation). `members` is in positional order; `wrapIv` decodes to 12 bytes; `wrappedShare` decodes to 48 bytes (32-byte encrypted sub-share + 16-byte GCM tag).
- `packetSalt`: standard padded base64 decoding to exactly 32 random bytes; authenticated in payload AAD. `iv`: standard padded base64 decoding to exactly 12 random bytes; payload AES-GCM IV; authenticated in payload AAD.
- `mixedColor`, `lightTone`, `darkTone`: uppercase `#RRGGBB`. `mixedColor` derives from `SHA-256("PrismSeal:v7:surface|" + rawCEK + "|" + rawPacketSalt + "|" + rawIV)` (channels `48 + (byte % 112)`), so it requires the CEK/valid shares; tones are presentation-only. Bound in payload AAD, not recomputed at decryption.
- `packetId`: 16 lowercase hex characters = first 16 hex of `SHA-256("PrismSeal:v7:packet-id|" + base64(packetSalt) + "|" + base64(iv))`; public identifier included in AAD, not a key verifier.
- `cipherText`: standard padded base64, 16 bytes (GCM tag) to 64 MiB decoded; AES-GCM-256 ciphertext || tag under the single random 32-byte CEK. Encryption requires non-empty UTF-8 plaintext ≤ `64 MiB − 16` bytes. The payload is encrypted **once**, not duplicated per clause.

### v7 Key Material, Policy Sharing, and AAD

Each human's 32-byte KEK is derived (Argon2id or PBKDF2 per that human's `kdf`) from:

```text
JSON.stringify(["PrismSeal:key-material","v7",C1,C2,C3,triSkeleton,
                normalizePassphrase(passphrase),base64(cardSecret),prfBase64OrNull])
```

with that human's own salt and `dkLen = 32`; `prfBase64OrNull` is the standard base64 of the 32-byte WebAuthn PRF output for a passkey human, or JSON `null` when `passkey: null`. The KEK is derived **once per supplied human** and reused for every clause that human belongs to.

For each clause, the same random 32-byte CEK is independently Shamir-split over GF(2^8) (AES polynomial `0x11b`) into `m = members.length` 32-byte sub-shares with threshold `t = clause.threshold` (fresh random polynomial coefficients per clause; evaluated at x=1..m in `members` order; for `t = 1` every share equals the CEK by design). Each sub-share is wrapped with AES-GCM-256 under that member human's KEK using a fresh random 12-byte `wrapIv`. The payload is encrypted once under the CEK. Any `t` valid member shares of one clause reconstruct the CEK via Lagrange interpolation at 0; shares from different clauses do not combine. No formal proof or independent audit exists for this construction, including cross-clause independence.

KDF AAD fields reuse v3:

```text
Argon2id: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2:   [name, salt, null, iterations, null, null]
```

`humanDescriptorFields = [index, label, ...kdfAadFields, hasPassphrase, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]`.

Clause-member wrap AAD (`context = "clause"`):

```json
["PrismSealAAD","v7","clause",packetId,policyId,policy.schema,
 clause.id,clause.label,clause.threshold,
 clause.members.map(m=>m.index),position, ...humanDescriptorFields, wrapIv]
```

Payload AAD (`context = "packet"`):

```json
["PrismSealAAD","v7","packet",version,title,createdAt,packetId,policyId,policy.schema,
 clauses.map(c=>[c.id,c.label,c.threshold,
                  c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]),
 humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone]
```

`salt`, `iv`, `packetSalt`, `wrapIv`, `wrappedShare`, and passkey descriptor strings are the stored base64 strings. `wrappedShare` is excluded from its own wrap AAD (it is the GCM ciphertext) but committed by the payload AAD along with every clause member entry and human descriptor. Changing policy schema/clause ids/labels/thresholds/member indices/order/positions/wrap IVs/wrapped shares, human descriptors, `policyId`, `packetId`, salt/IV/surface, title, `createdAt`, or ciphertext invalidates unwrapping and/or payload authentication; malformed edits may fail structural validation first. `policyId` is validated as 16 hex but not recomputed synchronously.

### v7 Decryption Credentials and Errors

- Core API: `decryptPacket(packet, colors, options)` / `decryptCollection` dispatch v7 to `decryptPacketV7(packet, colors, options)`. Credentials are `options.credentials` (array of `{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}`) or a single credential built from `colors` + options. `passkey` is `{prf, credentialId?}` with the v5 PRF rules (32 bytes; optional credentialId must match the human descriptor or `Passkey credentialId does not match this share.`).
- `shareIndex` may be omitted (defaults to 1) only when `humans.length === 1`; multi-human packets require it (`Provide shareIndex for each credential of a v7 policy packet.`); out-of-range → `Share index is out of range for this v7 policy packet.`; no credentials → `A v7 policy packet requires human credentials.` Malformed credential objects can surface as the first structural error when nothing resolved (`Each human credential must be an object.`, `Each human credential requires its three colors.`).
- Per supplied human: already-resolved humans are skipped; KEK derived once; every clause-member wrap for that index is attempted (a human in several clauses gets its sub-share unwrapped in each clause); wrong factors/tamper fail unwrap; missing card/passphrase/passkey are tracked. Extra malformed credentials are ignored once a clause is satisfied.
- For each clause in stored order with at least `threshold` unwrapped member shares: take the first `threshold` by member position, combine via Lagrange at 0 to a candidate CEK, try payload decrypt with the payload IV/AAD; the first success returns. If a candidate fails payload decrypt, later satisfied clauses are still tried.
- 1 human: missing card → `A Prism Card is required to decrypt this v7 policy packet.`; missing passkey → `Passkey verification is required to decrypt this v7 policy packet.`; missing required passphrase → `A passphrase is required to decrypt this v7 policy packet.` Multiple humans: `A Prism Card is required for one or more human shares of this v7 policy packet.` / `Passkey verification is required for one or more human shares of this v7 policy packet.` / `A passphrase is required for one or more human shares of this v7 policy packet.` (reported in that order when no clause succeeds).
- No clause reaches threshold → `Not enough valid human shares to satisfy any policy clause.` Enough shares for a clause but payload failure → `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`
- A passkey-required human is only needed if their share is used in the satisfied clause; other valid humans satisfying another clause decrypt without that PRF (a card-only clause can decrypt with 0 PRFs). Missing passkey material on an unused human does not block decryption.

### v7 Core APIs, CLI, and Export Page

- Core exports: `TRI_COLOR_PACKET_VERSION_V7 = "tri-color-cipher/v7"`, `PRISM_POLICY_SCHEMA = "prism-policy/v1"`, `MAX_POLICY_CLAUSES = 8`, `MAX_POLICY_MEMBERS = 64`, `validatePrismPolicy(policy, totalHumans)`, `encryptPolicyPacket(plainText, title, participants, policyDefinition, options)`, and `encryptPacket(..., {version:"v7", participants, policy, ...kdf})`. `decryptPacket`/`decryptCollection` dispatch v7; `validatePacket` validates v7; `buildExportPage` dispatches v7; legacy v1–v6 runtime builders include the v7 version constant so shared `validatePacket` does not break older/v4/v5 export pages. v7 is packet-only: no v7 files, batch, migrate/rotate, rotation/re-wrap, resumable path, or passkey JSON download.
- **Encrypt CLI**: `node cli.js encrypt --format v7 --participant-file <json> ... --policy-file <json> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--kdf ...] [--out packet.json] [--html-out page.html] [--force]`. 1–16 participant files use the quorum/encrypt-file shape:

  ```json
  {
    "label": "Alice",
    "colors": ["#FF0033", "#00C853", "#2979FF"],
    "passphrase": "optional",
    "cardCode": "PSPC1-...",
    "passkey": {"credentialId": "...", "salt": "...", "rpId": "localhost", "prf": "..."},
    "kdf": "argon2id",
    "memoryKiB": 19456,
    "iterations": 2,
    "parallelism": 1
  }
  ```

  `cardCode` may be replaced by `cardFile`; `passkey` may be omitted or replaced by `passkeyFile` (paths resolve from the current working directory). Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7; KDF flags are allowed as defaults. Missing participant/policy files and invalid policy definitions fail with clear errors before KDF/WebAuthn. `--out` writes the v7 packet JSON; `--html-out` writes the v7 export page.
- **Decrypt CLI**: `node cli.js decrypt --credential-file <json> --credential-file <json> ... --input-file <packet.json|page.html>`; v7 requires repeated `--credential-file <json>` (one per supplied human, fields `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`):

  ```json
  {
    "colors": ["#FF0033", "#00C853", "#2979FF"],
    "passphrase": "optional",
    "shareIndex": 1,
    "cardCode": "PSPC1-...",
    "passkey": {"credentialId": "...", "salt": "...", "rpId": "localhost", "prf": "..."}
  }
  ```

  Without credential files on v7 input: `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Existing strict checks reject top-level card/passkey/passphrase alongside credential files; top-level colors are optional/ignored with credential files. Works with `--input-file`, exported HTML, and `--stdin`. `--participant-file`/`--policy-file` on `encrypt` and `--credential-file` on `decrypt` are v7-scoped; `--format v7` with participant/policy files applies only to `encrypt`.
- **Export page**: self-contained HTML embedding the validated v7 packet, inline vendored Argon2id runtime, and v7 decrypt runtime. Hero shows clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, `createdAt`. One section per human (`data-share-index`, `data-passkey`, `data-passkey-id`; `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, `.share-prf` for passkey humans) with a manual PRF input. Exported pages cannot call WebAuthn (origin-bound); passkey humans need a PRF pasted from the matching origin/CLI. Handler validates the packet then calls `decryptPacketV7`; labels/title/clause labels/descriptors escaped; no card codes/passphrases/plaintext/PRF embedded; wrong/missing factors or insufficient clauses surface locally; XSS tests included.
- **Scope/rejection matrix**: `batch --format v7`, `migrate` v7, and `rotate` v7 are rejected; bare arrays reject v7; `rotate-file` rejects v5/v6/v8 and accepts v2/v3 only; `encrypt-file` accepts v2/v3/v5/v6/v8 and rejects v4/v7; there is no v7 file container, batch schema, migrate/rotate path, resumable path, rotation, or workbench file mode for v7 (v7 export pages DO exist); v6 quorum files are supported in the workbench (k-of-n v6 file controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn); v7 is packet-only; v8 is file-only with no export page.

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

The embedded JSON escapes `<`, `>`, `&`, and line/paragraph separators. The page validates the packet before generating CSS variables and HTML; invalid field shapes are rejected and text fields are HTML-escaped. The exported runtime is self-contained and decrypts the embedded v1, v2, v3, v4, v5, or v7 packet without the main app (v4/v5/v7 pages use dedicated share-input layouts). There is no v6 export-page format: v6 is a k-of-n quorum `.pseal` container only (CLI/core/workbench UI; no export page).

- v3 pages inline the vendored Argon2id runtime (about 130 KB) and render a passphrase input only when `hasPassphrase` is true.
- v1 and v2 pages are self-contained without the Argon2id runtime. v1 pages show the legacy `triFingerprint` and a warning; v2 pages show a legacy v2 migration note.
- The visible public facts are the mixed color, `createdAt`, and packet ID (v1: `triFingerprint` instead of packet ID).
- v4 pages use a dedicated self-contained layout: they inline the Argon2id runtime and a v4 decrypt runtime (about 174–175 KB measured for single/quorum pages), render one credential section per share (`data-share-index`) with label, three colors, optional passphrase when that share requires one, and a Prism Card code input, and let the user fill any k sections. Processing is local, no external assets or QR libraries are loaded, and the visible public facts include the human gate threshold/total, share labels/passphrase-mode notices, mixed color, `createdAt`, and packet ID. Title, labels, and timestamps are escaped. The v4 export page does not include the card secret.
- v5 pages use a dedicated self-contained layout: they inline the Argon2id runtime and a v5 decrypt runtime, render one section per share (`data-share-index`, `data-passkey`, `data-passkey-id`) with label, three colors, optional passphrase when that share requires one, a Prism Card code input, and — for passkey-required shares — a `.share-prf` base64 input with the credential ID and `rpId` shown publicly. The page cannot invoke WebAuthn (origin-bound), so the user obtains the PRF on the matching origin or via CLI/other tool and pastes it. The page does not embed card codes, passphrases, plaintext, or PRF output. Processing is local, no external assets or QR libraries are loaded.
- v7 pages use a dedicated self-contained layout: they inline the Argon2id runtime and a v7 decrypt runtime, render one section per human (`data-share-index`, `data-passkey`, `data-passkey-id`; `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, `.share-prf` for passkey humans) with label, three colors, passphrase input only when that human requires one, Prism Card code input, and a manual PRF input for passkey humans with the credential ID/`rpId` note. The hero shows policy clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, and `createdAt`. The page validates the packet and calls `decryptPacketV7` with credentials; it cannot invoke WebAuthn (origin-bound), so passkey humans need a PRF obtained on the matching origin or via CLI/other tool and pasted in. It does not embed card codes, passphrases, plaintext, or PRF outputs. Processing is local, no external assets are loaded; title/labels/descriptors are escaped and XSS-tested.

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

## `.pseal` File Container v5

v5 is a streaming, chunked, single-human-share container. Binary layout (big-endian lengths):

```text
offset  size   field
0       16     magic: "PRISMSEALFILEv5\n"
16      4      headerLength (uint32 BE)
...     var    header JSON (UTF-8)
...     var    records; each record is:
                 4-byte BE ciphertextLength
                 ciphertextLength bytes of AES-GCM ciphertext (includes 16-byte tag)
```

Public header JSON:

```json
{
  "version": "tri-color-file/v5",
  "gate": {
    "schema": "prism-seal-human-gate/v2",
    "threshold": 1,
    "total": 1,
    "shares": [
      {
        "index": 1,
        "label": "Human 1",
        "kdf": {
          "name": "argon2id",
          "salt": "<base64 of 32 bytes>",
          "memoryKiB": 19456,
          "iterations": 2,
          "parallelism": 1
        },
        "hasPassphrase": false,
        "wrapIv": "<base64 of 12 bytes>",
        "wrappedShare": "<base64 of 48 bytes>",
        "passkey": null
      }
    ]
  },
  "packetSalt": "<base64 of 32 bytes>",
  "iv": "<base64 of 12 bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "fileId": "0123456789abcdef",
  "chunkSize": 1048576
}
```

- The public header is limited to 16 KiB (JSON length) and contains the v5 gate with exactly one share (`threshold=1`, `total=1`; otherwise rejected with `v5 file containers support a single human share only.`), random 32-byte `packetSalt`, random 12-byte `iv`, derived surface colors, `fileId`, and `chunkSize`. It contains no filename, title, MIME type, or createdAt.
- `fileId`: 16 lowercase hex characters = first 16 hex of `SHA-256("PrismSeal:v5:file-id|" + base64(packetSalt) + "|" + base64(iv))`; used as the container identifier in share wrap AAD and chunk AAD.
- Share fields (`kdf`, `hasPassphrase`, `wrapIv`, `wrappedShare`, `passkey` descriptor) follow the v5 packet share rules. The share wraps the random 32-byte content key (CEK) with AES-GCM-256 under the per-human KEK from the v5 key material (including `prfBase64OrNull`), using the share wrap AAD with `fileId` as `containerId` and the share's `hasPassphrase`/`wrapIv`/passkey descriptor fields.
- Records:
  - Record 0: kind `"meta"`, index `0`, `isFinal: false`; plaintext is UTF-8 metadata JSON `{title, filename, mimeType, createdAt}` (≤ 16 KiB), validated on encrypt and decrypt. Filenames are sanitized; path separators and control characters in metadata filenames are rejected.
  - Records 1..N: kind `"data"`, index `0..N-1`; plaintext is the next ≤ `chunkSize` bytes of the file; `isFinal: true` only on the last data record. An empty file has one empty final data record.
  - Framing: 4-byte BE `ciphertextLength`, then AES-GCM ciphertext + tag. `ciphertextLength` must equal the remaining record bytes and be at least 16.
  - Nonce = base IV with its last 4 bytes XORed with the big-endian record counter (meta counter `0`; data counter `1 + index`). Every record uses a unique counter within the container (1..16384).
  - AAD = `JSON.stringify(["PrismSealAAD","v5","chunk","file", version, fileId, packetSalt, iv, mixedColor, lightTone, darkTone, chunkSize, ...gate fields, kind, index, isFinal])`, where `version` is `tri-color-file/v5`, `gate fields` is `[schema, threshold, total, [[share.index, share.label, ...kdfAadFields, share.hasPassphrase, share.wrapIv, share.wrappedShare, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]]]`, and `packetSalt`/`iv`/`wrapIv`/`wrappedShare` are stored base64 strings.
- Limits and APIs:
  - Plaintext up to 16 GiB, also bounded by 16,384 chunks × `chunkSize`; `chunkSize` 65,536–4,194,304 bytes (default 1,048,576); at most 16,384 data chunks; header and metadata ≤ 16 KiB. The high-level decryptor enforces the 16 GiB plaintext bound.
  - `createFileEncryptorV5(colors, options)` / `createFileDecryptorV5(header, colors, options)` expose `encryptRecord(kind, index, isFinal, plaintext)` and `decryptRecord(kind, index, isFinal, framedRecord)` for streaming callers; the encryptor returns `{header, headerBytes, fileId, packetId, chunkSize, ...}` (where `packetId === fileId`). `encryptFileBytes(..., {version:"v5", ...})` / `decryptFileBytes` are in-memory helpers; decryption auto-detects v2/v3/v5 magic; `parseFileHeaderV5` parses/validates the header.
  - The decryptor requires a metadata record followed by ordered data records ending in a final data record. Missing metadata/data, truncated records, trailing bytes, wrong order or indices, and wrong key/passphrase/card/PRF/tampered header or records are rejected (structural failures may use distinct validation errors; AEAD failures use a generic `File decryption failed...` message). Explicit errors are raised for missing Prism Card, missing required passphrase, missing passkey, malformed PRF, and credentialId mismatch.
- Scope: v5 files are single-share only (no v5 quorum-file variant; use the separate `tri-color-file/v6` format for k-of-n quorum files), no v5 `rotate-file`, no v5 `migrate`/`rotate`, no resumable files. `rotate-file` rejects v5, v6, and v8 with `rotate-file does not support <version> human-gate containers yet...`; decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format <version>`.

## `.pseal` File Container v6 (Quorum Stream)

v6 is a streaming, chunked, **k-of-n quorum** container with its own v6 domains. Binary layout (big-endian lengths):

```text
offset  size   field
0       16     magic: "PRISMSEALFILEv6\n"
16      4      headerLength (uint32 BE)
...     var    header JSON (UTF-8, max 64 KiB)
...     var    records; each record is:
                 4-byte BE ciphertextLength
                 ciphertextLength bytes of AES-GCM ciphertext (includes 16-byte tag)
```

Public header JSON:

```json
{
  "version": "tri-color-file/v6",
  "gate": {
    "schema": "prism-seal-human-gate/v2",
    "threshold": 2,
    "total": 2,
    "shares": [
      {
        "index": 1,
        "label": "Alice",
        "kdf": {
          "name": "argon2id",
          "salt": "<base64 of 32 bytes>",
          "memoryKiB": 19456,
          "iterations": 2,
          "parallelism": 1
        },
        "hasPassphrase": true,
        "wrapIv": "<base64 of 12 bytes>",
        "wrappedShare": "<base64 of 48 bytes>",
        "passkey": {
          "credentialId": "<unpadded base64url 8-1366 chars / 8-1024 bytes>",
          "salt": "<base64 of 32 bytes>",
          "rpId": "localhost"
        }
      },
      {
        "index": 2,
        "label": "Bob",
        "kdf": {
          "name": "pbkdf2-sha256",
          "salt": "<base64 of 32 bytes>",
          "iterations": 600000
        },
        "hasPassphrase": false,
        "wrapIv": "<base64 of 12 bytes>",
        "wrappedShare": "<base64 of 48 bytes>",
        "passkey": null
      }
    ]
  },
  "packetSalt": "<base64 of 32 bytes>",
  "iv": "<base64 of 12 bytes>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "fileId": "0123456789abcdef",
  "chunkSize": 1048576
}
```

### Field Notes (v6)

- `version`: exactly `tri-color-file/v6`. `gate.schema`: exactly `prism-seal-human-gate/v2`. `gate.total`: integer 1–16; `gate.threshold`: integer 1..total; `gate.shares`: exactly `total` share objects ordered by `index` 1..total.
- Each share uses the v5 share shape/validation: `label` (1–64 chars, no control chars/DEL), per-share `kdf` (Argon2id `{name, salt, memoryKiB, iterations, parallelism}` with 32-byte salt, memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism; or PBKDF2-SHA256 `{name, salt, iterations}` with 32-byte salt, iterations 600,000–2,000,000; mixed KDFs allowed), aggregate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`, `hasPassphrase` boolean, `wrapIv` 12 bytes, `wrappedShare` 48 bytes, `passkey` either `null` or `{credentialId, salt, rpId}` (credentialId unpadded base64url 8–1366 chars / 8–1024 decoded bytes; salt 32 bytes; rpId hostname 1–253 chars). The PRF output is never stored.
- **Header limit**: header JSON is 2..65536 bytes (`MAX_V6_FILE_HEADER_BYTES = 65536`); larger headers or lengths extending past the container are rejected before JSON parsing (`Invalid tri-color file header length.`). This accommodates up to 16 large passkey descriptors (v5 header cap stays 16 KiB).
- `packetSalt` 32 bytes, `iv` 12 bytes, `mixedColor`/`lightTone`/`darkTone` uppercase `#RRGGBB`, `fileId` = 16 lowercase hex characters = first 16 hex of `SHA-256("PrismSeal:v6:file-id|" + base64(packetSalt) + "|" + base64(iv))`; `packetId` equals `fileId`. `chunkSize` integer 65,536–4,194,304 (default 1,048,576). Plaintext is 0–16 GiB, also bounded by 16,384 data chunks × `chunkSize`. No filename/title/MIME/createdAt appears in the header; they are in the encrypted metadata record (plaintext ≤ 16 KiB).
- The header carries `total` wrapped shares. Each share wraps a 32-byte Shamir share of the random 32-byte CEK (threshold k over GF(2^8), AES polynomial `0x11b`) under the v6 per-human KEK:

  ```text
  JSON.stringify(["PrismSeal:key-material","v6",C1,C2,C3,triSkeleton,
                  normalizePassphrase(passphrase),base64(cardSecret),prfBase64OrNull])
  ```

  The share wrap AAD is `JSON.stringify(["PrismSealAAD","v6","share",fileId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null])` with v3 KDF AAD fields (`[name,salt,memoryKiB,iterations,parallelism,null]` / `[name,salt,null,iterations,null,null]`). `wrappedShare` is absent from its own wrap AAD but committed by every chunk AAD.
- Surface: `SHA-256("PrismSeal:v6:surface|" + rawCEK + "|" + rawPacketSalt + "|" + rawIV)` with raw bytes and ASCII `|`; channels `48 + (byte % 112)`; tones are presentation-only tints. It requires the CEK/k valid shares and is bound by chunk AAD rather than recomputed at decryption.

### Records (v6)

- Record 0: kind `"meta"`, index `0`, `isFinal: false`; plaintext is validated UTF-8 metadata JSON `{title, filename, mimeType, createdAt}` (≤ 16 KiB, filename sanitized).
- Records 1..N: kind `"data"`, index `0..N-1`; plaintext is the next ≤ `chunkSize` bytes; `isFinal: true` only on the last record. An empty file has one empty final data record.
- Framing: 4-byte BE `ciphertextLength` (≥16) followed by AES-GCM ciphertext + tag; `ciphertextLength` must equal the remaining record bytes.
- Nonce: base 12-byte IV with its last 4 bytes XORed with the big-endian record counter (meta 0; data `1 + index`), unique within the container (1..16384).
- Chunk AAD (`context = "chunk"`):

  ```json
  ["PrismSealAAD","v6","chunk","file",version,fileId,packetSalt,iv,mixedColor,lightTone,darkTone,chunkSize,...gate fields,kind,index,isFinal]
  ```

  where `version` is `"tri-color-file/v6"`, `gate fields` is `[schema, threshold, total, [[share.index, share.label, ...kdfAadFields, share.hasPassphrase, share.wrapIv, share.wrappedShare, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null], ...]]`, and stored base64 strings are used as-is. Every record authenticates the complete gate including all wrapped shares/passkey descriptors, plus header fields, kind, index, and isFinal.
- Decryption/validation enforces the metadata record, ordered data records ending in a final record, no trailing data, the 16 GiB/chunk-count bounds, and decryption with the first k valid shares by index (see [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) for exact error messages: explicit missing card/passphrase/passkey and credentialId mismatch, generic `File decryption failed...` for wrong factors/tampering, `Not enough valid human shares to decrypt this v6 file (k of n required).` for insufficient shares).

### v6 Core APIs and CLI

- Core exports: `TRI_COLOR_FILE_VERSION_V6`, `FILE_MAGIC_V6_TEXT`, `MAX_V6_FILE_HEADER_BYTES`, `parseFileHeaderV6(containerBytes)` → `{header, headerLength}`, `createFileEncryptorV6(participants, options)`, `createFileDecryptorV6(header, colors, options)`, `encryptQuorumFileBytes(fileBytes, filename, mimeType, participants, options)`, and `encryptFileBytes(..., {version:"v6", participants?, threshold?, ...})` (without `participants`, the 4th `colors` arg + options form a 1-participant gate), plus (since 9.0.0) `validateQuorumFileSetup(participants, options)` → `{threshold, total, chunkSize}`: synchronous validation of the exact v6 quorum-file setup without deriving keys (1–16 participants, threshold default total / integer 1..total, participant colors/card/passphrase/KDF validation, aggregate KDF work budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1 with threshold-1 duplicates allowed and distinct cards allowed to share colors/passphrase, chunkSize 64 KiB–4 MiB default 1 MiB). `createFileEncryptorV6` shares the internal `prepareQuorumFileSetupV6` helper with unchanged behavior/errors; the CLI still validates inside `createFileEncryptorV6`. The workbench calls `validateQuorumFileSetup` before any WebAuthn and uses the k-of-n v6 file block (`#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus`) plus the generalized `#quorumPolicyFileInput` `.pseal` import/decrypt (`createFileDecryptorV6(header, null, {credentials})`). `decryptFileBytes` auto-detects v2/v3/v5/v6 magic. In-memory helpers buffer the whole file; streaming APIs process records with `encryptRecord(kind,index,isFinal,plaintext)` / `decryptRecord(kind,index,isFinal,framedRecord)`.
- **Duplicate-factor guard**: quorum creators for v4/v5/v6 reject duplicate Prism Card secrets and identical human factor material across participants when `threshold > 1` (e.g. passing the same participant file twice). For **v7 Prism Policy packets and v8 Prism Policy Stream files**, the guard is applied **per clause with `threshold > 1`**: duplicate Prism Card secrets or identical factor material among that clause's members are rejected at creation; threshold-1 clauses may repeat; distinct cards sharing colors/passphrase remain allowed; cards may be reused across different clauses when no threshold>1 clause contains both duplicates. This prevents silent threshold collapse from a repeated card/file but is not proof of distinct humans.
- **Encrypt CLI**: `node cli.js encrypt-file --format v6 --threshold <k> --participant-file <json> ... --input-file <file> --out <file.pseal>`. Requires at least two `--participant-file` JSON files and an explicit `--threshold` (1..participant count). Participant JSON shape (same as `quorum-encrypt`):

  ```json
  {
    "label": "Alice",
    "colors": ["#FF0033", "#00C853", "#2979FF"],
    "passphrase": "optional",
    "cardCode": "PSPC1-...",
    "passkey": {"credentialId": "...", "salt": "...", "rpId": "localhost", "prf": "..."},
    "kdf": "argon2id",
    "memoryKiB": 19456,
    "iterations": 2,
    "parallelism": 1
  }
  ```

  `cardCode` may be replaced by `cardFile`; `passkey` may be omitted or replaced by `passkeyFile`; `cardFile`/`passkeyFile` paths resolve from the current working directory; `passkey`/`passkeyFile` are optional per participant and mixable. `--kdf`/`--iterations`/`--memory-kib`/`--parallelism`/`--chunk-size`/`--title`/`--mime`/`--force` are accepted. Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected for v6. Output summary includes `version:"tri-color-file/v6"`, `filename`, `mimeType`, `bytes`, `encryptedBytes`, `chunks`, `threshold`, `total`, `packetId` (= `fileId`), and `out`.
- **Decrypt CLI**: `node cli.js decrypt-file --credential-file <json> --credential-file <json> ... --input-file <file.pseal> --out <file>`. `decrypt-file` auto-detects v6; requires repeated `--credential-file` JSON; each credential shape:

  ```json
  {
    "colors": ["#FF0033", "#00C853", "#2979FF"],
    "passphrase": "optional",
    "shareIndex": 1,
    "cardCode": "PSPC1-...",
    "passkey": {"credentialId": "...", "salt": "...", "rpId": "localhost", "prf": "..."}
  }
  ```

  `cardCode`/`cardFile` and `passkey`/`passkeyFile` are accepted (paths from cwd); each credential targets its `shareIndex` (1..total). Top-level colors, card flags, `--passkey-file`, and global passphrase are rejected for v6. Output summary includes `version`, `packetId` (= `fileId`), `title`, `filename`, `mimeType`, `bytes`, `chunks`, `threshold`, `total`, and `out`.
- **Scope/rejection matrix**: `--credential-file` on `decrypt-file` is rejected for v2/v3/v5 containers; `--participant-file`/`--threshold` on `encrypt-file` are rejected unless `--format v6` (v8 uses `--participant-file` + `--policy-file` and rejects `--threshold`); `rotate-file` rejects v5, v6, and v8 and accepts v2/v3 only; `encrypt-file` accepts v2/v3/v5/v6/v8 and rejects v4/v7; there is no v6 packet version, batch schema, export-page format, migrate/rotate path, or resumable path. v6 files have a workbench UI since 9.0.0 (k-of-n v6 file controls `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` + generalized `#quorumPolicyFileInput` import/decrypt; `validateQuorumFileSetup` before WebAuthn), while the File panel handles v3/v2 + v5 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section; workbench quorum panels handle v4/v5 quorum packets, v6 quorum files, v7 Prism Policy packets, and v8 policy files; v7 export pages exist as self-contained pages; v8 has no export page.

## `.pseal` File Container v8 (Prism Policy Stream)

### Layout and header

```text
magic "PRISMSEALFILEv8\n" (16 bytes)
4-byte big-endian header JSON length (≤ 65536)
header JSON:
{
  "version": "tri-color-file/v8",
  "policyId": "16 lowercase hex",
  "humans": [
    {
      "index": 1,
      "label": "Alice",
      "kdf": { "name": "argon2id", "salt": "<32-byte base64>", "memoryKiB": 19456, "iterations": 2, "parallelism": 1 },
      "hasPassphrase": true,
      "passkey": { "credentialId": "<base64url>", "salt": "<32-byte base64>", "rpId": "localhost" }
    }
  ],
  "policy": {
    "schema": "prism-policy/v1",
    "clauses": [
      {
        "id": "board", "label": "Board", "threshold": 2,
        "members": [
          { "index": 1, "wrapIv": "<12-byte base64>", "wrappedShare": "<48-byte base64>" },
          { "index": 2, "wrapIv": "<12-byte base64>", "wrappedShare": "<48-byte base64>" }
        ]
      }
    ]
  },
  "packetSalt": "<32-byte base64>",
  "iv": "<12-byte base64>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "fileId": "16 lowercase hex",
  "chunkSize": 1048576
}
record 0: meta  — 4-byte BE ciphertext length + AES-GCM-256 ciphertext+tag of metadata JSON
record 1..N: data — 4-byte BE ciphertext length + AES-GCM-256 ciphertext+tag of each data chunk
```

- `version` must be `tri-color-file/v8`; magic must match exactly; header JSON length must be 2..65536 bytes; the whole header must parse as a JSON object. The public header has **no** `filename`, `title`, `mimeType`, or `createdAt` — those live only in the encrypted metadata record.
- `humans` has 1–16 entries ordered by `index` 1..N. Each `kdf` is the v3 shape (`argon2id` with 32-byte salt, memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4; or `pbkdf2-sha256` with 32-byte salt, iterations 600,000–2,000,000); mixed KDFs are allowed; per-human bounds and aggregate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations, PBKDF2 `Σiterations ≤ 64,000,000`. `hasPassphrase` is boolean. `passkey` is `null` or `{credentialId, salt, rpId}` using the v5 descriptor bounds (credentialId unpadded base64url 8–1366 chars / 8–1024 decoded bytes; salt 32 bytes base64; rpId valid hostname 1–253 chars). PRF output is never stored.
- `policy` uses schema `prism-policy/v1` and the v7 rules: 1–8 clauses; unique `id` 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`; `label` defaults to `id`, ≤64 chars, no control chars; `members` are distinct human indices in 1..N in positional order; `threshold` 1..members.length; ≤64 clause-member slots; every human 1..N referenced at least once. Each member stores `{index, wrapIv (12-byte base64), wrappedShare (48-byte base64)}`. Every clause with `threshold > 1` passed the creator's duplicate-factor guard; malformed headers fail structural validation.
- `policyId` and `fileId` must each be 16 lowercase hex characters; `packetSalt` 32 bytes; `iv` 12 bytes; `mixedColor`/`lightTone`/`darkTone` are `#RRGGBB`; `chunkSize` is 65,536–4,194,304 bytes (default 1,048,576).
- `policyId` = first 16 hex of `SHA-256("PrismSeal:v8:policy-id|" + JSON.stringify(canonicalPolicyDefinition))`; `fileId` = first 16 hex of `SHA-256("PrismSeal:v8:file-id|" + base64(packetSalt) + "|" + base64(iv))`. Both are public identifiers bound in AAD; the parser checks their format and does not recompute them synchronously.
- `metadata` JSON has `{title (≤512 chars), filename (sanitized, ≤255, no path separators/control chars), mimeType (printable ASCII, ≤255), createdAt (ISO date)}`; its plaintext JSON is ≤16 KiB. Records are read from the header end to EOF; empty files have one empty final data chunk. Max data 16 GiB, max 16,384 data chunks, record ciphertext length 16 bytes–(chunkSize+16) for data and ≤(16 KiB+16) for metadata.

### v8 cryptography and AAD

- Key material (per human): `JSON.stringify(["PrismSeal:key-material","v8",...canonicalColors,triSkeleton,normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])`; Argon2id or PBKDF2-SHA256 with that human's salt/params gives a 32-byte KEK derived once per supplied human.
- AAD builder: `JSON.stringify(["PrismSealAAD","v8",context,...fields])`; surface domain `PrismSeal:v8:surface|`; these are distinct from v6/v7.
- Clause-member wrap AAD (`context "clause"`): `[fileId, policyId, policy.schema, clause.id, clause.label, clause.threshold, clause.members.map(m=>m.index), position (1..m), ...humanDescriptorFields, wrapIv]`, where `humanDescriptorFields = [index, label, ...kdfAadFields, hasPassphrase, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]`. Each member sub-share is a 32-byte Shamir share of the CEK over GF(2^8) (threshold `t`, members `m`, x=1..m in member order), wrapped with AES-GCM-256 under that human's KEK with a fresh 12-byte `wrapIv`; the wrapped share is 48 bytes (32-byte ciphertext + 16-byte tag).
- Chunk AAD (`context "chunk"`, `buildV8ChunkAad`): `["PrismSealAAD","v8","chunk","file",version,fileId,policyId,policy.schema, clauses.map(c=>[c.id,c.label,c.threshold,c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]), humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone, chunkSize, kind, index, isFinal]`.
- Record encryption: AES-GCM-256 under the CEK; nonce = 12-byte `iv` with its last 4 bytes XORed with the big-endian counter (`meta` 0, `data` `1+index`); record framing is 4-byte big-endian ciphertext length followed by ciphertext+tag. `kind` is `"meta"` or `"data"`; `isFinal` is `true` only for the last data chunk. Every meta/data record is authenticated against the complete public header and policy.
- Limited per-clause guarantees: each clause independently splits the same random CEK; cross-clause sub-shares are not combinable; any one satisfied clause reconstructs the CEK. Single-clause k-of-n is a one-clause special case. The payload is encrypted once (not per clause). There is no proof of distinct humans; the per-clause duplicate guard is a creation-time check only.

### v8 core APIs and CLI

- Core exports: `TRI_COLOR_FILE_VERSION_V8 = "tri-color-file/v8"`, `FILE_MAGIC_V8_TEXT = "PRISMSEALFILEv8\n"`, `MAX_V8_FILE_HEADER_BYTES = 65536`, `parseFileHeaderV8(containerBytes)` → `{header, headerLength}`, `createFileEncryptorV8(participants, policyDefinition, options)` → `{header, headerBytes, fileId, packetId, policyId, chunkSize, encryptRecord(kind,index,isFinal,bytes)}`, `createFileDecryptorV8(header, colors, options)` → `{header, chunkSize, fileId, packetId, policyId, decryptRecord(kind,index,isFinal,framedBytes)}`, `encryptPolicyFileBytes(fileBytes, filename, mimeType, participants, policyDefinition, options)` (participants must be an array), and `encryptFileBytes(..., colors, {version:"v8", participants?, policy?, ...})`. Without `participants`/`policy`, `encryptFileBytes(..., {version:"v8", cardCode|cardSecret, passphrase?, passkey?, label?})` builds a single-human file with the default policy `{schema:"prism-policy/v1", clauses:[{id:"single", label:"Single", threshold:1, members:[1]}]}`. `decryptFileBytes` auto-detects v2/v3/v5/v6/v8 magic; v8 returns `{header, metadata, data}`. `decryptPacket`/`validatePacket` are packet-only; there is no v8 packet or export page.
- Decryptor credentials: `options.credentials` array entries `{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}` or a single credential from `colors` + options. `shareIndex` is required for multi-human files (`Provide shareIndex for each credential of a multi-human v8 file.`) and defaults to 1 only for single-human files; out-of-range fails. Each supplied human's KEK is derived once and every clause-member wrap for that human is attempted; any one satisfied clause yields the CEK. Missing card/passkey/passphrase errors are explicit single/multi variants; insufficient/wrong factors throw `Not enough valid human shares to satisfy any policy clause for this v8 file.`; record failure throws `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.` No credentials throws `A v8 policy file requires human credentials.`
- **Encrypt CLI**: `node cli.js encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>`. Requires 1–16 participant JSON files (at least one) and exactly one `--policy-file`, and rejects `--threshold`. Participant JSON is the strict v6/v7 shape `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; unknown fields/non-string values/non-array colors fail, conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) fail with `<label> must use either <X> or <Y>, not both: <path>`, and non-string base64 fields fail with `<field> must be valid base64.` (all formats). Top-level `--color`/`--colors`, card flags, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` are rejected for v8; `--kdf`/`--iterations`/`--memory-kib`/`--parallelism`/`--chunk-size`/`--title`/`--mime`/`--force` work as defaults. `--policy-file` is v8-only for `encrypt-file`; v6 requires `--threshold` and rejects `--policy-file`. Output summary includes `version:"tri-color-file/v8"`, `filename`, `mimeType`, `bytes`, `encryptedBytes`, `chunks`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, and `out`.
- **Decrypt CLI**: `node cli.js decrypt-file --input-file <file.pseal> --out <file> --credential-file <json> ...`. Auto-detects v8; requires repeated `--credential-file` JSON; credential shape `{colors, passphrase?, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`. Top-level colors/card/passkey/global passphrase are rejected for v8. Output summary includes `version`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, `title`, `filename`, `mimeType`, `bytes`, `chunks`, and `out`. `--credential-file` applies to v6/v8 only on `decrypt-file` (rejected for v2/v3/v5).
- **Record-once rule for streaming encryptors**: `createFileEncryptor` (v3), `createFileEncryptorV5`, `createFileEncryptorV6`, and `createFileEncryptorV8` track issued records. Calling `encryptRecord(kind, index, ...)` a second time for the same `(kind, index)` on one encryptor instance (for example encrypting a data chunk with `isFinal=false` then re-encrypting it with `isFinal=true`) throws `File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.` This prevents AES-GCM nonce reuse; normal sequential calls that encrypt each record exactly once are unchanged. The decryptors already validate kind/index/isFinal and record AAD.
- **Scope/rejection matrix**: `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; `rotate-file` rejects v8 (and v5/v6) and accepts v2/v3 only; v8 has no batch, `migrate`/`rotate`, rotation/re-wrap, resumable/seekable, export-page, or v8 packet path. v6 quorum files and v8 policy files are supported in the UI via the k-of-n v6 file controls (`#quorumFileInput`, `#quorumFileRunBtn`, `#quorumFileStatus`) and the Prism Policy file controls (`#policyFileInput`, `#policyFileRunBtn`, `#policyFileStatus`), with both `.pseal` types decrypted through the generalized Human Wall `#quorumPolicyFileInput` import.

### v9 setup validator and invariant harness

- `validateQuorumFileSetup(participants, options)` (exported from `shared/tri-color-core.js` since 9.0.0): synchronous, returns `{threshold, total, chunkSize}`, and validates the exact v6 quorum-file setup **without deriving keys** — 1–16 participants, threshold default total / integer 1..total, participant colors/card/passphrase/KDF validation, aggregate KDF work budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1 (threshold-1 duplicates allowed; distinct cards may share colors/passphrase), and chunkSize 64 KiB–4 MiB default 1 MiB. `createFileEncryptorV6` shares the internal `prepareQuorumFileSetupV6` helper so its behavior/errors are unchanged; the CLI still validates inside `createFileEncryptorV6`. The workbench calls `validateQuorumFileSetup` before any WebAuthn.
- The v6 workbench UI (Human Wall k-of-n card `#quorumFileInput` / `#quorumFileRunBtn` “加密所选文件为 v6 阈值流” / `#quorumFileStatus`; Human Wall decrypt section's generalized `#quorumPolicyFileInput` “导入 v6 阈值流 / v8 策略流 .pseal 文件”) is a UI over the unchanged v6 format: ≥2 complete participants, threshold 1..count, fixed 1 MiB chunks via `File.slice`, metadata title = selected file name, `<original>.pseal` download, no active Prism Card, sequential passkeys only for checked rows, no v6 JSON/HTML export; import reads ≤65,556 bytes and routes v6/v8 by magic; v6 decrypt streams `createFileDecryptorV6` meta/data records with the documented framing/bounds checks, downloads the restored file, and leaves the plaintext textarea empty. Any k valid shares unlock; PRFs are requested only for filled passkey rows; k card-only rows decrypt with 0 PRFs; exact core errors surface.
- `scripts/verify-invariants.mjs` (`npm run verify:invariants`; run as a separate step in `ci.yml`, `pages.yml`, and `release.yml`; **not** part of the 91-test `npm test` count and **not** an independent audit or formal proof): uses only public core APIs and PBKDF2 600k to check the v7 policy packet + v8 policy file truth table for a 4-human 2-clause policy (`board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]) across all 16 subsets, the v6 2-of-3 threshold matrix across all 8 subsets, policy structure guards (unreferenced human, duplicate member, duplicate clause id), `validateQuorumFileSetup` valid setup / duplicate-card threshold>1 rejection / threshold=1 allowance / threshold out-of-range rejection / Argon2id aggregate budget rejection, cross-format header parser magic separation (v6 parser rejects v8 and vice versa), and tamper probes on v6/v8 multi-chunk (2 chunks, 70,000 B) containers: header JSON tamper, metadata record tamper, non-final data chunk tamper, final data chunk tamper, truncation, and trailing-byte append. All negative assertions check the specific error message and reject TypeError/RangeError. Output lines: “v7 policy packet + v8 policy file truth table: 16/16 subsets match OR-of-threshold semantics”, “v6 quorum file threshold matrix: 8/8 subsets match 2-of-3 semantics”, “policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK”, “v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK”, and “Note: this is a repeatable invariant harness, not an independent audit or formal proof.”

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
- Bare JSON arrays are accepted only for legacy v1 packets (1–200 items, ≤ 50,000,000 iterations) or for arrays of signed batch envelopes (`tri-color-cipher-batch/v1|v2|v3`, at most 200 total packets; each envelope is validated and its MAC verified independently). Bare v2, v3, v4, v5, and v7 packet arrays are rejected; v2/v3 packets must be supplied inside their signed batch envelopes so `batchMac` cannot be bypassed, and v4/v5/v7 packets are single/quorum/policy artifacts that cannot be batched. Multi-part outputs from `migrate`/`rotate` (a JSON array of v3 envelopes) can therefore be fed back into `decrypt`, `migrate`, and `rotate`.

**v1 is legacy decrypt-only.** Its `triFingerprint` and `mixedColor` collapse the public key-search space to thousands of candidates in reproduced samples (see [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md#legacy-v1-weakness)). Do not create new secrets with v1.

## Compatibility and Migration Rules

- Decryption supports v1/v2/v3 single packets, v4 and v5 single/quorum packets, **v7 Prism Policy packets**, v1/v2/v3 batch envelopes (including arrays of signed batch envelopes), exported pages containing any supported packet (including v4/v5/v7 pages), and `.pseal` v2/v3/v5/v6/v8 containers.
- Encryption defaults to v3 for packets, batches, and files. `--format v1`/`--format v2` (packets/batches) and `--format v2` (files) exist only for deliberate compatibility testing/output; v1 prints a warning. Legacy formats have no passphrase or Argon2id support, and creating v1/v2 packets or batches with passphrase or KDF options is rejected.
- v4/v5 are opt-in for single/quorum packets (`version:"v4"`/`"v5"` / CLI `encrypt --format v4|v5` or `quorum-encrypt`, where v5 is auto-selected for passkey participants). v5 also supports single-share `.pseal` files (`encrypt-file --format v5`), and v6 supports k-of-n quorum `.pseal` files (`encrypt-file --format v6 --threshold <k> --participant-file ...`, core APIs). **v7 is opt-in for Prism Policy packets** (`version:"v7"` with `participants` + `policy`, CLI `encrypt --format v7 --participant-file ... --policy-file ...`, core `encryptPolicyPacket`), with policy schema `prism-policy/v1` (1–8 OR threshold clauses over 1–16 humans, ≤64 member slots, every human referenced, per-clause duplicate guards). v4/v5/v7 packets are rejected by batch, migrate, and rotate paths; `rotate-file` rejects v5, v6, and v8. **v8 is opt-in for Prism Policy Stream files** (`tri-color-file/v8`, policy schema `prism-policy/v1`; CLI `encrypt-file --format v8 --participant-file ... --policy-file ...` and `decrypt-file --credential-file ...`, core `createFileEncryptorV8`/`createFileDecryptorV8`/`encryptPolicyFileBytes`, plus `encryptFileBytes(..., {version:"v8", participants?, policy?})`), and v8 is file-only. None of them replaces v3 as the default; v6 is a file format only and has full workbench UI support since 9.0.0 (k-of-n v6 file controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup`); v7 is packet-only; v8 is file-only and supported in the workbench UI (Prism Policy file controls + Human Wall policy-file decrypt).
- `migrateCollection` targets v3. It verifies source MACs and decrypts every source packet (including already-v3 batches) before reusing anything. v1/v2 content is re-encrypted as v3 with fresh randomness. Already-v3 singles are verified and reused unless `force` or a title override applies; already-v3 batches (including arrays of v3 envelopes) are verified packet-by-packet and reused unless `force` or a prefix override applies (a prefix override rebuilds/splits envelopes, reusing packets unless forced). Legacy batches or envelope arrays larger than a v3 envelope allows (20 items or the KDF budget) are split into multiple v3 envelopes with `Part N` titles (sanitized directory names unique within 64 characters; CLI file outputs get `.part-N` suffixes).
- `rotateCollection` always verifies and decrypts with the old colors (and old passphrase for v3), and re-encrypts as v3 with new colors and/or a new passphrase using fresh randomness and the same splitting rules. It works on v1/v2/v3 inputs and always outputs v3; the new color set may equal the old set for passphrase-only rotation. v4/v5/v7 inputs are rejected by both `migrateCollection` and `rotateCollection`; create a new packet after decrypting with the required human shares/clause. `rotate-file` supports v2/v3 only and rejects v5, v6, and v8.
- Migration and rotation preserve titles and batch prefixes unless overridden (`--title`, `--prefix`).
- Re-encryption generates fresh salts, IVs, IDs, and timestamps. Old artifacts are not deleted or invalidated by rotation; they remain decryptable under the old credentials.
- Readers should reject unknown versions instead of guessing field layouts. Bare v2/v3/v4/v5/v7 packet arrays are never accepted; only arrays of properly signed batch envelopes (or legacy v1 packets) are accepted. v4/v5/v7 packets are single artifacts and may not be placed in batch envelopes. v5 containers are single-share only; v6 containers are k-of-n quorum files (1–16 shares, threshold 1..total, header JSON ≤64 KiB, encrypted metadata); v8 containers are Prism Policy Stream files (1–8 OR threshold clauses over 1–16 humans, ≤64 clause-member slots, every human referenced, policy structure and wrapped shares in the public header JSON ≤64 KiB, encrypted metadata). v5 files have no quorum, rotation, migration, or resumable variants; v6 files have no rotation, migration, re-wrap, batch, resumable, or export-page variants (the workbench UI exists since 9.0.0; v6 chunks are buffered for Blob download); `validateQuorumFileSetup` validates the setup without key derivation; v8 files have no packet, export-page, batch, migrate, rotate, re-wrap, or resumable/seekable variants. There is no v6 packet version, no v6/v8 export page, no v8 packet version, and no v7 packet batch schema, file container, or migration/rotation path. v7 export pages are supported and self-contained.
