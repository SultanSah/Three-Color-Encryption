# Human Wall (人类气闸) — PrismSeal v5.0.0 "Human Wall 2.0"

## Status

The Human Wall is an **opt-in** PrismSeal human-gate design. **v5.0.0 "Human Wall 2.0"** adds an optional per-share **WebAuthn Passkey PRF** factor on top of v4's factors (three colors + optional passphrase + offline Prism Card secret). It is the current Human Wall line:

- **v5 packet** (`tri-color-cipher/v5`, gate schema `prism-seal-human-gate/v2`): single packets and k-of-n quorum packets.
- **v5 streaming file** (`tri-color-file/v5`, magic `PRISMSEALFILEv5\n`): a single human share only (threshold 1 of 1), with three colors + Prism Card + optional passphrase + optional passkey.
- **v4 packets** (`tri-color-cipher/v4`, gate schema `prism-seal-human-gate/v1`) remain fully decryptable; their Prism Card semantics are unchanged.
- **v3 remains the default** for ordinary packets, batches, `.pseal` files, `migrate`, `rotate`, and `rotate-file`. v4/v5 packets are not the default and are not accepted by batch, `migrate`, or `rotate`; `rotate-file` still accepts only v2/v3 containers and rejects v5. There is no v5 batch, migration, rotation, or quorum-file path.

A Human Wall packet is a "human gate": a possession-and-knowledge (and, with a passkey share, a user-verification) ceremony around a random content key. It is **not** a mathematical proof of humanity, liveness detection, or an AI detector.

**No independent third-party cryptographic or security audit has been performed for v1, v2, v3, v4, or v5.** The repository's release signing and SHA-256 manifest tooling authenticate artifact integrity/provenance; they do not prove that this design or implementation is secure or that its claims hold. See [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md), [SCHEMA.md](./SCHEMA.md), and [THREAT_MODEL.md](./THREAT_MODEL.md) for exact details.

## 1. Vision: a human gate in an AI-agent era

Software agents can read, search, summarize, call APIs, operate browsers, and act on a human's behalf at machine speed. That creates a practical question for people and institutions: **which secrets and releases should require a person with factors that were never uploaded anywhere?**

The Human Wall is PrismSeal's answer. Every v5 packet encrypts its payload with a fresh random 256-bit content encryption key (CEK). That CEK is split into shares; each human share is wrapped under that human's own three colors, optional passphrase, offline Prism Card secret, and — when enabled for that share — a 32-byte PRF output released by a WebAuthn passkey after user verification. A single-card packet is 1-of-1. A k-of-n quorum packet needs any k valid human shares to reconstruct the CEK. Nothing about the card, colors, passphrases, or PRF output is stored in the packet; only the passkey **descriptor** (credential ID, 32-byte evaluation salt, RP ID) is public.

The intended effect is narrower than "AI can never decrypt". Under the assumptions below, a purely remote autonomous agent or scraper that does not possess the offline card, the human's colors/passphrases, and cannot obtain a matching PRF from the passkey has no practical way to recover the CEK from the packet alone. When a passkey share is used, the browser also requires a user gesture and the authenticator's user verification (PIN/biometric); this is a stronger presence signal than a static card code, but it is still **not** proof of a unique living human. It is a human-ceremony speed bump and a possession/verification boundary.

### What v5.0.0 is

| Property | v5.0.0 |
| --- | --- |
| Packet version | `tri-color-cipher/v5` (single or quorum) |
| Gate schema | `prism-seal-human-gate/v2` |
| Human factors | Three colors + optional per-share passphrase + offline Prism Card (160-bit secret) + optional per-share WebAuthn Passkey PRF factor |
| Quorum | Shamir secret sharing over GF(2^8); 1–16 shares; threshold 1..total; passkey optional per share (mixed passkey/no-passkey participants allowed) |
| Default format | v3 remains the default for ordinary packets, batches, `.pseal` files, `migrate`, `rotate`, and `rotate-file` |
| v5 packet scope | Single packets, quorum packets, standalone export pages, CLI; web workbench single v5 packets with passkey PRF (card-only v5 single via CLI/core), v5 single-share files; UI quorum remains v4 (v5 quorum via CLI/exported page) |
| v5 file scope | Streaming `.pseal` containers (`tri-color-file/v5`), single human share only (threshold=1, total=1), three colors + Prism Card + optional passphrase + optional passkey |
| Not in v5.0.0 | v5 batch envelopes, v5 `migrate`/`rotate`, v5 quorum files, v5 `rotate-file`, resumable files, liveness/biometric gesture, attestation/trust policy, independent audit |
| Legacy compatibility | v4 packets (`prism-seal-human-gate/v1`) remain decryptable; v3 remains default; v1/v2 decrypt/migrate compatibility unchanged |

### Compatibility matrix

| Artifact / operation | v3 | v4 | v5 |
| --- | --- | --- | --- |
| Ordinary single packet | **Default / supported** | Not used for ordinary packets | Opt-in (`--format v5` / Human Wall) |
| Human-gate single packet | — | **Supported** (Prism Card) | **Supported** (Prism Card + optional passkey PRF) |
| Human-gate quorum packet | — | **Supported** | **Supported** (passkey optional per share) |
| Batch envelope | **Default / supported** | **Rejected** | **Rejected** |
| Streaming `.pseal` file | **Default / supported** | No v4 file format | **Supported, single share only** |
| Export HTML page | Supported | Supported | Supported (passkey rows need a pasted PRF; no WebAuthn on the page) |
| `migrate` | Target/verify | Rejected | Rejected |
| `rotate` | Supported | Rejected | Rejected |
| `rotate-file` | Supported | — | Rejected (decrypt and re-encrypt manually) |
| Prism Card | — | Required for every share | Required for every share; semantics unchanged |

## 2. Why "Human Wall 2.0"?

v4 established the core idea: a random CEK behind per-human shares, each requiring offline Prism Card possession plus the human's colors and optional passphrase, with a k-of-n threshold. v5 strengthens the *presence* layer and broadens the *artifact scope* without changing v3's default status:

- **Passkey PRF factor (optional, per share)**: the WebAuthn PRF extension lets a passkey-backed credential derive a 32-byte secret from a salt. The browser requires a user gesture and user verification (UV), so a share can additionally depend on an authenticator credential (often hardware-backed or platform-managed) and a local PIN/biometric approval. The PRF output is never stored; only the descriptor is stored so the verifier can re-invoke WebAuthn with the same credential and salt.
- **Origin-bound verification**: passkeys are bound to a WebAuthn RP ID (a hostname). The workbench only invokes `navigator.credentials.get` when the stored `rpId` equals `location.hostname`, and WebAuthn itself rejects `127.0.0.1` as an RP ID (use `localhost` or HTTPS). This is a real origin-binding property, not a UI check alone.
- **Streaming v5 files with a human share**: v5 extends the gate to chunked `.pseal` containers for a single human share (up to 16 GiB / 16,384 chunks), with each record authenticated and bound to the gate. Quorum files are not implemented.
- **Quorum flexibility**: any participant share may or may not require a passkey; the gate still decrypts with any k valid shares. If a supplied passkey-required share lacks its PRF, it cannot be used, but other valid shares may still satisfy the threshold.

