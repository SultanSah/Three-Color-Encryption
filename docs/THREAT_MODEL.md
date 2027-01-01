# Threat Model

## Scope and Method

This document defines what PrismSeal protects, what it explicitly does not protect, and which mitigations exist in the v3 codebase (package version 3.0.0). It is a design-level threat model, **not** a substitute for an independent security audit. **No independent third-party security audit has been performed**; the v2-era analysis in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md) is an internal review/self-assessment. See [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) for the cryptographic design and [SCHEMA.md](./SCHEMA.md) for formats.

## Assets

1. **Plaintext** of packets, batches, exported pages, and `.pseal` files.
2. **Color secret** — the unordered set of three distinct 24-bit color values.
3. **Optional passphrase (v3)** — a fourth secret, never stored in artifacts.
4. **KDF output and AES key material** — ephemeral, in-memory derived secrets.
5. **File metadata** — filename, MIME type, title, timestamp for `.pseal` containers.
6. **Integrity of artifacts** — packets, batch envelopes, exported pages, ZIP archives, `.pseal` containers, and release artifacts.
7. **Local filesystem and browser session** — output paths, downloaded filenames, generated HTML.

## Trust Boundaries and Assumptions

- The user's browser or local Node.js runtime is trusted to execute the shared core, WebCrypto, and the vendored Argon2id implementation correctly and to protect in-memory secrets. There are no npm runtime dependencies; Argon2id is vendored MIT-licensed source (`vendor/noble-hashes/`, bundled into `shared/argon2-runtime.js`).
- Source code and release artifacts are trusted as delivered. The repository includes SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`); verifying a release requires trusting the expected signing key out of band. Signing authenticates artifact integrity and provenance, not code correctness or the absence of vulnerabilities.
- The three color values and the optional passphrase are chosen by the user and kept out of public artifacts. They are assumed to have enough unpredictability for the intended lifetime. The color set has ~2^69.42 entropy; passphrase strength is the user's responsibility.
- The local machine, browser extensions, clipboard, terminal, and process memory are not protected against compromise. There is no secure memory wiping.
- GitHub Pages serves only static files; it never receives plaintext, colors, passphrases, or keys.
- Self-contained export pages run inline scripts from the page itself and load no external resources; XSS in the host page or a malicious extension can capture entered colors, passphrases, and plaintext.

## Adversary Capabilities Considered

- **A1 Passive observer**: reads public packets, batch JSON, exported HTML, `.pseal` bytes, repository files, and page traffic.
- **A2 Offline attacker**: enumerates color/passphrase candidates offline against captured ciphertext artifacts.
- **A3 Active tamperer**: modifies JSON fields, ciphertext bytes, headers, chunk records, ZIP names, or exported-page HTML before a victim imports/opens them.
- **A4 Malicious artifact provider**: supplies a crafted packet/HTML/batch/file to a victim's decrypt/import path (including legacy-format or legacy-array artifacts).
- **A5 Local path attacker**: influences filenames/titles later written to disk or packaged into a ZIP.
- **A6 Denial-of-service input**: supplies oversized, many-chunk, or structurally invalid artifacts, or artifacts requesting expensive KDF parameters within allowed ranges.
- **A7 Credential/endpoint attacker (out of scope)**: compromises the host browser/OS, injects XSS, reads process memory, or intercepts key entry.

## Mitigations and Guarantees

### Confidentiality of plaintext

- **v3**: Argon2id default (m=19456 KiB, t=2, p=1; memory 19456–262144 KiB, t 2–10, p 1–4) or explicit PBKDF2-HMAC-SHA256 fallback (600,000–2,000,000 iterations), optional passphrase, fresh random 32-byte salt and 12-byte IV per packet/file, AES-GCM-256. A passive observer without colors + passphrase must run the KDF and AES-GCM verification per candidate.
- **v2 (legacy)**: PBKDF2-HMAC-SHA256 with 600,000 default iterations (600,000–2,000,000), 32-byte salt, AES-GCM-256. No passphrase, no Argon2id. Decrypt-compatible only; migrate to v3.
- **File mode (v3)**: metadata (title, filename, MIME type, timestamp) is encrypted in record 0; each chunk is a separate AES-GCM record under the same file key with a unique nonce counter. The public header contains only KDF parameters, random salt/IV, derived surface colors, packet ID, and chunk size.
- **v1 (legacy)**: confidentiality is **not** relied on for new data. Public `triFingerprint` + `mixedColor` collapse the search space to thousands of candidates in reproduced samples. v1 decrypts only for compatibility.

### Passphrase handling

- A passphrase is optional (NFC-normalized, ≤ 1024 characters); empty or omitted means `hasPassphrase: false`. `hasPassphrase` is authenticated in packet/file AAD and enforced for batch consistency. Decrypting a passphrase-protected single packet or file without a passphrase fails immediately with a "requires a passphrase" error; a passphrase-protected batch fails the batch-MAC check with the generic batch failure message. When `hasPassphrase` is false, any supplied passphrase is ignored.
- The passphrase is part of the key material and the v3 batch MAC key domain; it is never stored in artifacts. Its strength matters: weak passphrases may be brute-forced, and colors alone remain ~2^69.42.
- All packets in a v3 batch share one passphrase mode; mixed modes are rejected. Batch splitting and rotation preserve the passphrase policy or apply the requested new passphrase.

### Order-independent key behavior

Colors are normalized and sorted into a canonical set before key derivation. Different permutations of the same three colors decrypt identically; any different color set fails AES-GCM authentication. The optional passphrase is normalized with Unicode NFC, so canonically equivalent strings derive the same key.

### Integrity and authenticity

- **v3 AAD** is a JSON array binding version, KDF name and parameters, passphrase mode, title, timestamp, surface, packet ID, and IV (plus chunk size, record kind/index/isFinal for files). AES-GCM authenticates it with the ciphertext. Changing any bound field fails decryption.
- **Structured AAD** avoids ambiguities from separators in titles or filenames.
- **v3 batch MAC**: HMAC-SHA256 (key derived by PBKDF2 with 600,000 iterations from joined colors, skeleton, and passphrase; random 32-byte `batchSalt`) over batch title, timestamp, count, `batchId`, KDF policy key, passphrase mode, and ordered packet IDs. Adding, removing, or reordering packets, changing batch metadata, changing the KDF policy across all packets, or flipping the passphrase mode invalidates it. Verification runs before packet decryption. Bare v2/v3 packet arrays are rejected so the MAC cannot be bypassed by re-wrapping packets; arrays of signed batch envelopes are validated and MAC-verified per envelope.
- **v3 file records**: each record authenticates header fields, kind, index, and `isFinal`; the nonce is derived from the base IV XOR record counter (meta 0, data `1 + index`). Reordering, duplicating, truncating, appending, or removing the final record is rejected, as is a missing metadata or data record.
- **Legacy v1 AAD** remains unchanged for compatibility (`TriColorCipherAAD|<mixedColor>|<title>`). Legacy v2 AAD and batch MAC remain as documented in [SCHEMA.md](./SCHEMA.md).

### Artifact generation and rendering

- **Export pages** validate the packet before building CSS/HTML. Only strict `#RRGGBB` colors are interpolated into CSS; all text fields are escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, and U+2029. v3 pages inline the vendored Argon2id runtime and render the passphrase field only when `hasPassphrase` is true; v2 pages carry a legacy migration note and v1 pages a legacy warning. Crafted metadata with HTML/CSS/script payloads is rejected (tested).
- **ZIP**: entry names are sanitized and traversal segments (`..`, `.`, empty, absolute) are rejected; UTF-8 filename flags (bit 11) are set in local and central headers; name/size/count limits are enforced; the 4 GiB format limit is guarded.
- **Downloads**: filenames are sanitized; Windows device names are prefixed; leading/trailing dots and repeated dots are removed/neutralized; CLI `--pages-dir` enforces path containment.
- **File output**: all commands that write files refuse to overwrite existing outputs unless `--force` is provided, using exclusive-create (`wx`) writes where possible; batch page writes pre-check all targets and enforce directory containment. Decrypted file metadata rejects path separators/control characters and passes the filename through `sanitizeFilename` before return or write-back.
- **Release artifacts**: SHA-256 manifest and Ed25519 signing/verification tooling (`npm run release:verify`) can detect tampered downloads when the expected signing key is trusted out of band. This is not an independent audit.

