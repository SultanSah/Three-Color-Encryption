# Human Wall (人类气闸) — PrismSeal v4.0.0

## Status

The Human Wall is an **opt-in** PrismSeal format (`tri-color-cipher/v4`) for single packets and k-of-n quorum packets. It is not the default: ordinary packets, batches, `.pseal` files, and their export pages still use v3 (`tri-color-cipher/v3` family), and v3 remains the format for those artifacts. v4 is a "human gate": a possession-and-knowledge ceremony around a random content key. It is **not** a mathematical proof of humanity and not an AI detector.

**No independent third-party cryptographic or security audit has been performed for v1, v2, v3, or v4.** The repository's release signing and SHA-256 manifest tooling authenticate artifact integrity/provenance; they do not prove that this design or implementation is secure or that its claims hold. See [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md), [SCHEMA.md](./SCHEMA.md), and [THREAT_MODEL.md](./THREAT_MODEL.md) for exact details.

## 1. Vision: a human gate in an AI-agent era

Software agents can now read, search, summarize, call APIs, operate browsers, and act on a human's behalf at machine speed. That is useful, but it creates a practical question for people and institutions: **which secrets and releases should require a person to be present with something that was never uploaded anywhere?**

The Human Wall is PrismSeal's answer. A v4 packet encrypts its payload with a fresh random 256-bit content encryption key (CEK). That CEK is split into shares; each human share is wrapped under that human's own three colors, optional passphrase, and an **offline Prism Card** containing a random 160-bit secret. A single-card packet is simply 1-of-1. A k-of-n quorum packet needs any k valid human shares to reconstruct the CEK. Nothing about the card, colors, or passphrases is stored in the packet.

The intended effect is narrower than "AI can never decrypt". Under the assumptions below, a purely remote autonomous agent or scraper that does not possess the offline card, the human's colors/passphrases, and cannot coerce the human has no practical way to recover the CEK from the packet alone. That is a human-ceremony speed bump and a possession boundary, not a proof of personhood.

### What v4.0.0 is

| Property | v4.0.0 |
| --- | --- |
| Packet version | `tri-color-cipher/v4` (single or quorum) |
| Gate schema | `prism-seal-human-gate/v1` |
| Human factors | Three colors + optional per-share passphrase + offline Prism Card (160-bit secret) |
| Quorum | Shamir secret sharing over GF(2^8); 1–16 shares; threshold 1..total |
| Default format | v3 remains default for ordinary packets, batches, `.pseal` files |
| v4 scope | Single packets, quorum packets, standalone export pages, CLI, and the web workbench's Human Wall panel |
| Not in v4.0.0 | WebAuthn/passkeys, hardware-bound keys, liveness/biometrics, v4 batch/file gates, v4 rotation/migration |
| Audit | None independent; internal tests and review only |

## 2. Why now? (design motivation, not a threat guarantee)

- **Delegated agents and automation**: Increasingly, credentials and workflows are handed to agents. A human gate makes at least one release or approval step depend on factors that are deliberately kept off the network.
- **Scrapers and bulk ingestion**: Public or leaked artifacts can be fed to fast offline guessers. v4 adds a 160-bit random possession secret on top of the color/passphrase KDF; it does not make weak colors strong.
- **Multimodal and local models**: Models can read screenshots and text. A card code that is photographed, uploaded, or pasted into an untrusted agent is just another bearer credential. The design assumes the card stays offline and the device is trusted.
- **Human-in-the-loop policy**: Some releases, approvals, or vault openings benefit from an explicit ceremony: "a person with this physical card, these colors, and this passphrase must participate". The ceremony is the point.

The Human Wall does not stop a determined human adversary, a compromised laptop, a malicious browser extension, a coerced cardholder, or an agent that has been handed the credentials. Those are outside its guarantee.

## 3. Layers L0–L4