**Honest boundary up front:** a synced passkey may be replicated across devices by the platform/provider; a local agent can invoke WebAuthn and ask the user to approve; authenticator/OS/browser compromise, malicious extensions, a photographed Prism Card, coercion, or a human handing over their PRF/card/passphrase can break the gate. WebAuthn user verification is authenticator-local and provides no liveness; there is no attestation verification or authenticator trust policy. "Human Wall 2.0" is a stronger ceremony, not a proof of unique personhood.

## 3. Layers L0–L4

| Layer | Mechanism | Status in v5.0.0 |
| --- | --- | --- |
| **L0 — Base cryptography** | AES-GCM-256 payload; Argon2id default or explicit PBKDF2-HMAC-SHA256 fallback; structured AAD; strict schema and KDF budgets | **Implemented** (v3 primitives reused) |
| **L1 — Per-human knowledge** | Three canonical colors (~2^69.42 set entropy) plus an optional NFC-normalized passphrase per human share | **Implemented** (v3-style inputs; v4/v5 bind them per share) |
| **L2 — Offline possession** | Prism Card: random 20-byte (160-bit) secret encoded as a `PSPC1-…` card code; printable QR card and 12 verification swatches | **Implemented** (unchanged from v4) |
| **L3 — Human quorum** | Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) splits a random CEK into up to 16 shares; each share has its own wrapped share, KDF, label, optional passphrase, and optional passkey descriptor; any k valid shares reconstruct the CEK | **Implemented** (v4; extended by v5 per-share passkey) |
| **L4 — Presence / user verification** | Optional per-share WebAuthn Passkey PRF: `navigator.credentials.create`/`get` with the PRF extension, 32-byte salt, `userVerification: "required"`, discoverable credential for create, RP ID origin binding | **Partially implemented** in v5 for single/quorum packets and single-share files; **optional per share** |
| **L4 — Attestation / liveness** | Hardware-wallet attestation, remote attestation, authenticator trust policy, camera liveness/biometric gesture | **Not implemented — roadmap only** |

**Important:** v5.0.0 adds an optional passkey PRF factor (a user-verification / credential factor), not a liveness check or attestation policy. The web camera QR scan (where available) remains a convenience for reading the printed card code, not a liveness or biometric check. JavaScript gates, user-agent checks, and UI-only ceremony are not security boundaries. Authenticators without PRF support fail clearly; synced passkeys may be copied by the platform; PRF output is not a guarantee of "one physical person".

## 4. How v5 works

### 4.1 Factors and key hierarchy

1. Generate a random 32-byte **content encryption key (CEK)** for the packet (or v5 file).
2. Split the CEK with Shamir secret sharing into `gate.total` shares, threshold `gate.threshold` (for files, always 1 and 1).
3. For each human share `i`:
   - Generate a per-share random 32-byte KDF salt and 12-byte `wrapIv`.
   - Resolve that human's KDF (Argon2id default, or explicit PBKDF2-SHA256; mixed KDFs across shares are allowed). Bounds match v3: Argon2id `memoryKiB` 19,456–262,144, `iterations` 2–10, `parallelism` 1–4, `memoryKiB ≥ 8 × parallelism`; PBKDF2 `iterations` 600,000–2,000,000.
   - Derive a 32-byte key-encryption key (KEK) from:

     ```text
     JSON.stringify(["PrismSeal:key-material","v5",...canonicalColors,triSkeleton,
                     normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])
     ```

     or, written as a JSON array:

     ```json
     ["PrismSeal:key-material","v5",C1,C2,C3,triSkeleton,normalizePassphrase(passphrase),base64(cardSecret),prfBase64OrNull]
     ```

     where `C1<C2<C3` are the sorted canonical uppercase colors, `triSkeleton` is their 48-trit skeleton, `normalizePassphrase` is Unicode NFC (maximum 1024 characters; empty/omitted becomes `""`), `cardSecretBase64` is the standard base64 of the 20-byte Prism Card secret, and `prfBase64OrNull` is either the standard base64 of the 32-byte WebAuthn PRF output or JSON `null` when the share has no passkey. The KDF (Argon2id/PBKDF2) and its salt are the same v3/v4 KDF configuration.
   - Wrap the 32-byte share with AES-GCM-256 under that KEK, using `wrapIv` and the share wrap AAD. The stored `wrappedShare` is 48 bytes: 32-byte encrypted share plus the 16-byte GCM tag.
4. Generate a random 32-byte `packetSalt` and 12-byte payload `iv`.
5. Derive the public surface (`mixedColor`, `lightTone`, `darkTone`) from the CEK, `packetSalt`, and `iv` (see 4.4).
6. Compute `packetId` from the base64 `packetSalt` and `iv` (see 4.4).
7. Encrypt the UTF-8 plaintext with AES-GCM-256 under the CEK, using the payload `iv` and the payload AAD. `cipherText` is base64 ciphertext || 16-byte tag.

**There is no top-level `kdf`, `hasPassphrase`, or `passkey` in a v5 packet.** KDF, passphrase mode, and passkey descriptor live per share under `gate.shares[i]`. The PRF output itself is never stored in the packet, exported HTML page, or v5 file; only the descriptor `{credentialId, salt, rpId}` is stored (or `null` when the share has no passkey).

### 4.2 Packet schema (summary)

```json
{
  "version": "tri-color-cipher/v5",
  "title": "Example title",
  "createdAt": "2027-01-01T09:00:00.000Z",
  "gate": {
    "schema": "prism-seal-human-gate/v2",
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
        "wrappedShare": "<base64 of 48 bytes: wrapped 32-byte share || 16-byte tag>",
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

Exact field rules and validation live in [SCHEMA.md](./SCHEMA.md). In brief:

- `total` is an integer 1–16; `threshold` is 1..total; `shares` has exactly `total` entries with indexes ordered 1..total.
- Share labels are non-empty, at most 64 characters, with no C0 control characters or DEL. Labels are public and authenticated — do not put secrets in them.
- `kdf` uses the v3 KDF object shapes: Argon2id `{name, salt, memoryKiB, iterations, parallelism}` or PBKDF2 `{name:"pbkdf2-sha256", salt, iterations}`.
- `hasPassphrase` is per share; `passkey` is either `null` or `{credentialId, salt, rpId}`. `credentialId` must be unpadded base64url (`[A-Za-z0-9_-]`) 8–1366 characters, decoding to 8–1024 bytes; `salt` is standard base64 of exactly 32 bytes; `rpId` is a hostname (1–253 chars, `[A-Za-z0-9.-]`, no leading/trailing dot or `..`).
- `wrapIv` is 12 bytes; `wrappedShare` is 48 bytes; `packetSalt` is 32 bytes; payload `iv` is 12 bytes; `cipherText` is 16 bytes–64 MiB (base64); plaintext must be non-empty and at most `64 MiB − 16 bytes` in UTF-8.
- Aggregate gate budgets: Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`. Both are checked when the gate is validated.