### Resource and downgrade protection

- KDF parameters are validated before derivation: v3 Argon2id memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism; v3 PBKDF2 fallback 600,000–2,000,000 iterations; v2 600,000–2,000,000; v1 100,000–2,000,000. v3 KDF parameters are also bound in AAD, so tampering with them fails authentication.
- Salt/IV/ciphertext lengths are strictly validated; base64 must be canonical padded base64.
- Size and cost limits:

  | Artifact | Limit |
  | --- | --- |
  | v3 single packet | ciphertext ≤ 64 MiB; plaintext ≤ 64 MiB − 16 bytes (UTF-8) |
  | v3 batch envelope | 1–20 items; Argon2id `Σ(m×t) ≤ 1,000,000` KiB-iterations or PBKDF2 `Σiterations + 600,000 ≤ 32,000,000` |
  | v3 `.pseal` file | plaintext ≤ 16 GiB and ≤ 16,384 chunks × `chunkSize` (`chunkSize` 64 KiB–4 MiB, default 1 MiB); header/metadata ≤ 16 KiB; streaming |
  | v2 packet / batch | PBKDF2 600,000–2,000,000 iterations; 1–50 items; 32,000,000 combined iterations |
  | v2 `.pseal` file | ≤ 64 MiB; 16 KiB header/metadata; single in-memory payload |
  | v1 packet / batch | iterations 100,000–2,000,000 (default 210,000); 1–200 items; 50,000,000 combined iterations |
  | Text source input | parse limit 100 MiB (CLI reads size-checked; stdin incrementally bounded) |

