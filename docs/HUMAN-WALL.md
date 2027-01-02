# Human Wall (人类气闸) — PrismSeal v9.1.0 "Prism Atelier / 极简工坊"

## Status

The Human Wall is an **opt-in** PrismSeal human-gate design. **PrismSeal v9.1.0 "Prism Atelier / 极简工坊"** is the current release (latest stable baseline **v9.0.0 "Quorum Gate / 阈值工作台"**) and is a **UI/UX redesign only**: the live workbench uses the minimal Atelier design (slim topbar, usage-first three-step guide, compact key dock/console, 10 collapsed `<details class="spec-details">` technical-prose blocks, minimal footer) with all 147 existing IDs, 6 tab order, controls, WebAuthn flows, and v3–v8 behavior unchanged. The **v9.0.0 baseline** delivered the full browser workbench flow for **v6 Quorum Stream files** (k-of-n card encrypt controls + generalized `.pseal` import/decrypt for v6), the `validateQuorumFileSetup` core validator, and a repeatable invariant verification harness, while leaving the v8/v7/v6/v5/v4 formats and the v3 default intact. It builds on **v8.0.0 "Prism Policy Stream / 棱镜策略流"** (OR-of-threshold policy streaming files), **v7 "Prism Policy / 棱镜条款"** (OR-of-threshold policy packets), **v6 "Quorum Stream"** (k-of-n quorum streaming files), **v5 "Human Wall 2.0"** (optional per-share **WebAuthn Passkey PRF** on top of v4's factors: three colors + optional passphrase + offline Prism Card secret), and **v4** (Prism Card + Shamir quorum):

- **v8 policy stream file** (`tri-color-file/v8`, magic `PRISMSEALFILEv8\n`, policy schema `prism-policy/v1`): Prism Policy extended from packets to streaming `.pseal` files — a **disjunction (OR) of 1–8 threshold clauses** over **1–16 human shares** (≤64 clause-member slots, every human referenced at least once). Each human's v8 KEK (three colors + optional passphrase + required Prism Card + optional passkey PRF) is derived once; each clause independently Shamir-splits the same random 32-byte CEK over GF(2^8) into threshold-of-members 32-byte sub-shares, wrapped AES-GCM-256 with a fresh `wrapIv` and v8 clause AAD; metadata/data records are AES-GCM-256 encrypted once under the CEK with v8 chunk AAD binding the full public header, policy, wrapped shares, human descriptors, salt/IV/surface, chunk size, kind, index, and `isFinal`. Any one satisfied clause unlocks the file (0-PRF card-only clauses work). Public header ≤64 KiB, encrypted metadata ≤16 KiB, up to 16 GiB / 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB). Supported by core (`createFileEncryptorV8`/`createFileDecryptorV8`/`parseFileHeaderV8`/`encryptPolicyFileBytes`), CLI (`encrypt-file --format v8` / `decrypt-file --credential-file`), and the browser workbench (Prism Policy file encrypt controls + Human Wall policy-file decrypt). **v8 is file-only**: no v8 packet, batch, migrate/rotate, rotation, resumable path, or export page.
- **v7 policy packet** (`tri-color-cipher/v7`, policy schema `prism-policy/v1`): a **disjunction (OR) of 1–8 threshold ceremony clauses** over **1–16 human shares** (≤64 clause-member slots). A single 2-of-3 clause is classic quorum; multiple clauses express alternatives, fallback paths, or role+quorum recipes (for example `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`). For each clause, the same random 32-byte CEK is independently Shamir-split over GF(2^8) (AES polynomial `0x11b`) into `m` 32-byte member sub-shares with threshold `t`; each sub-share is wrapped AES-GCM-256 under that human's v7 KEK (colors + optional passphrase + Prism Card secret + optional passkey PRF, derived once per supplied human). The payload is encrypted **once** under the CEK; clauses wrap only CEK sub-shares (not copies of the ciphertext). Any one clause whose threshold of member shares is supplied unlocks the packet; combining shares across different clauses does not reconstruct the CEK. Supported by the core, CLI (`encrypt --format v7` / `decrypt --credential-file`), self-contained v7 export pages, and the browser workbench (Prism Policy composer + quorum/policy decrypt). v7 is **packet-only**: no v7 files, batch, migrate/rotate, or rotation.
- **v5 packet** (`tri-color-cipher/v5`, gate schema `prism-seal-human-gate/v2`): single packets and k-of-n quorum packets. Supported by the core, CLI, v5 export pages, and the browser workbench (v4 + v5 quorum packets; v5 quorum supports a per-participant Passkey PRF checkbox).
- **v5 streaming file** (`tri-color-file/v5`, magic `PRISMSEALFILEv5\n`): a single human share only (threshold 1 of 1), with three colors + Prism Card + optional passphrase + optional passkey. Unchanged in v7/v8.
- **v6 streaming file** (`tri-color-file/v6`, magic `PRISMSEALFILEv6\n`): a **k-of-n quorum file** — one container holds 1–16 human shares with threshold 1..total, per-share colors/optional passphrase/required Prism Card/optional passkey, Shamir-split CEK, v6 key-material/AAD/surface/`fileId` domains, encrypted metadata, and per-record v6 chunk AAD binding the full gate. **v6 has a full browser workbench since 9.0.0** (k-of-n card `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` encrypt; generalized `#quorumPolicyFileInput` import/decrypt; `validateQuorumFileSetup` validates setup before any WebAuthn; any k valid shares unlock; PRFs only for filled passkey rows; k card-only rows decrypt with 0 PRFs; restored-file download with textarea empty). The v6 format is unchanged in v7/v8/v9; CLI/core remain available; there is no v6 export-page format, batch, migrate/rotate, rotation/re-wrap, or resumable/seekable path, and the v6 UI buffers chunks in a Blob for download.
- **v4 packets** (`tri-color-cipher/v4`, gate schema `prism-seal-human-gate/v1`) remain fully decryptable; their Prism Card semantics are unchanged.
- **v3 remains the default** for ordinary packets, batches, `.pseal` files, `migrate`, `rotate`, and `rotate-file`. v4/v5/v7 packets are not the default and are not accepted by batch, `migrate`, or `rotate`; `rotate-file` accepts only v2/v3 containers and rejects v5, v6, and v8. There is no v4/v5/v7 packet batch or migration/rotation path, no v7 file format, v5 files remain single-share only, and v6/v8 files have no rotation, migration, or resumable/seekable variant; v8 is file-only with no packet/export-page path.

A Human Wall packet/file is a "human gate": a possession-and-knowledge (and, with a passkey share, a user-verification) ceremony around a random content key. It is **not** a mathematical proof of humanity, liveness detection, or an AI detector.

**No independent third-party cryptographic or security audit has been performed for v1–v9**, and there is no formal proof of the Prism Policy access-structure construction, cross-clause share independence, v6/v8 header/record binding, or v8 chunk/AAD binding. The repeatable `scripts/verify-invariants.mjs` harness (`npm run verify:invariants`) is testing, not an independent audit or formal proof. The repository's release signing and SHA-256 manifest tooling authenticate artifact integrity/provenance; they do not prove that this design or implementation is secure or that its claims hold. See [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md), [SCHEMA.md](./SCHEMA.md), and [THREAT_MODEL.md](./THREAT_MODEL.md) for exact details. The v9.1.0 Atelier redesign adds no cryptographic/format/API/CLI surface and is likewise not independently audited or formally verified.

## 1. Vision: a human gate in an AI-agent era

Software agents can read, search, summarize, call APIs, operate browsers, and act on a human's behalf at machine speed. That creates a practical question for people and institutions: **which secrets and releases should require a person with factors that were never uploaded anywhere?**

The Human Wall is PrismSeal's answer. Every v5 packet, v5/v6/v8 streaming file, and v7 Prism Policy packet encrypts its payload with a fresh random 256-bit content encryption key (CEK). For v5/v6 the CEK is split into k-of-n shares; for v7/v8 Prism Policy the **same CEK is independently Shamir-split once per policy clause**, so any one clause whose threshold of member shares is supplied reconstructs it. Each human share is wrapped under that human's own three colors, optional passphrase, offline Prism Card secret, and — when enabled for that share — a 32-byte PRF output released by a WebAuthn passkey after user verification. A single-card v5 packet or v5 file is 1-of-1. A k-of-n quorum packet or v6 quorum file needs any k valid human shares to reconstruct the CEK; a v7/v8 policy needs any one satisfied clause. Nothing about the card, colors, passphrases, or PRF output is stored in the packet/file; only the passkey **descriptor** (credential ID, 32-byte evaluation salt, RP ID) is public. For v7/v8, the policy structure itself (clause ids/labels/thresholds/members) and human descriptors are also public and authenticated; v8 also puts the wrapped shares and policy structure in a public header of up to 64 KiB, while v7 keeps them in the packet.

The intended effect is narrower than "AI can never decrypt". Under the assumptions below, a purely remote autonomous agent or scraper that does not possess the offline card, the human's colors/passphrases, and cannot obtain a matching PRF from the passkey has no practical way to recover the CEK from the packet alone. When a passkey share is used, the browser also requires a user gesture and the authenticator's user verification (PIN/biometric); this is a stronger presence signal than a static card code, but it is still **not** proof of a unique living human. It is a human-ceremony speed bump and a possession/verification boundary.

### What v9.1.0 is

| Property | v9.1.0 |
| --- | --- |
| Product version | PrismSeal 9.1.0 "Prism Atelier / 极简工坊" (2027-01-02), a UI/UX-only redesign; latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台" |
| UI presentation (v9.1.0) | Obsidian Prism / Atelier minimal page: near-black obsidian `#05060a`, warm ivory text, rose/mint/azure/champagne accents, system-only fonts, inline SVG hero prism, no external fonts/CDNs/assets; slim topbar + `使用方法` / `工作台` / `安全边界` anchors + GitHub, hero “三色为钥。/ 人为闸。/ 光为证。”, 2 CTAs, 3 trust chips, LIVE PREVIEW `#previewPanel`, three-step `#how-to` (01 设钥 / 02 加封 / 03 共享), compact key dock/console, 10 collapsed `<details class="spec-details">` blocks, minimal footer. All 147 existing IDs, 6 tab order, controls, v3–v8 functionality, and WebAuthn flows unchanged; technical prose collapsed, not deleted; visible initial copy ~1,023 chars / 348 CJK (browser-smoke budget ≤1,100 / ≤380) |
| Packet versions | `tri-color-cipher/v7` (Prism Policy; policy schema `prism-policy/v1`) supported; `tri-color-cipher/v5` (single or k-of-n quorum) and `tri-color-cipher/v4` unchanged/decrypt-compatible; no v8 packet |
| File versions | `tri-color-file/v8` (Prism Policy Stream; policy schema `prism-policy/v1`) — introduced in 8.0.0; `tri-color-file/v6` (k-of-n quorum; full workbench UI since 9.0.0) and `tri-color-file/v5` (single share) unchanged/decrypt-compatible; v3 default |
| Gate/policy schema | `prism-policy/v1` for v7/v8; `prism-seal-human-gate/v2` for v5/v6, `prism-seal-human-gate/v1` for v4 |
| Human factors | Three colors + optional per-human passphrase + offline Prism Card (160-bit secret) + optional per-human WebAuthn Passkey PRF factor (same factors as v5) |
| Quorum / policy | v5/v6: Shamir secret sharing over GF(2^8); 1–16 shares; threshold 1..total; passkey optional per share. **v7/v8: OR of 1–8 threshold clauses over 1–16 humans (≤64 member slots), each clause an independent Shamir split of the same CEK with per-clause duplicate-factor guard when threshold>1; any one clause whose threshold of member shares is supplied unlocks the artifact; clauses may share humans; every human 1..N must be referenced at least once** |
| Default format | v3 remains the default for ordinary packets, batches, `.pseal` files, `migrate`, `rotate`, and `rotate-file` |
| v5 packet scope | Single packets, quorum packets, standalone export pages, CLI; web workbench single v5 packets with passkey PRF (card-only v5 single via CLI/core), **v4 + v5 quorum packets** (v5 per-participant WebAuthn PRF), v7 Prism Policy packets, v8 policy files, and v5 single-share files |
| v5 file scope | Streaming `.pseal` containers (`tri-color-file/v5`), single human share only (threshold=1, total=1), three colors + Prism Card + optional passphrase + optional passkey — unchanged |
| v6 file scope | Streaming `.pseal` containers (`tri-color-file/v6`), **k-of-n quorum** (1–16 shares, threshold 1..total; CLI requires ≥2 participant files and explicit `--threshold`; workbench requires ≥2 complete participants and threshold 1..count), three colors + optional passphrase + Prism Card + optional passkey per share; full workbench UI since 9.0.0 (k-of-n v6 file controls `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` + generalized `#quorumPolicyFileInput` `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered for Blob download); header JSON ≤ 64 KiB; metadata encrypted; up to 16 GiB / 16,384 chunks; no export page/batch/migrate/rotate/rotation/re-wrap/resumable path |
| v7 policy scope | **Packets only** (`tri-color-cipher/v7`): 1–8 clauses, 1–16 humans, ≤64 clause-member slots, per-human KDF bounds/aggregate budgets; policy definition JSON via CLI `--policy-file` and UI `#policyText`; self-contained v7 export pages; CLI `encrypt --format v7` / `decrypt --credential-file`; Web UI Prism Policy packet composer + quorum/policy decrypt. No v7 files, batch, migrate/rotate, rotation, resumable path, or passkey JSON download |
| v8 file scope | **Files only** (`tri-color-file/v8`): same policy schema/rules; per-human v8 KEKs; per-clause independent Shamir splits of the CEK; clause-member wrap AAD; v8 chunk AAD binding the full header/policy/humans/record fields; public header ≤64 KiB; encrypted metadata ≤16 KiB; 16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB (default 1 MiB); CLI `encrypt-file --format v8 --participant-file ... --policy-file ...` / `decrypt-file --credential-file ...`; Web UI Prism Policy file controls (`#policyFileInput`, `#policyFileRunBtn`, `#policyFileStatus`) + Human Wall policy-file decrypt (`#quorumPolicyFileInput`). No v8 packet, export page, batch, migrate/rotate, rotation/re-wrap, or resumable path |
| UI scope | Workbench Prism Policy card keeps the v7 packet composer and adds v8 policy-file encrypt controls; the Human Wall k-of-n card adds the v6 file block (`#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus`; `validateQuorumFileSetup` before WebAuthn; ≥2 complete participants; threshold 1..count; fixed 1 MiB chunks; metadata title = selected file name; no active Prism Card; no v6 JSON/HTML export); the Human Wall multi-human/policy decrypt section handles **v4/v5 quorum packets, v6 quorum streaming files, v7 Prism Policy packets, and v8 policy files** via the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”; reads ≤65,556 header bytes; routes v6/v8 by magic; other files error directing v3/v5 to the File panel). v6/v8 rows/metadata, passkey PRF only for filled passkey rows, 0-PRF card-only rows/clauses, neutral normal-button prompt when passkey shares/humans exist, streaming decrypt to download with empty plaintext textarea, JSON/HTML packet source clears v6/v8 state and vice versa, replacement/invalid files re-render/clear rows/buttons, one shared Human Wall encrypt busy/source lock, snapshot verification across WebAuthn, and File panel redirects both v6 and v8 `.pseal` files (File panel still handles v3/v5/v2 single-share files). v6 has no file-mode panel encrypt/decrypt and no export page. The live workbench presents these unchanged flows in the v9.1.0 minimal Atelier layout; technical prose is collapsed into `<details class="spec-details">` blocks and preserved in these docs. |
| Not in v9.1.0 | v8 packets/export pages, v7 file containers, batch envelopes, `migrate`/`rotate`/rotation/re-wrap for v4/v5/v7 packets and v5/v6/v8 files, v5 quorum files (v6 is the quorum-file format), NOT/veto/time/ordered/weighted/hidden policies, policy signature/witness/audit log, policy evaluation beyond OR-of-threshold clauses, resumable/seekable v6/v8 files, v6 export page/batch/rotate-file/rotation/re-wrap, liveness/biometric gesture, attestation/trust policy, formal proof, independent audit |
| Legacy compatibility | v4 packets (`prism-seal-human-gate/v1`) remain decryptable; v5 packets and v5 single-share files remain unchanged; v6 quorum files, v7 Prism Policy packets, and v8 Prism Policy Stream files are format-unchanged; v3 remains default; v1/v2 decrypt/migrate compatibility unchanged |
| v9.0.0 baseline additions (unchanged in v9.1.0) | Full v6 quorum-file workbench UI (k-of-n file controls + generalized v6/v8 `.pseal` import/decrypt; state separation; shared busy/source-lock; snapshot verification), `validateQuorumFileSetup` core export (synchronous v6 quorum-file setup validation returning `{threshold, total, chunkSize}` without key derivation; `createFileEncryptorV6` shares the internal helper; CLI unchanged), and the repeatable invariant harness `scripts/verify-invariants.mjs` / `npm run verify:invariants` (run separately in CI/Pages/Release; v7/v8 truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards with exact-error checks, magic separation, v6/v8 multi-chunk tamper probes; not an independent audit or formal proof) |

### Compatibility matrix

| Artifact / operation | v3 | v4 | v5 | v6 | v7 | v8 |
| --- | --- | --- | --- | --- | --- | --- |
| Ordinary single packet | **Default / supported** | Not used for ordinary packets | Opt-in (`--format v5` / Human Wall) | Not used for ordinary packets | Opt-in Prism Policy (`--format v7` / Prism Policy composer) | — (no v8 packet) |
| Human-gate single packet | — | **Supported** (Prism Card) | **Supported** (Prism Card + optional passkey PRF) | — | **Supported** (prism-policy/v1 with 1 clause; passkey per human) | — (no v8 packet) |
| Human-gate quorum packet | — | **Supported** | **Supported** (passkey optional per share; core/CLI/export pages/UI) | — | **Supported** as multi-clause/multi-member policies (OR of threshold clauses; passkey per human; core/CLI/export pages/UI) | — (no v8 packet) |
| Batch envelope | **Default / supported** | **Rejected** | **Rejected** | **Rejected** (no v6 batch) | **Rejected** (no v7 batch) | **Rejected** (no v8 packet/batch) |
| Streaming `.pseal` file | **Default / supported** | No v4 file format | **Supported, single share only** (`tri-color-file/v5`) | **Supported, k-of-n quorum** (`tri-color-file/v6`); full workbench UI since 9.0.0 (k-of-n v6 file controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup`; no v6 export page) | No v7 file format (v7 is packet-only) | **Supported, Prism Policy Stream** (`tri-color-file/v8`); core/CLI + workbench Prism Policy file encrypt + Human Wall policy-file decrypt (shared generalized `.pseal` import since 9.0.0); header JSON ≤64 KiB; no v8 packet/batch/migrate/rotate/export page |
| Export HTML page | Supported | Supported | Supported (passkey rows need a pasted PRF; no WebAuthn on the page) | No v6 export-page format (v6 is `.pseal` only) | **Supported** (self-contained v7 page; passkey humans need a pasted PRF; no WebAuthn on the page) | No v8 export-page format |
| `migrate` | Target/verify | Rejected | Rejected | Rejected | Rejected | — (no v8 packet; file migration not supported) |
| `rotate` | Supported | Rejected | Rejected | Rejected | Rejected | — (no v8 packet; file rotation not supported) |
| `rotate-file` | Supported | — | Rejected (decrypt and re-encrypt manually) | Rejected (decrypt and re-encrypt manually) | — (v7 has no file format) | Rejected (decrypt, then re-encrypt with the desired participants and policy; keep them only when rotating colors/passphrases) |
| Prism Card | — | Required for every share | Required for every share; semantics unchanged | Required for every share; semantics unchanged | Required for every human used (card code per human row; no active card needed in UI composer) | Required for every human used (card code per human row; no active card needed in UI file encrypt) |

## 2. Why "Human Wall 2.0", "Quorum Stream", "Prism Policy", and "Prism Policy Stream"?

v4 established the core idea: a random CEK behind per-human shares, each requiring offline Prism Card possession plus the human's colors and optional passphrase, with a k-of-n threshold. v5 strengthens the *presence* layer and broadens the *artifact scope* without changing v3's default status; v6 "Quorum Stream" extends the same human gate to k-of-n streaming files:

- **Passkey PRF factor (optional, per share)**: the WebAuthn PRF extension lets a passkey-backed credential derive a 32-byte secret from a salt. The browser requires a user gesture and user verification (UV), so a share can additionally depend on an authenticator credential (often hardware-backed or platform-managed) and a local PIN/biometric approval. The PRF output is never stored; only the descriptor is stored so the verifier can re-invoke WebAuthn with the same credential and salt.
- **Origin-bound verification**: passkeys are bound to a WebAuthn RP ID (a hostname). The workbench only invokes `navigator.credentials.get` when the stored `rpId` equals `location.hostname`, and WebAuthn itself rejects `127.0.0.1` as an RP ID (use `localhost` or HTTPS). This is a real origin-binding property, not a UI check alone.
- **Streaming v5 files with a human share**: v5 extends the gate to chunked `.pseal` containers for a single human share (up to 16 GiB / 16,384 chunks), with each record authenticated and bound to the gate.
- **Quorum flexibility**: any participant share may or may not require a passkey; the gate still decrypts with any k valid shares. If a supplied passkey-required share lacks its PRF, it cannot be used, but other valid shares may still satisfy the threshold.
- **v6 quorum streaming files ("Quorum Stream")**: v6 extends chunked `.pseal` containers to k-of-n quorum: a single container holds 1–16 wrapped shares and a Shamir-split random CEK; any k valid shares decrypt. v6 uses its own key-material/AAD/surface/file-id domains (v6 share wrap AAD binds `fileId`; v6 chunk AAD binds the full gate and all passkey descriptors), a 64 KiB header bound so up to 16 large passkey descriptors fit, encrypted metadata, and the v3/v5 record framing/nonce/limits. v5 single-share files and v5 packets are unchanged; v6 files have a full workbench UI since 9.0.0 (k-of-n card encrypt controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered for Blob download).
- **Workbench quorum (v4 + v5)**: the browser workbench now creates/decrypts v4 and v5 k-of-n quorum packets. Any checked participant-row “Passkey PRF 用户验证（v5）” creates a fresh passkey for that participant at encrypt time (mixed passkey/card-only participants are allowed); none checked keeps v4. v5 passkey-requiring quorum packets require the explicit “使用 Passkey PRF 验证并解密” button; k card-only rows can still decrypt when threshold is met. The workbench also has a v6 quorum-file UI (k-of-n v6 file block + generalized `.pseal` import/decrypt; see 4.13).
- **v7 Prism Policy ("Prism Policy / 棱镜条款")**: a real organization rarely has only one "k of n" rule. It may want "2 of 3 board members OR chair + legal" — alternatives, fallback paths, or role+quorum recipes. Prism Policy generalizes the threshold to a **disjunction (OR) of 1–8 threshold ceremony clauses** over 1–16 human shares (≤64 clause-member slots; clauses may share humans; every human 1..N must be referenced at least once). Theoretically this is a **monotone access structure** expressed as a DNF of threshold gates (OR of AND/threshold clauses), related to known monotone access-structure secret sharing (Ito–Saito–Nishizeki / Benaloh–Leichter style threshold-DNF constructions); Prism Policy is a project-specific rule system integrating that theory with Human Wall factors (per-human colors, passphrase, Prism Card, optional WebAuthn PRF), not a claim to have invented secret sharing. Each clause independently Shamir-splits the **same** random CEK over GF(2^8) into member sub-shares; each sub-share is wrapped under that human's v7 KEK (derived once per supplied human). Unlike "multi-encrypt the payload per clause", only the CEK sub-shares are wrapped per clause — the payload is encrypted **once**. Any one clause whose threshold of member shares is supplied reconstructs the CEK; shares from different clauses are not combinable (independent random polynomials; clause id/order/member positions are bound in AAD). The workbench adds a **Prism Policy composer** (reusing the quorum rows and KDF selector; policy JSON validated before any WebAuthn; no active Prism Card needed) and extends the quorum decrypt section to v4/v5/v7. v7 is packet-only: no v7 files/batch/migrate/rotate. Policy structure, human/clause labels, thresholds, members, passkey descriptors, `policyId`, and packet title/`createdAt` are public and authenticated; `policyId` is a public identifier derived from the normalized policy and bound in AAD, not a key verifier, not a signature, and not recomputed synchronously at decryption. There is no NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, and no formal proof or independent audit. A single human holding enough cards/passkeys for a clause can satisfy it; the per-clause duplicate guard (threshold > 1) is a creation-time misconfiguration check, not proof of distinct people.

- **v8 Prism Policy Stream ("Prism Policy Stream / 棱镜策略流")**: v8 extends Prism Policy from packets to streaming `.pseal` files. The policy schema and rules are unchanged from v7 (OR of 1–8 threshold clauses over 1–16 human shares, ≤64 clause-member slots, every human referenced at least once, per-clause duplicate guard when threshold>1). Each human's v8 KEK is derived once from the v8 key material; each clause independently Shamir-splits the same random 32-byte CEK over GF(2^8) into threshold-of-members 32-byte sub-shares; each sub-share is wrapped with AES-GCM-256 using a fresh `wrapIv` and the v8 clause AAD binding `fileId`/`policyId`/policy/clause/human fields. Metadata and data records are encrypted once under the CEK with record nonce from header IV + counter and v8 chunk AAD binding the complete public header (policy structure, all wrapped shares, human descriptors, salt/IV/surface, chunk size) plus record kind/index/`isFinal`; any one satisfied clause unlocks the file, 0-PRF card-only clauses work, and cross-clause shares are not combinable. v8 uses its own key-material/AAD/surface/`fileId`/`policyId` domains, a public header ≤64 KiB (no filename/title/MIME/`createdAt`), encrypted metadata ≤16 KiB, 16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB. It is supported by core streaming APIs (`parseFileHeaderV8`, `createFileEncryptorV8`, `createFileDecryptorV8`, `encryptPolicyFileBytes`), CLI (`encrypt-file --format v8` + `--policy-file`, `decrypt-file --credential-file`), and the workbench (Prism Policy file encrypt controls and Human Wall policy-file decrypt). v8 is **file-only**: no v8 packet/export page/batch/migrate/rotate/re-wrap/resumable path.

**Honest boundary up front:** a synced passkey may be replicated across devices by the platform/provider; a local agent can invoke WebAuthn and ask the user to approve; authenticator/OS/browser compromise, malicious extensions, a photographed Prism Card, coercion, or a human handing over their PRF/card/passphrase can break the gate. WebAuthn user verification is authenticator-local and provides no liveness; there is no attestation verification or authenticator trust policy. "Human Wall 2.0"/"Prism Policy"/"Prism Policy Stream" is a stronger ceremony, not a proof of unique personhood.

## 3. Layers L0–L4

| Layer | Mechanism | Status in v9.1.0 |
| --- | --- | --- |
| **L0 — Base cryptography** | AES-GCM-256 payload; Argon2id default or explicit PBKDF2-HMAC-SHA256 fallback; structured AAD; strict schema and KDF budgets | **Implemented** (v3 primitives reused) |
| **L1 — Per-human knowledge** | Three canonical colors (~2^69.42 set entropy) plus an optional NFC-normalized passphrase per human share | **Implemented** (v3-style inputs; v4/v5 bind them per share) |
| **L2 — Offline possession** | Prism Card: random 20-byte (160-bit) secret encoded as a `PSPC1-…` card code; printable QR card and 12 verification swatches | **Implemented** (unchanged from v4) |
| **L3 — Human quorum / policy** | Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`) splits a random CEK into up to 16 shares; each share has its own wrapped share, KDF, label, optional passphrase, and optional passkey descriptor; any k valid shares reconstruct the CEK. v7/v8 generalize this to an OR of 1–8 threshold clauses (DNF of threshold gates) over 1–16 humans: each clause independently splits the same CEK, each clause-member share is individually wrapped, and any one satisfied clause unlocks the packet/file | **Implemented** for v4/v5 quorum packets, **v6 quorum files**, **v7 Prism Policy packets**, and **v8 Prism Policy Stream files**; extended by v5/v7/v8 per-share/per-human passkey |
| **L4 — Presence / user verification** | Optional per-share/per-human WebAuthn Passkey PRF: `navigator.credentials.create`/`get` with the PRF extension, 32-byte salt, `userVerification: "required"`, discoverable credential for create, RP ID origin binding | **Partially implemented** for v5 single/quorum packets, v5 single-share files, v6 quorum files (CLI/core PRF input + workbench v6 file encrypt/decrypt), v8 policy files (CLI/core PRF input + workbench file encrypt/decrypt), and the v5 quorum + **v7 Prism Policy** workbench packet flows; **optional per share/human**, required only if a used share has a passkey descriptor |
| **L4 — Attestation / liveness** | Hardware-wallet attestation, remote attestation, authenticator trust policy, camera liveness/biometric gesture | **Not implemented — roadmap only** |

**Important:** v5/v6/v7/v8 add an optional passkey PRF factor (a user-verification / credential factor), not a liveness check or attestation policy. The web camera QR scan (where available) remains a convenience for reading the printed card code, not a liveness or biometric check. JavaScript gates, user-agent checks, and UI-only ceremony are not security boundaries. Authenticators without PRF support fail clearly; synced passkeys may be copied by the platform; PRF output is not a guarantee of "one physical person".

## 4. How v5/v6/v7/v8 work

### 4.1 Factors and key hierarchy

1. Generate a random 32-byte **content encryption key (CEK)** for the packet (or v5/v6/v8 file).
2. Split the CEK with Shamir secret sharing into `gate.total` shares, threshold `gate.threshold` (for v5 files always 1 and 1; for v6 files threshold 1..total, with CLI requiring ≥2 participants and an explicit threshold; for v8 files each policy clause independently splits the same CEK into threshold-of-members sub-shares).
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

     where `C1<C2<C3` are the sorted canonical uppercase colors, `triSkeleton` is their 48-trit skeleton, `normalizePassphrase` is Unicode NFC (maximum 1024 characters; empty/omitted becomes `""`), `cardSecretBase64` is the standard base64 of the 20-byte Prism Card secret, and `prfBase64OrNull` is either the standard base64 of the 32-byte WebAuthn PRF output or JSON `null` when the share has no passkey. The KDF (Argon2id/PBKDF2) and its salt are the same v3/v4 KDF configuration. **v6 quorum files use the same layout with version `"v6"`** (see 4.10). **v7 Prism Policy packets use version `"v7"` and derive one KEK per human (not per clause), reused for every clause that human belongs to** (see 4.11).
   - Wrap the 32-byte share with AES-GCM-256 under that KEK, using `wrapIv` and the share wrap AAD. The stored `wrappedShare` is 48 bytes: 32-byte encrypted share plus the 16-byte GCM tag.
4. Generate a random 32-byte `packetSalt` and 12-byte payload/file `iv`.
5. Derive the public surface (`mixedColor`, `lightTone`, `darkTone`) from the CEK, `packetSalt`, and `iv` (see 4.4).
6. Compute `packetId` from the base64 `packetSalt` and `iv` (see 4.4).
7. Encrypt the UTF-8 plaintext with AES-GCM-256 under the CEK, using the payload `iv` and the payload AAD. `cipherText` is base64 ciphertext || 16-byte tag. For v5/v6 files, records use the CEK with derived nonces and chunk AAD (see 4.8 and 4.10).

**There is no top-level `kdf`, `hasPassphrase`, or `passkey` in a v5 packet or v5/v6 file.** KDF, passphrase mode, and passkey descriptor live per share under `gate.shares[i]`. The PRF output itself is never stored in the packet, exported HTML page, or v5/v6 file; only the descriptor `{credentialId, salt, rpId}` is stored (or `null` when the share has no passkey).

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

For the v5 file, the share wrap AAD uses `fileId` as the container identifier and the same gate/share fields; each record has its own `"chunk"` AAD (see 4.8). For v6 files, the domain tuple is `["PrismSealAAD","v6",context,...fields]`; the share wrap AAD is `["PrismSealAAD","v6","share",fileId,...same gate/share/passkey fields]` and each record has its own v6 `"chunk"` AAD (see 4.10).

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

`decrypt`/`decryptCollection`, the CLI, standalone export pages, and the web workbench support v5 single and quorum packets. The web workbench supports v5 single passkey packets, v5 single-share files, and **v4 + v5 quorum packets** (v5 quorum decrypt uses the explicit Passkey button for passkey-requiring packets; k card-only rows can decrypt without PRFs when threshold is met). Structural validation errors can be more specific than AEAD failures; cryptographic failures do not reveal which factor was wrong. v6 files use the analogous semantics described in 4.10 and report `File decryption failed...` for wrong factors/tampering.

### 4.6 Shamir secret sharing

The CEK is 32 bytes. Sharing treats each byte position independently as a polynomial over GF(2^8) with the AES irreducible polynomial (`0x11b`): the constant term is the CEK byte, and degrees 1..k−1 get random coefficients from the platform CSPRNG. Share `i` (for `i = 1..n`) is the polynomial evaluated at `x = i`. Any k distinct shares interpolate the polynomial at `x = 0` to recover the CEK; with k−1 or fewer shares, the missing coefficients remain uniformly random in the standard secret-sharing model. For `k = 1`, every share equals the CEK (there are no random coefficients), so any one share suffices by design. v5 packets, v6 quorum files, v4/v5 quorum packets, and v7 Prism Policy clauses use the same GF(2^8) routine; it has **not** been formally verified or independently audited. For v5 files, `k = n = 1` and the single wrapped share is the content key itself; for v6 files, `k` is 1..n over the 1–16 shares and the decryptor reconstructs the CEK from the first k valid shares by index. For v7 packets, each clause independently splits the same CEK into `m` member shares at `x = 1..m` with threshold `t` (fresh random coefficients per clause); the decryptor combines the first `t` unwrapped member shares of a satisfied clause by member position, and shares from different clauses are not combinable.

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

**v6 quorum streaming file** (`tri-color-file/v6`, magic `PRISMSEALFILEv6\n`): a chunked `.pseal` format with **1–16 human shares** in one container (gate schema `prism-seal-human-gate/v2`, `threshold` 1..total; the CLI requires at least two participant files and an explicit threshold). Each share has its own colors, optional passphrase, required Prism Card, and optional passkey descriptor/PRF. The public header contains `{version, gate, packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}`, with header JSON ≤ **64 KiB** (`MAX_V6_FILE_HEADER_BYTES`) so up to 16 large passkey descriptors fit; no filename/title/MIME/timestamp is public (encrypted metadata record plaintext ≤ 16 KiB). The CEK is wrapped as `total` Shamir shares (32 bytes each) under per-share v6 KEKs, with share wrap AAD using `fileId` and the full gate/share/passkey fields. Record framing, nonce derivation, metadata/data order, chunk limits, and empty-file behavior match v3/v5; the v6 chunk AAD binds `version`, `fileId`, `packetSalt`, `iv`, surface fields, `chunkSize`, the full gate (threshold/total and every share descriptor including `wrappedShare` and passkey fields), `kind`, `index`, and `isFinal`. Any k valid shares decrypt; the first k by index reconstruct the CEK. See 4.10 and [SCHEMA.md](./SCHEMA.md) for exact fields and CLI JSON.

### 4.9 v5 scope and rejection paths

- **Supported**: `encryptPacket(..., {version:"v5", ...})` (1-of-1), `encryptQuorumPacketV5(plainText, title, participants, {threshold?, ...})` (k-of-n), `decryptPacket`/`decryptCollection` for v5 singles and quorums, `buildExportPage` for v5, CLI `encrypt --format v5` / `decrypt` / `quorum-encrypt` (v5 auto-selected when any participant has `passkey`/`passkeyFile`; otherwise v4), `encrypt-file --format v5` / `decrypt-file` auto-detecting v5, the web workbench v4/v5 quorum and v5 single/file flows (see section 9), and the **v6 quorum file** core/CLI/workbench paths (4.10; workbench UI since 9.0.0).
- **Rejected**: v5 packets are rejected by `buildBatchEnvelope`, `validateBatchEnvelope`, `encryptBatchItems`/`encryptBatchText`, bare packet arrays (`resolvePacketCollection`), `migrateCollection`, and `rotateCollection`, each with a clear error. CLI `batch` rejects `--format v4/v5`; CLI `migrate`/`rotate` reject v4/v5 through the core. `rotate-file` rejects v5, v6, and v8 with a clear message and accepts only v2/v3. A v5 file header claiming a multi-share gate is rejected. There are no v5 batches, v5 quorum files (v6 is the separate quorum-file format), v5 migration/rotation, or v5 file rotation.
- **Card/passkey options are v5-only for files**: CLI `--card-code`/`--card-file`/`--passkey-file` on `encrypt-file` require `--format v5`; on `decrypt-file` they apply only to v5 containers and are rejected for v2/v3/v6/v8. `--credential-file` on `decrypt-file` applies to v6/v8 only. v6 factors come from participant/credential JSON.
- **No automatic downgrade/upgrade path**: to change v5/v6 factors, decrypt with the required human shares (and PRF) and create a new packet/file. Old ciphertext copies remain decryptable under the old factors until destroyed. v4 packets remain decryptable with their original factors; there is no automatic v4 → v5 or v5 file → v6 file upgrade.
- **Unknown versions and malformed gates** are rejected rather than guessed at.

### 4.10 v6 quorum streaming files (`tri-color-file/v6`)

**Format and limits.** A v6 `.pseal` container is a k-of-n quorum streaming file:

```text
magic "PRISMSEALFILEv6\n" (16 bytes)
4-byte big-endian header JSON length
header JSON:
  {version:"tri-color-file/v6",
   gate:{schema:"prism-seal-human-gate/v2", threshold, total, shares:[...]},
   packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}
records: each is 4-byte BE ciphertextLength + AES-GCM ciphertext (incl. 16-byte tag)
  record 0: metadata (kind "meta", index 0, isFinal false)
  records 1..N: data chunks (kind "data", index 0..N-1, isFinal true only on the last)
```

- **Shares and KDFs**: `total` is 1–16 and `threshold` is 1..total; `shares` has exactly `total` entries ordered by index 1..total. Each share carries `{index, label, kdf, hasPassphrase, wrapIv, wrappedShare, passkey}` with the same validation as a v5 share (per-share Argon2id/PBKDF2 bounds; aggregate gate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`; `wrapIv` 12 bytes; `wrappedShare` 48 bytes; passkey descriptor or `null`). Mixed KDFs and mixed passkey/card-only shares are allowed. Core accepts 1–16 participants; the **CLI v6 encrypt-file requires at least 2 participant files and an explicit `--threshold`**.
- **Duplicate-factor guard**: when `threshold > 1`, v4/v5/v6 quorum creation rejects reusing the same Prism Card secret or identical human factor material across participants (e.g. accidentally passing the same participant file/card twice), with a clear error. Threshold-1 quorums and distinct cards sharing colors/passphrase remain allowed. This prevents an easy misconfiguration that would silently collapse k-of-n to one person's factors, but it does not prove distinct humans.
- **Header bound**: the public header JSON is limited to **64 KiB** (`MAX_V6_FILE_HEADER_BYTES`), enough for up to 16 large passkey descriptors; this is a deliberate difference from v5's 16 KiB header cap. The header carries the complete gate (including every wrapped share, KDF salt/parameters, label, passphrase mode, and passkey descriptor) but **no filename, title, MIME type, or createdAt**; those live in the encrypted metadata record (plaintext ≤ 16 KiB).
- **Crypto parameters and limits**: `packetSalt` is 32 random bytes (standard base64), `iv` is 12 random bytes, each KDF salt is 32 bytes, the CEK is 32 random bytes, and each Shamir share is 32 bytes. Plaintext is 0–16 GiB, additionally bounded by 16,384 data chunks × `chunkSize`; `chunkSize` is 64 KiB–4 MiB (default 1 MiB). An empty file has one empty final data record.

**v6 domain separation.**

- Key material (per share; Argon2id or PBKDF2 with that share's KDF and salt, `dkLen = 32`):

  ```text
  JSON.stringify(["PrismSeal:key-material","v6",...canonicalColors,triSkeleton,
                  normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])
  ```

- AAD builder: `JSON.stringify(["PrismSealAAD","v6",context,...fields])`.
- Surface: `SHA-256("PrismSeal:v6:surface|" + rawCEK + "|" + rawPacketSalt + "|" + rawIV)` (raw bytes with ASCII `|` separators; first three digest bytes map to `48 + (byte % 112)` per channel, uppercase `#RRGGBB`; `lightTone`/`darkTone` are presentation-only `mixWithWhite(mixedColor, 0.28)` / `mixWithBlack(mixedColor, 0.5)`).
- `fileId` = first 16 lowercase hex characters of `SHA-256("PrismSeal:v6:file-id|" + base64(packetSalt) + "|" + base64(iv))`; `packetId` equals `fileId`. It is an identifier derived from public randomness, not a key verifier.

**Share wrapping (v6).** The file's random 32-byte CEK is split with Shamir secret sharing over GF(2^8) (AES polynomial `0x11b`, same implementation/caveats as v4/v5; shares 1..total, threshold k; for k=1 every share equals the CEK) into 32-byte shares. For each share, derive the v6 KEK from the v6 key material with that share's KDF, then wrap the 32-byte share with AES-GCM-256 using the per-share random 12-byte `wrapIv` and the v6 share wrap AAD:

```json
["PrismSealAAD","v6","share",fileId,gate.schema,gate.threshold,gate.total,share.index,share.label,...kdfAadFields,share.hasPassphrase,share.wrapIv,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null]
```

where `kdfAadFields` reuse the v3 layout (`[name,salt,memoryKiB,iterations,parallelism,null]` for Argon2id; `[name,salt,null,iterations,null,null]` for PBKDF2) and `share.wrappedShare` is omitted from its own wrap AAD (it is the GCM ciphertext) but is committed by every chunk AAD.

**Record framing, nonce, and chunk AAD (v6).** Record 0 is metadata (`kind "meta"`, index 0, `isFinal false`) whose plaintext is validated UTF-8 JSON `{title, filename, mimeType, createdAt}` (≤ 16 KiB). Records 1..N are data chunks (`kind "data"`, index 0..N-1; `isFinal true` only on the last). Framing is a 4-byte big-endian ciphertext length followed by AES-GCM ciphertext+tag. The nonce is the 12-byte base IV with its last 4 bytes XORed with the big-endian record counter (meta 0; data `1 + index`), matching v3/v5. Every record's AAD is:

```json
["PrismSealAAD","v6","chunk","file",version,fileId,packetSalt,iv,mixedColor,lightTone,darkTone,chunkSize,...gate fields,kind,index,isFinal]
```

where `version` is `"tri-color-file/v6"`, `gate fields` is `[schema, threshold, total, [[share.index, share.label, ...kdfAadFields, share.hasPassphrase, share.wrapIv, share.wrappedShare, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null], ...]]` in index order, and stored base64 strings are used as-is. Each record therefore commits to the full header, every share's parameters/wrapped share/passkey descriptor, and its own kind/index/isFinal; changing the header, gate, wrapped shares, descriptors, or chunk metadata breaks authentication (malformed changes may fail structural validation first). Truncation, reordering, duplication, trailing data, and missing final records are rejected by the record/final-record checks.

**Decryption and failure behavior (v6).** `createFileDecryptorV6(header, colors, options)` requires human credentials: `options.credentials` as an array (or a single credential built from `colors` and `options`). Each credential targets `shareIndex`; a missing `shareIndex` defaults to 1 only when `gate.total === 1`, and multi-share files require it. Credentials are tried only against their targeted share (already-unwrapped indexes are skipped); a missing card/passphrase/passkey or wrong factors are recorded and decryption continues with the rest. Explicit errors:

- No credentials: `A v6 human-gate file requires human credentials.`
- Single share (`total === 1`): missing card → `A Prism Card is required to decrypt this v6 file.`; missing required passphrase → `A passphrase is required to decrypt this v6 file.`; missing passkey → `Passkey verification is required to decrypt this v6 file.`; credentialId mismatch → the core's explicit `Passkey credentialId does not match this share.` (single-share path). Wrong card/colors/passphrase/PRF or tampered share → generic `File decryption failed. Check that the three colors, passphrases, Prism Cards, and passkey verifications match the container and it has not been modified.`
- Multi-share: if fewer than k shares unwrap and any supplied credential lacked a card → `A Prism Card is required for each human share of this v6 file.`; otherwise if a passkey-required share was supplied without a passkey → `Passkey verification is required for one or more human shares of this v6 file.`; otherwise (or after wrong credentials) → `Not enough valid human shares to decrypt this v6 file (k of n required).` A malformed/missing `shareIndex` or malformed credential can surface its structural error when no share unwrapped.
- Once at least k shares unwrap, the decryptor takes the **first k valid shares by index** (sorted ascending), reconstructs the 32-byte CEK via Shamir/Lagrange, and decrypts records under the CEK; a reconstructed key that is not 32 bytes fails explicitly, and wrong keys or record tampering produce the generic `File decryption failed...` message.
- A passkey-required share is only needed if it is among the k shares used: supplying k other valid (card-only) shares can decrypt successfully without any PRF, and supplying missing-passkey credentials for an unused share does not block decryption. Extra malformed credentials are ignored once k valid shares are available.

**Core APIs (v6).** Exports: `TRI_COLOR_FILE_VERSION_V6 = "tri-color-file/v6"`, `FILE_MAGIC_V6_TEXT = "PRISMSEALFILEv6\n"`, `MAX_V6_FILE_HEADER_BYTES = 65536`, `parseFileHeaderV6(containerBytes)` → `{header, headerLength}`, `createFileEncryptorV6(participants, options)` (participants 1–16: `{label?, colors, passphrase?, cardCode|cardSecret, passkey?, kdf?/iterations?/memoryKiB?/parallelism?}`; options `{threshold?, kdf defaults, chunkSize?}`; default threshold = total) → `{header, headerBytes, fileId, packetId, chunkSize, encryptRecord(kind, index, isFinal, plaintext)}`, `createFileDecryptorV6(header, colors, options)` → `{header, chunkSize, fileId, packetId, decryptRecord(kind, index, isFinal, framedRecord)}`, `encryptQuorumFileBytes(fileBytes, filename, mimeType, participants, options)`, and `encryptFileBytes(..., {version:"v6", participants?, threshold?, ...})`. If `encryptFileBytes` is called with `version:"v6"` and no `participants` array, the 4th `colors` argument plus options form a 1-participant gate (single-share convenience). `decryptFileBytes` auto-detects v2/v3/v5/v6 magic. `encryptFileBytes`/`decryptFileBytes` buffer the whole file in memory; use the streaming APIs for large files (the CLI streams).

**CLI v6.** Create a quorum file:

```bash
node cli.js encrypt-file --format v6 --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --input-file "./secret.pdf" --out "./secret.v6.pseal" \
  --title "Board-only file" --kdf pbkdf2 --iterations 600000
```

- Participant JSON has the same shape as `quorum-encrypt`: `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`. `cardCode` is required (directly or via `cardFile`); `passkey` and `passkeyFile` are optional per participant and mixable. `cardFile`/`passkeyFile` paths resolve from the current working directory. KDF flags, `--chunk-size`, `--title`, `--mime`, and `--force` work as for other file formats.
- `--format v6` requires at least two `--participant-file` inputs and an explicit `--threshold` (integer 1..participants.length). Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected for v6 because every factor belongs in the participant JSON.
- The stdout summary includes `version:"tri-color-file/v6"`, `filename`, `mimeType`, `bytes`, `encryptedBytes`, `chunks`, `threshold`, `total`, `packetId` (= `fileId`), and `out`.

Decrypt a quorum file:

```bash
node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.v6.pseal" --out "./secret.restored.pdf"
```

- `decrypt-file` auto-detects v6 magic and requires at least one repeated `--credential-file <json>`; each credential JSON is `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`. `cardFile`/`passkeyFile` resolve from cwd. Top-level colors, card flags, `--passkey-file`, and global passphrase (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected for v6. Errors mirror the core (missing card/passphrase/passkey, credentialId mismatch, generic failure, insufficient shares). The stdout summary includes `version`, `packetId`, `title`, `filename`, `mimeType`, `bytes`, `chunks`, `threshold`, `total`, and `out`.
- `--credential-file` on `decrypt-file` is **v6-only** (rejected for v2/v3/v5); `--participant-file` and `--threshold` on `encrypt-file` are **v6-only** (rejected for v2/v3/v5); `rotate-file` rejects v5, v6, and v8 and accepts v2/v3 only.

**Scope and UI.** v6 files are a single container: not resumable/seekable, no rotation/migration/re-wrap, no batch, and no audit. **The browser workbench supports v6 quorum files since 9.0.0** (k-of-n card encrypt controls `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` + generalized `#quorumPolicyFileInput` `.pseal` import/decrypt; the workbench UI fixes 1 MiB chunks while CLI/core and the core API support 64 KiB–4 MiB; `validateQuorumFileSetup` before WebAuthn); the File panel remains v3/v2 + v5 single-share and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section. v6 has no standalone export-page format (`.pseal` only). Keep participant/credential JSON and any passkey JSON offline: they contain card codes and PRF outputs.

### 4.11 v7 Prism Policy packets (`tri-color-cipher/v7`)

**Concept and theory.** A Prism Policy packet is a **monotone access structure** over human shares expressed as a **disjunction (OR) of 1–8 threshold ceremony clauses** — a DNF of threshold gates (OR of AND/threshold clauses). A single 2-of-3 clause is classic quorum; two clauses such as `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]` express alternatives, fallback paths, or role+quorum recipes; `Alice AND (Bob OR Carol)` is expressed as two clauses `[Alice,Bob]` and `[Alice,Carol]` (not one clause); a threshold-1 clause is allowed. This is related to known monotone access-structure secret sharing (Ito–Saito–Nishizeki / Benaloh–Leichter style threshold-DNF constructions); Prism Policy is a project-specific rule system integrating that theory with Human Wall factors (per-human colors, passphrase, Prism Card, optional WebAuthn passkey PRF), not a claim to have invented secret sharing. There is no NOT/veto/ordered/time/weighted threshold support and no hiding of policy structure; the policy metadata is public and authenticated.

**How the CEK is shared.** The packet encrypts its UTF-8 plaintext **once** with AES-GCM-256 under a fresh random 32-byte CEK (random 12-byte payload `iv`, payload AAD). For **each clause**, the same CEK is independently Shamir-split over GF(2^8) (AES polynomial `0x11b`) into `m` 32-byte shares with threshold `t`, evaluated at `x = 1..m` in `clause.members` order (fresh random polynomial coefficients per clause; for `t = 1` every share equals the CEK by design). Each clause-member sub-share is wrapped with AES-GCM-256 under that human's v7 KEK using a fresh random 12-byte `wrapIv` (48-byte `wrappedShare` = 32-byte ciphertext + 16-byte tag). A human's KEK is derived **once** from that human's three canonical colors, optional NFC passphrase, 160-bit Prism Card secret, and optional base64 32-byte passkey PRF (or JSON `null`) with that human's own Argon2id/PBKDF2 salt/parameters (`dkLen = 32`), then reused for all clauses the human belongs to. Thus the payload is not duplicated per clause ("multi-encryption"); only the CEK sub-shares are wrapped per clause. Any `t` member shares of one clause reconstruct the CEK via Lagrange interpolation at 0; combining shares from different clauses does **not** reconstruct the CEK (independent random polynomials; clause/order/member positions are bound in AAD). A passkey-required human only needs to release a PRF if their share is used in the satisfied clause; a clause made of card-only humans decrypts with 0 PRFs. This construction has **no formal proof and no independent audit**, including cross-clause share independence.

**Policy definition input** (CLI `--policy-file`, UI `#policyText`):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

Rules (`validatePrismPolicy(policy, totalHumans)` returns the normalized definition):

- `schema` must be exactly `prism-policy/v1`; `clauses` is an array of **1–8** clauses.
- Each clause `id` is 1–32 characters matching `[A-Za-z0-9][A-Za-z0-9_-]*` and unique across clauses.
- `label` is optional (defaults to the `id`), a string ≤64 characters with no control characters.
- `members` is an array of distinct human share indices in `1..totalHumans`; **array order defines Shamir positions 1..m** (and is preserved in the packet and AAD).
- `threshold` is an integer in `1..members.length`.
- Total clause-member slots across all clauses are **≤64**.
- Every human index `1..totalHumans` must be referenced in at least one clause; humans are 1–16.
- Clauses may share humans; within a clause members are distinct. The policy definition file is **not** the packet format: the packet stores wrapped member objects (`{index, wrapIv, wrappedShare}`) instead of index arrays.
- Same card/factor duplicate guard as v4/v5/v6, applied **per clause with `threshold > 1`**: reusing the same Prism Card secret or identical factor material among that clause's members is rejected at creation. Threshold-1 clauses may repeat factors; distinct cards sharing colors/passphrase remain allowed; cards may be reused across different clauses if no threshold>1 clause contains both duplicates. This is a creation-time sanity check, not proof of distinct people.

**Packet schema (summary).** The v7 packet has exactly these top-level fields — **no `.gate` field and no top-level `kdf`/`passphrase`/`passkey`**:

```json
{
  "version": "tri-color-cipher/v7",
  "title": "Board or Chair+Legal",
  "createdAt": "2027-01-02T09:00:00.000Z",
  "humans": [
    {
      "index": 1,
      "label": "Alice",
      "kdf": { "name": "argon2id", "salt": "<32B base64>", "memoryKiB": 19456, "iterations": 2, "parallelism": 1 },
      "hasPassphrase": true,
      "passkey": { "credentialId": "<base64url>", "salt": "<32B base64>", "rpId": "localhost" }
    },
    { "index": 2, "label": "Bob", "kdf": { "name": "pbkdf2-sha256", "salt": "<32B base64>", "iterations": 600000 }, "hasPassphrase": false, "passkey": null }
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
          { "index": 1, "wrapIv": "<12B base64>", "wrappedShare": "<48B base64>" },
          { "index": 2, "wrapIv": "<12B base64>", "wrappedShare": "<48B base64>" },
          { "index": 3, "wrapIv": "<12B base64>", "wrappedShare": "<48B base64>" }
        ]
      }
    ]
  },
  "packetSalt": "<32B base64>",
  "iv": "<12B base64>",
  "mixedColor": "#557799",
  "lightTone": "#7F99B2",
  "darkTone": "#2A3B4C",
  "packetId": "fedcba9876543210",
  "cipherText": "<base64 ciphertext || 16-byte GCM tag>"
}
```

- `humans` has 1–16 entries ordered by `index` 1..N; each has `label` (1–64 chars, no controls; defaults generated when omitted at creation), `kdf` (Argon2id `{name,salt,memoryKiB,iterations,parallelism}` or PBKDF2-SHA256 `{name,salt,iterations}`, same bounds as v3–v6: Argon2id memory 19,456–262,144 KiB, iterations 2–10, parallelism 1–4, memory ≥ 8 × parallelism; PBKDF2 600,000–2,000,000; mixed KDFs allowed; aggregate gate budgets Argon2id `Σ(memoryKiB × iterations) ≤ 16,000,000` KiB-iterations and PBKDF2 `Σ(iterations) ≤ 64,000,000`), `hasPassphrase` boolean, and `passkey` either `null` or `{credentialId, salt, rpId}` (credentialId unpadded base64url 8–1366 chars / 8–1024 decoded bytes; salt 32 bytes; rpId hostname 1–253 chars). The PRF output is never stored.
- `policyId` is 16 lowercase hex characters = first 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify(canonicalPolicyDefinition))`, where canonical = `[schema, clauses.map(clause => [id, label, threshold, memberIndices])]` with the normalized (label-defaulted) definition. It is a **public identifier** derived from the normalized policy and bound in AAD; validation checks its 16-hex format only (it is **not** recomputed synchronously at decryption) and tampering breaks AAD. It is not a key verifier or a signature.
- `policy.clauses` mirrors the validated definition with `members` as `{index, wrapIv, wrappedShare}` objects; `wrapIv` is 12 bytes and `wrappedShare` is 48 bytes (base64).
- `packetSalt` 32 bytes; `iv` 12 bytes; `mixedColor`/`lightTone`/`darkTone` are the v7 surface (`PrismSeal:v7:surface|` + raw CEK + `|` + raw packetSalt + `|` + raw iv, channels `48 + (byte % 112)`) and presentation tones; `packetId` = first 16 hex of `SHA-256("PrismSeal:v7:packet-id|" + b64(packetSalt) + "|" + b64(iv))`. `cipherText` is base64 AES-GCM ciphertext+tag under the single CEK; plaintext non-empty and ≤ `64 MiB − 16` bytes UTF-8. `title` non-empty ≤512 chars; `createdAt` ISO timestamp ≤64 chars; both public and authenticated in payload AAD.

**Domains and AAD.**

- Key material (per human; Argon2id or PBKDF2 with that human's KDF/salt, `dkLen = 32`):

  ```text
  JSON.stringify(["PrismSeal:key-material","v7",...canonicalColors,triSkeleton,
                  normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull])
  ```

- AAD builder: `JSON.stringify(["PrismSealAAD","v7",context,...fields])`.
- `humanDescriptorFields = [index, label, ...kdfAadFields, hasPassphrase, passkey.credentialId|null, passkey.salt|null, passkey.rpId|null]` (`kdfAadFields` reuse v3: Argon2id `[name,salt,memoryKiB,iterations,parallelism,null]`; PBKDF2 `[name,salt,null,iterations,null,null]`; stored base64 strings as-is).
- **Clause-member wrap AAD** (`context = "clause"`):

  ```json
  ["PrismSealAAD","v7","clause",packetId,policyId,policy.schema,
   clause.id,clause.label,clause.threshold,
   clause.members.map(m=>m.index),position, ...humanDescriptorFields, wrapIv]
  ```

  where `position` is 1..m in clause member order; `wrappedShare` is omitted from its own wrap AAD (it is the GCM ciphertext) but committed in the payload AAD.
- **Payload AAD** (`context = "packet"`):

  ```json
  ["PrismSealAAD","v7","packet",version,title,createdAt,packetId,policyId,policy.schema,
   clauses.map(c=>[c.id,c.label,c.threshold,
                    c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]),
   humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone]
  ```

  Changing policy schema/clause ids/labels/thresholds/member indices/order/positions/wrap IVs/wrapped shares, human descriptors (index/label/KDF/hasPassphrase/passkey descriptor), `policyId`, `packetId`, `packetSalt`, `iv`, surface fields, title, `createdAt`, or ciphertext invalidates unwrapping and/or payload authentication (some malformed changes fail structural validation first).

**Decryption and failure behavior (v7).** `decryptPacketV7` (reached via `decryptPacket`/`decryptCollection`) accepts an `options.credentials` array (`{colors, passphrase?, cardCode|cardSecret, passkey?, shareIndex}`) or a single credential built from `colors` + options. `shareIndex` defaults to 1 only when `humans.length === 1`; multi-human packets require `shareIndex` (missing → `Provide shareIndex for each credential of a v7 policy packet.`; out of range → `Share index is out of range for this v7 policy packet.`). For each supplied human: already-resolved humans are skipped; KEK is derived once (missing passkey/passphrase/card tracked; wrong factors fail); then every clause-member wrap for that index is attempted (each clause position has its own AAD; a human in several clauses gets its share unwrapped in each clause it belongs to). Once a clause has at least `threshold` unwrapped member shares, the first `threshold` by member position are combined via Lagrange to a candidate CEK and payload decryption is attempted; clauses are tried in stored order and the first success returns. Extra malformed credentials are ignored once a clause is satisfied. Explicit errors:

- no credentials / non-array misuse as applicable → `A v7 policy packet requires human credentials.`; structural malformed credentials surface as the first credential error when nothing resolved (`Each human credential must be an object.`, `Each human credential requires its three colors.`, etc.);
- missing Prism Card → single human `A Prism Card is required to decrypt this v7 policy packet.`; multiple humans `A Prism Card is required for one or more human shares of this v7 policy packet.`;
- missing passkey (for a passkey-descriptor human whose credential supplied no passkey object) → `Passkey verification is required to decrypt this v7 policy packet.` / `Passkey verification is required for one or more human shares of this v7 policy packet.`;
- missing required passphrase → `A passphrase is required to decrypt this v7 policy packet.` / `A passphrase is required for one or more human shares of this v7 policy packet.`;
- no clause reached threshold → `Not enough valid human shares to satisfy any policy clause.`;
- a clause reached threshold but payload decryption failed (wrong reconstructed key or payload/AAD tamper) → `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`

A passkey-required human needs a PRF only if their share is used in the satisfied clause: supplying other valid humans whose clause reaches threshold without that human decrypts successfully with 0 PRFs, and missing passkey material on an unused human does not block decryption. CredentialId mismatch and malformed PRF errors follow the v5 rules (`Passkey credentialId does not match this share.`, `Passkey PRF output must be exactly 32 bytes.`).

**Core APIs (v7).** Exports `TRI_COLOR_PACKET_VERSION_V7 = "tri-color-cipher/v7"`, `PRISM_POLICY_SCHEMA = "prism-policy/v1"`, `MAX_POLICY_CLAUSES = 8`, `MAX_POLICY_MEMBERS = 64`, `validatePrismPolicy(policy, totalHumans)` → normalized definition `{schema, clauses:[{id,label,threshold,members}]}`, `encryptPolicyPacket(plainText, title, participants, policyDefinition, options)` (participants 1–16: `{label?, colors, passphrase?, cardCode|cardSecret, passkey?, kdf?/iterations?/memoryKiB?/parallelism?}`; options `{kdf defaults}`), and `encryptPacket(plainText, title, colors, {version:"v7", participants, policy, ...kdf})`. `decryptPacket`/`decryptCollection` dispatch v7; `validatePacket` validates v7; `buildExportPage` dispatches v7. Legacy v1–v6 runtime builders also include the v7 version constant so shared `validatePacket` does not break older/v4/v5 export pages.

**CLI v7.**

```bash
# Policy definition file: policy.json (shown above)
node cli.js encrypt --format v7 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --title "Board or Chair+Legal" --text "any one clause unlocks this" \
  --out "./memo.v7.json" --html-out "./memo.v7.html"

# Decrypt with any humans satisfying one clause; Alice's credential may carry passkey/passkeyFile
node cli.js decrypt \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.json"
node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./memo.v7.json"
```

- `encrypt --format v7 --participant-file <json> ... --policy-file <json> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--kdf ...] [--out packet.json] [--html-out page.html] [--force]`; 1–16 participant files use the quorum/encrypt-file shape `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`. Top-level `--color`/`--colors`, card flags, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7 (put factors in participant files; KDF flags are allowed as defaults). Missing participant/policy files produce clear errors; policy validation errors surface before KDF/WebAuthn.
- `decrypt` v7 **requires repeated `--credential-file <json>`** (one per supplied human, fields `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); a v7 input with no credential files reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Existing strict checks reject top-level card/passkey/passphrase alongside credential files; top-level colors are optional/ignored with credential files. Works with `--input-file`, exported HTML, and `--stdin`.
- `batch --format v7`, `migrate` v7, and `rotate` v7 are rejected; `rotate-file` is v2/v3 only and rejects v5/v6/v8. v7 is packet-only: file commands do not support it.