### 4.3 Authenticated data (AAD)

v5 uses structured JSON AAD with the domain tuple `["PrismSealAAD","v5",context,...fields]`. The stored base64 strings are used as-is. KDF AAD fields reuse the v3 layout:

```text
Argon2id KDF fields: [name, salt, memoryKiB, iterations, parallelism, null]
PBKDF2   KDF fields: [name, salt, null, iterations, null, null]
```

Share wrap AAD (`context = "share"`):

```json
["PrismSealAAD","v5","share",
 packetId,"prism-seal-human-gate/v2",threshold,total,
 share.index,share.label,
 ...kdfAadFields,share.hasPassphrase,share.wrapIv,
 passkey.credentialId|null,passkey.salt|null,passkey.rpId|null]
```

Payload AAD (`context = "packet"`):

```json
["PrismSealAAD","v5","packet",
 "tri-color-cipher/v5",title,createdAt,packetId,packetSalt,iv,
 mixedColor,lightTone,darkTone,
 "prism-seal-human-gate/v2",threshold,total,
 [[share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,
   share.wrappedShare,
   passkey.credentialId|null,passkey.salt|null,passkey.rpId|null], ...]]
```

The payload AAD therefore commits to **every share descriptor**, including all wrapped shares and every passkey descriptor, not only to the required k. The share wrap AAD does not include `wrappedShare` itself (the wrapped share is the GCM ciphertext), but `wrappedShare` is committed by the payload AAD. Changing `gate.threshold`, `gate.total`, the gate schema, share order, labels, KDF parameters, passphrase mode, `wrapIv`, `wrappedShare`, any passkey descriptor field (`credentialId`, `salt`, `rpId`, or `null` vs object), `packetSalt`, `iv`, `title`, `createdAt`, `packetId`, the public surface, or the ciphertext breaks share unwrapping and/or payload authentication (some malformed changes are rejected structurally first).

For the v5 file, the share wrap AAD uses `fileId` as the container identifier and the same gate/share fields; each record has its own `"chunk"` AAD (see 4.8).

### 4.4 Public surface and packet ID

