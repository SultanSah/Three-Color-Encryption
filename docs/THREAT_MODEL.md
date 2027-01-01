# Threat Model

## Scope and Method

This document defines what PrismSeal protects, what it explicitly does not protect, and which mitigations exist in the v2 codebase (commit range beginning at `812b918`). It is a design-level threat model, not a substitute for an independent security audit. Evidence for the audit findings is in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md).

## Assets

1. **Plaintext** of packets, batches, exported pages, and `.pseal` files.
2. **Color secret** — the unordered set of three distinct 24-bit color values.
3. **KDF output and AES key material** — ephemeral, in-memory derived secrets.
4. **File metadata** — filename, MIME type, title, timestamp for `.pseal` containers.
5. **Integrity of artifacts** — packets, batch envelopes, exported pages, ZIP archives, `.pseal` containers.
6. **Local filesystem and browser session** — output paths, downloaded filenames, generated HTML.

## Trust Boundaries and Assumptions

- The user's browser or local Node.js runtime is trusted to execute the shared core and WebCrypto/PBKDF2/AES-GCM correctly.
- The source code and release artifacts are trusted as delivered; this release does not add release signing (listed as future work).
- The three color values are chosen by the user and kept out of public artifacts. They are assumed to have enough unpredictability for the intended lifetime of the secret.
- The local machine, browser extensions, clipboard, and terminal are not protected against compromise.
- GitHub Pages serves only static files; it never receives plaintext or keys.

## Adversary Capabilities Considered

- **A1 Passive observer**: reads public packets, batch JSON, exported HTML, `.pseal` bytes, repository files, and page traffic.
- **A2 Offline attacker**: can enumerate color candidates offline against captured ciphertext artifacts.
- **A3 Active tamperer**: can modify JSON fields, ciphertext bytes, headers, ZIP names, or exported-page HTML before a victim imports/opens them.
- **A4 Malicious artifact provider**: can supply a crafted packet/HTML/batch/file to a victim's decrypt/export path.
- **A5 Local path attacker**: can influence filenames/titles that are later written to disk or packaged into a ZIP.
- **A6 Denial-of-service input**: can supply oversized or structurally invalid artifacts.

## Mitigations and Guarantees

### Confidentiality of plaintext

- **v2**: PBKDF2-HMAC-SHA256 with 600,000 default iterations and 32-byte salt, AES-GCM-256 with random 12-byte IV per artifact. A passive observer without the color set must perform PBKDF2 and AES-GCM verification per candidate.
- **File mode**: content and file metadata (filename, MIME type, title, timestamp) are encrypted inside the AES-GCM payload. The public `.pseal` header contains only KDF parameters, random salt/IV, derived surface colors, and a public packet ID.
- **v1 (legacy)**: confidentiality is **not** relied on for new data. Public `triFingerprint` + `mixedColor` collapse the search space to thousands of candidates in reproduced samples. v1 decrypts only for compatibility.

### Order-independent key behavior

Colors are normalized and sorted into a canonical set before key derivation. Different permutations of the same three colors decrypt identically; any different color set fails AES-GCM authentication.

### Integrity and authenticity

- **v2 AAD** is a JSON array binding packet/file version context, title, timestamp, surface, packet ID, and iteration count. AES-GCM authenticates it with the ciphertext. Changing any bound field fails decryption.
- **Structured AAD** avoids ambiguities from `|` characters in titles/filenames.
- **Legacy v1 AAD** remains unchanged for compatibility (`TriColorCipherAAD|<mixedColor>|<title>`).
- **Batch consistency**: v2 batch validation requires a non-empty packet array, matching packet versions, `itemCount === packets.length`, bounded item counts, and valid IDs/titles/colors. Legacy v1 batch metadata is validated but its old metadata weakness remains.

### Artifact generation and rendering