| Layer | Mechanism | Status in v4.0.0 |
| --- | --- | --- |
| **L0 — Base cryptography** | AES-GCM-256 payload; Argon2id default or explicit PBKDF2-HMAC-SHA256 fallback; structured AAD; strict schema and KDF budgets | **Implemented** (v3 primitives reused) |
| **L1 — Per-human knowledge** | Three canonical colors (~2^69.42 set entropy) plus an optional NFC-normalized passphrase per human share | **Implemented** (v3-style inputs; v4 binds them per share) |
| **L2 — Offline possession** | Prism Card: random 20-byte (160-bit) secret encoded as a `PSPC1-…` card code; printable QR card and 12 verification swatches; manual entry/scan in the workbench | **Implemented** (v4.0.0) |
| **L3 — Human quorum** | Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) splits a random CEK into up to 16 shares; each share has its own wrapped share, KDF, label, and optional passphrase; any k valid shares reconstruct the CEK | **Implemented** (v4.0.0) |
| **L4 — Presence / hardware attestation** | WebAuthn PRF/passkeys, hardware wallets/secure elements, platform biometrics, camera liveness, remote attestation | **Not implemented — future roadmap only** |

**Important:** v4.0.0 implements L0–L3 and stops there. The web camera QR scan (where available) is a convenience for reading the printed card code, not a liveness or biometric check. JavaScript gates, user-agent checks, and UI-only ceremony are not security boundaries. There is no hardware binding or WebAuthn integration yet.

## 4. How v4 works

### 4.1 Key hierarchy

1. Generate a random 32-byte **content encryption key (CEK)** for the packet.
2. Split the CEK with Shamir secret sharing into `gate.total` shares, threshold `gate.threshold`.
3. For each human share `i`:
   - Generate a per-share random 32-byte KDF salt and 12-byte `wrapIv`.
   - Resolve that human's KDF (Argon2id default, or explicit PBKDF2-SHA256; mixed KDFs across shares are allowed). Bounds match v3: Argon2id `memoryKiB` 19,456–262,144, `iterations` 2–10, `parallelism` 1–4, `memoryKiB ≥ 8 × parallelism`; PBKDF2 `iterations` 600,000–2,000,000.
   - Derive a 32-byte key-encryption key (KEK) from:

     ```text
     JSON.stringify(["PrismSeal:key-material","v4",C1,C2,C3,triSkeleton,
                     normalizePassphrase(passphrase),base64(cardSecret)])
     ```

     where `C1<C2<C3` are the sorted canonical uppercase colors and `triSkeleton` is their 48-trit skeleton. `normalizePassphrase` is Unicode NFC, maximum 1024 characters; an empty/omitted passphrase becomes `""`.
   - Wrap the 32-byte share with AES-GCM-256 under that KEK, using `wrapIv` and the share wrap AAD. The stored `wrappedShare` is 48 bytes: 32-byte encrypted share plus the 16-byte GCM tag.
4. Generate a random 32-byte `packetSalt` and 12-byte payload `iv`.
5. Derive the public surface (`mixedColor`, `lightTone`, `darkTone`) from the CEK, `packetSalt`, and `iv` (see 4.4).
6. Compute `packetId` from the base64 `packetSalt` and `iv` (see 4.4).
7. Encrypt the UTF-8 plaintext with AES-GCM-256 under the CEK, using the payload `iv` and the payload AAD. `cipherText` is base64 ciphertext || 16-byte tag.

**There is no top-level `kdf` or `hasPassphrase` in a v4 packet.** KDF and passphrase mode live per share under `gate.shares[i]`.

### 4.2 Packet schema (summary)

```json
{
  "version": "tri-color-cipher/v4",
  "title": "Example title",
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
        "wrappedShare": "<base64 of 48 bytes: wrapped 32-byte share || 16-byte tag>"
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

Exact field rules and validation live in [SCHEMA.md](./SCHEMA.md). In brief:

- `total` is an integer 1–16; `threshold` is 1..total; `shares` has exactly `total` entries with indexes ordered 1..total.
- Share labels are non-empty, at most 64 characters, with no C0 control characters or DEL. Labels are public and authenticated — do not put secrets in them.
- `kdf` uses the v3 KDF object shapes: Argon2id `{name, salt, memoryKiB, iterations, parallelism}` or PBKDF2 `{name:"pbkdf2-sha256", salt, iterations}`.
- `wrapIv` is 12 bytes; `wrappedShare` is 48 bytes; `packetSalt` is 32 bytes; payload `iv` is 12 bytes; `cipherText` is 16 bytes–64 MiB (base64); plaintext must be non-empty and at most `64 MiB − 16 bytes` in UTF-8.
- Aggregate gate budgets: Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`. Both are checked when the gate is validated.

