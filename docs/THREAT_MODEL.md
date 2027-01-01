# Threat Model

## Scope and Method

This document defines what PrismSeal protects, what it explicitly does not protect, and which mitigations exist in the v4.0.0 codebase. v3 remains the default for ordinary packets, batches, `.pseal` files, and export pages; v4 adds the opt-in Human Wall (single-card and k-of-n quorum packets). It is a design-level threat model, **not** a substitute for an independent security audit. **No independent third-party security audit has been performed** for v1, v2, v3, or v4; the v2-era analysis in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) is an internal review/self-assessment. See [HUMAN-WALL.md](./HUMAN-WALL.md) for the Human Wall rationale/limits, [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) for the cryptographic design, and [SCHEMA.md](./SCHEMA.md) for formats.

## Assets

1. **Plaintext** of packets, batches, exported pages, and `.pseal` files.
2. **Color secret** — the unordered set of three distinct 24-bit color values.
3. **Optional passphrase (v3)** — a fourth secret, never stored in artifacts.
4. **KDF output and AES key material** — ephemeral, in-memory derived secrets.
5. **File metadata** — filename, MIME type, title, timestamp for `.pseal` containers.
6. **Integrity of artifacts** — packets, batch envelopes, exported pages, ZIP archives, `.pseal` containers, and release artifacts.
7. **Local filesystem and browser session** — output paths, downloaded filenames, generated HTML.
8. **Prism Card secret and card code (v4)** — 20 random bytes and its printed/QR/JSON representations; a bearer possession factor for v4 shares.
9. **v4 human credentials and shares** — each human's three colors, optional passphrase, per-share KDF output, wrapped Shamir share, and the random packet CEK reconstructed during decryption.
10. **v4 public gate metadata** — threshold/total, share labels, KDF parameters/salts, passphrase modes, `wrapIv`, `wrappedShare`, `packetSalt`, IV, surface, packet ID, and ciphertext; public and authenticated, but privacy-sensitive when labels reveal names.
11. **Camera frames during optional QR scanning** — processed locally in the workbench via a canvas + vendored jsQR for card-code entry; PrismSeal's code does not upload them. A virtual camera, compromised browser/extension, or host-page compromise remains outside the guarantee.

## Trust Boundaries and Assumptions