- **Export pages** validate the packet before building CSS/HTML. Only strict `#RRGGBB` colors are interpolated into CSS, all text fields are escaped, and embedded JSON escapes `<`, `>`, `&`, line/paragraph separators. Crafted metadata with HTML/CSS/script payloads is rejected (tested).
- **ZIP**: entry names are sanitized and traversal segments (`..`, `.`, empty, absolute) are rejected; UTF-8 filename flags (bit 11) are set in local and central headers; name/size/count limits are enforced.
- **Downloads**: filenames are sanitized; Windows device names are prefixed; leading/trailing dots and repeated dots are removed/neutralized; CLI `--pages-dir` enforces path containment.
- **File output**: all commands that write files refuse to overwrite existing outputs unless `--force` is provided, using exclusive-create (`wx`) writes where possible; batch page writes pre-check all targets and enforce directory containment. Decrypted file metadata rejects path separators/control characters and passes the filename through `sanitizeFilename` before return or write-back.

### Resource and downgrade protection

- KDF iterations validated before derivation: v2 range 600,000–2,000,000; v1 range 100,000–2,000,000.
- Salt/IV/ciphertext lengths are strictly validated; base64 must be canonical padded base64.
- Text packet ciphertext limit 64 MiB; source parse limit 100 MiB; v2 batch limit 50 items and 32,000,000 combined PBKDF2 iterations (legacy v1: 200 items / 50,000,000 iterations); file limit 64 MiB; header/metadata limit 16 KiB. CLI reads are size-checked before loading and stdin is incrementally bounded.
- Unknown versions are rejected. v1 is not accepted for encryption by default.
- UI file import enforces size limits; CLI reports clear errors.

## Threats and Residual Risks

| Threat | Status | Notes |
| --- | --- | --- |
| Offline guessing of three-color secret | Partially mitigated | v2 removes cheap public verifier; three-color set still has ~2^69.42 entropy. For high-value/long-lived secrets use an additional secret in a future version or a conventional high-entropy key manager. |
| v1 public metadata leakage | Known critical in v1 | Preserved only for compatibility. New secrets use v2; old exported pages cannot be retroactively protected. |
| XSS via packet metadata in export page | Mitigated for v2/v1 builder | Validate + escape; browser smoke covers normal flows; metadata injection tests cover hostile input. |
| Path traversal in ZIP / CLI output | Mitigated | Sanitizer + ZIP path guard + CLI containment check + overwrite guard. |
| Tampering with title/timestamp/surface/iterations | Mitigated in v2 | AAD + strict validation; v1 lacks the same binding strength. |
| DoS via attacker-supplied KDF cost or giant inputs | Limited | Bounded iterations, base64/length limits, source limits, batch/file limits. In-memory limits still permit memory pressure at maximum sizes. |
| File metadata leakage | Mitigated for `.pseal` content | Metadata encrypted; file size/on-disk timestamps remain observable. |
| Local endpoint compromise / XSS on origin / malicious extensions | Out of scope | No client-side cipher can protect a compromised endpoint or key input. |
| Lost colors / recovery | Not supported by design | No escrow, recovery, or key rotation flow. |
| v1 tampering/batch metadata | Legacy limitation | v1 remains decrypt-only; migrate and rotate. |
| Batch metadata tampering / add/remove/reorder | Mitigated in v2 | `batchMac` HMAC authenticates title, timestamp, count, ordered packet IDs, and batchId; wrong colors or tampering fail before packet decryption. Bare v2 packet arrays are rejected so the MAC cannot be bypassed by re-wrapping packets. v1 batches and v1 arrays remain legacy. |
| Denial via many expensive KDF runs | Limited | Batch item count ≤ 50 and combined PBKDF2 work ≤ 32,000,000 iterations; source/input sizes pre-checked in CLI and bounded in core. |
| Formal proof / side-channel resistance | Not claimed | Uses WebCrypto primitives; no formal proof or constant-time JS audit. |

## Validation Evidence

- `npm test` — core, export page, ZIP, file container, and CLI tests (35 tests at the time of the audit; see CI for the latest count).
- `npm run validate` — legacy integration validation.
- `npm run smoke:browser` — headless browser flow for single, batch, decrypt, and file modes.
- Manual/exploratory probes recorded in [ANALYSIS-2027-01.md](./ANALYSIS-2027-01.md): v1 preimage enumeration, path traversal, export-page injection, KDF downgrade acceptance, ZIP UTF-8 flags, missing UI import.

## Non-Goals

- Replacing audited enterprise secret management or password managers
- Server-side identity, access control, audit logging, key escrow, or recovery
- Hiding ciphertext length or traffic analysis
- Protecting secrets from a compromised browser/OS/extension or keylogger
- Providing a formal security proof or third-party certification