### 4.3 Authenticated data (AAD)

v4 uses structured JSON AAD so field boundaries are unambiguous. The stored base64 strings are used as-is. KDF AAD fields reuse the v3 layout:

```text
Argon2id KDF fields: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2   KDF fields: [name, salt, null, iterations, null, null]
```

Share wrap AAD (`context = "share"`):

```json
["PrismSealAAD","v4","share",
 packetId,"prism-seal-human-gate/v1",threshold,total,
 share.index,share.label,
 ...kdfAadFields,share.hasPassphrase,share.wrapIv]
```

Payload AAD (`context = "packet"`):

```json
["PrismSealAAD","v4","packet",
 "tri-color-cipher/v4",title,createdAt,packetId,packetSalt,iv,
 mixedColor,lightTone,darkTone,
 "prism-seal-human-gate/v1",threshold,total,
 [[share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,share.wrappedShare], ...]]
```

The payload AAD therefore commits to **every share descriptor**, including all wrapped shares, not only to the required k. The share wrap AAD does not include `wrappedShare` itself (the wrapped share is the GCM ciphertext), but `wrappedShare` is committed by the payload AAD. Changing `gate.threshold`, `gate.total`, the gate schema, share order, labels, KDF parameters, passphrase mode, `wrapIv`, `wrappedShare`, `packetSalt`, `iv`, `title`, `createdAt`, `packetId`, the public surface, or the ciphertext breaks share unwrapping and/or payload authentication (some malformed changes are rejected structurally first).

### 4.4 Public surface and packet ID