**v7 export page.** `buildExportPage` dispatches v7 packets to a self-contained page with the validated packet embedded (JSON-escaped), the inline vendored Argon2id runtime, and a v7 decrypt runtime (including `decryptPacketV7`). The hero shows policy clause summaries (`label (id): threshold of members humans — member labels`), policy stats (clause/human/passkey counts), `policyId`, `packetId`, mixed color, and `createdAt`. There is one input section per human (`data-share-index`, `data-passkey`, `data-passkey-id`; classes `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, and `.share-prf` for passkey humans) with a manual PRF input; exported pages cannot invoke WebAuthn (origin-bound) and the page note tells passkey users to paste a PRF from the matching origin. The handler validates the packet then calls `decryptPacketV7` with credentials. No card codes, passphrases, plaintext, or PRF outputs are embedded; labels/title/clause labels/descriptors are escaped; wrong/missing factors or insufficient clauses surface locally. XSS tests are included in `tests/v7.test.mjs`.

**Web UI (v7).** The Human Wall panel adds a **Prism Policy** card: `#policyText` (prefilled 2-human single-clause example), `#policyTemplateBtn` (“按当前参与者生成模板” — builds a single-clause template from the current complete participant count and current k; template only, no encryption/output change), `#policyRunBtn` (“生成 v7 棱镜条款密文包”), `#policyStatus`, `#policyOutput` (readonly JSON), `#policyDownloadJsonBtn`, `#policyDownloadHtmlBtn`. It reuses `#quorumTitle`, `#quorumPlain`, `#quorumParticipants` rows (labels/colors/passphrase/card code/passkey checkbox) and the KDF selector; `#quorumThreshold` is used only for the template. At least 1 complete participant (2+ recommended); empty rows are skipped; incomplete rows error. Policy JSON is parsed and validated via `validatePrismPolicy` **before** any WebAuthn; only checked participants sequentially register fresh passkeys via `createPasskeyPrf`; `encryptPolicyPacket` is called with `{kdf:getKdf()}`; no active Prism Card is needed (each row's manual card code is used). Status shows v7/policyId/clause summaries/human count/KDF/passkey labels/rpIds; JSON/HTML downloads use `sanitizeFilename`; the HTML note says exported pages cannot call WebAuthn and passkey shares need manually pasted PRFs from the matching origin. Busy state disables template/run/download/add-participant and restores.

The quorum decrypt section now decrypts **v4/v5 quorum packets and v7 Prism Policy packets**. For v7 it renders one row per human (`data-share-index` = `human.index`), “Human x / N”, passphrase/Prism Card inputs, and a passkey descriptor note (`.quorum-share-passkey-note`, `data-passkey-required`, `.quorum-passkey-share`, origin-mismatch red). Metadata shows “any one clause unlocks” plus clause summaries with labels/thresholds/member labels. `#quorumPasskeyDecryptBtn`/`#quorumPasskeyDecryptNote` are shown for passkey-required humans; only filled passkey rows acquire PRFs, filled card-only rows need none, and any satisfied clause decrypts (for example 0 PRF via 2+3 of the pure-card board clause). The normal `#quorumDecryptBtn` on a v7 packet with passkey humans shows a neutral prompt (no decryption); on no-passkey v7 packets it decrypts normally. Core errors are displayed. The stale-packet fingerprint for v7 includes version, packetId, policyId, full humans, and full policy so replacement packets re-render labels/passkey/clause info; v5/v4 fingerprint logic remains. The general Decrypt panel routes v7 packets (including single-human v7) to this section with a clear message; the v5 single passkey/decrypt flow is unchanged. No v7 passkey JSON download; PRFs stay in page memory for the encryption operation. v6 quorum files are supported in the workbench (since 9.0.0); v7 is packet-only.

**Scope and limits (v7).** v7 has 1–8 clauses, ≤64 clause-member slots, 1–16 humans, every human referenced, unique clause ids, distinct within-clause members, and per-clause duplicate guards. Policy structure, clause/human labels, thresholds, members, KDF parameters, passphrase modes, passkey descriptors, packet title/`createdAt`, `policyId`, and `packetId` are public and authenticated — do not put secrets in labels. There is no NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy evaluation beyond OR-of-threshold clauses, no policy signature/witness/audit log, and no formal proof or independent audit. One human holding the cards/passkeys needed for a threshold>1 clause (or k colluding humans) can satisfy that clause; the per-clause duplicate guard only catches repeated cards/identical factor material among that clause's members and does not prove distinct people; shared cards across different clauses are allowed when not co-occurring in a threshold>1 clause. Same passkey/PRF cautions as v5/v6 apply (synced/compromised authenticators, PRF leakage/replay, local-agent WebAuthn prompts, coercion, copied cards). v7 is packet-only: no v7 files/batch/migrate/rotate/rotation/re-wrap/resumable path; `rotate-file` rejects v5/v6/v8; v6 quorum files and v8 policy files are supported in the UI. There is no liveness/attestation/trust policy and no independent third-party audit (v1–v9).

### 4.12 v8 Prism Policy Stream files (`tri-color-file/v8`)

**Format.** A v8 file is 16-byte magic `PRISMSEALFILEv8\n` + 4-byte big-endian header JSON length + header JSON (≤64 KiB) + record 0 (encrypted metadata) + records 1..N (encrypted data chunks). The public header is `{version:"tri-color-file/v8", policyId, humans, policy, packetSalt, iv, mixedColor, lightTone, darkTone, fileId, chunkSize}`; `filename`, `title`, `mimeType`, and `createdAt` are only inside the encrypted metadata record (≤16 KiB plaintext). The header has no filename/title/creation time, but it does expose policy structure, clause labels, human labels, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `fileId`, surface fields, `chunkSize`, and all wrapped clause shares. Limits: data ≤16 GiB, ≤16,384 data chunks, chunk size 64 KiB–4 MiB (default 1 MiB); chunk count = max(1, ceil(bytes/chunkSize)).

**Policy and key hierarchy.** The policy schema/rules are identical to v7 (1–8 clauses, 1–16 humans, ≤64 clause-member slots, every human 1..N referenced at least once, unique clause ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`, optional label ≤64 chars defaulting to id, distinct members 1..N in positional order, threshold 1..members.length). A single k-of-n clause is the special case. Each human's v8 KEK is derived once from `["PrismSeal:key-material","v8",...canonicalColors,triSkeleton,normalizePassphrase(passphrase),cardSecretBase64,prfBase64OrNull]` with that human's salt and Argon2id/PBKDF2-SHA256 params (32-byte output); the v8 domains are distinct from v6/v7 (`["PrismSealAAD","v8",...]`, surface `PrismSeal:v8:surface|`, `fileId` = SHA-256 of `PrismSeal:v8:file-id|` + b64(salt) + `|` + b64(iv), `policyId` = SHA-256 of `PrismSeal:v8:policy-id|` + canonical policy JSON, each first 16 hex). For each clause, the same random 32-byte CEK is independently Shamir-split over GF(2^8) (AES polynomial `0x11b`) into `m` 32-byte sub-shares with threshold `t` (x=1..m in `members` order; threshold-1 clauses give every member the CEK by design). Each clause-member sub-share is wrapped with AES-GCM-256 under that human's v8 KEK using a fresh 12-byte `wrapIv` and v8 clause AAD (`["PrismSealAAD","v8","clause",fileId,policyId,policy.schema,clause.id,clause.label,clause.threshold,memberIndices,position,...humanDescriptorFields,wrapIv]`), giving a 48-byte `wrappedShare`. Cross-clause sub-shares cannot be combined. The per-clause duplicate-factor guard (same Prism Card secret or identical factor material among that clause's members) applies at creation for every clause with `threshold > 1`; `threshold=1` clauses may repeat factors, distinct cards may share colors/passphrase, and cards may be reused across clauses when duplicates do not co-occur in a `threshold>1` clause. It is a sanity check, not proof of distinct people.

**Records and AAD.** Record 0 is metadata (`kind "meta"`, index 0, `isFinal false`), records 1..N are data (`kind "data"`, index 0..N−1, `isFinal true` only on the last; empty files have one empty final data chunk). Each record is framed as 4-byte BE ciphertext length + AES-GCM-256 ciphertext+tag. Nonce = 12-byte header `iv` with its last 4 bytes XORed with the BE counter (meta 0, data `1+index`). `buildV8ChunkAad` (`context "chunk"`) binds `["PrismSealAAD","v8","chunk","file",version,fileId,policyId,policy.schema, clauses.map(c=>[c.id,c.label,c.threshold,c.members.map((m,i)=>[i+1,m.index,m.wrapIv,m.wrappedShare])]), humans.map(humanDescriptorFields), packetSalt, iv, mixedColor, lightTone, darkTone, chunkSize, kind, index, isFinal]`, with `humanDescriptorFields = [index,label,...kdfAadFields,hasPassphrase,passkey.credentialId|null,passkey.salt|null,passkey.rpId|null]`. Thus policy/header/wrap/human/record substitution, truncation, trailing data, and reordering fail; `validateV8FileHeader` checks version, humans 1–16, 16-hex `policyId`/`fileId`, v7 policy schema/rules, 32-byte `packetSalt`, 12-byte `iv`, hex surface colors, `chunkSize` 64 KiB–4 MiB, and human KDF bounds/budgets.

**Decryption semantics and errors.** `parseFileHeaderV8` returns `{header, headerLength}`; `createFileDecryptorV8(header, colors, options)` validates the header, accepts `options.credentials` or a single credential, requires `shareIndex` for multi-human files (defaults to 1 for single-human), derives each supplied human's KEK once, attempts every clause-member wrap for that human, and selects the first clause in stored order with at least `threshold` unwrapped member shares (first `threshold` by member position via Lagrange) to recover the CEK. Missing card/passkey/passphrase produce explicit single/multi messages: `A Prism Card is required to decrypt this v8 policy file.` / `A Prism Card is required for one or more human shares of this v8 policy file.` and `Passkey verification is required ...` / `A passphrase is required ...` variants; no credentials → `A v8 policy file requires human credentials.`; missing `shareIndex` on multi-human → `Provide shareIndex for each credential of a multi-human v8 file.`; insufficient/wrong factors → `Not enough valid human shares to satisfy any policy clause for this v8 file.`; record failure → `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.` Extra malformed/duplicate credentials are ignored once a clause is satisfied; passkey PRFs are needed only when that human's share is used in the satisfied clause (0-PRF card-only clauses work). `decryptFileBytes` auto-detects v2/v3/v5/v6/v8 magic and returns `{header, metadata, data}` for v8.

**CLI and web UI.** `node cli.js encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` requires 1–16 participant JSON files (at least one) and exactly one policy file, no `--threshold`; participant JSON uses the strict v6/v7 shape and factors come only from participant JSON (top-level colors/card/passkey/passphrase/`PRISMSEAL_PASSPHRASE` rejected; KDF flags, `--title`, `--mime`, `--chunk-size`, `--force` work). `decrypt-file --input-file <file.pseal> --out <file> --credential-file <json> ...` auto-detects v8 and requires repeated credential JSON with factors inside; top-level factor flags rejected. Output summaries include `policyId`, `clauses`, `humans`, `chunks`, and `packetId` (= `fileId`). `rotate-file` rejects v8; packet commands reject `--format v8`; v8 has no export page/batch/migrate/rotate/rotation/re-wrap/resumable path. The workbench Prism Policy card keeps the v7 composer and adds `#policyFileInput`, `#policyFileRunBtn`, `#policyFileStatus` using the same participant rows/policy JSON/KDF, sequential WebAuthn passkeys only for checked rows, fixed 1 MiB chunk streaming, `<original>.pseal` download, no active Prism Card, and no v8 JSON/HTML export. The Human Wall multi-human/policy decrypt section adds `#quorumPolicyFileInput` (accepts `.pseal`), parses headers up to ~65,556 bytes, renders human rows and clauses, requires PRF only for filled passkey rows, streams decryption to a download, shows a neutral prompt for the normal button when passkey humans exist, decrypts no-passkey policies normally, and supports 0-PRF card-only clauses. Loading a JSON/HTML packet source clears v8 state and vice versa; the File panel redirects both v6 quorum and v8 policy `.pseal` files to the Human Wall decrypt section via the generalized `#quorumPolicyFileInput` import.

**Scope and limits (v8).** v8 is file-only: no v8 packet or export page; `decryptPacket`/`validatePacket` are packet-only. Policy structure/labels/thresholds/members/human descriptors/`policyId`/`fileId`/surface/`chunkSize` and the public header (≤64 KiB) are public and authenticated; filename/title/MIME/`createdAt` remain encrypted. There is no NOT/veto/time/order/weighted/hidden policy, no audit log or clause witness, and no proof of distinct humans; the duplicate guard is per clause. One human holding the cards/passkeys for a clause (or k colluders) can satisfy it. Passkey PRF cautions are unchanged (synced/compromised passkeys, PRF leakage/replay, local-agent WebAuthn prompts, coercion, copied cards); the CLI cannot perform WebAuthn and accepts PRF JSON files/pasted PRFs (sensitive). v8 files are a single container (not resumable/seekable) and have no rotation/migration/re-wrap/batch path. No liveness/attestation/trust policy; no formal proof or independent third-party audit for v1–v9, including access-structure construction, cross-clause share independence, and v8 chunk/AAD binding. Streaming encryptors (v3/v5/v6/v8) enforce one `encryptRecord` call per `(kind, index)` per encryptor instance (`File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.`), preventing nonce reuse from re-encrypting a record with a conflicting `isFinal`; CLI strict JSON rejects conflicting aliases and non-string base64 fields (`<field> must be valid base64.`).

### 4.13 v9.0.0 baseline Quorum Gate: v6 Quorum Stream workbench UI, validateQuorumFileSetup, and invariant harness (unchanged in v9.1.0)

**Core setup validator.** `validateQuorumFileSetup(participants, options)` is exported from `shared/tri-color-core.js` (v9.0.0). It is synchronous, returns `{ threshold, total, chunkSize }`, and validates the exact v6 quorum-file setup **without deriving keys**: 1–16 participants, threshold default total / integer 1..total, participant colors/card/passphrase/KDF validation, aggregate KDF work budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1 (threshold-1 duplicates allowed; distinct cards may share colors/passphrase), and `chunkSize` 64 KiB–4 MiB default 1 MiB. `createFileEncryptorV6` shares the internal `prepareQuorumFileSetupV6` helper, so its behavior and errors are unchanged; the CLI still validates inside `createFileEncryptorV6` (CLI commands unchanged). The workbench calls `validateQuorumFileSetup` before any WebAuthn prompt. The v6 public header (≤64 KiB JSON) lists `version`, `gate` (`schema`/`threshold`/`total`/`shares`: labels/KDF/passphrase flags/passkey descriptors/`wrapIv`/`wrappedShare`), `packetSalt`, `iv`, mixed surface colors/tones, `fileId`, and `chunkSize` — no filename/title/MIME/`createdAt`.

**v6 file encryption in the workbench.** The Human Wall k-of-n card gains a v6 file block: `#quorumFileInput` (any file), `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”), and `#quorumFileStatus`. It reuses the participant rows, `#quorumThreshold`, and the KDF selector; requires at least 2 complete participants and threshold 1..count (CLI parity); streams fixed 1 MiB chunks via `File.slice` (the workbench UI fixes 1 MiB chunks; CLI/core and the core API support 64 KiB–4 MiB, default 1 MiB); downloads `<sanitized original>.pseal`; sets metadata `title` to the selected file name (`buildFileMetadata(file.name, file.type || "application/octet-stream", file.name)`); needs no active Prism Card; sequential WebAuthn passkeys are created only for checked rows (unchecked rows are card-only); validation via `validateQuorumFileSetup` (participant colors/card/passphrase/KDF bounds, aggregate KDF budget, duplicate Prism Card/identical-factor guard for threshold>1, chunk size) happens before any WebAuthn; success status includes v6, threshold/total, chunk count, KDF, passkey info, metadata-encrypted note, and the download name; there is no v6 JSON/HTML export. `#quorumFileStatus` shows progress/failure.

**Generalized Human Wall `.pseal` import (v6 + v8).** `#quorumPolicyFileInput` retains its ID and is relabeled “导入 v6 阈值流 / v8 策略流 .pseal 文件” (`accept=".pseal"`). Import reads at most 65,556 bytes (16-byte magic + 4-byte header length + 64 KiB header JSON) and routes by magic: `PRISMSEALFILEv6` → `parseFileHeaderV6` + gate share rows; `PRISMSEALFILEv8` → existing v8 policy flow; other files → an explicit error directing v3/v5 `.pseal` files to the File panel (not v6). v6 renders share rows (`gate.shares`, “份额 x / n”), passkey notes/origin-mismatch marking, and threshold/total metadata; metadata shows v6, threshold/total, local filename, `fileId`, passkey info, public header bytes, and the metadata-encrypted note, and does not display the encrypted title before decryption. v6 decryption calls `createFileDecryptorV6(header, null, { credentials })`, streams metadata/data records with the same framing/bounds checks (meta 16..16 KiB+16, data 16..chunkSize+16, final/trailing/no-final, 1..16,384 chunks, ≤16 GiB), validates metadata, downloads the restored file, and leaves `#quorumDecryptOutput` empty. Exact core errors are surfaced (`Not enough valid human shares to decrypt this v6 file (k of n required).`, missing card/passkey, generic record failure). Any k valid shares unlock; passkey PRFs are requested only for filled passkey rows; k card-only rows decrypt with 0 PRFs; the normal decrypt button shows a neutral prompt when the v6 file has passkey shares and decrypts normally when none exist.

**Shared UI state and locking.** All Human Wall encrypt flows (v4/v5 quorum packets, v6 quorum files, v7 policy packets, v8 policy files) are mutually exclusive through one busy/source-lock guard; v6/v8 file snapshots are verified across WebAuthn; inputs are locked during decryption. Loading v6/v8 files clears the textarea/packet rows/output; loading/pasting/importing JSON/HTML packets clears v6/v8 file state; replacement or invalid/non-v6/v8 files clear rows/buttons; `解析密文包` keeps a loaded v6/v8 file and rows when the textarea is empty. The File panel still handles v3/v5/v2 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section. v6 quorum files still have no export page, batch, migrate/rotate, rotation/re-wrap, resumable/seekable path, or `rotate-file`; `rotate-file` rejects v5/v6/v8. v6 UI decrypt buffers plaintext chunks in a Blob for download, so browser memory bounds practical size.

**Invariant verification harness.** New `scripts/verify-invariants.mjs`, exposed as `npm run verify:invariants` and run as a separate step in `ci.yml`, `pages.yml`, and `release.yml`. It uses only public core APIs and PBKDF2 600k (~25 s locally). It verifies: the v7 policy packet + v8 policy file truth table for a 4-human 2-clause policy (`board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]) across all 16 human subsets against expected OR-of-threshold semantics (encrypt once per format; decrypt/try each subset); the v6 2-of-3 quorum file threshold matrix across all 8 subsets (size ≥2 succeeds, size ≤1 fails); policy structure guards (unreferenced human, duplicate member, duplicate clause id); `validateQuorumFileSetup` valid setup, duplicate-card threshold>1 rejection, threshold=1 allowance, threshold out-of-range rejection, and Argon2id aggregate budget rejection; cross-format header parser magic separation (v6 parser rejects v8 and vice versa); and tamper probes on v6/v8 multi-chunk (2 chunks, 70,000 B) containers: header JSON tamper, metadata record tamper, non-final data chunk tamper, final data chunk tamper, truncation, and trailing-byte append. All negative assertions check the specific error message and reject TypeError/RangeError. Output lines: “v7 policy packet + v8 policy file truth table: 16/16 subsets match OR-of-threshold semantics”, “v6 quorum file threshold matrix: 8/8 subsets match 2-of-3 semantics”, “policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK”, “v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK”, and “Note: this is a repeatable invariant harness, not an independent audit or formal proof.” `npm test` remains **91 tests** (85 prior + 5 v8 core + 1 v8 CLI; v6 assertions extended in place for `validateQuorumFileSetup`; no new test files/tests); `npm run verify:invariants` is **not** part of the 91 count. Honest limits remain: no independent third-party audit or machine-checked formal proof for v1–v9; invariant harness supplements tests, does not prove the cryptographic construction; policy/header metadata is public; duplicate guard is not proof of distinct humans; v6/v8 single container not resumable; v6 UI buffers chunks in a Blob; WebAuthn prerequisites unchanged.


### 4.14 v9.1.0 Prism Atelier: UI/UX-only redesign

**Current release (latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台").** PrismSeal 9.1.0 "Prism Atelier / 极简工坊" changes presentation only: no format, crypto, AAD, key-material, CLI, core API, test-behavior, or invariant-harness changes. The workbench uses the Obsidian Prism / Atelier design (near-black obsidian `#05060a`, warm ivory text, rose/mint/azure/champagne accents, subtle auroras/fine grain, system-only serif/sans/mono typography, inline SVG hero prism with three converging beams and spectral exit fan, no external fonts/CDNs/assets, `prefers-reduced-motion` respected; slim topbar with `使用方法` / `工作台` / `安全边界` anchors + GitHub; hero `#top` “三色为钥。/ 人为闸。/ 光为证。” with 2 CTAs, 3 trust chips and LIVE PREVIEW `#previewPanel`; `#how-to` “三步，封存你的秘密。” 01 设钥 / 02 加封 / 03 共享; compact key dock + console; minimal footer `#boundary`). Human cards keep all controls/IDs, and technical/security prose lives in 10 collapsed `<details class="spec-details">` blocks (collapsed, not deleted) and in these docs.

**Preserved contracts.** All 147 existing IDs (0 missing), 6 tab order, smoke contracts, v3–v8 functionality, and WebAuthn flows are preserved; `app.js` changes are display copy/ARIA only (`getActiveModeText()` shortened labels/summaries, one-line `globalStatus`, shorter empty-card message, tab `aria-selected`/`role="tab"` semantics, localized skeleton label). Initial-load visible copy (default single tab, all details closed, 1320/1440 viewport): `document.body.innerText` 5,895 → 1,023 chars (−82.6%), visible CJK 2,238 → 348 (−84.4%), full DOM `textContent` 35,439 → 22,874 (−35.5%), page height 5,189 → 2,630 px (−49.3%), human-tab visible copy ~2,247 chars (was ~19,516).

**Verification and limits.** Browser smoke adds the design contract (hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 steps 01/02/03, 3 topbar anchors + GitHub, `svg.prism-art`, hero preview, 10 collapsed details initially closed, 4 footer links, visible-copy budget ≤1,100 chars / ≤380 CJK) with no page errors; `npm test` remains 91 tests; `npm run verify:invariants` is unchanged; screenshot `docs/assets/prismseal-workbench.png` is 1440 × 2390 px / 1,492,414 bytes. No independent audit or formal proof exists for v1–v9, and the UI redesign is not audited.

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

## 6. Threat matrix (v5/v6/v7/v8 additions and unchanged v4 risks)

| Threat | v8.0.0 status | Notes |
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
| Tampering v5/v6 file header/records/gate/passkey descriptor | **Mitigated** | Header and gate are validated; v5 chunk AAD / v6 chunk AAD bind all header/gate/passkey/wrapped-share fields, kind, index, isFinal; share wrap AAD binds fileId/gate/share/passkey; nonce counter + final-record/trailing checks. For v6 the 64 KiB header bound is enforced during parsing and each record commits to every share descriptor. |
| Coerced human / shoulder surfing / physical theft | **Out of scope** | No duress mode, liveness, or biometric protection. UV PIN/biometric can be coerced. |
| Compromised OS/browser/extension/keylogger/virtual camera / compromised authenticator | **Out of scope** | Can capture colors, passphrases, card codes, PRF outputs, and plaintext as entered/released. Malicious extensions can call WebAuthn or read inputs. |
| Malicious v5 export/card page / metadata injection | **Mitigated in builders, limited by host** | Titles, labels, and text are validated/escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, U+2029. A compromised host page can still capture inputs (including pasted PRF). |
| KDF/DoS abuse via many shares or high costs | **Limited** | 1–16 shares, v3-style KDF bounds, aggregate gate budgets; decryption does one KDF per supplied credential attempt and only for its target share, not all shares. Pure-JS Argon2id can still be slow/memory-heavy. |
| Public metadata leakage | **Partially mitigated** | Title, createdAt, packetId/fileId, mixedColor/tones, threshold/total, share labels, KDF parameters, hasPassphrase, wrapIv, wrappedShare, passkey descriptor (credential ID, salt, rpId), and ciphertext length are public. Credential IDs and RP IDs can be identifying; put no secrets in labels. |
| PRF replay / PRF as a static secret | **Not protected beyond the factor model** | Once a PRF output is obtained, it is a reusable 32-byte factor for that share (WebAuthn PRF is deterministic per credential+salt). Possession of the PRF + card + colors + passphrase clears the gate without re-invoking WebAuthn. Treat PRF like a secret key. |
| Downgrade/format confusion | **Limited** | Version and gate metadata are authenticated; v4/v5 rejected by batch/migrate/rotate; v5 files reject multi-share headers; legacy artifacts still decrypt under old credentials; recipient policy matters. v4 remains accepted for 1-of-1/quorum packets, so a passkey requirement can be avoided only if the recipient accepts a separately crafted v4 artifact. |
| v6 quorum file: attacker supplies fewer than k valid shares or omits a passkey-required share | **By design / mitigated** | Any k valid shares decrypt; a passkey-required share is needed only when it is among the k used. Set threshold = n or enforce policy to force a particular share/passkey. One human holding k cards/passkeys can satisfy k-of-n; v6 does not prove k distinct people. |
| v6 quorum file: header/passkey-descriptor bloat or duplicate credential lists | **Limited** | Header JSON ≤ 64 KiB and 1–16 shares; KDF bounds and aggregate gate budgets are checked before derivation; decryption targets only supplied credentials' share indexes (no all-shares loop), but repeated duplicate credentials for a not-yet-unwrapped index can repeat KDF work. Public header still reveals labels/passkey descriptors and can be up to 64 KiB. |
| v6 quorum file: tampering header/gate/wrapped shares/passkey descriptors/chunks | **Mitigated** | v6 share wrap AAD binds fileId + gate/share/passkey fields without wrappedShare; every v6 chunk AAD binds the full gate (including all wrapped shares and passkey descriptors), header fields, kind, index, isFinal; structural validation rejects malformed headers/descriptors; wrong factors/tamper give generic `File decryption failed...`. |
| v6 quorum file: rotation/migration/resumability/audit | **Not implemented** | v6 files are a single container; no rotate-file, migrate/rotate, re-wrap, resumable/seekable path, or audit/log. Changing factors requires decrypting with k valid shares (and passkeys when used) and creating a new file. |
| v7 Prism Policy: fewer than threshold valid shares in every clause | **By design** | Any one clause whose threshold of member shares is supplied unlocks the single payload; nothing unlocks when no clause reaches its threshold. Error text says `Not enough valid human shares to satisfy any policy clause.` |
| v7 Prism Policy: mixing shares from different clauses | **Mitigated (unverified construction)** | Each clause independently Shamir-splits the same CEK; sub-shares from different clauses are not interchangeable. Clause id/label/threshold, the ordered member-index list, member position, and packet/policy identifiers are bound in the clause-member wrap AAD. There is no formal proof or independent audit of cross-clause independence. |
| v7 Prism Policy: a passkey-required human is omitted or not needed | **By design** | A passkey-required human's PRF is needed only if their share is used in the satisfied clause. A pure-card clause (for example 2+3 of `board` 2-of-3) decrypts with 0 PRFs. To force a particular human/passkey, use a clause whose threshold requires them (e.g. threshold 2 of `[1,4]` with Alice passkey-required) or a single-clause policy. |
| v7 Prism Policy: duplicate cards/identical factors inside a threshold>1 clause | **Rejected at creation (misconfiguration guard)** | Same Prism Card secret or identical factor material among a clause's members is rejected when that clause has threshold > 1. Threshold-1 clauses may repeat; distinct cards sharing colors/passphrase remain allowed; cards may be reused across clauses when no threshold>1 clause contains both duplicates. The guard is per clause and is not proof of distinct people. |
| v7 Prism Policy: one human holding enough cards/passkeys for a clause, or k colluding humans | **Not protected** | A clause with threshold t is satisfied by any t valid member shares; one human with all t cards/passkeys or t colluding humans can satisfy it. OR semantics also means any clause satisfied by its members unlocks the packet. |
| v7 Prism Policy: public policy metadata / `policyId` / label leakage | **Accepted / partially mitigated** | Clause ids/labels/thresholds/members, human labels, KDF parameters, passphrase modes, passkey descriptors, packet title/`createdAt`, `policyId`, and `packetId` are public and authenticated. Nothing hides policy structure. `policyId` is a public identifier bound in AAD (validated as 16 hex, not recomputed synchronously) — not a key verifier, not a signature. Put no secrets in labels. |
| v7 Prism Policy: tampering policy/clauses/member positions/wrap material/human descriptors/payload | **Mitigated** | Structural validation plus clause-member wrap AAD (`packetId`, `policyId`, schema, clause id/label/threshold, ordered member indices, position, human descriptor, wrapIv) and payload AAD (all clauses/member entries/wrapIv/wrappedShare, all human descriptors, salt/IV/surface/title/createdAt). Wrong factors or tamper that survives validation produces generic v7 failures; malformed edits may fail validation first. `policyId` is not recomputed synchronously, but changing it breaks AAD. |
| v7 Prism Policy: invalid policy or ordering with WebAuthn in the UI composer | **Mitigated in the UI flow** | Policy JSON is parsed/validated via `validatePrismPolicy` before any WebAuthn; only checked participant rows sequentially register fresh passkeys; empty rows skipped and incomplete rows rejected; no active Prism Card needed; busy state disables template/run/download; downloads use `sanitizeFilename`; no v7 passkey JSON download; PRFs stay in page memory. A compromised browser/extension or user-approved malicious WebAuthn prompt remains outside the guarantee. |
| v7 Prism Policy: export page XSS / injected metadata | **Mitigated in builder** | Packet is validated before HTML/CSS generation; title, human/clause labels, and passkey descriptors are escaped; embedded JSON escapes `<`, `>`, `&`, U+2028, U+2029; VM tests include hostile metadata; no external assets. Exported pages cannot call WebAuthn; passkey humans need a pasted PRF from the matching origin (sensitive). |
| v7 Prism Policy: NOT/veto/time/order/weighted policy, policy signature/witness/audit log, v7 files | **Not implemented** | Policy evaluation is only OR-of-threshold clauses. No NOT/veto/ordered/time/weighted thresholds, no hiding of policy structure, no policy signature, no witness/audit log recording which clause unlocked, no v7 files/batch/migrate/rotate/rotation/resumable path, and no policy support for v6 files. Policy-aware streaming is implemented separately as v8 (`tri-color-file/v8`); v6 quorum files still have no policy variant. |
| v8 Prism Policy Stream: fewer than threshold valid shares in every clause | **By design** | Any one clause whose threshold of member shares is supplied unlocks the file; nothing unlocks when no clause reaches its threshold. Error text is `Not enough valid human shares to satisfy any policy clause for this v8 file.` Wrong factors/cards/PRFs look like insufficient shares, while a satisfied clause with a bad record gives the generic `File decryption failed...` error. |
| v8 Prism Policy Stream: mixing shares from different clauses / cross-file substitution | **Mitigated (unverified construction)** | Each clause independently Shamir-splits the same CEK over GF(2^8); sub-shares are not interchangeable. The clause-member wrap AAD binds `fileId`, `policyId`, schema, clause id/label/threshold, ordered member indices, member position, human descriptor, and `wrapIv`; `buildV8ChunkAad` binds the full header, all clauses/member entries (`wrapIv`/`wrappedShare`), human descriptors, salt/IV/surface, chunk size, kind, index, and `isFinal`. There is no formal proof or independent audit of cross-clause independence or v8 chunk/AAD binding. |
| v8 Prism Policy Stream: a passkey-required human is omitted or not needed | **By design** | A passkey human's PRF is needed only when their share is used in the satisfied clause; a card-only clause decrypts with 0 PRFs. To force a passkey human, put them in a clause whose threshold requires them. Missing passkey for an otherwise usable share gives the explicit "Passkey verification is required..." single/multi error. |
| v8 Prism Policy Stream: public header / policy metadata / wrapped shares | **Accepted / partially mitigated** | The public header (≤64 KiB, same cap as v6 and larger than v5's 16 KiB header) exposes policy structure, clause/human labels, thresholds/members, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `fileId`, surface fields, `chunkSize`, and every wrapped clause share. Filename/title/MIME/`createdAt` remain encrypted (≤16 KiB metadata plaintext). `policyId`/`fileId` are public AAD-bound identifiers (validated as 16 hex, not recomputed synchronously), not signatures/key verifiers. Do not put secrets in labels; the header (≤64 KiB) is same-cap with v6 and larger than v5's 16 KiB header. |
| v8 Prism Policy Stream: tampering policy/header/wrap/human descriptors/records | **Mitigated** | `validateV8FileHeader` validates version/humans/KDF budgets/`policyId`/`fileId`/policy rules/salt/IV/colors/chunkSize; clause-member wrap AAD authenticates wrapped shares; every meta/data record's chunk AAD commits to the complete header/policy/humans and kind/index/`isFinal`; nonce counter + final-record/trailing checks. Truncation, trailing data, reordering, record duplication, header/policy/wrap/human substitution, and tampered records fail (structural errors or `File decryption failed...`). |
| v8 Prism Policy Stream: WebAuthn ordering / stale state / file-panel confusion | **Mitigated in the UI flow** | Policy setup (including the per-clause duplicate-card guard) is validated before any WebAuthn; only checked participant rows register fresh passkeys sequentially for v8 encrypt; decryption requests PRF only for filled passkey rows; the normal button shows a neutral prompt when passkey humans exist; loading a JSON/HTML packet source clears v8 state and vice versa; the File panel redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section; v8 downloads use `.pseal` and no v8 JSON/HTML export exists. |
| v8 Prism Policy Stream: rotation/migration/re-wrap/resumability/audit | **Not implemented** | v8 files are a single container (not resumable/seekable); no batch, migrate, rotate-file, re-wrap, or audit log; `rotate-file` rejects v8. Changing factors/participants/policy requires decrypting with the original shares and re-encrypting with the desired participants and policy (keep the original only when rotating colors/passphrases). v6 quorum files and v8 policy files are supported in the UI. |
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
- **Single-share human-gated files**: v5 `.pseal` files are suitable for a single human's secret file (up to 16 GiB, chunked) with card + optional passphrase + optional passkey. Caveat: v5 has no quorum variant (v6 is the separate quorum-file format), no resumable upload, no v5 rotation; rotate by decrypting and re-encrypting.
- **Quorum human-gated files (v6)**: a v6 `.pseal` file can require any k of 1–16 participants to supply their own colors/passphrase/Prism Card and optional passkey PRF. Caveat: threshold-of-shares, single container, no resumable upload, no v6 rotation/migration, chunks buffered in a Blob for download in the workbench UI (since 9.0.0), and no independent audit.
- **OR-of-clause approvals (v7 Prism Policy)**: a packet can be unlocked by "2 of 3 board members OR chair + legal" (`board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`), or by "Alice AND (Bob OR Carol)" expressed as two clauses `[Alice,Bob]` and `[Alice,Carol]`. This fits organizations with alternative approval paths/fallback roles while keeping one random CEK and one ciphertext. Caveat: policy structure and labels are public; any satisfied clause unlocks; one human holding enough cards/passkeys for a clause can satisfy it; the per-clause duplicate guard is not proof of distinct people; there is no NOT/veto/time/order/weighted policy and no policy signature/witness/audit log; packet-only (no v7 files/batch/migrate/rotate); no formal proof or independent audit.
- **Pure-card fallback clause / threshold-1 clause**: a policy may include a card-only clause (no passkey-required humans) so recipients can unlock with 0 PRFs when that clause is satisfied, or a threshold-1 clause to designate a single-member path (for example `{"id":"solo","threshold":1,"members":[1]}`). Caveat: OR semantics means the packet is only as strong as its weakest satisfied clause; use policies deliberately and force specific humans/passkeys with thresholds when needed.

## 8. Accessibility and operational notes

- **Manual card entry** remains the primary path: it works without a camera or biometric hardware, and the card code is printed in a readable monospace block. It is usable with screen readers and does not depend on color perception.
- **Swatches** pair each color with a glyph, hex value, and two-digit index, so verification does not rely on hue alone.
- **Passkeys are optional and opt-in per share**: v4 packets and v3 artifacts remain usable without any WebAuthn support. Users without a PRF-capable authenticator, or using an environment where `127.0.0.1`/plain HTTP prevents WebAuthn, can use v4 (card + colors + passphrase) or v3.
- **Where WebAuthn works**: use `localhost` or HTTPS; the stored `rpId` must equal `location.hostname`. Passkey creation/use requires a user gesture and authenticator user verification (PIN/biometric). Synced passkeys may appear on multiple devices; a device without the synced passkey or PRF output cannot satisfy the share.
- **Export pages**: v5 exported pages cannot invoke WebAuthn (origin binding). Passkey-required share rows expose a `share-prf` base64 input; the user must obtain the PRF on the origin that created the passkey (workbench) or via a CLI/other tool and paste it. Pasting a PRF is sensitive; do it offline and only on a trusted page.
- **Accessibility tradeoff**: passkeys add authenticator/hardware/browser dependencies and UV prompts; this is why they are optional. Liveness/biometric gesture and attestation policy remain roadmap items with their own privacy, accessibility, and false-accept/false-reject analysis.
- **v6 accessibility/UX**: v6 quorum files are created in the Human Wall k-of-n card (`#quorumFileInput` / `#quorumFileRunBtn` “加密所选文件为 v6 阈值流” / `#quorumFileStatus`; ≥2 complete participants, threshold 1..count, fixed 1 MiB chunks, no active Prism Card, `validateQuorumFileSetup` before WebAuthn) and decrypted in the Human Wall multi-human/policy decrypt section via `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”; share rows, passkey notes, threshold/total, local filename, fileId, public header bytes; no encrypted title shown). CLI participant/credential JSON and the core API remain available. For large participant sets, the public header can grow up to 64 KiB to accommodate passkey descriptors. The browser buffers v6 chunks in a Blob for download, so browser memory still bounds practical size.
- **v7 accessibility/UX**: the workbench Prism Policy composer reuses the quorum participant rows (labels, colors, passphrase, manual Prism Card code, passkey checkbox) and KDF selector, so no active Prism Card or camera is needed for v7; exported pages show one row per human with a manual PRF field for passkey-required humans. Policy JSON must be authored or templated and understood — clause summaries (`label (id): threshold of members humans — member labels`) and status text in the UI/export page explain which row groups can unlock. A policy with many clauses increases the public metadata and the number of wraps a human may hold; limits are 8 clauses and 64 member slots. The CLI requires participant files, a policy file, and repeated credential files, which is more ceremony than a single k-of-n quorum packet.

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

# rotate-file rejects v5 (and v6): decrypt with decrypt-file, then re-encrypt with encrypt-file --format v5
node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" --input-file "./secret.pdf.pseal" --out "./out.pseal"
```

- `encrypt-file --format v5` requires `--card-code` or `--card-file`; `--passkey-file` and `--passphrase` are optional. v5 files support a single human share only; there is no v5 quorum-file variant (use the separate `tri-color-file/v6` format for k-of-n quorum files).
- `decrypt-file` auto-detects v2/v3/v5; `--card-code`/`--card-file`/`--passkey-file` apply only to v5 containers and are rejected for v2/v3.
- `rotate-file` supports v2/v3 only and rejects v5/v6 with `rotate-file does not support <version> human-gate containers yet. Decrypt with \`decrypt-file\` and re-encrypt with \`encrypt-file --format <version>\`.` There is no v5/v6 migration or rotation path.
- File metadata (title, filename, MIME type, createdAt) is encrypted in the metadata record; the public header has the gate and crypto parameters but no filename. Chunking is up to 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunks (default 1 MiB). Files are not resumable.

### v6 quorum streaming files

Participant JSON (same shape as `quorum-encrypt`; `passkey` inline or `passkeyFile` are optional per participant, and `cardFile` may replace `cardCode`):

```json
{
  "label": "Alice",
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json",
  "kdf": "pbkdf2",
  "iterations": 600000
}
```

Credential JSON (`--credential-file`; repeat once per supplied share; `shareIndex` is 1..total):

```json
{
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "shareIndex": 1,
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json"
}
```

```bash
# Create a 2-of-3 v6 quorum streaming file (at least two participant files; explicit threshold)
node cli.js encrypt-file --format v6 --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --input-file "./secret.pdf" --out "./secret.v6.pseal" \
  --title "Board-only file" --kdf pbkdf2 --iterations 600000

# Decrypt with any k valid credential files (auto-detected v6 magic)
node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.v6.pseal" --out "./secret.restored.pdf"

# rotate-file rejects v5/v6/v8: decrypt, then re-encrypt with --format v6
node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.v6.pseal" --out "./out.pseal"
```

- CLI v6 requires ≥2 participant files and an explicit `--threshold` 1..n. Colors, passphrases, Prism Cards, and passkeys all come from participant JSON; top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected for v6.
- `decrypt-file` auto-detects v6 and requires repeated `--credential-file` JSON (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`). Top-level colors, card flags, `--passkey-file`, and global passphrase are rejected for v6. `--credential-file` on `decrypt-file` is rejected for v2/v3/v5; `--participant-file`/`--threshold` on `encrypt-file` are rejected for non-v6 formats.
- Output summaries include `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` also includes threshold/total. Missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper give generic `File decryption failed...`; too few shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`
- v6 files are single containers: not resumable, no v6 rotate/migrate/re-wrap, no v6 batch or export page; the v6 workbench UI exists since 9.0.0 (k-of-n v6 file block + generalized `.pseal` import/decrypt; chunks buffered in a Blob for download). v5 files remain single-share and unchanged.

### v7 Prism Policy packets

Policy definition file (`--policy-file`; the same JSON can be pasted into the UI `#policyText`):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

Participant JSON (1–16 files; same shape as `quorum-encrypt`/v6 participant files):

```json
{
  "label": "Alice",
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json",
  "kdf": "pbkdf2",
  "iterations": 600000
}
```

Credential JSON (`--credential-file`; repeat for each supplied human; `shareIndex` is required for multi-human v7 and matches the human's 1-based index in the participant list):

```json
{
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "shareIndex": 1,
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json"
}
```

```bash
# 4 humans, board 2-of-3 OR chair-legal 2-of-2; Alice (index 1) is the only passkey human
node cli.js encrypt --format v7 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --title "Board or Chair+Legal" --text "any one clause unlocks this" \
  --out "./memo.v7.json" --html-out "./memo.v7.html"

# Satisfy the pure-card board clause with Bob + Carol (0 PRFs)
node cli.js decrypt \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.json"

# Satisfy chair-legal with Alice (passkey PRF) + Dave (card)
node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./memo.v7.json"

# Also works with exported HTML or --stdin
node cli.js decrypt --credential-file "./bob.credential.json" --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.html"
```

- `--format v7` requires `--policy-file` and 1–16 `--participant-file` inputs. Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7 (factors belong in participant files; KDF flags are allowed as defaults). Missing participant/policy files give clear errors; policy validation errors (for example a clause not referencing every human, duplicate clause ids, out-of-range members, >64 member slots, duplicate members or out-of-range threshold) surface before KDF/WebAuthn.
- `decrypt` v7 requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); a v7 input without credential files errors with `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Existing strict checks reject top-level card/passkey/passphrase alongside credential files; top-level colors are optional/ignored with credential files. Works with `--input-file`, exported HTML, and `--stdin`.
- Semantics: any one clause whose threshold of member shares is supplied unlocks the packet. Each clause independently Shamir-splits the same random CEK; each human's KEK is derived once and reused for all clauses containing that human; shares from different clauses are not combinable. A passkey-required human needs a PRF only if their share is used in the satisfied clause.
- Errors mirror the core: missing Prism Card (`A Prism Card is required to decrypt this v7 policy packet.` / `A Prism Card is required for one or more human shares of this v7 policy packet.`), missing passkey (`Passkey verification is required ...`), missing passphrase (`A passphrase is required ...`), insufficient shares (`Not enough valid human shares to satisfy any policy clause.`), and generic payload failure (`Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`).
- Duplicate guard: when a clause has `threshold > 1`, creation rejects the same Prism Card secret or identical factor material among that clause's members; threshold-1 clauses and cards reused across clauses (not co-occurring in a threshold>1 clause) remain allowed; distinct cards sharing colors/passphrase remain allowed. Not proof of distinct people.
- Public metadata/limits: policy schema/clause ids/labels/thresholds/members, human labels, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `packetId`, title, `createdAt`, and surface are public and authenticated. `policyId` = first 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify([schema, clauses.map([id,label,threshold,memberIndices])]))`; bound in AAD and validated as 16 hex, not recomputed synchronously, not a signature/key verifier. Clause ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*` and unique; labels optional (default id), ≤64 chars without controls; members distinct 1..total; threshold 1..members.length; ≤64 total member slots; every human 1..n referenced. There is no NOT/veto/ordered/time/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, and no v7 file/batch/migrate/rotate/rotation path. `batch --format v7`, `migrate` v7, and `rotate` v7 are rejected; `rotate-file` is unchanged (v2/v3 only, rejects v5/v6). v7 export pages are self-contained and cannot call WebAuthn (passkey humans need a manually pasted PRF from the matching origin).

### v8 Prism Policy Stream files

```bash
# Same policy.json and participant/credential JSON shapes as v7.
# Encrypt: 1-16 participant files (at least 1) + exactly one policy file + input file; no --threshold.
node cli.js encrypt-file --format v8 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" \
  --title "Board or Chair+Legal file" --mime "application/pdf" \
  --chunk-size 1048576 --kdf pbkdf2 --iterations 600000

# Decrypt with any humans satisfying one clause (repeated credential JSON, factors inside).
node cli.js decrypt-file \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"

node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

- `encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` accepts 1–16 participant JSON files and exactly one policy JSON file, rejects `--threshold`, and rejects top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` (factors live in participant JSON; KDF flags, `--title`, `--mime`, `--chunk-size`, `--force` work as defaults). `--policy-file` is v8-only for `encrypt-file`; v6 still requires `--threshold` and rejects `--policy-file`.
- `decrypt-file` auto-detects v8 magic and requires at least one repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); top-level colors/card/passkey/global passphrase are rejected for v8; missing `shareIndex` on a multi-human file fails. Any one satisfied clause unlocks; passkey PRFs are needed only for passkey humans used in the satisfied clause (0-PRF card-only clauses work). Output summaries include `version`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, `title`, `filename`, `mimeType`, `bytes`, `chunks`, `out`.
- `rotate-file` rejects v8 (and v5/v6); `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; v8 has no packet, batch, migrate/rotate, rotation/re-wrap, resumable path, or export page. Limits: header JSON ≤64 KiB, metadata record ≤16 KiB, data ≤16 GiB, 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB). Error examples: `A v8 policy file requires human credentials.`; `Provide shareIndex for each credential of a multi-human v8 file.`; `Not enough valid human shares to satisfy any policy clause for this v8 file.`; `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.`
- Web UI: Prism Policy card `#policyFileInput` / `#policyFileRunBtn` / `#policyFileStatus` for v8 file encryption, and Human Wall `#quorumPolicyFileInput` for policy-file decryption (see the workbench section below). v6 quorum files are supported in the workbench since 9.0.0 (k-of-n v6 file controls + generalized `.pseal` import/decrypt).

### Web workbench

The browser workbench is the human-facing application shape. It manages Prism Cards (generate/download/import/scan, in-memory active card), v4 single/quorum flows, **v4+v5 quorum packet encrypt/decrypt flows**, and these v5 single/file flows: in the single-encryption panel, checking the Human Wall option plus the **v5 Passkey PRF** option (`singleHumanGate` + `singlePasskeyGate`) creates a v5 1-of-1 packet via real WebAuthn PRF (`navigator.credentials.create` then `get`, 32-byte salt, user gesture, `userVerification: "required"`); without the passkey option the same checkbox generates v4. After v5 passkey encryption, the workbench can download a passkey JSON (`{credentialId, salt, rpId, prf}`; contains the secret, for CLI interop). In the Decrypt panel, a v5 single passkey packet is detected and shows a **“使用 Passkey 验证并解密”** button (`passkeyDecryptBtn`) that re-invokes WebAuthn on the original origin with the stored descriptor, uses the active Prism Card + key dock colors/passphrase, checks `rpId === location.hostname`, and reports origin mismatch clearly; v5 card-only packets (no passkey) decrypt with the card + colors/passphrase without the passkey button. In the File panel, checking **“v5 人类气闸（使用当前 Prism Card）”** (`fileHumanGate`) switches to a v5 single-share `.pseal`; an additional **Passkey PRF** checkbox (`filePasskeyGate`) creates a new passkey and binds it to the file; without it, the v5 file is card-only. v5 files with a passkey descriptor invoke WebAuthn with the stored descriptor on decryption (origin must match). A passkey JSON containing the PRF secret can be downloaded after v5 single/file passkey encryption for CLI interop.

**v5 quorum in the workbench:** quorum participant rows each have a **Passkey PRF 用户验证（v5）** checkbox (`.quorum-participant-passkey`, unchecked by default). If any row is checked, the workbench calls WebAuthn create+get sequentially for each checked participant (fresh passkey PRF bound to a fresh 32-byte salt), attaches each participant's passkey, and calls `encryptQuorumPacketV5`; unchecked participants remain card-only. If no row is checked, it calls `encryptQuorumPacket` and produces v4 unchanged. `#quorumRunBtn` is labeled **“生成 v4/v5 阈值密文包”**; both JSON and standalone HTML exports work for v4 and v5 (v5 HTML keeps the pasted-PRF convention for passkey shares). There is **no quorum passkey JSON download** — quorum passkey PRFs are used only for that encryption and remain in page memory. The quorum decrypt section accepts v4 and v5 multi-human packets/exported HTML. For a v5 packet containing passkey-required shares, `#quorumPasskeyDecryptBtn` (**“使用 Passkey PRF 验证并解密”**, `.quorum-passkey-decrypt`, hidden unless such shares are loaded) appears beside `#quorumDecryptBtn`; it calls `acquirePasskeyPrf()` only for filled rows whose share has a passkey descriptor (after the stored `rpId` origin check), leaves filled non-passkey rows without a passkey, and decrypts with any k valid shares (so k filled card-only rows can clear the gate with 0 PRFs). Rows for passkey shares carry `data-passkey-required="true"` / `.quorum-passkey-share`, header meta **“需要 Passkey PRF”**, and `.quorum-share-passkey-note` with credentialId/rpId (origin mismatch highlighted in red; `#quorumPasskeyDecryptNote` carries the global note). On a v5 packet with passkey shares, the normal `#quorumDecryptBtn` only shows a neutral prompt to use the Passkey button and does not decrypt; v4 and v5 packets without passkey shares decrypt with the normal button. The general Decrypt panel routes v4/v5 multi-human quorum packets to the Human Wall quorum decrypt section (v5 single-card packets stay in the Decrypt panel). **v6 quorum file UI (since 9.0.0)** lives in the Human Wall k-of-n card and the generalized `.pseal` decrypt section (see 4.13); the file panel remains v3/v2 + v5 single-share and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section.

**v7 Prism Policy in the workbench:** a new Prism Policy card in the Human Wall panel provides `#policyText` (prefilled 2-human single-clause example), `#policyTemplateBtn` (“按当前参与者生成模板” — builds a single-clause template from the current complete participant count and current k; template only), `#policyRunBtn` (“生成 v7 棱镜条款密文包”), `#policyStatus`, `#policyOutput` (readonly JSON), `#policyDownloadJsonBtn`, `#policyDownloadHtmlBtn`. It reuses `#quorumTitle`, `#quorumPlain`, `#quorumParticipants` rows (labels/colors/passphrase/card code/passkey checkbox) and the KDF selector; `#quorumThreshold` is used only for the template. At least 1 complete participant (2+ recommended); empty rows are skipped; incomplete rows error. Policy JSON is parsed and validated via `validatePrismPolicy` **before** any WebAuthn; only checked participants sequentially register fresh passkeys via `createPasskeyPrf`; `encryptPolicyPacket` is called with `{kdf:getKdf()}`; **no active Prism Card is needed** (each row's manual card code is used). Status shows v7/policyId/clause summaries/human count/KDF/passkey labels/rpIds; JSON/HTML downloads use `sanitizeFilename`; the HTML note explains that exported pages cannot call WebAuthn and passkey shares need manually pasted PRFs from the matching origin. Busy state disables template/run/download/add-participant and restores afterwards. **v7 decrypt**: the quorum decrypt section accepts v4/v5 quorum packets and v7 Prism Policy packets; v7 renders one row per human (`data-share-index` = `human.index`), “Human x / N”, passphrase/Prism Card inputs, and a passkey descriptor note (`.quorum-share-passkey-note`, `data-passkey-required`, `.quorum-passkey-share`, origin-mismatch red); metadata shows “any one clause unlocks” with clause summaries (labels/thresholds/member labels). `#quorumPasskeyDecryptBtn`/`#quorumPasskeyDecryptNote` appear for passkey-required humans; only filled passkey rows acquire PRFs, filled card-only rows need none, and any satisfied clause decrypts (e.g. 0 PRF via 2+3 of the pure-card board clause). The normal `#quorumDecryptBtn` on a v7 packet with passkey humans shows a neutral prompt (no decryption); on no-passkey v7 packets it decrypts normally. Core errors are displayed. The stale-packet fingerprint for v7 includes version, packetId, policyId, full humans, and full policy so replacement packets re-render labels/passkey/clause info; v4/v5 fingerprint logic remains. The general Decrypt panel routes v7 packets (including single-human v7) to this section with a clear message; the v5 single passkey/decrypt flow is unchanged. No v7 passkey JSON download; PRFs stay in page memory for the encryption operation. v6 quorum files are supported in the workbench (since 9.0.0); v7 is packet-only.

**v8 Prism Policy Stream in the workbench:** the Prism Policy card keeps the v7 packet composer and adds `#policyFileInput` (file selector), `#policyFileRunBtn` (“加密所选文件为 v8 策略流”), and `#policyFileStatus`. It reuses the same participant rows, policy JSON, and KDF selector, validates the policy setup including the per-clause duplicate-card guard before any WebAuthn, registers sequential WebAuthn passkeys only for checked rows, streams fixed 1 MiB chunks, downloads `<original>.pseal`, needs no active Prism Card, and offers no v8 JSON/HTML export. The Human Wall multi-human/policy decrypt section generalizes `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”, accepts `.pseal`), parses the v6/v8 public header up to ~65,556 bytes by magic, renders human rows and clauses for v8, requires passkey PRF only for filled passkey rows, streams decryption to a download, shows a neutral prompt from the normal `#quorumDecryptBtn` when passkey humans exist, decrypts no-passkey policy files normally, and supports 0-PRF card-only clauses. Loading a JSON/HTML packet source clears v8 loaded state and loading a v8 file clears packet state. The File panel redirects both v6 quorum and v8 policy `.pseal` files to the Human Wall decrypt section; both v6 and v8 are supported in the workbench.

The UI is a thin layer over the shared core; actual control labels/IDs are documented in [USAGE.md](./USAGE.md). Existing v3/v4/v5/v6/v7/v8 behavior remains available (v6 and v8 files are both supported in the workbench; v6 UI added in 9.0.0).

All card, passkey, and plaintext processing is local; QR camera frames stay in the browser; manual card-code entry is always available. Passkey creation/use needs a user gesture, a PRF-capable authenticator, and `localhost` or HTTPS; `127.0.0.1` fails WebAuthn RP ID validation. The workbench never uploads PRF output, colors, passphrases, or plaintext, and stores the active card and latest passkey PRF only in page memory (not `localStorage`); downloaded passkey JSON is a secret file. See [USAGE.md](./USAGE.md) for workbench/CLI walkthroughs.

### Export pages

Standalone v5 export pages are self-contained: they embed the validated packet, the inline vendored Argon2id runtime, and a v5 decrypt runtime. They render one section per share (`data-share-index`) with three colors, an optional passphrase field when that share requires one, a Prism Card code field, and — for passkey-required shares — a `share-prf` base64 input with the credential ID and `rpId` shown as public facts. The page processes shares locally and loads no external assets or QR libraries. Because exported pages cannot call WebAuthn directly (passkeys are origin-bound), passkey-required rows require a PRF obtained on the origin that created the passkey (workbench) or via CLI/other tool. The exported page does **not** embed card codes, passphrases, plaintext, or PRF output.

Standalone **v7 Prism Policy** export pages are likewise self-contained: they embed the validated v7 packet (JSON-escaped), the inline vendored Argon2id runtime, and a v7 decrypt runtime. The hero shows policy clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, and `createdAt`. There is one section per human (`data-share-index`, `data-passkey`, `data-passkey-id`; classes `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, and `.share-prf` for passkey humans) with a manual PRF input. The handler validates the packet and calls `decryptPacketV7`; exported pages cannot invoke WebAuthn (origin-bound), and passkey humans need a PRF pasted from the matching origin/CLI. Labels/title/clause labels/descriptors are escaped; wrong/missing factors or insufficient clauses surface locally; no secrets (card codes, passphrases, plaintext, PRFs) are embedded. XSS tests are included in `tests/v7.test.mjs`.

## 10. Honest limitations and non-goals

- **Not proof of humanity.** v5 is a possession/knowledge/user-verification gate; it does not prove a person is biologically human, present, unique, sober, or uncoerced. WebAuthn UV is authenticator-local; there is no liveness check and no attestation verification or authenticator trust policy.
- **Not an AI detector and not absolute AI immunity.** An AI or bot that has the card code, colors, passphrase, and PRF can decrypt. An AI operating the human's browser or a local agent triggering a WebAuthn prompt can obtain user approval. JavaScript gates and UA checks are not security boundaries.
- **Passkey PRF is a factor, not magic.** A synced passkey may be replicated across devices by the platform/provider. A compromised authenticator/OS/browser/credential store or malicious extension can release the PRF. PRF output is a reusable 32-byte factor; leaking it (logs, chat, clipboard, pasted into an untrusted page) breaks that share. The CLI/core treats the supplied PRF as an opaque factor; origin/rpId binding is enforced by the browser WebAuthn call, not by the CLI.
- **Origin binding limits export pages.** Exported pages cannot invoke WebAuthn; users must paste a PRF obtained on the matching origin or via CLI. Cross-origin use needs PRF transfer and is not origin-protected once the PRF is pasted.
- **Bearer card.** The card code is a 160-bit secret, but it is equivalent to a bearer token if photographed, copied, or exfiltrated. Keep cards offline and never send a card with its decryption factors.
- **Quorum is threshold-of-shares, not threshold-of-people.** One human can hold k cards/passkeys; k cardholders/passkey holders can collude. A passkey share is only required if it is among the k shares used; choose threshold k=n or policy to force it. Distribution and custody are policy, not cryptography.
- **No recovery/escrow.** Lost cards, colors, passphrases, or passkeys/PRF cannot be recovered. Quorum may tolerate up to `total − threshold` lost shares if enough others remain, but the format does not track lost/revoked cards.
- **Weak inputs stay weak.** Three colors are ~2^69.42; passphrases can be weak; Argon2id is pure JavaScript and not constant-time/native-hardened. There is no secure memory wiping.
- **Scope limits.** No v4/v5/v7 packet batch, no v4/v5/v7 `migrate`/`rotate`, no v5/v6/v8 `rotate-file`, no v5 quorum file (v6 is the separate quorum-file format), no v8 packet or export page, and no resumable/seekable file. v5 files remain single human share only; v6 files are k-of-n quorum files (full workbench UI since 9.0.0 — k-of-n v6 file block + generalized `.pseal` import/decrypt; single container; no file-mode panel handling; chunks buffered for Blob download); v7 is packet-only; v8 is file-only (Prism Policy Stream, supported in the UI; single container; no batch/migrate/rotate/rotation/re-wrap). v4/v5/v7 packets are single/quorum/policy artifacts only. v3 remains the default for ordinary content. Legacy v1/v2 artifacts still decrypt under their old credentials.
- **Public metadata.** Labels, threshold/total, KDF parameters, passphrase modes, wrap metadata, passkey descriptor (credential ID, salt, rpId), packet/file ID are public/authenticated. Do not put secrets in labels.
- **v6 header/public metadata.** The v6 public header is limited to 64 KiB to fit up to 16 large passkey descriptors; it exposes all share labels, KDF parameters, passkey descriptors/credential IDs, wrapped shares, fileId, and chunk size (but no filename/title/MIME/timestamp). Filename/MIME/title/createdAt are encrypted in record 0 (≤16 KiB plaintext). The 64 KiB bound limits parser cost but the header is still public metadata; credential lists can be large if repeated.
- **v6 operational limits.** v6 quorum files are a single container (not resumable/seekable), have no re-wrap/rotation/migration, no batch path, and no audit/log; since 9.0.0 they have a workbench UI (k-of-n v6 file encrypt controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered in a Blob for download). The repeatable `npm run verify:invariants` harness supplements tests but is not an independent audit or formal proof. Losing a share/card/passphrase/passkey removes that share; any k of the remaining valid shares are needed. A local agent can still trigger WebAuthn prompts for a v5/v6/v7/v8 passkey share/human if the user approves.
- **v7 Prism Policy metadata and semantics.** Policy structure (clause ids/labels/thresholds/members), human labels, KDF parameters, passphrase modes, passkey descriptors, title/`createdAt`, `policyId`, and `packetId` are public and authenticated; `policyId` is a public identifier bound in AAD, not a key verifier or signature, and not recomputed synchronously at decryption. There is no NOT/veto/time/order/weighted policy, no policy evaluation beyond OR-of-threshold clauses, no hiding of policy structure, and no policy signature/witness/audit log proving which clause unlocked. One human holding enough cards/passkeys for a clause (or enough colluding humans) satisfies that clause; the per-clause duplicate guard (threshold>1) catches repeated cards/identical factor material within that clause but does not prove distinct people; cards may repeat in threshold-1 clauses or across clauses that never co-occur in a threshold>1 clause. Any satisfied clause unlocks — a card-only or low-threshold clause makes that path available by design. v7 is packet-only: no v7 files/batch/migrate/rotate/rotation/re-wrap; `rotate-file` rejects v5/v6/v8. PRFs stay in page memory during UI encryption, exported pages cannot call WebAuthn, and there is no v7 passkey JSON download. v6 quorum files and v8 policy files are supported in the UI.
- **v8 Prism Policy Stream limits.** v8 is file-only (no v8 packet or export page); it has no batch, `migrate`/`rotate`, rotation/re-wrap, resumable/seekable path, or audit log. `rotate-file` rejects v5/v6/v8 and accepts v2/v3 only. Policy structure, clause/human labels, thresholds/members, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `fileId`, surface fields, `chunkSize`, and every wrapped clause share are public and authenticated in a header of up to 64 KiB (same cap as v6, larger than v5's 16 KiB header; filename/title/MIME/`createdAt` remain encrypted in a ≤16 KiB metadata record). There is no NOT/veto/time/order/weighted/hidden policy, no policy signature/witness/audit log, and no proof of distinct humans; the per-clause duplicate guard is only a creation-time sanity check. Any one satisfied clause unlocks the file; one human holding enough cards/passkeys for a clause (or k colluders) can satisfy it. Passkey PRF cautions are unchanged; the CLI cannot perform WebAuthn and accepts PRF files/pasted PRFs (sensitive). v8 files are a single container (not resumable/seekable). v6 quorum files and v8 policy files are supported in the UI.
- **No independent audit or formal proof.** Internal tests, review, browser smoke, and release signing are not substitutes. No v5/v6/v7/v8 passkey/PRF handling, v6/v8 file formats (including v8 chunk/AAD binding and header bounds), v7/v8 Prism Policy construction (including cross-clause share independence), GF(2^8), AAD, export-page, or UI path (including the v6 Quorum Stream workbench UI and `validateQuorumFileSetup`) has been independently audited or formally verified for v1–v9. The repeatable `npm run verify:invariants` harness is testing, not an audit or formal proof.

## 11. Roadmap (not implemented)

These are future directions, not current features or commitments:

1. **Independent third-party audit and formal verification**: cryptographic/security review of v5/v6/v7/v8 passkey/PRF handling, v6/v8 file key-material/AAD/header bounds, v7/v8 Prism Policy access-structure construction and cross-clause share independence, v8 chunk/AAD binding, policyId/AAD binding, GF(2^8) sharing, export-page runtime, and UI flows (including the v9 v6 Quorum Stream workbench UI and `validateQuorumFileSetup`). The repeatable `scripts/verify-invariants.mjs` harness exists but is not a substitute for an independent audit or machine-checked formal proof.
2. **Liveness / biometric gesture**: a separate presence ceremony with privacy, accessibility, and false-accept/false-reject analysis; not implemented.
3. **WASM/native Argon2id** for performance and memory-hardness at high parameters.
4. **Resumable/seekable v8 and legacy v5/v6/v7 files**: resumable upload/decryption with authenticated random access; v6/v8 are currently single containers, and the v6 workbench UI buffers chunks in a Blob for download.
5. **v5–v8 rotation/migration and re-wrap**: a deliberate re-wrap or share-replacement ceremony for v5/v6/v8 files and v7/v8 policy artifacts without exposing the CEK; today the path is decrypt-and-recreate. No v8 rotation/re-wrap/migration or v5/v6 file migration exists.
6. **Attestation policy and authenticator trust**: optional authenticator attestation verification / allow-lists and a documented trust policy; not implemented.
7. **More authenticator/browser testing**: broader real-device testing of WebAuthn PRF, UV, synced passkeys, cross-browser behavior, and accessibility.
8. **Batch gates / richer UX**: v4/v5/v7/v8 batch support if ever added and richer multi-party approval UX; v6 remains a k-of-n quorum file without policy (use v8 for policy-controlled streaming files); no NOT/veto/time/order/weighted/hidden policies are implemented.


## 12. Verification status

- `node --test tests/v5.test.mjs` covers v5 single passkey packet encrypt/decrypt with/without passkey, missing/wrong PRF and 32-byte validation, credentialId mismatch, tamper rejection (gate/passkey descriptor/ciphertext), v5 quorum with mixed passkey/no-passkey shares and any-k subsets, v5 export pages (VM-executed; passkey shares processed locally with a pasted PRF; no secret material embedded), v5 streaming files (header/gate/passkey binding, chunk tamper/truncation/extra data/empty file, single-share enforcement, incremental record APIs), and v5 rejection by batch/migrate/rotate/bare packet arrays.
- CLI tests cover v5 single/quorum encrypt/decrypt, passkey-file and participant/credential passkey handling, missing/wrong passkey errors, v5 file encrypt/decrypt, missing card/passkey, and `rotate-file` rejecting v5.
- `node --test tests/v6.test.mjs` covers v6 quorum streaming files: k-of-n any-k decryption (mixed passkey/card-only shares, reordered colors, extra malformed credentials, missing-passkey/wrong-card/insufficient-share errors), header/gate/passkey-descriptor/fileId/record tamper rejection, streaming APIs + single-share convenience + 1-of-3 thresholds, large 16-share header/structural/aggregate-KDF-budget limits, duplicate Prism Card / identical factor rejection for threshold > 1 across v4/v5/v6 quorums, and `validateQuorumFileSetup` (valid threshold=1 setup accepted; out-of-range threshold rejected; default threshold/total/chunkSize returned without key derivation). The CLI v6 end-to-end test covers `encrypt-file --format v6` / `decrypt-file --credential-file`, any-k subsets, missing/wrong factors, top-level flag rejections, participant/credential JSON handling, and `rotate-file` rejecting v6.
- `node --test tests/v7.test.mjs` covers **v7 Prism Policy**: any-satisfied-clause encryption/decryption (including a shared human across clauses and 0-PRF card-only decryption), policy validation, per-clause duplicate-factor guards and limits, tamper/AAD binding, the v7 export page VM including XSS, and batch/migrate/rotate/bare-array scope rejection. The CLI v7 end-to-end test covers `encrypt --format v7 --participant-file ... --policy-file ...` / `decrypt --credential-file ...`, any-clause subsets (e.g. 1+2, 1+4, 2+3), missing policy/participant errors, top-level flag rejections, invalid/duplicate policies, JSON/HTML output without secrets, insufficient-share failure, and no-credential v7 error. `npm test` passes **91 tests** locally in 9.0.0 (85 prior + 5 v8 core + 1 v8 CLI; v6 assertions extended in place for `validateQuorumFileSetup`, no new test files/tests); verify the current count with `npm test`. `npm run verify:invariants` passes separately (not part of the 91 count; not an independent audit or formal proof).
- Browser smoke covers the v5 single passkey flow end to end (real WebAuthn PRF create+get through a CDP virtual authenticator configured with `hasPrf: true`; v5 packet shape, no plaintext/passphrase/card/PRF leakage into the packet, passkey JSON download, automatic-decrypt prompt, passkey-button decrypt, missing Prism Card rejection, origin mismatch (foreign `rpId`) rejection, hidden passkey controls for v4/v5 card-only packets) and the v5 file passkey flow (v5 single-share header/magic, 3 chunks, passkey JSON download, WebAuthn decrypt, missing card and origin mismatch rejection, and returning to v3 when the v5 gate is unchecked). It also covers **v5 quorum 2-of-3** (passkey checked only on Alice, active card cleared; packet shape/gate v2/no PRF leakage; JSON/HTML export; normal button neutral prompt; Passkey-button decrypt with shares 1+2; card-only shares 2+3 decrypt with 0 PRFs; insufficient-share rejection; Decrypt-panel routing; core-generated v5 quorum without passkey; quorum origin-mismatch rejection). It covers **v7 Prism Policy** (default+template; invalid policy rejected before WebAuthn with downloads disabled; 4-human 2-clause `board` 2-of-3 OR `chair-legal` 2-of-2 with Alice passkey-only and no active card, +1 credential; JSON/HTML validity and no secrets; passkey-button decrypt with humans 1+2 (1 PRF); pure-card decrypt with humans 2+3 (0 PRF); insufficient shares rejected; no-passkey v7 normal decrypt; Decrypt-panel routing for passkey and single-human v7; replacement v7 packet re-render), **v8** (invalid policy/duplicate-card rejection before WebAuthn with 0 PRFs/0 credentials/no download; 2 MiB+333 B 3-chunk real WebAuthn PRF encryption with fixed 1 MiB slices and metadata title = selected filename; 1-PRF decrypt; 0-PRF pure-card clause; insufficient-clause rejection with no download; neutral normal-button prompt; no-passkey policy normal decrypt; replacement-file re-render; non-v8/bad-header state clearing; v7 JSON clearing v8 state; File-panel v6/v8 redirect), and **v6 Quorum Stream UI** end to end: missing file / fewer than 2 complete participants / threshold > count / duplicate Prism Card at threshold>1 rejected before WebAuthn with 0 new credentials, 0 PRFs, and no download; 4-human 2-of-4 encryption of a 2 MiB + 333 B file in 3 chunks via `File.slice` with only Alice's passkey (+1 credential) and no active Prism Card; busy-state mutual exclusion/restoration of the Human Wall encrypt buttons; `PRISMSEALFILEv6\n` magic, 64 KiB-bounded public header with no filename/title/MIME/plaintext/card/passphrase/`prf`, encrypted metadata, and data record lengths `[1048592, 1048592, 349]`; decrypt import reading only the 65,556-byte header prefix and rendering 4 share rows; `解析密文包` keeping the loaded file/rows; normal-button neutral prompt; Alice+Bob decrypt (1 PRF) matching SHA-256 and downloading the restored file with the textarea empty; Bob+Carol card-only decrypt (0 new PRFs); a single share rejected with the exact core insufficient-shares message and no download; missing Prism Card surfacing the exact core error; replacement-file re-render; non-v6/v8 and malformed v6 headers clearing rows/buttons; v7 JSON clearing v6 state; a v8 file loading after v6; a no-passkey v6 file decrypting with the normal button (0 WebAuthn); File-panel redirect for v6 and v8 without downloading; and v3–v8 regressions with no page errors. The CDP virtual authenticator's resident credentials are capped at 3, so smoke calls `WebAuthn.clearCredentials` between the v7 and v5 file tests. It does not exercise v5/v7 exported HTML pages in a browser (the v5/v7 suites simulate those pages). `127.0.0.1` fails WebAuthn RP ID validation; use `localhost` or HTTPS. Real-device/browser coverage remains limited.
- `tests/v8.test.mjs` (5 tests) and the CLI v8 test were added in 8.0.0; the full `npm test` suite passes **91 tests** locally with release tests expecting 9.0.0 (v6 assertions were extended in place for `validateQuorumFileSetup`; no new test files/tests). `tests/v8.test.mjs` covers any-satisfied-clause streaming decryption (mixed passkey/card-only shares, shared human across clauses, 0-PRF card-only clauses, reordered colors, extra malformed/duplicate credentials, insufficient/missing-passkey/wrong-card errors), header/clause-wrap/policy/human/record tamper rejection, policy validation + per-clause duplicate-factor guards + aggregate work limits, large multi-human descriptors within the 64 KiB header limit, and streaming APIs + single-human convenience. The CLI v8 test covers `encrypt-file --format v8 --participant-file ... --policy-file ...` / `decrypt-file --credential-file ...`, any-clause subsets, missing/wrong factors, top-level flag rejections, and `rotate-file` rejecting v8. Browser smoke (run by the UI agent and re-run by the lead: `npm run build` + `npm run smoke:browser` passed with no page errors) covers v8 invalid policy/duplicate-card rejection before WebAuthn with 0 PRFs/0 credentials/no download; a 2 MiB+333 B 3-chunk real WebAuthn PRF encryption (Alice +1 credential) with fixed 1 MiB slices and metadata title = selected filename; 1-PRF (humans 1+2) decrypt; 0-PRF pure-card clause (humans 2+3); insufficient-clause (2+4) rejection with no download; neutral normal-button prompt; no-passkey policy normal decrypt; replacement-file re-render; non-v8/bad-header state clearing; v7 JSON clearing v8 state; File-panel v6/v8 redirect; and prior regressions. Browser smoke also covers the v6 Quorum Stream UI end to end (see above). `scripts/verify-invariants.mjs` / `npm run verify:invariants` is a separate public-API harness (v7/v8 truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards with exact-error checks, magic separation, v6/v8 multi-chunk tamper probes) run in CI/Pages/Release; it is not part of the 91 count and is not an independent audit or formal proof. Streaming encryptors (v3/v5/v6/v8) enforce one `encryptRecord` call per `(kind, index)` per instance (nonce-reuse guard, explicit error), and CLI strict JSON rejects conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) and non-string base64 fields; v5/v6/v8 tests cover the duplicate-record assertions and CLI alias conflicts.
- v5 export pages were measured/documented in tests; see `tests/v5.test.mjs`. No external assets or QR libraries are used.
- There is **no independent third-party audit or formal proof** for v1–v9: the passkey/PRF path, the Prism Card, Shamir/GF(2^8) code, v6/v8 file formats/header bounds, v7/v8 Prism Policy construction/cross-clause independence, v8 chunk/AAD binding, jsQR/qrcode-generator integration, the UI camera/passkey/quorum/policy/file paths (including the v9 v6 workbench UI and `validateQuorumFileSetup`), or the export-page runtimes have not been independently audited or machine-checked; the `npm run verify:invariants` harness is not a substitute.
- Release artifacts can be checked with the repository's SHA-256 manifest and Ed25519 tooling (`npm run release:verify`); that verifies artifact integrity/provenance against a trusted public key, not the security of the Human Wall.

## References

- [CRYPTOGRAPHY.md](./CRYPTOGRAPHY.md) — v5/v6/v7/v8 key schedules, domain strings, AAD, passkey descriptor/PRF handling, v5/v6/v8 file formats, v7/v8 Prism Policy construction, v9 v6 workbench/validateQuorumFileSetup/invariant harness, v4 unchanged
- [SCHEMA.md](./SCHEMA.md) — v5 packet and gate v2, passkey descriptor, v5/v6/v8 file headers/framing, v7 policy definition/packet schema, v8 policy stream schema, v9 validateQuorumFileSetup/invariant harness, CLI JSON, compatibility
- [THREAT_MODEL.md](./THREAT_MODEL.md) — assumptions, passkey/origin/synced-credential threats, v6 quorum file/workbench threats, v7/v8 Prism Policy threats, v9 workbench/invariant-harness limits, non-goals
- [ARCHITECTURE.md](./ARCHITECTURE.md) — modules, CLI/UI/export flows, v5/v6/v7/v8 runtimes
- [USAGE.md](./USAGE.md) — workbench/CLI walkthroughs
- [FAQ.md](./FAQ.md) — short answers, especially card/quorum/passkey/AI caveats
- [SECURITY.md](../SECURITY.md) — supported versions, audit status, dependency disclosure
- [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) — noble-hashes, qrcode-generator, jsQR