- The user's browser or local Node.js runtime is trusted to execute the shared core, WebCrypto, and the vendored Argon2id implementation correctly and to protect in-memory secrets. There are no npm runtime dependencies; Argon2id is vendored MIT-licensed source (`vendor/noble-hashes/`, bundled into `shared/argon2-runtime.js`), and optional Prism Card QR generation/scanning use vendored `qrcode-generator` 2.0.4 (MIT) and `jsQR` 1.4.0 (Apache-2.0).
- Source code and release artifacts are trusted as delivered. The repository includes SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`); verifying a release requires trusting the expected signing key out of band. Signing authenticates artifact integrity and provenance, not code correctness or the absence of vulnerabilities.
- The three color values and the optional passphrase are chosen by the user and kept out of public artifacts. They are assumed to have enough unpredictability for the intended lifetime. The color set has ~2^69.42 entropy; passphrase strength is the user's responsibility. In v4, each human share has its own colors/passphrase and an additional 160-bit Prism Card secret; the card HTML, card JSON, and QR contain the secret code and are assumed to be kept offline.
- **v4 human-gate assumptions**: a remote autonomous agent/scraper/multimodal model that tries to decrypt a v4 packet does not possess the offline Prism Card, the human's colors/passphrases, and cannot physically coerce the human. The human keeps the card offline and enters credentials only on a trusted device. For a k-of-n quorum to mean "k distinct humans", cards and passphrases are distributed one per person and not shared; this is an operational assumption, not enforced by the format.
- **v4 non-assumptions**: the card code is a bearer credential if photographed/copied/exfiltrated; a coerced human, compromised OS/browser/extension, keylogger, virtual camera, or shared credentials are outside the guarantee (see the v4 section below). There is no liveness, biometric, WebAuthn, or hardware-bound key verification in v4.0.0.
- The local machine, browser extensions, clipboard, terminal, process memory, and camera stack are not protected against compromise. There is no secure memory wiping.
- GitHub Pages serves only static files; it never receives plaintext, colors, passphrases, card codes, or keys.
- Self-contained export pages run inline scripts from the page itself and load no external resources; XSS in the host page or a malicious extension can capture entered colors, passphrases, card codes, and plaintext. Camera QR scanning, when used, is local-only in the workbench, but a compromised page/extension/virtual camera remains outside the guarantee.

## Adversary Capabilities Considered

- **A1 Passive observer**: reads public packets, batch JSON, exported HTML, `.pseal` bytes, repository files, and page traffic.
- **A2 Offline attacker**: enumerates color/passphrase candidates offline against captured ciphertext artifacts.
- **A3 Active tamperer**: modifies JSON fields, ciphertext bytes, headers, chunk records, ZIP names, or exported-page HTML before a victim imports/opens them.
- **A4 Malicious artifact provider**: supplies a crafted packet/HTML/batch/file to a victim's decrypt/import path (including legacy-format or legacy-array artifacts).
- **A5 Local path attacker**: influences filenames/titles later written to disk or packaged into a ZIP.
- **A6 Denial-of-service input**: supplies oversized, many-chunk, or structurally invalid artifacts, or artifacts requesting expensive KDF parameters within allowed ranges.
- **A7 Credential/endpoint attacker (out of scope)**: compromises the host browser/OS, injects XSS, reads process memory, or intercepts key entry; in the v4 setting this includes a virtual camera, malicious extension, or an agent controlling the human's browser session.
- **A8 Remote autonomous agent/scraper/multimodal model (v4 target adversary)**: attempts to read/decrypt a v4 packet, or to act on the human's behalf, without possessing the offline card, colors, or passphrases. The v4 gate is designed against this adversary under the stated assumptions; it is not an AI detector and provides no guarantee if the agent obtains the factors or controls the human's device.
- **A9 Card copier/thief (v4)**: photographs, copies, or otherwise exfiltrates a Prism Card or its code. The card is a bearer credential; any such copy defeats the possession factor for that share unless the other per-human factors remain unknown.
- **A10 Quorum insider/colluder (v4)**: a single human holding k cards, or k cooperating cardholders. k-of-n shares are, by design, sufficient to recover the CEK; the format does not prove distinct personhood, identity, liveness, or non-collusion.
- **A11 Coerced or observed cardholder (v4, out of scope)**: physically coerces or observes a human entering colors, passphrase, and card code. No duress, liveness, or side-channel protection is claimed.

## Mitigations and Guarantees

### Human Wall (v4): a human gate, not proof of humanity

v4 is an opt-in single-packet/quorum format (`tri-color-cipher/v4`, gate `prism-seal-human-gate/v1`); v3 remains the default for ordinary packets, batches, files, and export pages. v4 is rejected by batch envelopes, bare packet arrays, migration, and rotation.

- **Key separation**: each v4 packet generates a random 32-byte content encryption key (CEK). The payload is encrypted with AES-GCM-256 under the CEK; the CEK is split with Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) into `total` (1–16) shares with threshold `threshold` (1..total). Each share is wrapped with AES-GCM-256 (per-share 12-byte `wrapIv`; 48-byte `wrappedShare` = 32-byte share + 16-byte tag) under a per-share KEK derived by Argon2id or PBKDF2-SHA256 from that human's three colors, optional passphrase, and Prism Card secret (`base64(cardSecret)` in the v4 key material), with a per-share 32-byte salt. KDF bounds match v3; mixed Argon2id/PBKDF2 shares are allowed. Aggregate gate budgets: Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations; PBKDF2 `Σ(iterations) ≤ 64,000,000` (the PBKDF2 budget is not binding under the current ≤16-share × 2,000,000 per-share maximum of 32,000,000).
- **Per-share credentials**: every share has its own three colors, optional passphrase, and offline Prism Card (20-byte/160-bit CSPRNG secret; `hasPassphrase` is per share, not top-level). Card codes are Crockford Base32 with a 20-bit CRC32 typo checksum (not a security check), formatted as `PSPC1-` + 9 groups of 4 (50 chars with hyphens). The card ID (`PC-` + 32-bit hash prefix) and 12 swatches are public derivations for labels/visual verification, not additional secret material.
- **Possession factor**: under the assumptions above, a remote agent that lacks the offline card, colors, and passphrases cannot derive any share KEK from the packet alone; a card code is a 160-bit secret, but it is a **bearer credential** if photographed, copied, or exfiltrated. The card HTML/JSON and QR contain the full secret; keep them offline. The CLI stdout summary never prints the code.
- **Threshold reconstruction**: decryption requires any k valid shares; the implementation tries each supplied credential only against its targeted share index and performs at most one KDF per distinct supplied index (no all-shares KDF loop). Fewer than k valid shares leave the CEK unrecoverable under the standard Shamir model; with k valid shares, the first k by index reconstruct the CEK via Lagrange interpolation at 0. The GF(2^8) implementation is directly written and has not been formally verified or independently audited.
- **Surface derivation**: `mixedColor` is derived from the CEK, `packetSalt`, and `iv` (`SHA-256("PrismSeal:v4:surface|" + CEK + "|" + packetSalt + "|" + iv)`, channels `48 + (byte % 112)`), so it requires the CEK and therefore the required human factors. It is not a cheap verifier for one share and is bound by the payload AAD rather than recomputed at decryption.
- **Error behavior**: a missing card on a 1-of-1 packet reports `A Prism Card is required to decrypt this v4 packet.`; a missing required passphrase reports `A passphrase is required for this v4 packet.`; wrong card/passphrase/colors or tampered share on 1-of-1 gives a generic failure. On a multi-share packet, insufficient valid shares report `Not enough valid human shares to decrypt this v4 packet (k of n required).`, or the quorum card-required message if a supplied credential had no card; payload failure after k valid shares is generic. Structural validation errors can be more specific.
- **Quorum is not identity**: k-of-n means k valid shares, not k distinct living humans. One human holding k cards/passphrases can clear the gate; k cardholders can collude by design. Labels and gate metadata (threshold/total, KDF parameters, passphrase modes, wrap material) are public and authenticated — do not put secrets in labels.
- **No L4 presence hardware**: v4.0.0 has no WebAuthn/passkey, hardware-wallet/secure-element, biometric, or liveness check. Optional browser QR scanning (vendored `jsQR` 1.4.0) is local-only card-code entry, not liveness; manual entry is always available. JavaScript gates and user-agent checks are not security boundaries. No claim is made that "AI can never decrypt".
- **Workbench handling**: the active Prism Card is kept only in page memory (not `localStorage`); refreshing/closing the page or clearing the card requires re-generating or re-importing. Card import accepts a pasted code or `.json/.html/.htm/.txt` file (2 MiB limit). Single-card v4 uses the active card + sidebar colors/passphrase/KDF and decrypts in the Decrypt panel; quorum encrypt requires 2–16 complete participants (three colors + card code each; optional label/passphrase; sidebar KDF for all shares) and threshold 1..complete participants; quorum decrypt renders one row per share and submits rows with all three colors. The UI passes credentials to the shared core; it does not add an independent security layer.

### Confidentiality of plaintext

- **v3**: Argon2id default (m=19456 KiB, t=2, p=1; memory 19456–262144 KiB, t 2–10, p 1–4) or explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), optional passphrase, fresh random 32-byte salt and 12-byte IV per packet/file, AES-GCM-256. A passive observer without colors + passphrase must run the KDF and AES-GCM verification per candidate.
- **v4**: a random 32-byte CEK per packet; payload AES-GCM-256 with random 12-byte IV and payload AAD; CEK split by Shamir over GF(2^8) into 1–16 shares and each share AES-GCM-wrapped under its human's KDF-derived KEK (colors + optional passphrase + 160-bit Prism Card secret). A passive observer with the packet but without k valid human share factors cannot derive the CEK or plaintext (under the stated assumptions and the unverified GF(2^8) implementation). The card secret is a bearer credential, and a compromised/coerced human or device is out of scope.
- **v2 (legacy)**: PBKDF2-HMAC-SHA256 with 600,000 default iterations (600,000–2,000,000), 32-byte salt, AES-GCM-256. No passphrase, no Argon2id. Decrypt-compatible only; migrate to v3.
- **File mode (v3)**: metadata (title, filename, MIME type, timestamp) is encrypted in record 0; each chunk is a separate AES-GCM record under the same file key with a unique nonce counter. The public header contains only KDF parameters, random salt/IV, derived surface colors, packet ID, and chunk size.
- **v1 (legacy)**: confidentiality is **not** relied on for new data. Public `triFingerprint` + `mixedColor` collapse the search space to thousands of candidates in reproduced samples. v1 decrypts only for compatibility.

### Passphrase handling

- A passphrase is optional (NFC-normalized, ≤ 1024 characters); empty or omitted means `hasPassphrase: false`. `hasPassphrase` is authenticated in packet/file AAD and enforced for batch consistency. Decrypting a passphrase-protected single packet or file without a passphrase fails immediately with a "requires a passphrase" error; a passphrase-protected batch fails the batch-MAC check with the generic batch failure message. When `hasPassphrase` is false, any supplied passphrase is ignored.
- **v4**: `hasPassphrase` is per share (`gate.shares[i].hasPassphrase`), authenticated in both the share wrap AAD and the payload AAD; there is no top-level v4 passphrase mode. A required passphrase is enforced for that share; supplying a passphrase for a share with `hasPassphrase: false` has no effect. A missing passphrase on a 1-of-1 packet gives the explicit passphrase-required error; on a multi-share packet it reduces valid shares and surfaces as the insufficient-shares error (or the card-required error if a credential lacked a card). Share passphrase modes may differ within one quorum.
- The passphrase is part of the key material and the v3 batch MAC key domain; it is never stored in artifacts. Its strength matters: weak passphrases may be brute-forced, and colors alone remain ~2^69.42.
- All packets in a v3 batch share one passphrase mode; mixed modes are rejected. Batch splitting and rotation preserve the passphrase policy or apply the requested new passphrase.

### Order-independent key behavior

Colors are normalized and sorted into a canonical set before key derivation. Different permutations of the same three colors decrypt identically; any different color set fails AES-GCM authentication. The optional passphrase is normalized with Unicode NFC, so canonically equivalent strings derive the same key. In v4, each share's colors and passphrase are canonicalized independently, so one human's input order does not matter.

### Integrity and authenticity

- **v3 AAD** is a JSON array binding version, KDF name and parameters, passphrase mode, title, timestamp, surface, packet ID, and IV (plus chunk size, record kind/index/isFinal for files). AES-GCM authenticates it with the ciphertext. Changing any bound field fails decryption.
- **Structured AAD** avoids ambiguities from separators in titles or filenames.
- **v3 batch MAC**: HMAC-SHA256 (key derived by PBKDF2 with 600,000 iterations from joined colors, skeleton, and passphrase; random 32-byte `batchSalt`) over batch title, timestamp, count, `batchId`, KDF policy key, passphrase mode, and ordered packet IDs. Adding, removing, or reordering packets, changing batch metadata, changing the KDF policy across all packets, or flipping the passphrase mode invalidates it. Verification runs before packet decryption. Bare v2/v3 packet arrays are rejected so the MAC cannot be bypassed by re-wrapping packets; arrays of signed batch envelopes are validated and MAC-verified per envelope.
- **v3 file records**: each record authenticates header fields, kind, index, and `isFinal`; the nonce is derived from the base IV XOR record counter (meta 0, data `1 + index`). Reordering, duplicating, truncating, appending, or removing the final record is rejected, as is a missing metadata or data record.
- **v4 AAD and wrapping**: share wrap AAD binds `packetId`, gate schema, threshold, total, share index/label, KDF name/salt/parameters, `hasPassphrase`, and `wrapIv`; the payload AAD binds version, title, createdAt, packetId, packetSalt, IV, surface fields, gate schema/threshold/total, and every share descriptor in index order (including every `wrappedShare`). `wrappedShare` is not in its own wrap AAD (it is the GCM ciphertext) but is committed by the payload AAD. Changing threshold/total/schema, KDF parameters, labels, passphrase modes, `wrappedShare`, `wrapIv`, `packetSalt`, IV, surface, packetId, title, timestamp, or payload invalidates share unwrapping and/or payload authentication; malformed changes may fail structural validation first. Each share must decrypt to exactly 32 bytes and tampered shares are ignored; duplicate share indexes are skipped.
- **Prism Card formatting**: card generation uses the Web Crypto CSPRNG; code parsing validates prefix, length, alphabet, and checksum; the checksum only detects typos. Card page generation HTML-escapes label, ID, and code and emits no scripts; QR SVG generation uses vendored `qrcode-generator`. The card HTML/JSON/QR contain the secret by design and must remain offline.
- **Legacy v1 AAD** remains unchanged for compatibility (`TriColorCipherAAD|<mixedColor>|<title>`). Legacy v2 AAD and batch MAC remain as documented in [SCHEMA.md](./SCHEMA.md).

### Artifact generation and rendering

- **Export pages** validate the packet before building CSS/HTML. Only strict `#RRGGBB` colors are interpolated into CSS; all text fields are escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, and U+2029. v3 pages inline the vendored Argon2id runtime and render the passphrase field only when `hasPassphrase` is true; v2 pages carry a legacy migration note and v1 pages a legacy warning. Crafted metadata with HTML/CSS/script payloads is rejected (tested).
- **v4 export pages** validate the v4 packet (including the gate and share descriptors) before generating HTML/CSS; title, share labels, timestamps, and IDs/fields are escaped and embedded JSON is escaped. They inline the Argon2id runtime and a v4 decrypt runtime, render one credential section per share (`data-share-index`) with colors, optional passphrase, and Prism Card code inputs, and process all shares locally; no external assets or QR libraries are loaded. Wrong/insufficient credentials show local status text; the card code is not embedded in the page. The card page and v4 export page stay self-contained, so host-page XSS or a malicious extension remains out of scope.
- **ZIP**: entry names are sanitized and traversal segments (`..`, `.`, empty, absolute) are rejected; UTF-8 filename flags (bit 11) are set in local and central headers; name/size/count limits are enforced; the 4 GiB format limit is guarded.
- **Downloads**: filenames are sanitized; Windows device names are prefixed; leading/trailing dots and repeated dots are removed/neutralized; CLI `--pages-dir` enforces path containment.
- **File output**: all commands that write files refuse to overwrite existing outputs unless `--force` is provided, using exclusive-create (`wx`) writes where possible; batch page writes pre-check all targets and enforce directory containment. Decrypted file metadata rejects path separators/control characters and passes the filename through `sanitizeFilename` before return or write-back.
- **Release artifacts**: SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`) can detect tampered downloads when the expected signing key is trusted out of band. This is not an independent audit.

### Resource and downgrade protection

- KDF parameters are validated before derivation: v3 Argon2id memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism; v3 PBKDF2 fallback 600,000–2,000,000 iterations; v4 each share uses the same v3 KDF bounds plus aggregate gate budgets (`Σ(m×t) ≤ 16,000,000` KiB-iterations for Argon2id; `Σiterations ≤ 64,000,000` for PBKDF2, currently non-binding because 16 shares × 2,000,000 = 32,000,000); v2 600,000–2,000,000; v1 100,000–2,000,000. v3/v4 KDF parameters are bound in AAD, so tampering with them fails authentication. v4 decryption performs at most one KDF per distinct supplied credential/share index, not an all-shares loop.
- Salt/IV/ciphertext lengths are strictly validated; base64 must be canonical padded base64.
- Size and cost limits:

  | Artifact | Limit |
  | --- | --- |
  | v3 single packet | ciphertext ≤ 64 MiB; plaintext ≤ 64 MiB − 16 bytes (UTF-8) |
  | v4 single/quorum packet | 1–16 shares; threshold 1..total; labels ≤ 64 chars; each share KDF within v3 bounds; Argon2id gate `Σ(m×t) ≤ 16,000,000` KiB-iterations; PBKDF2 gate `Σiterations ≤ 64,000,000` (≤ 32,000,000 reachable with ≤16 shares × 2,000,000); `wrappedShare` 48 bytes; `packetSalt` 32 bytes; `iv`/`wrapIv` 12 bytes; ciphertext ≤ 64 MiB; plaintext ≤ 64 MiB − 16 bytes (UTF-8) |
  | Prism Card | 20-byte/160-bit secret; code 50 chars with hyphens (32 payload + 4 checksum after `PSPC1`); card HTML/JSON/QR contain the secret and must stay offline |
  | v3 batch envelope | 1–20 items; Argon2id `Σ(m×t) ≤ 1,000,000` KiB-iterations or PBKDF2 `Σiterations + 600,000 ≤ 32,000,000` |
  | v3 `.pseal` file | plaintext ≤ 16 GiB and ≤ 16,384 chunks × `chunkSize` (`chunkSize` 64 KiB–4 MiB, default 1 MiB); header/metadata ≤ 16 KiB; streaming |
  | v2 packet / batch | PBKDF2 600,000–2,000,000 iterations; 1–50 items; 32,000,000 combined iterations |
  | v2 `.pseal` file | ≤ 64 MiB; 16 KiB header/metadata; single in-memory payload |
  | v1 packet / batch | iterations 100,000–2,000,000 (default 210,000); 1–200 items; 50,000,000 combined iterations |
  | Text source input | parse limit 100 MiB (CLI reads size-checked; stdin incrementally bounded) |

- CLI reads are size-checked before loading.
- v3 is the default for new ordinary packets, batches, and files; v4 is opt-in for single/quorum packets only. Unknown versions and mixed-version batches are rejected. Bare packet arrays are accepted only for legacy v1 packets; bare v2/v3/v4 packet arrays are rejected. v4 packets are rejected by batch envelopes, `encryptBatchItems`, migrate, and rotate, with clear errors; there are no v4 `.pseal` files. Arrays of signed batch envelopes are accepted with ≤200 total packets, duplicate-packet rejection, and aggregate PBKDF2/Argon2id work budgets so multi-part outputs can be re-imported without unbounded KDF cost.
- Legacy formats remain decryptable for compatibility, but v2/v1 lack the passphrase and Argon2id protections. Version and KDF fields are authenticated, so an attacker cannot silently rewrite a v3 artifact into a valid legacy artifact without knowing the keys; however, recipients can still be socially engineered into importing a separately crafted legacy artifact, and legacy artifacts remain readable under their old credentials. Prefer v3 and treat legacy notes as migration reminders; use `migrate` or `rotate` to move to v3.
- Key rotation: `rotateCollection` requires the old colors and old passphrase (for v3), verifies source MACs, and re-encrypts as v3 with fresh randomness under the new colors/passphrase. Rotation does not erase old ciphertext copies or revoke old credentials. v4 inputs are rejected by `migrateCollection`/`rotateCollection`; changing v4 factors requires decrypting with the required human shares and creating a new v4 packet.

## Threats and Residual Risks

| Threat | Status | Notes |
| --- | --- | --- |
| Offline guessing of three-color secret | Partially mitigated | v3 requires Argon2id (default) or PBKDF2 per guess and removes cheap public verifiers; the three-color set still has ~2^69.42 entropy. The optional v3 passphrase adds a fourth secret; its strength matters. v4 additionally requires the 160-bit Prism Card secret per share, but v4's surface is derived from the CEK and requires the full human factors; weak colors/passphrases still matter. Use a strong passphrase for high-value or long-lived secrets, or a conventional key manager. |
| v1 public metadata leakage | Known critical in v1 | Preserved only for compatibility. New secrets use v3; old exported pages cannot be retroactively protected. |
| v2 legacy lacks passphrase/Argon2id | Known legacy limitation | v2 remains decrypt-compatible; migrate or rotate to v3. |
| XSS via packet metadata in export page | Mitigated for v3/v2/v1 builder | Validate + escape; browser smoke covers normal flows; metadata injection tests cover hostile input. |
| Host-page XSS or malicious extension | Out of scope | Can capture colors, passphrase, and plaintext; no client-side cipher can protect a compromised endpoint. |
| Path traversal in ZIP / CLI output | Mitigated | Sanitizer + ZIP path guard + CLI containment check + overwrite guard. |
| Tampering with title/timestamp/surface/KDF/passphrase mode | Mitigated in v3 (and v2) | Structured AAD + strict validation; v1 lacks the same binding strength. |
| Batch add/remove/reorder/metadata tampering | Mitigated in v3 and v2 | `batchMac` HMAC authenticates title, timestamp, count, ordered packet IDs, and batchId (v3 also binds the KDF policy and passphrase mode); v1 batches are legacy and have no MAC. |
| File chunk reorder/truncate/append/missing final | Mitigated in v3 | Per-record AAD binds kind/index/isFinal; nonce counter; final-record and trailing-byte checks. v2 is a single-tag whole-file container. |
| DoS via attacker-supplied KDF cost or giant inputs | Limited | Bounded KDF parameters, base64/length limits, source limits, batch/file limits, chunk cap. In-memory helpers still permit memory pressure at maximum sizes; pure-JS Argon2id at high memory can be slow. |
| File metadata leakage | Mitigated for v3/v2 `.pseal` content | Metadata encrypted; file size, record count/chunk size, and on-disk timestamps remain observable. |
| Lost colors or passphrase | Not supported by design | No escrow or recovery. Rotation requires the old credentials. |
| Local endpoint compromise / XSS on origin / malicious extensions / keylogger | Out of scope | No client-side cipher can protect a compromised endpoint or key input. |
| Side channels / formal proof | Not claimed | WebCrypto primitives + pure-JS vendored Argon2id; no formal proof, no constant-time JS audit, no secure memory wiping. Pure-JS Argon2id performance, memory use, and side-channel properties differ from native implementations. |
| Large-file memory exhaustion | Limited | Streaming APIs avoid buffering whole files; browser/CLI memory still bounds practical size. In-memory helpers hold the entire file. 16 GiB is a format limit, not a guarantee of device capacity. |
| Release impersonation | Partially mitigated | Ed25519 + SHA-256 manifest tooling exists; the signing key must be trusted out of band. Not a substitute for an independent audit. |
| Downgrade to legacy formats | Limited by authenticated versioning and recipient policy | AAD binds version; bare v2/v3 packet arrays are rejected; recipients should prefer v3 and treat legacy notes as migration reminders. Legacy artifacts still decrypt, so user policy matters. |
| v4: remote autonomous agent/model without offline card/colors/passphrases | Addressed only under stated assumptions | A v4 packet gives such an agent no card secret, colors, or passphrases; the gate holds only while those factors stay offline and the agent cannot coerce the human. It is not an AI detector or proof of humanity; an agent given the factors or controlling the device can decrypt. |
| v4: Prism Card photographed/copied/stolen | Not protected (bearer credential) | The card code is a 160-bit bearer secret; any copy defeats the possession factor for that share unless the other per-human factors remain unknown. Replace the card and re-encrypt. The checksum only detects typos. |
| v4: card code guessing | Strongly infeasible | 20 random bytes from the platform CSPRNG (~2^160); card ID and swatches are public derivations and do not weaken the secret. |
| v4: one human holding k cards or k colluding cardholders | Not protected by design | k-of-n is a threshold of valid shares, not distinct humans. Distribute one card/passphrase per person and protect against collusion; the format has no identity, liveness, or revocation proof. |
| v4: lost card/passphrase | Not recoverable | No escrow/recovery. A quorum may still decrypt if k other valid shares exist; a 1-of-1 packet is unrecoverable. No card revocation mechanism exists. |
| v4: coerced human / shoulder surfing / virtual camera / compromised device | Out of scope | No duress, liveness, biometric, or hardware binding. A compromised OS/browser/extension/keylogger/virtual camera or an AI controlling the human's session can capture entered factors and plaintext. |
| v4: Prism Card/QR vendor code and UI scan path | Not independently audited | Vendored qrcode-generator 2.0.4 and jsQR 1.4.0 are not audited by PrismSeal; workbench QR scanning processes canvas frames locally with jsQR (no upload path in PrismSeal code, camera permission/secure context required), but a virtual camera or malicious host page/extension is outside the guarantee. The active card is page-memory-only (not localStorage). Manual entry and card-file import remain available. |
| v4: public gate metadata/label leakage | Partially mitigated | threshold/total, labels, KDF parameters/salts, passphrase modes, wrapIv, wrappedShare, packetSalt, IV, surface, packetId, and title/createdAt are public and authenticated. Labels may reveal participant names; put no secrets in them. |
| v4: tampering gate schema/threshold/total/share descriptors/KDF/labels/passphrase modes/wrap material/payload | Mitigated | Structural validation plus share wrap AAD and payload AAD (which commits to every wrappedShare). Some malformed edits fail validation before crypto; payload tampering after k valid shares is a generic failure. |
| v4: fewer than k valid shares | Mitigated | CEK cannot be reconstructed from fewer than k valid shares under Shamir (implementation not formally verified); error text reveals only that fewer than k valid shares were supplied, while threshold/total are public. |
| v4: HSM/hardware-bound presence or liveness check | Not implemented | L4 (WebAuthn PRF/passkeys, hardware wallet/secure element, biometrics/liveness) is roadmap only. JS gates and UA checks are not security boundaries. |
| v4: KDF/DoS via shares or high costs | Limited | ≤16 shares, per-share v3 KDF bounds, aggregate gate budgets, and per-credential KDF work (no all-shares loop on decrypt). Pure-JS Argon2id at high memory can still be slow; in-memory helpers can still pressure memory at maximum packet sizes. |
| v4: GF(2^8) sharing / AAD / Prism Card implementation defects | Unverified | Direct implementation, internal tests only; no formal verification or independent audit of Shamir/GF(2^8), wrapping, card parsing, QR integration, or export/UI paths. |

## Validation Evidence

- `npm test` — core, export page, ZIP, file container, CLI, v3, v4 (Prism Card, single/quorum, tamper, scope rejection, simulated export pages), Argon2id vector, and release tests (see CI for the latest count).
- `npm run validate` — legacy integration validation.
- `npm run smoke:browser` — headless browser flow for single, batch, decrypt, and file modes plus the Human Wall UI path (Prism Card generation/download/import and typo rejection; v4 single encrypt/decrypt/export; 2-of-3 quorum encrypt/decrypt/exports; missing/wrong card and insufficient-share rejections; v4 routing/scope limits), as covered by the current smoke script/CI.
- `npm run build` — static page build.
- `npm run release:verify` — SHA-256 manifest and Ed25519 verification for a release artifact set (when release metadata is present).
- Manual and exploratory probes recorded in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) (v2-era internal review): v1 preimage enumeration, path traversal, export-page injection, KDF downgrade acceptance, ZIP UTF-8 flags, missing UI import.

## Non-Goals

- Replacing audited enterprise secret management or password managers
- Server-side identity, access control, audit logging, key escrow, or recovery
- Hiding ciphertext length or traffic analysis (record sizes, chunk count, file size, and on-disk timestamps remain visible)
- Protecting secrets from a compromised browser/OS/extension or keylogger
- Providing a formal security proof, constant-time guarantees, secure memory wiping, or third-party certification
- Claiming that vendored code (`@noble/hashes` subset) or internal review substitutes for an independent audit
- v4: proving that a decryptor is a human, detecting AI agents, or guaranteeing that "AI can never decrypt"
- v4: liveness/biometric verification, WebAuthn/passkeys, hardware-wallet/secure-element binding, or remote attestation (future roadmap, not implemented)
- v4: identity proof, distinct-person enforcement, revocation, escrow/recovery, duress protection, or protection from a coerced human, card theft/copying, or a compromised device/virtual camera
- v4: batches, `.pseal` files, migration, or rotation (v4 is single/quorum packets only)