- `packetId = first 16 lowercase hex characters of SHA-256("PrismSeal:v5:packet-id|" + base64(packetSalt) + "|" + base64(iv))`. It depends only on public random material and is an identifier, not a key verifier.
- `mixedColor` uses `SHA-256("PrismSeal:v5:surface|" + CEK + "|" + packetSalt + "|" + iv)` (raw CEK/salt/IV bytes with ASCII `|` separators). The first three digest bytes map to `48 + (byte % 112)` per RGB channel and are formatted as uppercase `#RRGGBB`. `lightTone` and `darkTone` are presentation-only tints (`mixWithWhite(mixedColor, 0.28)` and `mixWithBlack(mixedColor, 0.5)`).
- Computing the v5 surface requires the CEK, so it requires the required human factors (all k shares for a quorum, or the single human's factors for 1-of-1). It is not a cheap verifier for a single share. Decryption does not recompute it; it is bound through the payload AAD.

### 4.5 Decryption and failure behavior

Decryption first validates the packet structurally, then processes the supplied credentials:

- For a 1-of-1 packet, callers can supply `{colors, passphrase, cardCode|cardSecret, passkey?}` (share index defaults to 1). For a multi-share packet, each credential needs a `shareIndex` (or the core API's `credentials` array entries need it); an out-of-range or missing index is a structural error.
- Each credential is tried only against its targeted share. A share that declares a passkey requires a credential with a `passkey` object containing a 32-byte PRF (base64 or bytes). A `credentialId` is optional in the supplied credential; if present and different from the share's stored `credentialId`, the credential is rejected with `Passkey credentialId does not match this share.` The supplied `salt`/`rpId` fields (if any) are not used by the core to re-invoke WebAuthn; the stored descriptor in the packet is what the browser uses.
- Each credential checks that the share requires a passphrase and that one was supplied, then derives that share's KEK with the v5 key material (including `null` or the base64 PRF) and unwraps the share with the share AAD. Indexes that already unwrapped successfully are skipped; a later credential for a not-yet-unwrapped index can retry the KDF. The work is bounded by the supplied credentials (one KDF per attempt, only for the targeted share), **not** by an all-shares KDF loop.
- If fewer than `threshold` shares unwrap:
  - For a 1-of-1 packet: a missing card gives `A Prism Card is required to decrypt this v5 packet.`; a missing required passphrase gives `A passphrase is required for this v5 packet.`; a missing passkey gives `Passkey verification is required for this v5 packet.`; a malformed PRF (not 32 bytes) gives `Passkey PRF output must be exactly 32 bytes.`; a credentialId mismatch gives the specific mismatch error; wrong PRF/colors/card/passphrase or a tampered share gives the generic single-packet decryption failure.
  - For a multi-share packet: if a supplied credential lacked a card, the error is `A Prism Card is required for each human share of this v5 packet.`; otherwise if a passkey-required share was supplied without a passkey (and fewer than k shares unwrapped), the error is `Passkey verification is required for one or more human shares of this v5 packet.`; otherwise it is `Not enough valid human shares to decrypt this v5 packet (k of n required).` Error text reveals only that fewer than k valid shares were supplied (the threshold and total are already public).
- For a quorum, a passkey-required share is only needed if it is one of the k shares used. Supplying k other valid shares (including shares without passkeys) can decrypt successfully without any PRF. Missing passkey material on an unused share does not block decryption.
- When at least `threshold` shares unwrap, the first `threshold` valid shares by index are combined (Lagrange interpolation at 0) to recover the CEK. The payload is then decrypted with the payload AAD; wrong keys or tampering that survives structural validation produce a generic payload failure.

`decrypt`/`decryptCollection`, the CLI, and standalone export pages support v5 single and quorum inputs. The web workbench supports v5 single passkey packets and v5 single-share files (with v5 single passkey decryption in the Decrypt panel); its quorum sections remain v4-only, so v5 quorum packets are handled by the CLI or v5 exported pages. Structural validation errors can be more specific than AEAD failures; cryptographic failures do not reveal which factor was wrong.

### 4.6 Shamir secret sharing

The CEK is 32 bytes. Sharing treats each byte position independently as a polynomial over GF(2^8) with the AES irreducible polynomial (`0x11b`): the constant term is the CEK byte, and degrees 1..k−1 get random coefficients from the platform CSPRNG. Share `i` (for `i = 1..n`) is the polynomial evaluated at `x = i`. Any k distinct shares interpolate the polynomial at `x = 0` to recover the CEK; with k−1 or fewer shares, the missing coefficients remain uniformly random in the standard secret-sharing model. For `k = 1`, every share equals the CEK (there are no random coefficients), so any one share suffices by design. v5 uses the same GF(2^8) routine as v4; it has **not** been formally verified or independently audited. For v5 files, `k = n = 1` and the single wrapped share is the content key itself.

### 4.7 Passkey PRF protocol (WebAuthn)

The passkey factor is derived from the **WebAuthn PRF extension**, not from a password or a server-side account:

- **Creation / enrollment (browser)**: the workbench calls `navigator.credentials.create` with a discoverable credential (`residentKey: "preferred"`/discoverable as supported) and the PRF extension with a 32-byte evaluation salt; it then calls `navigator.credentials.get` with the same salt and the newly created credential to read `prf.eval.first` (32 bytes). User verification is required (`userVerification: "required"`), and passkey creation/use requires a user gesture. The authenticator's PIN/biometric verification happens locally on the authenticator.
- **Stored descriptor**: the share stores only `{credentialId, salt, rpId}`. `credentialId` is unpadded base64url (8–1366 chars, decoded 8–1024 bytes), `salt` is base64 of 32 bytes, `rpId` is the hostname. The PRF output is **never** stored in the packet, file, or export page.
- **Decryption / verification (browser)**: the workbench invokes `navigator.credentials.get` with the stored `credentialId` as `allowCredentials` (or equivalent), the stored 32-byte `salt` in the PRF extension, and the stored `rpId`; it requires `rpId === location.hostname` before invoking WebAuthn. WebAuthn itself binds the credential to that RP ID/origin. The returned 32 bytes are passed to the shared core as the passkey factor.
- **Environment requirements**: `127.0.0.1` fails WebAuthn RP ID validation; use `localhost` or an HTTPS origin. The feature requires a browser/authenticator that supports the PRF extension; authenticators that do not support PRF fail clearly instead of silently falling back. Passkey support has been tested in Chrome headless via CDP with a virtual authenticator configured with `hasPrf: true`; real hardware/platform authenticator and cross-browser coverage remains limited.
- **Synced/cloud passkeys**: platforms/providers may sync a passkey across a user's devices. Syncing can replicate the credential and therefore the PRF output across devices; it is a user-verification/credential factor, not a guarantee of one physical device or one physical person.
- **No attestation / no trust policy**: PrismSeal does not verify authenticator attestation, AAGUID allow-lists, or device trust. It relies on the browser/WebAuthn implementation and on the authenticator enforcing UV; it does not evaluate whether the authenticator is trustworthy, hardware-backed, or free of compromise.
- **CLI and non-browser use**: the CLI cannot itself perform WebAuthn. It accepts a `--passkey-file passkey.json` (or `passkey`/`passkeyFile` in participant/credential JSON) where `passkey.json` has `{credentialId, salt, rpId, prf}` with `prf` as 32-byte standard base64. The core verifies the `credentialId` against the share descriptor when supplied and uses `prf` in the key material; it does not independently check `rpId`/origin or user verification. The PRF file is equivalent to a factor and must be treated as a sensitive secret, handled offline. This is how scripts/tests and the exported-page flow can use a passkey share without a browser WebAuthn call.

### 4.8 Single, quorum, and v5 file flows

**Single v5 packet**: `encryptPacket(..., {version:"v5", cardCode|cardSecret, passphrase?, passkey?, ...kdf})` creates a 1-of-1 gate; the optional passkey object is `{credentialId, salt, rpId, prf}`. The stored share has `passkey: null` when omitted, or the descriptor when present. `decryptPacket` or `decryptCollection` with the three colors + card + optional passphrase + optional `passkey: {prf, credentialId?}` decrypts.

**Quorum v5 packet**: core `encryptQuorumPacketV5(plainText, title, participants, {threshold?, ...kdf})` and CLI `quorum-encrypt` (which auto-selects v5 when any participant JSON has `passkey` or `passkeyFile`; otherwise it keeps v4) accept 1–16 participants. Each participant has `{label?, colors, cardCode|cardFile, passphrase?, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`. Threshold is 1..n; any k valid shares decrypt; passkey is optional per share and mixed/quorum combinations work. Decrypt with repeated `--credential-file` where each credential JSON is `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`. A top-level `--passkey-file` is rejected when `--credential-file` is used.

**v5 streaming file** (`tri-color-file/v5`, magic `PRISMSEALFILEv5\n`): a chunked `.pseal` format with a **single human share only** (`threshold=1, total=1`). The gate requires three colors, the offline Prism Card, an optional passphrase, and an optional passkey. The public header contains `{version, gate, packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}` — no filename, title, MIME type, or createdAt (those are in the encrypted metadata record). `fileId` = first 16 hex of `SHA-256("PrismSeal:v5:file-id|" + base64(packetSalt) + "|" + base64(iv))`. The CEK is wrapped as the single share with the share wrap AAD using `fileId`. Each record is framed as a 4-byte big-endian ciphertext length followed by AES-GCM ciphertext (including the 16-byte tag). Record 0 is metadata (`kind "meta"`, index 0, `isFinal false`, plaintext is UTF-8 JSON `{title, filename, mimeType, createdAt}`); records 1..N are data chunks (`kind "data"`, index 0..N-1, `isFinal true` only on the last); an empty file still has one empty final data record. Nonces use the base IV with the last 4 bytes XORed by counter (meta 0, data `1 + index`). Record AAD uses domain `["PrismSealAAD","v5","chunk", ...]`: `["file", version, fileId, packetSalt, iv, mixedColor, lightTone, darkTone, chunkSize, ...gate fields, kind, index, isFinal]`. Limits: plaintext up to 16 GiB, at most 16,384 chunks, `chunkSize` 64 KiB–4 MiB (default 1 MiB), header/metadata each ≤ 16 KiB. Quorum files are rejected (`v5 file containers support a single human share only`). There is no resumable/seekable v5 file support.

### 4.9 v5 scope and rejection paths

- **Supported**: `encryptPacket(..., {version:"v5", ...})` (1-of-1), `encryptQuorumPacketV5(plainText, title, participants, {threshold?, ...})` (k-of-n), `decryptPacket`/`decryptCollection` for v5 singles and quorums, `buildExportPage` for v5, CLI `encrypt --format v5` / `decrypt` / `quorum-encrypt` (v5 auto-selected when any participant has `passkey`/`passkeyFile`; otherwise v4), `encrypt-file --format v5` / `decrypt-file` auto-detecting v5, and the web workbench v5 UI flows (single v5 with passkey, v5 single-share files with optional passkey, v5 single passkey decrypt; quorum UI remains v4 — see section 9).
- **Rejected**: v5 packets are rejected by `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText`, bare packet arrays (`resolvePacketCollection`), `migrateCollection`, and `rotateCollection`, each with a clear error. CLI `batch` rejects `--format v4/v5`; CLI `migrate`/`rotate` reject v4/v5 through the core. `rotate-file` rejects v5 with a clear message and accepts only v2/v3. A v5 file header claiming a multi-share gate is rejected. There are no v5 batches, v5 quorum files, v5 migration/rotation, or v5 file rotation.
- **Card/passkey options are v5-only for files**: CLI `--card-code`/`--card-file`/`--passkey-file` on `encrypt-file` require `--format v5`; on `decrypt-file` they apply only to v5 containers and are rejected for v2/v3.
- **No automatic downgrade/upgrade path**: to change v5 factors, decrypt with the required human shares (and PRF) and create a new v5 packet/file. Old ciphertext copies remain decryptable under the old factors until destroyed. v4 packets remain decryptable with their original factors; there is no automatic v4 → v5 upgrade.
- **Unknown versions and malformed gates** are rejected rather than guessed at.

## 5. Prism Card (`prism-card/v1`) — unchanged

`shared/prism-card.js` implements the offline card; v5 uses the exact same card semantics as v4:

- **Secret**: 20 random bytes (160 bits) from `crypto.getRandomValues`.
- **Card code**: Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`) of the 20-byte secret (32 characters), followed by a 4-character checksum, formatted as `PSPC1-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`: prefix plus 9 groups of 4. The checksum is 20 bits of CRC32 over the 32 payload characters, encoded as 4 Base32 characters; it detects typos and is **not** a security check.
- **Parsing**: manual entry is case-insensitive and ignores spaces and hyphens. The Base32 decoder treats `I`/`L` as `1` and `O` as `0`; the checksum is computed over the entered payload characters before that alias mapping, so substituting those letters for printed digits normally fails the checksum. Enter the printed code; case and spacing are flexible.
- **Card ID**: `PC-` + first 4 bytes of `SHA-256("PrismSeal:prism-card:id|" + base64(secret))` as uppercase hex (32 bits, public, not a key verifier, not guaranteed unique).
- **Swatches**: 12 display swatches derived from `SHA-256("PrismSeal:prism-card:visual|" + base64(secret))`; visual verification and accessibility aids, not an extra secret beyond the card code.
- **Printable card**: `buildPrismCardPage(card)` produces a self-contained, script-free HTML page with the printed code, a QR SVG (vendored `qrcode-generator` 2.0.4, error correction level M), the 12 swatches, the card ID, and an offline warning. The card JSON (`generatePrismCard`/CLI `--json-out`) contains `{schema, id, label, code, swatches, createdAt}`.
- **Secret handling**: the card HTML, card JSON, and QR all contain the full secret card code. Keep them offline; never upload, email, or store them in a synced folder. The CLI stdout summary for `card generate` prints only schema, ID, label, output paths, and a warning — never the code.
- **Scanning**: in the web workbench, camera QR scanning uses vendored `jsQR` 1.4.0 as a classic script; frames are processed locally in the browser and are never uploaded. Manual code entry is always available. Camera scanning is a convenience, not a liveness or biometric check.

A v5 packet/file never contains the card code or secret; it stores only per-share wrapped material, KDF metadata, and (when enabled) the passkey descriptor. The PRF output is also never stored in the packet/file.

## 6. Threat matrix (v5 additions and unchanged v4 risks)

| Threat | v5.0.0 status | Notes |
| --- | --- | --- |
| Remote autonomous agent/scraper/multimodal model without card/colors/passphrases/PRF | **Addressed only under stated assumptions** | For a passkey share it also needs a PRF from the matching credential after user verification on the origin. If the agent has the factors, controls the device, or can prompt the user to approve, the gate does not hold. Not proof of humanity or an AI detector. |
| Passkey credential/passkey provider compromised or synced to another device | **Not protected** | A synced passkey may be replicated by the platform/provider; a compromised authenticator/OS/browser/credential store can release the PRF. v5 does not verify attestation or authenticator trust. |
| Malicious local agent invoking WebAuthn and getting user approval | **Not protected by cryptography** | If the user approves the WebAuthn prompt (UV) for a request triggered by a malicious local process, the PRF can be released. Human approval is the ceremony; do not approve unexpected passkey prompts. |
| PRF output leaked (logs, chat, clipboard, screenshot, files) | **Not protected** | PRF is a factor equivalent to the passkey secret for that share. `--passkey-file` and pasted `.share-prf` values must be handled offline; never embed them in artifacts or send them with the packet. |
| Export page / cross-origin WebAuthn | **Limited by design** | Passkeys are origin-bound; exported v5 pages cannot call WebAuthn. They accept a pasted 32-byte base64 PRF obtained on the matching origin (or via CLI). Pasting a PRF into an untrusted page/extension exposes it. A stolen PRF can be replayed by anyone holding the other factors. |
| `rpId` mismatch / origin-bound checks | **Mitigated in the browser flow; not a server-side proof** | The workbench checks `rpId === location.hostname`; WebAuthn enforces RP ID/origin. The CLI/core cannot verify origin or UV and treats the supplied PRF as an opaque factor. `127.0.0.1` fails WebAuthn RP ID validation; use `localhost` or HTTPS. |
| Card photographed/copied/exfiltrated | **Not protected** | Same as v4: bearer credential. With a passkey share, the thief also needs the PRF (and other factors), but the gate is broken if those are obtained too. Replace card and re-encrypt. |
| Guessing card/passkey PRF | **Strongly infeasible** | Card: 20 random bytes. PRF: 32 bytes from the authenticator's PRF; the salt binds the evaluation. Neither is stored in the artifact. Weak colors/passphrases remain weak (`~2^69.42` color ceiling). |
| One human holding k cards/passkeys, or k colluding humans | **Not protected** | k-of-n remains threshold of valid shares, not distinct persons. One person with k cards/passkeys can satisfy the threshold; synced passkeys may let one person use the same credential on multiple devices (if the gate has multiple shares using the same passkey descriptor). |
| Quorum where a passkey share is omitted | **By design** | Any k valid shares decrypt; if k other valid shares exist, a passkey-required share is not needed. To force a particular passkey share to be used, set threshold = n (every share required) or apply an external policy; with k < n, some k-subsets omit it. |
| Tampering gate/schema/threshold/total/share descriptors/passkey descriptor/KDF/labels/passphrase modes/wrap material/payload | **Mitigated** | Structural validation plus v5 share wrap AAD and payload AAD (which commits to every wrappedShare and passkey descriptor). Some malformed edits fail validation before crypto; payload tampering after k valid shares is a generic failure. |
| Tampering v5 file header/records/gate/passkey descriptor | **Mitigated** | Header and gate are validated; record AAD binds all header/gate/passkey fields, kind, index, isFinal; share wrap AAD binds fileId/gate/share/passkey; nonce counter + final-record/trailing checks. |
| Coerced human / shoulder surfing / physical theft | **Out of scope** | No duress mode, liveness, or biometric protection. UV PIN/biometric can be coerced. |
| Compromised OS/browser/extension/keylogger/virtual camera / compromised authenticator | **Out of scope** | Can capture colors, passphrases, card codes, PRF outputs, and plaintext as entered/released. Malicious extensions can call WebAuthn or read inputs. |
| Malicious v5 export/card page / metadata injection | **Mitigated in builders, limited by host** | Titles, labels, and text are validated/escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, U+2029. A compromised host page can still capture inputs (including pasted PRF). |
| KDF/DoS abuse via many shares or high costs | **Limited** | 1–16 shares, v3-style KDF bounds, aggregate gate budgets; decryption does one KDF per supplied credential attempt and only for its target share, not all shares. Pure-JS Argon2id can still be slow/memory-heavy. |
| Public metadata leakage | **Partially mitigated** | Title, createdAt, packetId/fileId, mixedColor/tones, threshold/total, share labels, KDF parameters, hasPassphrase, wrapIv, wrappedShare, passkey descriptor (credential ID, salt, rpId), and ciphertext length are public. Credential IDs and RP IDs can be identifying; put no secrets in labels. |
| PRF replay / PRF as a static secret | **Not protected beyond the factor model** | Once a PRF output is obtained, it is a reusable 32-byte factor for that share (WebAuthn PRF is deterministic per credential+salt). Possession of the PRF + card + colors + passphrase clears the gate without re-invoking WebAuthn. Treat PRF like a secret key. |
| Downgrade/format confusion | **Limited** | Version and gate metadata are authenticated; v4/v5 rejected by batch/migrate/rotate; v5 files reject multi-share headers; legacy artifacts still decrypt under old credentials; recipient policy matters. v4 remains accepted for 1-of-1/quorum packets, so a passkey requirement can be avoided only if the recipient accepts a separately crafted v4 artifact. |
| Lost/compromised local secrets in memory | **Not addressed** | No secure memory wiping; pure-JS Argon2id and WebCrypto are not claimed constant-time or side-channel hardened. |
| Audit / formal proof | **None** | No independent audit; no formal verification of GF(2^8) sharing, AAD coverage, PRF handling, or UI flows. Release signing is self-attestation of integrity/provenance. |

## 7. Use cases (with honest boundaries)

These are patterns where a human gate can make sense. None is a substitute for a complete security, legal, or operational plan.

- **High-value private/family vaults**: a v5 single packet or v5 file can require a family member's offline card + colors/passphrase + optional passkey UV. Caveat: losing the card/passkey/PRF loses the secret; compromised devices, synced credentials, and coercion remain out of scope.
- **Creator AI-exclusion releases**: encrypt under a small human quorum so that a person must participate. Adding a passkey share makes the ceremony require user verification on a trusted origin. Caveat: once any cardholder decrypts, the plaintext can be copied; this does not enforce downstream licensing or prevent a cardholder from sharing.
- **Whistleblower/journalist handshake**: an offline card handoff plus a passkey share can add possession and UV steps. Caveat: not a secure messaging system, no anonymization, no protection against a compromised endpoint or coercion; use a threat-modeled channel and operational security for high-risk reporting.
- **Human last-mile approval for agentic workflows**: an agent prepares a v5 packet/file or request; a human with the card (and passkey UV, if required) must clear the gate before release. Caveat: approval is only as strong as the human's device and workflow; an agent that can trigger a WebAuthn prompt and get user approval, or has the PRF/card/colors, can bypass the intended ceremony.
- **Board/HR/legal vaults**: a 2-of-3 or 3-of-5 quorum can require multiple people. With passkeys, combine per-person cards and authenticators. Caveat: passkey share is only required if it is among the k shares used; choose k=n or policy to force it. Labels, descriptor metadata, and gate metadata are public; no identity proof, revocation, or escrow.
- **Exams/competitions / offline ARG / physical cards**: the Prism Card and printable HTML remain tabletop-friendly; a passkey adds an online-origin verification option only where the environment supports WebAuthn (localhost/HTTPS). Caveat: cards are bearer tokens; anyone reading the code can redeem it.
- **Single-share human-gated files**: v5 `.pseal` files are suitable for a single human's secret file (up to 16 GiB, chunked) with card + optional passphrase + optional passkey. Caveat: no quorum file, no resumable upload, no v5 rotation; rotate by decrypting and re-encrypting.

## 8. Accessibility and operational notes

- **Manual card entry** remains the primary path: it works without a camera or biometric hardware, and the card code is printed in a readable monospace block. It is usable with screen readers and does not depend on color perception.
- **Swatches** pair each color with a glyph, hex value, and two-digit index, so verification does not rely on hue alone.
- **Passkeys are optional and opt-in per share**: v4 packets and v3 artifacts remain usable without any WebAuthn support. Users without a PRF-capable authenticator, or using an environment where `127.0.0.1`/plain HTTP prevents WebAuthn, can use v4 (card + colors + passphrase) or v3.
- **Where WebAuthn works**: use `localhost` or HTTPS; the stored `rpId` must equal `location.hostname`. Passkey creation/use requires a user gesture and authenticator user verification (PIN/biometric). Synced passkeys may appear on multiple devices; a device without the synced passkey or PRF output cannot satisfy the share.
- **Export pages**: v5 exported pages cannot invoke WebAuthn (origin binding). Passkey-required share rows expose a `share-prf` base64 input; the user must obtain the PRF on the origin that created the passkey (workbench) or via a CLI/other tool and paste it. Pasting a PRF is sensitive; do it offline and only on a trusted page.
- **Accessibility tradeoff**: passkeys add authenticator/hardware/browser dependencies and UV prompts; this is why they are optional. Liveness/biometric gesture and attestation policy remain roadmap items with their own privacy, accessibility, and false-accept/false-reject analysis.

## 9. CLI, web, and export usage pointers

Full command references are in [USAGE.md](./USAGE.md), [skills/three-color-encryption-agent/references/cli-workflows.md](../skills/three-color-encryption-agent/references/cli-workflows.md), and `node cli.js help`.

### Prism Card and v4 (still supported)

```bash
# Generate a printable card and optional card JSON (both contain the secret code)
node cli.js card generate --out card.html --json-out card.json --label "Alice"

# 1-of-1 (single-card) v4 packet
node cli.js encrypt --format v4 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --text "secret" --title "Human-gated note" --card-file card.json \
  --passphrase "optional fourth secret" --out v4.json --html-out v4.html

# Decrypt the single-card v4 packet
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file v4.json --card-file card.json --passphrase "optional fourth secret"
```

### v5 passkey JSON and single packet

`passkey.json` is a sensitive factor file. `prf` is the 32-byte standard-base64 PRF output; `credentialId` is unpadded base64url; `salt` is 32-byte base64; `rpId` is the RP ID hostname used when the PRF was obtained:

```json
{
  "credentialId": "Y3JlZGVudGlhbC1pZC0xMjM0",
  "salt": "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=",
  "rpId": "localhost",
  "prf": "AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA="
}
```

```bash
# v5 single packet: Prism Card is required; passphrase and passkey are optional
node cli.js encrypt --format v5 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "optional fourth secret" --title "Human Wall 2.0 note" \
  --text "secret" --out "./note.v5.json" --html-out "./note.v5.html"

node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./note.v5.json" --card-file "./alice-card.json" \
  --passkey-file "./alice-passkey.json" --passphrase "optional fourth secret"
```

- `--passkey-file` is only supported with `--format v5` for `encrypt`; using it with v1/v2/v3/v4 is rejected.
- The v5 exported HTML includes a `share-prf` input for passkey-required shares; it does not embed the card code, passphrase, plaintext, or PRF output. The user obtains the PRF on the matching origin/CLI and pastes it.

### v5 quorum

Participant JSON (`--participant-file`); `passkey` may be an inline object `{credentialId, salt, rpId, prf}` or `passkeyFile` may point to a passkey JSON file:

```json
{
  "label": "Alice",
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "cardCode": "PSPC1-...",
  "passkeyFile": "./alice-passkey.json",
  "kdf": "argon2id",
  "memoryKiB": 19456,
  "iterations": 2,
  "parallelism": 1
}
```

```bash
# v5 is auto-selected when any participant has passkey or passkeyFile; otherwise v4
node cli.js quorum-encrypt --threshold 2 \
  --participant-file alice.json --participant-file bob.json --participant-file carol.json \
  --text "quorum secret" --title "2-of-3 v5" --out quorum.v5.json --html-out quorum.v5.html
```

Credential JSON (`--credential-file`):

```json
{
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "shareIndex": 1,
  "cardCode": "PSPC1-...",
  "passkeyFile": "./alice-passkey.json"
}
```

```bash
node cli.js decrypt --input-file quorum.v5.json \
  --credential-file alice.cred.json --credential-file carol.cred.json
```

- `passkey` may be inline or `passkeyFile` may point to a passkey JSON file in participant/credential JSON. `cardFile` may be used instead of `cardCode`. Top-level `--passkey-file` is rejected when `--credential-file` is used; put the passkey inside each credential file instead.
- v5 quorum with mixed passkey/no-passkey participants is allowed. Any k valid shares decrypt; a passkey-required share among the supplied k needs its PRF. If k other valid shares suffice, the passkey share is not needed.
- The CLI requires at least two participant files and an explicit `--threshold`; the core `encryptQuorumPacketV5` accepts one or more participants and defaults the threshold to all participants when omitted (an explicit threshold is still recommended).
- v4 quorum remains available when no participant has a passkey; v4 CLI behavior is unchanged.

### v5 streaming files

```bash
# Create a v5 single-share human-gated file
node cli.js encrypt-file --format v5 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "optional fourth secret"

# Decrypt (auto-detects v2/v3/v5 magic)
node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "optional fourth secret"

# rotate-file rejects v5: decrypt with decrypt-file, then re-encrypt with encrypt-file --format v5
node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" --input-file "./secret.pdf.pseal" --out "./out.pseal"
```

- `encrypt-file --format v5` requires `--card-code` or `--card-file`; `--passkey-file` and `--passphrase` are optional. v5 files support a single human share only; there is no quorum file.
- `decrypt-file` auto-detects v2/v3/v5; `--card-code`/`--card-file`/`--passkey-file` apply only to v5 containers and are rejected for v2/v3.
- `rotate-file` supports v2/v3 only and rejects v5 with `rotate-file does not support v5 human-gate containers yet. Decrypt with \`decrypt-file\` and re-encrypt with \`encrypt-file --format v5\`.` There is no v5 migration or rotation path.
- File metadata (title, filename, MIME type, createdAt) is encrypted in the metadata record; the public header has the gate and crypto parameters but no filename. Chunking is up to 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunks (default 1 MiB). Files are not resumable.

### Web workbench

The browser workbench is the human-facing application shape. It manages Prism Cards (generate/download/import/scan, in-memory active card), v4 Human Wall single/quorum flows, and these v5 flows: in the single-encryption panel, checking the Human Wall option plus the **v5 Passkey PRF** option (`singleHumanGate` + `singlePasskeyGate`) creates a v5 1-of-1 packet via real WebAuthn PRF (`navigator.credentials.create` then `get`, 32-byte salt, user gesture, `userVerification: "required"`); without the passkey option the same checkbox generates v4. After v5 passkey encryption, the workbench can download a passkey JSON (`{credentialId, salt, rpId, prf}`; contains the secret, for CLI interop). In the Decrypt panel, a v5 single passkey packet is detected and shows a **“使用 Passkey 验证并解密”** button (`passkeyDecryptBtn`) that re-invokes WebAuthn on the original origin with the stored descriptor, uses the active Prism Card + sidebar colors/passphrase, checks `rpId === location.hostname`, and reports origin mismatch clearly; v5 card-only packets (no passkey) decrypt with the card + colors/passphrase without the passkey button. In the File panel, checking **“v5 人类气闸（使用当前 Prism Card）”** (`fileHumanGate`) switches to a v5 single-share `.pseal`; an additional **Passkey PRF** checkbox (`filePasskeyGate`) creates a new passkey and binds it to the file; without it, the v5 file is card-only. v5 files with a passkey descriptor invoke WebAuthn with the stored descriptor on decryption (origin must match). A passkey JSON containing the PRF secret can be downloaded after v5 single/file passkey encryption for CLI interop. **The workbench's quorum encrypt/decrypt sections remain v4-only (Prism Card + colors/passphrase, no passkey); v5 quorum packets are not decrypted in the UI and are routed to CLI `--credential-file` or a v5 exported HTML page with manually pasted PRFs.** The UI is a thin layer over the shared core; actual control labels/IDs are documented in [USAGE.md](./USAGE.md). Existing v3/v4 UI behavior remains available.

All card, passkey, and plaintext processing is local; QR camera frames stay in the browser; manual card-code entry is always available. Passkey creation/use needs a user gesture, a PRF-capable authenticator, and `localhost` or HTTPS; `127.0.0.1` fails WebAuthn RP ID validation. The workbench never uploads PRF output, colors, passphrases, or plaintext, and stores the active card and latest passkey PRF only in page memory (not `localStorage`); downloaded passkey JSON is a secret file. See [USAGE.md](./USAGE.md) for workbench/CLI walkthroughs.

### Export pages

Standalone v5 export pages are self-contained: they embed the validated packet, the inline vendored Argon2id runtime, and a v5 decrypt runtime. They render one section per share (`data-share-index`) with three colors, an optional passphrase field when that share requires one, a Prism Card code field, and — for passkey-required shares — a `share-prf` base64 input with the credential ID and `rpId` shown as public facts. The page processes shares locally and loads no external assets or QR libraries. Because exported pages cannot call WebAuthn directly (passkeys are origin-bound), passkey-required rows require a PRF obtained on the origin that created the passkey (workbench) or via CLI/other tool. The exported page does **not** embed card codes, passphrases, plaintext, or PRF output.

## 10. Honest limitations and non-goals

- **Not proof of humanity.** v5 is a possession/knowledge/user-verification gate; it does not prove a person is biologically human, present, unique, sober, or uncoerced. WebAuthn UV is authenticator-local; there is no liveness check and no attestation verification or authenticator trust policy.
- **Not an AI detector and not absolute AI immunity.** An AI or bot that has the card code, colors, passphrase, and PRF can decrypt. An AI operating the human's browser or a local agent triggering a WebAuthn prompt can obtain user approval. JavaScript gates and UA checks are not security boundaries.
- **Passkey PRF is a factor, not magic.** A synced passkey may be replicated across devices by the platform/provider. A compromised authenticator/OS/browser/credential store or malicious extension can release the PRF. PRF output is a reusable 32-byte factor; leaking it (logs, chat, clipboard, pasted into an untrusted page) breaks that share. The CLI/core treats the supplied PRF as an opaque factor; origin/rpId binding is enforced by the browser WebAuthn call, not by the CLI.
- **Origin binding limits export pages.** Exported pages cannot invoke WebAuthn; users must paste a PRF obtained on the matching origin or via CLI. Cross-origin use needs PRF transfer and is not origin-protected once the PRF is pasted.
- **Bearer card.** The card code is a 160-bit secret, but it is equivalent to a bearer token if photographed, copied, or exfiltrated. Keep cards offline and never send a card with its decryption factors.
- **Quorum is threshold-of-shares, not threshold-of-people.** One human can hold k cards/passkeys; k cardholders/passkey holders can collude. A passkey share is only required if it is among the k shares used; choose threshold k=n or policy to force it. Distribution and custody are policy, not cryptography.
- **No recovery/escrow.** Lost cards, colors, passphrases, or passkeys/PRF cannot be recovered. Quorum may tolerate up to `total − threshold` lost shares if enough others remain, but the format does not track lost/revoked cards.
- **Weak inputs stay weak.** Three colors are ~2^69.42; passphrases can be weak; Argon2id is pure JavaScript and not constant-time/native-hardened. There is no secure memory wiping.
- **Scope limits.** No v5 batch, v5 `migrate`/`rotate`, v5 quorum file, v5 `rotate-file`, or resumable file. v5 files are single human share only. v4/v5 packets are single/quorum artifacts only. v3 remains the default for ordinary content. Legacy v1/v2 artifacts still decrypt under their old credentials.
- **Public metadata.** Labels, threshold/total, KDF parameters, passphrase modes, wrap metadata, passkey descriptor (credential ID, salt, rpId), packet/file ID are public/authenticated. Do not put secrets in labels.
- **No independent audit or formal proof.** Internal tests, review, browser smoke, and release signing are not substitutes. No v5 passkey/PRF, GF(2^8), AAD, export-page, or UI path has been independently audited.

## 11. Roadmap (not implemented)

These are future directions, not current features or commitments:

1. **Independent third-party audit and formal verification**: cryptographic/security review of v5 passkey/PRF handling, GF(2^8) sharing, AAD coverage, export-page runtime, and UI flows.
2. **Quorum files**: extending v5 streaming `.pseal` containers to k-of-n human shares with their own budgets, scope rules, and threat analysis.
3. **Liveness / biometric gesture**: a separate presence ceremony with privacy, accessibility, and false-accept/false-reject analysis; not implemented.
4. **WASM/native Argon2id** for performance and memory-hardness at high parameters.
5. **Resumable/seekable v5 files**: resumable upload/decryption with authenticated random access.
6. **v5 rotation/migration**: a deliberate re-wrap or share-replacement ceremony for v5 packets/files without exposing the CEK; today the path is decrypt-and-recreate.
7. **Attestation policy and authenticator trust**: optional authenticator attestation verification / allow-lists and a documented trust policy; not implemented.
8. **More authenticator/browser testing**: broader real-device testing of WebAuthn PRF, UV, synced passkeys, cross-browser behavior, and accessibility.
9. **Batch gates / richer UX**: v4/v5 batch support if ever added, and clearer ceremony explanations.

## 12. Verification status

- `node --test tests/v5.test.mjs` covers v5 single passkey packet encrypt/decrypt with/without passkey, missing/wrong PRF and 32-byte validation, credentialId mismatch, tamper rejection (gate/passkey descriptor/ciphertext), v5 quorum with mixed passkey/no-passkey shares and any-k subsets, v5 export pages (VM-executed; passkey shares processed locally with a pasted PRF; no secret material embedded), v5 streaming files (header/gate/passkey binding, chunk tamper/truncation/extra data/empty file, single-share enforcement, incremental record APIs), and v5 rejection by batch/migrate/rotate/bare packet arrays.
- CLI tests cover v5 single/quorum encrypt/decrypt, passkey-file and participant/credential passkey handling, missing/wrong passkey errors, v5 file encrypt/decrypt, missing card/passkey, and `rotate-file` rejecting v5.
- Browser smoke covers the v5 single passkey flow end to end (real WebAuthn PRF create+get through a CDP virtual authenticator configured with `hasPrf: true`; v5 packet shape, no plaintext/passphrase/card/PRF leakage into the packet, passkey JSON download, automatic-decrypt prompt, passkey-button decrypt, missing Prism Card rejection, origin mismatch (foreign `rpId`) rejection, hidden passkey controls for v4/v5 card-only packets, and v5 quorum CLI/export-page guidance) and the v5 file passkey flow (v5 single-share header/magic, 3 chunks, passkey JSON download, WebAuthn decrypt, missing card and origin mismatch rejection, and returning to v3 when the v5 gate is unchecked). It does not exercise the v5 exported HTML page in a browser (the v5 suite simulates that page with a pasted PRF). `127.0.0.1` fails WebAuthn RP ID validation; use `localhost` or HTTPS. Real-device/browser coverage remains limited.
- v5 export pages were measured/documented in tests; see `tests/v5.test.mjs`. No external assets or QR libraries are used.
- There is **no independent third-party audit** of v5, the passkey/PRF path, the Prism Card, Shamir/GF(2^8) code, jsQR/qrcode-generator integration, the UI camera path, or the export-page runtime.
- Release artifacts can be checked with the repository's SHA-256 manifest and Ed25519 tooling (`npm run release:verify`); that verifies artifact integrity/provenance against a trusted public key, not the security of the Human Wall.

## References

- [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) — v5 key schedule, domain strings, AAD, passkey descriptor/PRF handling, v5 file format, v4 unchanged
- [SCHEMA.md](./SCHEMA.md) — v5 packet and gate v2, passkey descriptor, v5 file header/framing, compatibility
- [THREAT_MODEL.md](./THREAT_MODEL.md) — assumptions, passkey/origin/synced-credential threats, limits, non-goals
- [ARCHITECTURE.md](./ARCHITECTURE.md) — modules, CLI/UI/export flows, v5 runtime
- [USAGE.md](./USAGE.md) — workbench/CLI walkthroughs
- [FAQ.md](./FAQ.md) — short answers, especially card/quorum/passkey/AI caveats
- [SECURITY.md](../SECURITY.md) — supported versions, audit status, dependency disclosure
- [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) — noble-hashes, qrcode-generator, jsQR