- CLI reads are size-checked before loading.
- v3 is the default for new packets, batches, and files. Unknown versions and mixed-version batches are rejected. Bare packet arrays are accepted only for legacy v1 packets; bare v2/v3 packet arrays are rejected. Arrays of signed batch envelopes are accepted with ≤200 total packets, duplicate-packet rejection, and aggregate PBKDF2/Argon2id work budgets so multi-part outputs can be re-imported without unbounded KDF cost.
- Legacy formats remain decryptable for compatibility, but v2/v1 lack the passphrase and Argon2id protections. Version and KDF fields are authenticated, so an attacker cannot silently rewrite a v3 artifact into a valid legacy artifact without knowing the keys; however, recipients can still be socially engineered into importing a separately crafted legacy artifact, and legacy artifacts remain readable under their old credentials. Prefer v3 and treat legacy notes as migration reminders; use `migrate` or `rotate` to move to v3.
- Key rotation: `rotateCollection` requires the old colors and old passphrase (for v3), verifies source MACs, and re-encrypts as v3 with fresh randomness under the new colors/passphrase. Rotation does not erase old ciphertext copies or revoke old credentials.

## Threats and Residual Risks

| Threat | Status | Notes |
| --- | --- | --- |
| Offline guessing of three-color secret | Partially mitigated | v3 requires Argon2id (default) or PBKDF2 per guess and removes cheap public verifiers; the three-color set still has ~2^69.42 entropy. The optional v3 passphrase adds a fourth secret; its strength matters. Use a strong passphrase for high-value or long-lived secrets, or a conventional key manager. |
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

## Validation Evidence

- `npm test` — core, export page, ZIP, file container, CLI, v3, Argon2id vector, and release tests (see CI for the latest count).
- `npm run validate` — legacy integration validation.
- `npm run smoke:browser` — headless browser flow for single, batch, decrypt, and file modes.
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