- `packetId = first 16 lowercase hex characters of SHA-256("PrismSeal:v4:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. It depends only on public random material and is an identifier, not a key verifier.
- `mixedColor` uses `SHA-256("PrismSeal:v4:surface|" + CEK + "|" + packetSalt + "|" + iv)` (raw CEK/salt/IV bytes with ASCII `|` separators). The first three digest bytes map to `48 + (byte % 112)` per RGB channel and are formatted as uppercase `#RRGGBB`. `lightTone` and `darkTone` are presentation-only tints (`mixWithWhite(mixedColor, 0.28)` and `mixWithBlack(mixedColor, 0.5)`).
- Computing the v4 surface requires the CEK, so it requires the required human factors (all k shares for a quorum, or the single human's factors for 1-of-1). It is not a cheap verifier for a single share. Decryption does not recompute it; it is bound through the payload AAD.

### 4.5 Decryption and failure behavior

Decryption first validates the packet structurally, then processes the supplied credentials:

- For a 1-of-1 packet, callers can supply `{colors, passphrase, cardCode|cardSecret}` (share index defaults to 1). For a multi-share packet, each credential needs a `shareIndex` (or the core API's `credentials` array entries need it); an out-of-range or missing index is a structural error.
- Each credential is tried only against its targeted share: derive that share's KEK, check that the share requires a passphrase and that one was supplied, then unwrap that share with the share AAD. Duplicate indexes are skipped. The work is bounded by the supplied credentials (at most one KDF per distinct target index), **not** by an all-shares KDF loop.
- If fewer than `threshold` shares unwrap:
  - For a 1-of-1 packet: a missing card gives `A Prism Card is required to decrypt this v4 packet.`; a missing required passphrase gives `A passphrase is required for this v4 packet.`; wrong card/passphrase/colors or a tampered share gives the generic single-packet decryption failure.
  - For a multi-share packet: if any supplied credential lacked a card, the error is `A Prism Card is required for each human share of this v4 packet.`; otherwise it is `Not enough valid human shares to decrypt this v4 packet (k of n required).` That message reveals only that fewer than k valid shares were supplied (the threshold and total are already public).
- When at least `threshold` shares unwrap, the first `threshold` valid shares by index are combined (Lagrange interpolation at 0) to recover the CEK. The payload is then decrypted with the payload AAD; wrong keys or tampering that survives structural validation produce a generic payload failure.

`decrypt`/`decryptCollection`, the CLI, the web workbench, and standalone export pages all support v4 single and quorum inputs. Structural validation errors can be more specific than AEAD failures; cryptographic failures do not reveal which factor was wrong.

### 4.6 Shamir secret sharing

The CEK is 32 bytes. Sharing treats each byte position independently as a polynomial over GF(2^8) with the AES irreducible polynomial (`0x11b`): the constant term is the CEK byte, and degrees 1..k−1 get random coefficients from the platform CSPRNG. Share `i` (for `i = 1..n`) is the polynomial evaluated at `x = i`. Any k distinct shares interpolate the polynomial at `x = 0` to recover the CEK; with k−1 or fewer shares, the missing coefficients remain uniformly random in the standard secret-sharing model. For `k = 1`, every share equals the CEK (there are no random coefficients), so any one share suffices by design.

The implementation is a compact, directly written GF(2^8) routine in `shared/tri-color-core.js`; it has **not** been formally verified or independently audited. The security relies on the CSPRNG for coefficients and on the AES-GCM wrapping to authenticate each share and its context.

### 4.7 v4 scope and rejection paths

v4 is intentionally narrow. It is a **single-packet / quorum-packet** format:

- **Supported**: `encryptPacket(..., {version:"v4", ...})` (1-of-1), `encryptQuorumPacket(...)` (k-of-n), `decryptPacket`/`decryptCollection` for v4 singles and quorums, standalone v4 export pages (`buildExportPage`), CLI single/quorum encrypt/decrypt/card generation, and the web workbench Human Wall panel.
- **Rejected**: v4 is rejected by `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText`, bare packet arrays (`resolvePacketCollection`), `migrateCollection`, and `rotateCollection`, each with a clear error. CLI `batch` rejects `--format v4`; CLI `encrypt-file` accepts only v2/v3; CLI `migrate`/`rotate` reject v4 through the core. There are no v4 `.pseal` files, no v4 batches, and no v4 rotation/migration path.
- There is no automatic downgrade/upgrade path: to change v4 factors, decrypt with the required human shares and create a new v4 packet. Old v4 ciphertext copies remain decryptable under the old factors until destroyed.
- Unknown versions and malformed gates are rejected rather than guessed at.

## 5. Prism Card (`prism-card/v1`)

`shared/prism-card.js` implements the offline card:

- **Secret**: 20 random bytes (160 bits) from `crypto.getRandomValues`.
- **Card code**: Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`) of the 20-byte secret (32 characters), followed by a 4-character checksum, formatted as `PSPC1-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`: prefix plus 9 groups of 4, 50 characters including hyphens (36 data characters after the prefix: 32 payload + 4 checksum).
- **Checksum**: 20 bits of CRC32 over the 32 payload characters, encoded as 4 Base32 characters. It detects typos; it is **not** a security check.
- **Parsing**: manual entry is case-insensitive and ignores spaces and hyphens. The Base32 decoder treats `I`/`L` as `1` and `O` as `0`. However, the checksum is computed over the entered payload characters before that alias mapping, so replacing a printed `1`/`0` with `I`/`L`/`O` in the payload normally fails the checksum. Enter the printed code; case and spacing are flexible.
- **Card ID**: `PC-` + first 4 bytes of `SHA-256("PrismSeal:prism-card:id|" + base64(secret))` as uppercase hex. This is a public label (32 bits), not a key verifier and not guaranteed unique.
- **Swatches**: 12 display swatches derived from `SHA-256("PrismSeal:prism-card:visual|" + base64(secret))`: `r = 32 + (digest[(i*3)%32] % 192)`, `g = 32 + (digest[(i*3+1)%32] % 192)`, `b = 32 + (digest[(i*3+2)%32] % 192)`, and glyph `PRISM_CARD_GLYPHS[digest[(i*5+7)%32] % 12]`. They aid human visual verification and accessibility; they are not an additional secret beyond the card code.
- **Printable card**: `buildPrismCardPage(card)` produces a self-contained HTML page with the printed code, a QR SVG of the code (generated with vendored `qrcode-generator` 2.0.4, error correction level M), the 12 swatches, the card ID, and a warning to keep the card offline. The card page contains no scripts. The card JSON (`generatePrismCard`/CLI `--json-out`) contains `{schema, id, label, code, swatches, createdAt}`.
- **Secret handling**: the card HTML, card JSON, and QR all contain the full secret card code. Keep them offline; never upload, email, or store them in a synced folder. The CLI stdout summary prints only schema, ID, label, output paths, and a warning — never the code.
- **Scanning**: in the web workbench, camera QR scanning uses vendored `jsQR` 1.4.0 as a classic script; frames are processed locally in the browser and are never uploaded. Manual code entry is always available and does not require a camera. Camera scanning is a convenience, not a liveness or biometric check; a virtual camera, malicious extension, or compromised device is outside the guarantee.

## 6. Threat matrix

| Threat | v4.0.0 status | Notes |
| --- | --- | --- |
| Remote autonomous agent / scraper / multimodal model without the offline card | **Addressed only under stated assumptions** | It still needs the human's colors/passphrases and card. If it possesses them, or controls the human's device, the gate does not hold. This is not proof of humanity. |
| Card photographed, copied, or exfiltrated | **Not protected** | The card code is a bearer credential. Treat a copied card as compromised; replace it and re-encrypt. |
| Guessing the card code | **Strongly infeasible** | 20 random bytes (160-bit secret) from the platform CSPRNG. The checksum is for typos only. |
| Guessing colors / passphrase | **Partially mitigated** | Colors remain ~2^69.42 combinations; the optional passphrase adds user-chosen entropy. The card adds a 160-bit unknown for card-equipped packets, but weak colors/passphrases remain weak. |
| Tampering gate schema/threshold/total/shares/KDF parameters/labels/passphrase mode/wrapIv/wrappedShare | **Mitigated** | Structural validation plus share wrap AAD and payload AAD; some malformed changes fail validation first. |
| Tampering packetSalt/IV/surface/packetId/title/timestamp/payload | **Mitigated** | Bound by payload AAD and AES-GCM; share wrap AAD binds packetId/gate metadata. |
| Fewer than k shares | **Mitigated** | CEK cannot be reconstructed from valid shares under Shamir; responses reveal only that fewer than k valid shares were supplied. |
| One human holding k cards | **Not protected** | k-of-n is a threshold of valid shares, not of distinct people. Distribute one card/passphrase per human and keep them separate. |
| Collusion by k or more cardholders | **Not protected** | Threshold schemes by design allow any k valid shares to combine. |
| Card lost / passphrase forgotten | **Not recoverable** | No escrow or recovery. A quorum packet may still decrypt if k other valid shares exist; a 1-of-1 packet is unrecoverable. |
| Coerced human / shoulder surfing / physical theft | **Out of scope** | No duress mode, liveness, or biometric protection. |
| Compromised OS/browser/extension/keylogger/virtual camera | **Out of scope** | Can capture colors, passphrases, card codes, and plaintext as they are entered or shown. |
| Malicious v4 export/card page / metadata injection | **Mitigated in builders, limited by the host** | Titles, labels, and text are validated/escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, U+2029. A compromised host page can still capture inputs. |
| KDF/DoS abuse via many shares or high costs | **Limited** | 1–16 shares, v3-style KDF bounds, aggregate gate budgets; decryption does one KDF per supplied distinct credential, not all shares. Pure-JS Argon2id can still be slow/memory-heavy. |
| Public metadata leakage | **Partially mitigated** | Title, createdAt, packetId, mixedColor/tones, threshold/total, share labels, KDF parameters, per-share passphrase mode, wrapIv, wrappedShare, and ciphertext length are public. Put no secrets in labels. |
| Downgrade or format confusion | **Limited** | Version and gate metadata are authenticated; v4 is rejected by batch/migrate/rotate/bare-array paths. Legacy artifacts still decrypt under old credentials; recipient policy matters. |
| Lost/compromised local secrets in memory | **Not addressed** | No secure memory wiping; pure-JS Argon2id and WebCrypto are not claimed constant-time or side-channel hardened. |
| Audit / formal proof | **None** | No independent audit; no formal verification of GF(2^8) sharing, AAD coverage, or UI flows. Release signing is self-attestation of integrity/provenance. |

## 7. Use cases (with honest boundaries)

These are patterns where a human gate can make sense. None is a substitute for a complete security, legal, or operational plan.

- **Private/family vaults**: A single-card v4 packet can require a family member's offline card plus colors/passphrase to open an archive. Caveat: losing the card or passphrase loses the secret; compromised devices and coercion remain out of scope.
- **Creator AI-exclusion releases**: A creator can release work encrypted under a small human quorum so that a person must participate to open it. Caveat: once any cardholder decrypts, the plaintext can be copied; this does not enforce downstream licensing or prevent a cardholder from sharing.
- **Whistleblower/journalist handshake**: An offline card handoff can add a possession step to a human-held secret. Caveat: this tool is not a secure messaging system, does not anonymize metadata, and cannot protect a compromised endpoint, coercion, or legal compulsion. Use a threat-modeled secure channel and operational security for high-risk reporting.
- **Human last-mile approval for agentic workflows**: An agent can prepare a v4 packet or request; a human with the offline card must clear the gate before a secret is released. Caveat: the approval is only as strong as the human's device and the surrounding workflow; an agent with the card code or access to the human's session can bypass the intended ceremony.
- **Board/HR/legal vaults**: A 2-of-3 or 3-of-5 quorum can require multiple people to open sensitive records. Caveat: distribute cards one per person, protect against collusion, and remember that labels and gate metadata are public. No identity proof, revocation, or escrow exists.
- **Exams/competitions**: A sealed task or answer key can be released through a human quorum. Caveat: printed cards must not be photographed or leaked; one person holding k cards defeats the intent.
- **Offline ARG / physical cards**: The Prism Card and printable HTML fit tabletop or event puzzles where a physical token is part of the experience. Caveat: cards are bearer tokens; anyone reading the code can redeem it.

## 8. Accessibility

- **Manual code entry** is the primary path: it works for people who cannot use a camera or prefer not to grant camera access, and the card code is printed in a readable monospace block (user-selectable). It is usable with screen readers and does not depend on color perception.
- **Swatches** pair each color with a glyph, its hex value, and a two-digit index (12 total), so verification does not rely on hue alone. Card labels and the card code are plain text with HTML escaping.
- **Camera QR scanning is optional** and local-only; it is never required to use the Human Wall. It is not a liveness check.
- **Colors remain part of the secret**: people who have difficulty distinguishing colors can enter the printed hex values (or use a color picker); the three colors still must match exactly. The passphrase input can be left empty when the share has no passphrase.
- **No biometric or WebAuthn requirement**: v4.0.0 has no face/liveness check, so it avoids biometric failure modes and enrollment barriers; the tradeoff is that it proves possession of a card/code, not presence of a living person.

## 9. CLI and web usage pointers

Full command references are in [USAGE.md](./USAGE.md) and `node cli.js help`. The v4-specific commands are:

```bash
# Generate a printable card and optional card JSON (both contain the secret code)
node cli.js card generate --out card.html --json-out card.json --label "Alice"

# 1-of-1 (single-card) packet
node cli.js encrypt --format v4 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --text "secret" --title "Human-gated note" --card-file card.json \
  --passphrase "optional fourth secret" --out v4.json --html-out v4.html

# Decrypt the single-card packet
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file v4.json --card-file card.json --passphrase "optional fourth secret"

# k-of-n quorum packet (participant files; --threshold is required by the CLI)
node cli.js quorum-encrypt --threshold 2 \
  --participant-file alice.json --participant-file bob.json --participant-file carol.json \
  --text "quorum secret" --title "2-of-3" --out quorum.json --html-out quorum.html

# Decrypt a quorum packet with any k credential files
node cli.js decrypt --input-file quorum.json \
  --credential-file alice.cred.json --credential-file carol.cred.json
```

Participant JSON (`--participant-file`):

```json
{
  "label": "Alice",
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "cardCode": "PSPC1-...",
  "kdf": "argon2id",
  "memoryKiB": 19456,
  "iterations": 2,
  "parallelism": 1
}
```

`cardFile` may be used instead of `cardCode`; card/credential file paths resolve from the current working directory. `kdf`/`iterations`/`memoryKiB`/`parallelism` are optional per participant (mixed Argon2id/PBKDF2 shares are allowed within the aggregate budget); top-level CLI KDF options apply unless a participant overrides them. The CLI requires at least two participant files and an explicit `--threshold`; the core `encryptQuorumPacket` accepts one or more participants and defaults the threshold to all participants when omitted (an explicit threshold is still recommended).

Credential JSON (`--credential-file`):

```json
{
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "shareIndex": 1,
  "cardCode": "PSPC1-..."
}
```

`cardFile` may be used instead of `cardCode`. Top-level colors are optional when credential files are supplied; each credential file must carry its own colors, share index (for multi-share packets), and card code/file. A top-level `--passphrase` or `--card-code` is not merged into credential files. For a 1-of-1 packet, use `--color` ×3 plus `--card-code` or `--card-file` (and optional `--passphrase`).

**Web workbench**: open the "人类气闸 / Human Wall" mode panel (`data-panel="human"`). The panel currently provides:

- **Prism Card management**: generate a card in memory, download printable HTML/JSON, paste/import a card code, or import a `.json/.html/.htm/.txt` card file (2 MiB limit). Optional camera QR scanning uses `vendor/jsqr/jsQR.js` via `getUserMedia` (`facingMode: "environment"`; requires a supported/secure browser context and camera permission), polls frames locally on a canvas, stops after a successful decode, and falls back to manual entry/card-file import if the camera or `jsQR` is unavailable. Manual code entry always works. The active card exists **only in page memory** (not `localStorage`); refreshing/closing the page or clearing the card requires re-generating or re-importing. The preview shows the card ID, label, code, and 12 swatches so you can verify them against the physical card before use. Imported JSON/card files and downloaded HTML/JSON contain the secret code; store them offline.
- **Single-card v4**: tick the v4 Human Wall checkbox in the single-encryption panel to encrypt with the active Prism Card plus the current three colors, optional passphrase, and KDF. Decrypt a v4 single packet in the Decrypt panel with the matching active card loaded (enter the colors and passphrase there); if a multi-human v4 packet is pasted there, the UI routes you to the quorum decrypt section instead. The single panel can also download the standalone v4 HTML export.
- **Quorum encrypt**: the Human Wall panel's quorum section starts with 2 participant rows and supports 2–16 complete participants. Each participant needs their own three colors and Prism Card code; label and passphrase are optional; completely empty rows are skipped, partially filled rows are rejected. It uses the sidebar KDF selection for all shares (per-participant KDF overrides exist in the CLI/core API but are not exposed in this UI) and requires threshold k between 1 and the number of complete participants. It outputs/downloads the quorum JSON and standalone HTML page.
- **Quorum decrypt**: paste or import a v4 multi-human packet JSON or exported HTML. The UI renders one row per share with the share label, share index/total, passphrase-mode hint, three colors, passphrase, and Prism Card code; a "fill with active card" button is available per row. Fill at least k complete share rows (a row with all three colors is submitted; missing card/passphrase/invalid credentials are handled by the core) and decrypt. Single-card v4 packets are handled in the Decrypt panel, not here.

All card and plaintext processing is local; QR camera frames stay in the browser; manual card-code entry is always available. See [USAGE.md](./USAGE.md) for workbench/CLI walkthroughs, including the v4 Human Wall commands. The standalone v4 export page is self-contained: it inlines the vendored Argon2id runtime and a v4 decrypt runtime, renders one section per share (`data-share-index`) with colors, optional passphrase, and Prism Card code fields, and lets the user fill any k shares. It loads no external assets and is about 174–175 KB.

## 10. Honest limitations and non-goals

- **Not proof of humanity.** v4 is a possession-and-knowledge gate; it does not prove a person is biologically human, present, unique, or sober.
- **Not an AI detector.** An AI or bot that has the card code, colors, and passphrase can decrypt. An AI operating the human's browser can capture what the human types. JavaScript gates and UA checks are not security boundaries.
- **Bearer card.** The card code is a 160-bit secret, but it is equivalent to a bearer token if photographed, copied, or exfiltrated. Keep cards offline and never send a card with its decryption factors.
- **No liveness, WebAuthn, or hardware binding yet.** L4 is roadmap only. Camera QR scanning is not liveness.
- **Quorum is threshold-of-shares, not threshold-of-people.** One human can hold k cards; k cardholders can collude. Distribution and custody are policy, not cryptography.
- **No recovery/escrow.** Lost cards, colors, or passphrases cannot be recovered. Quorum may tolerate up to `total − threshold` lost shares if enough others remain, but the packet format does not track lost/revoked cards.
- **Weak inputs stay weak.** Three colors are ~2^69.42; passphrases can be weak; Argon2id is pure JavaScript and not constant-time/native-hardened. There is no secure memory wiping.
- **Scope.** v4 does not support batches, `.pseal` files, rotation, or migration; v3 remains the default for ordinary artifacts. Legacy v1/v2 artifacts still decrypt under their old credentials.
- **Public metadata.** Labels, threshold/total, KDF parameters, passphrase modes, wrap metadata, and packet ID are public/authenticated. Do not put secrets in labels.
- **No independent audit or formal proof.** Internal tests, review, and release signing are not substitutes.

## 11. Roadmap (not implemented)

These are future directions, not current features or commitments:

1. **L4 presence and hardware binding**: WebAuthn PRF/passkey-derived secrets, hardware wallet/secure-element support, platform-bound keys, and optional remote attestation. Any liveness/biometric feature would need separate privacy, accessibility, and false-accept/false-reject analysis; it is **not** in v4.0.0.
2. **v4 streaming files and batch gates**: extending the human gate to `.pseal` streaming or batch/collection formats, with their own budgets, scope rules, and threat analysis.
3. **Rotation/replacement workflow**: a deliberate re-wrap or share-replacement ceremony for v4 without exposing the CEK; today the only path is decrypt-and-recreate.
4. **Independent audit and formal verification**: third-party cryptographic/security review, formal verification or external analysis of the GF(2^8) sharing and AAD coverage, and constant-time/side-channel review of the JavaScript implementation.
5. **UX and accessibility hardening**: more screen-reader workflows, printable card verification guidance, camera fallbacks, and clearer ceremony explanations.

## 12. Verification status

- `node --test tests/v4.test.mjs` covers Prism Card generation/round-trip/typo detection/QR round-trip (qrcode-generator → jsQR in Node), single-card v4 encrypt/decrypt, missing/incorrect card/passphrase/colors, tamper rejection, quorum decrypt with different share subsets, 1-of-n, scope rejections in batch/migrate/rotate/bare arrays, and simulated-browser v4 single/quorum export-page decryption. `npm run smoke:browser` exercises the Human Wall UI path (Prism Card generation/download/import and typo rejection; v4 single encrypt/decrypt/export; 2-of-3 quorum encrypt/decrypt/exports; missing/wrong card and insufficient-share rejections; v4 routing/scope limits), and the full `npm test` suite includes v4, CLI, export-page, and release tests. See CI for the latest full test count.
- v4 export pages were measured at roughly 174–175 KB with the inline Argon2id runtime and v4 decrypt runtime.
- There is **no independent third-party audit** of v4, the Prism Card, Shamir/GF(2^8) code, jsQR/qrcode-generator integration, or the UI camera path.
- Release artifacts can be checked with the repository's SHA-256 manifest and Ed25519 tooling (`npm run release:verify`); that verifies artifact integrity/provenance against a trusted public key, not the security of the Human Wall.

## References

- [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) — v4 key hierarchy, AAD, Shamir, KDF/limits, side channels
- [SCHEMA.md](./SCHEMA.md) — v4 packet and Prism Card field layouts, validation, compatibility
- [THREAT_MODEL.md](./THREAT_MODEL.md) — assumptions, threats, limits, non-goals
- [ARCHITECTURE.md](./ARCHITECTURE.md) — modules, vendor code, CLI/UI/export flows
- [FAQ.md](./FAQ.md) — short answers, especially the card/quorum/AI caveats
- [SECURITY.md](../SECURITY.md) — supported versions, audit status, dependency disclosure
- [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) — noble-hashes, qrcode-generator, jsQR
