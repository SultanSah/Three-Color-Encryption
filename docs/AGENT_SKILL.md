# Agent Skill Guide

## Overview

`Three-Color-Encryption` ships with a repository-distributed Agent skill:

```text
skills/three-color-encryption-agent
```

This skill is not a separate cryptographic implementation. It is an AI-facing interface layered on top of the same shared core used by the browser UI, Node CLI, export-page generator, migration/rotation commands, and streaming file implementation.

Current release: **PrismSeal v9.1.0 "Prism Atelier / 极简工坊"** (latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台") — a UI/UX-only redesign: no CLI, format, crypto, core API, test-behavior, or invariant-harness changes; all 147 existing IDs, 6 tab order, v3–v8 functionality, WebAuthn flows, 91 tests, and the invariant harness are preserved. The live workbench uses the minimal Atelier design with technical prose in 10 collapsed `<details class="spec-details">` blocks (not deleted; docs retain full details), so all CLI workflows below are unchanged.

Shared implementation:

```text
shared/tri-color-core.js
```

## What the skill is for

Use the skill when an AI agent should:

- encrypt one message as a v3 packet (Argon2id default, optional fourth-secret passphrase, optional PBKDF2-SHA256 fallback) without opening the browser
- batch-encrypt a list or text file (signed v3 batch envelope)
- decrypt a packet JSON file, batch envelope, exported HTML page, or `.pseal` file
- migrate a legacy v1/v2 artifact to v3
- rotate colors and/or passphrases for packets, batches, pages, and files
- stream-encrypt or stream-decrypt a binary file as a v3 `.pseal` container (or an opt-in v5 single-share human-gated container, an opt-in v6 k-of-n quorum streaming container, or an opt-in v8 Prism Policy Stream container)
- generate/import Prism Cards and create/decrypt v4/v5 Human Wall single-card or k-of-n quorum packets; v5 adds an optional per-share WebAuthn Passkey PRF factor supplied via passkey JSON; v6 adds k-of-n quorum streaming files via `encrypt-file --format v6` / `decrypt-file --credential-file`
- create/decrypt **v7 Prism Policy packets** (OR of 1–8 threshold ceremony clauses over 1–16 human shares, ≤64 clause-member slots) via `encrypt --format v7 --participant-file ... --policy-file ...` and `decrypt --credential-file ...` (repeated), with `prism-policy/v1` policy definitions, optional per-human passkey PRFs and self-contained v7 export pages; v7 is packet-only
- create/decrypt **v8 Prism Policy Stream files** (`tri-color-file/v8`, magic `PRISMSEALFILEv8\n`) with the same `prism-policy/v1` schema via `encrypt-file --format v8 --participant-file ... --policy-file ...` and `decrypt-file --credential-file ...` (repeated), optional per-human passkey PRFs, a public header ≤64 KiB, encrypted metadata ≤16 KiB, up to 16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB; v8 is file-only (no packet/export page/batch/migrate/rotate/re-wrap/resumable path)
- validate v6 quorum-file setups through the core export `validateQuorumFileSetup(participants, options)` and run the repeatable invariant harness `npm run verify:invariants` (v7/v8 truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards with exact-error checks, magic separation, v6/v8 multi-chunk tamper probes; separate from the 91-test count; not an independent audit or formal proof)
- generate standalone HTML pages or a ZIP bundle

## How the skill executes work

The skill tells the agent to call the repository CLI from the repository root:

```bash
node cli.js help
```

Available commands:

- `encrypt`
- `batch`
- `decrypt`
- `migrate`
- `rotate`
- `encrypt-file`
- `decrypt-file`
- `rotate-file`
- `card`
- `quorum-encrypt`
- `help`
- `version`

## Core commands

### Single packet (v3 default)

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

With optional passphrase and PBKDF2 fallback:

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --text "secret text" --passphrase "fourth secret" --kdf pbkdf2 --iterations 600000
```

### v5 Human Wall 2.0 single packet (Prism Card + optional passkey)

```bash
node cli.js card generate --out "./alice-card.html" --json-out "./alice-card.json" --label "Alice"
# passkey.json: {credentialId, salt, rpId, prf} — prf is 32-byte standard base64; keep secret
node cli.js encrypt --format v5 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "optional fourth secret" --title "Human Wall 2.0 note" \
  --text "secret" --out "./note.v5.json" --html-out "./note.v5.html"
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./note.v5.json" --card-file "./alice-card.json" \
  --passkey-file "./alice-passkey.json" --passphrase "optional fourth secret"
```

Omit `--passkey-file` for a v5 share without a passkey (still requires the Prism Card). `--passkey-file` is v5-only; the CLI does not perform WebAuthn, so the PRF must be obtained separately from the browser/workbench or another WebAuthn PRF tool. The PRF is never stored in the packet.

### v7 Prism Policy packet (OR of threshold clauses)

Policy definition file (`--policy-file`, schema `prism-policy/v1`; clauses 1–8, unique ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`, optional label defaulting to id and ≤64 chars without controls, distinct members in 1..totalHumans with array order = Shamir positions, threshold 1..members.length, ≤64 total clause-member slots, every human 1..n referenced at least once):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

```bash
# Participant JSON: {label?, colors:[3], passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}
# Credential JSON:   {colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}
node cli.js encrypt --format v7 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --title "Board or Chair+Legal" --text "any one clause unlocks this" \
  --out "./memo.v7.json" --html-out "./memo.v7.html"

# Pure-card board clause (Bob + Carol) -> 0 PRFs
node cli.js decrypt \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.json"

# chair-legal clause (Alice with passkey/passkeyFile + Dave)
node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./memo.v7.json"
```

`--format v7` requires 1–16 `--participant-file` inputs and `--policy-file`; top-level `--color`/`--colors`, card flags, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7 (KDF flags are defaults). `decrypt` v7 requires repeated `--credential-file` JSON (one per supplied human); without them it reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Top-level card/passkey/passphrase flags are rejected alongside credential files; top-level colors are optional/ignored; `--input-file`, exported HTML, and `--stdin` work. Any one satisfied clause unlocks the single payload (each clause independently Shamir-splits the same random CEK; per-human KEK derived once; payload encrypted once); shares from different clauses are not combinable. A passkey-required human needs a PRF only if their share is used in the satisfied clause — e.g. board members 2+3 (pure card) decrypt with 0 PRFs. `Alice AND (Bob OR Carol)` is two clauses `[Alice,Bob]` and `[Alice,Carol]` (not one clause); threshold-1 clauses are allowed. Duplicate-factor guard applies per clause with `threshold > 1` (same card secret or identical factor material among that clause's members rejected at creation); threshold-1 clauses and cross-clause reuse (when not co-occurring in a threshold>1 clause) remain allowed; distinct cards sharing colors/passphrase remain allowed. Policy metadata (structure/labels/thresholds/members/human descriptors/policyId/packetId/title/createdAt) is public and authenticated; `policyId` is a public AAD-bound identifier, not a signature/key verifier, and not recomputed synchronously at decryption. No NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, no formal proof, no independent audit. v7 is packet-only: `batch --format v7`, `migrate`, and `rotate` reject v7; `rotate-file` is unchanged (v2/v3 only, rejects v5/v6); v7 export pages exist and are self-contained (no WebAuthn; passkey humans need a manually pasted PRF from the matching origin).

### v8 Prism Policy Stream file (OR of threshold clauses, streaming)

Same `policy.json` and participant/credential JSON shapes as v7 (see above), but file commands and no `--threshold`:

```bash
# Encrypt: 1-16 participant JSON files + exactly one policy file + input file.
node cli.js encrypt-file --format v8 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" \
  --title "Board or Chair+Legal file" --mime "application/pdf" \
  --kdf pbkdf2 --iterations 600000 --chunk-size 1048576

# Decrypt with any clause satisfied (repeated credential JSON; factors live inside).
node cli.js decrypt-file \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"

node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

`encrypt-file --format v8` accepts 1–16 participant JSON files (at least one) and exactly one `--policy-file`, rejects `--threshold`, and rejects top-level `--color`/`--colors`, card flags, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` (factors live in participant JSON; KDF flags, `--title`, `--mime`, `--chunk-size`, `--force` work as defaults). Participant JSON is strict: unknown fields/non-string values/non-array colors are rejected; conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) fail with `<label> must use either <X> or <Y>, not both: <path>`, and non-string base64 fields fail with `<field> must be valid base64.` (all formats). Streaming encryptors (v3/v5/v6/v8) reject re-encrypting the same `(kind, index)` on one instance. `--policy-file` is v8-only for `encrypt-file`; v6 still requires `--threshold` and rejects `--policy-file`. `decrypt-file` auto-detects v8 magic and requires repeated `--credential-file` JSON (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); top-level colors/card/passkey/global passphrase are rejected for v8; `shareIndex` is required for multi-human files. Any one satisfied clause unlocks; passkey PRFs are needed only for passkey humans used in the satisfied clause (0-PRF card-only clauses work). Output summaries include `version`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, `chunks`; decrypt summaries also include `title`/`filename`/`mimeType`/`bytes`. Errors include `A v8 policy file requires human credentials.`, `Provide shareIndex for each credential of a multi-human v8 file.`, `Not enough valid human shares to satisfy any policy clause for this v8 file.`, and `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.` Policy rules and duplicate-factor guard are identical to v7 (per clause with threshold > 1; threshold-1 clauses and cross-clause reuse allowed when not co-occurring in a threshold>1 clause; not proof of distinct people). The public header (≤64 KiB) exposes policy structure/labels/thresholds/members, human descriptors, wrapped shares, `policyId`, `fileId`, surface, and `chunkSize`; filename/title/MIME/`createdAt` stay encrypted (≤16 KiB metadata); no filename/title in header. Limits: header JSON ≤64 KiB, metadata record ≤16 KiB, data ≤16 GiB, ≤16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB). v8 is file-only: `encrypt`/`batch`/`decrypt` reject `--format v8`; `rotate-file` rejects v8 (and v5/v6) and accepts v2/v3 only (`decrypt-file` then `encrypt-file --format v8` with the desired participants and policy (keep the original only when rotating colors/passphrases)); no v8 export page, batch, migrate, rotate, re-wrap, or resumable path. `--credential-file` applies to v6/v8 only on `decrypt-file`. v6 quorum files and v8 policy files are supported in the workbench (k-of-n v6 file controls + generalized `.pseal` import/decrypt; Prism Policy file controls + Human Wall policy-file decrypt). No formal proof or independent audit for v1–v9; the separate `npm run verify:invariants` harness is not an audit or formal proof.

### v9.0.0 baseline v6 workbench, validateQuorumFileSetup, and invariant harness (unchanged in v9.1.0)

- `validateQuorumFileSetup(participants, options)` (core export): synchronous validation of the v6 quorum-file setup returning `{threshold, total, chunkSize}` **without deriving keys** — 1–16 participants, threshold default total / integer 1..total, participant colors/card/passphrase/KDF validation, aggregate KDF budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1 (threshold-1 duplicates allowed; distinct cards may share colors/passphrase), chunk size 64 KiB–4 MiB default 1 MiB. `createFileEncryptorV6` shares the internal `prepareQuorumFileSetupV6` helper; CLI behavior/errors are unchanged; the CLI still validates inside `createFileEncryptorV6`.
- v6 Quorum Stream workbench UI (since 9.0.0): the Human Wall k-of-n card adds `#quorumFileInput`, `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”), `#quorumFileStatus` (≥2 complete participants, threshold 1..count, fixed 1 MiB chunks via `File.slice`, metadata title = selected file name, `<original>.pseal` download, no active Prism Card, sequential WebAuthn passkeys only for checked rows, `validateQuorumFileSetup` before any WebAuthn, no v6 JSON/HTML export). Decryption uses the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”, ≤65,556 header bytes, magic-routed v6/v8; other files error directing v3/v5 to the File panel): v6 share rows/passkey notes/metadata (no encrypted title), `createFileDecryptorV6(header, null, {credentials})`, streaming meta/data records with framing/bounds checks, restored-file download with `#quorumDecryptOutput` empty, exact core errors, any k valid shares unlock, PRFs only for filled passkey rows, k card-only rows at 0 PRFs, neutral normal-button prompt when v6 has passkey shares, normal decrypt when none. All Human Wall encrypt flows share one busy/source-lock; v6/v8 snapshots are verified across WebAuthn; inputs lock during decrypt; v6/v8 files and JSON/HTML packet state clear each other; replacement/invalid/non-v6/v8 files clear rows/buttons; `解析密文包` keeps a loaded v6/v8 file/rows when the textarea is empty. The File panel redirects both v6 and v8 `.pseal` files while still handling v3/v5/v2 single-share files. v6 still has no export page/batch/migrate/rotate/rotation/re-wrap/resumable path; `rotate-file` rejects v5/v6/v8; CLI unchanged. The v6 UI buffers chunks for Blob download, so browser memory still bounds practical size. All of these v9.0.0 baseline behaviors are unchanged in v9.1.0 (UI-only redesign).
- Invariant harness: `scripts/verify-invariants.mjs` / `npm run verify:invariants` (also run in CI/Pages/Release; ~25 s locally) over public core APIs and PBKDF2 600k: v7 policy packet + v8 policy file truth table 16/16 subsets (4-human `board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]), v6 2-of-3 quorum file threshold matrix 8/8 subsets, policy structure guards (unreferenced human, duplicate member, duplicate clause id), `validateQuorumFileSetup` valid/duplicate-card/threshold-1/threshold-out-of-range/Argon2id-budget guards, cross-format magic separation, and v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes (header JSON, metadata record, non-final data, final data, truncation, trailing-byte append) with exact-error negative assertions. Output lines: “v7 policy packet + v8 policy file truth table: 16/16 subsets match OR-of-threshold semantics”, “v6 quorum file threshold matrix: 8/8 subsets match 2-of-3 semantics”, “policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK”, “v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK”, and “Note: this is a repeatable invariant harness, not an independent audit or formal proof.” It is not part of the 91-test `npm test` count.


### Batch run

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./inputs/batch.txt" --passphrase "fourth secret"
```

### Decrypt packet, batch, exported page, or file

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/packet.json" --passphrase "fourth secret"
```

### Migrate legacy v1/v2 artifact to v3

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/legacy.json" --out "./outputs/legacy.v3.json" \
  --passphrase "target passphrase"
```

### Rotate colors/passphrase

```bash
node cli.js rotate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" \
  --old-passphrase "old secret" --new-passphrase "new secret" \
  --input-file "./outputs/packet.json" --out "./outputs/packet.rotated.json"
```

### Encrypt / decrypt / rotate a file

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" --passphrase "fourth secret"

node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf" --passphrase "fourth secret"

node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" --old-passphrase "fourth secret" --new-passphrase "new secret" \
  --input-file "./secret.pdf.pseal" --out "./secret.pdf.rotated.pseal"
```

v5 single-share human-gated file (Prism Card required; passkey/passphrase optional):

```bash
node cli.js encrypt-file --format v5 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.v5.pdf.pseal" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" --passphrase "fourth secret"
node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.v5.pdf.pseal" --out "./secret.restored.pdf" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" --passphrase "fourth secret"
```

`decrypt-file` auto-detects v2/v3/v5/v6/v8 magic; card/passkey options apply only to v5; `--credential-file` applies to v6/v8. `rotate-file` rejects v5, v6, and v8; decrypt with `decrypt-file` and re-encrypt with the matching `--format` (for v8, decrypt with the original participants and policy and re-encrypt with the desired participants and policy; keep the original only when rotating colors/passphrases). v5 files are single human share only (no v5 quorum-file variant; v6 is the separate quorum-file format).

v6 k-of-n quorum streaming file (1–16 human shares; CLI encryption requires at least two participant files and an explicit threshold; participant/credential JSON shapes as in the quorum examples below, with `shareIndex` in each credential):

```bash
node cli.js encrypt-file --format v6 --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --input-file "./secret.pdf" --out "./secret.v6.pseal" \
  --title "Board-only file" --kdf pbkdf2 --iterations 600000
node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.v6.pseal" --out "./secret.restored.pdf"
```

For v6, top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options are rejected on both encrypt and decrypt; every share's factors go in participant (encrypt) or credential (decrypt) JSON (`cardCode|cardFile`, `passkey?|passkeyFile?`). `--credential-file` on `decrypt-file` applies to v6/v8 only; `--participant-file` applies to v6/v8 (with `--policy-file` for v8) and `--threshold` to v6 only on `encrypt-file`. v6 files are a single container: not resumable, no `rotate-file`/`migrate`/`rotate`/batch/export-page path; header JSON ≤ 64 KiB; any k valid shares decrypt. v6 quorum files now have a full workbench UI since 9.0.0 (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered for Blob download); v8 files have a separate policy stream format and workbench UI (see above).

## Output behavior

- `encrypt` prints the generated v3 packet JSON to stdout (v4/v5/v7 packet JSON when `--format v4|v5|v7`; v7 includes `policyId`, `policy`, `humans`, `packetId`, `cipherText` and no secret factors); packet commands reject `--format v8`
- `batch` prints the generated v3 batch envelope JSON to stdout
- `decrypt` prints structured JSON with `kind`, `version`, `legacy`, `results`, and `formatted`
- `migrate` / `rotate` print the resulting v3 packet/envelope JSON (or a JSON array when a batch splits into multiple parts); progress is written to stderr
- `encrypt-file` / `decrypt-file` / `rotate-file` print JSON summaries (never file bytes) to stdout; v8 summaries include `policyId`, `clauses`, `humans`, `chunks`, and `packetId` (= `fileId`)

Optional file outputs:

- `encrypt --out <packet.json>` / `--html-out <page.html>`
- `batch --out <batch.json>` / `--pages-dir <directory>` / `--zip-out <archive.zip>`
- `migrate` / `rotate`: `--out <json>` / `--html-out <page.html>` / `--pages-dir <dir>` / `--zip-out <zip>`
- `encrypt-file --out <file.pseal>`; `decrypt-file --out <file>`; `rotate-file --out <file.pseal>`

### Prism Card and Human Wall v4/v5/v6/v7/v8

```bash
node cli.js card generate --out "./alice-card.html" --json-out "./alice-card.json" --label "Alice"
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --format v4 --card-file "./alice-card.json" --passphrase "fourth secret" \
  --title "Human-only note" --text "secret" --out "./note.v4.json" --html-out "./note.v4.html"
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passphrase "fourth secret" --input-file "./note.v4.json"
node cli.js quorum-encrypt --threshold 2 \
  --participant-file "./p1.json" --participant-file "./p2.json" --participant-file "./p3.json" \
  --title "Board memo" --text "requires two humans" --out "./memo.v4.json"
node cli.js decrypt \
  --credential-file "./c1.json" --credential-file "./c3.json" --input-file "./memo.v4.json"
```

v5 quorum (auto-selected when any participant has `passkey` or `passkeyFile`; otherwise the same command creates v4):

```bash
node cli.js quorum-encrypt --threshold 2 \
  --participant-file "./p1.json" --participant-file "./p2.json" --participant-file "./p3.json" \
  --title "Board memo v5" --text "requires two humans" --out "./memo.v5.json"
node cli.js decrypt \
  --credential-file "./c1.json" --credential-file "./c3.json" --input-file "./memo.v5.json"
```

- Participant JSON: `{label, colors:[3], passphrase, cardCode|cardFile}`; v5 adds optional `passkey` inline `{credentialId, salt, rpId, prf}` or `passkeyFile` (path to a passkey JSON). Credential JSON: `{colors, passphrase, shareIndex, cardCode|cardFile}`; v5 adds `passkey` or `passkeyFile`. Relative `cardFile`/`passkeyFile` paths resolve from the working directory. Both loaders are strict: unknown fields (e.g. a misspelled `passPhrase`), non-string `passphrase`/`label`/`cardCode`/`cardFile`, and non-array/non-string `colors` entries fail instead of being silently ignored; conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) are rejected (`<label> must use either <X> or <Y>, not both: <path>`), and non-string base64 fields are rejected with `<field> must be valid base64.` (all formats). Streaming encryptors (v3/v5/v6/v8) reject re-encrypting the same `(kind, index)` on one instance with `File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.`
- v5 quorum: mixed passkey/no-passkey participants are allowed; any k valid shares decrypt. A passkey-required share needs its 32-byte PRF if it is among the k used; if k other valid shares suffice, the passkey share is not needed. Top-level `--passkey-file`, card flags, and a global passphrase (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected when `--credential-file` is used; passkey/card/passphrase material goes inside each credential file. `--passkey-file` is also rejected for non-v5 `encrypt`, for non-v5 `decrypt` inputs, and for card-only v5 inputs; card flags are rejected for v1/v2/v3 `decrypt` inputs.
- Prism Card HTML/JSON, passkey JSON, and participant/credential files contain secret factors (card codes, PRF outputs) — keep offline and never log or echo them. The CLI/core checks optional `credentialId` against the share descriptor but does not perform WebAuthn or verify origin/UV.
- v6 quorum files: participant JSON per `--participant-file` is `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`; credential JSON per `--credential-file` is `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`. `cardFile`/`passkeyFile` paths resolve from cwd; passkey is optional per share and mixable. `encrypt-file --format v6` requires ≥2 participants and an explicit `--threshold` (1..n); output summary includes `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` auto-detects v6 and includes `threshold`/`total`. Any k valid shares decrypt; insufficient shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`; missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper give generic `File decryption failed...`. v6 has no batch/migrate/rotate/rotate-file/resumable/export-page path (workbench UI exists since 9.0.0: k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup`; chunks buffered for Blob download); `rotate-file` rejects v5, v6, and v8.
- Scope: v4/v5/v7 packets are single/quorum/policy artifacts (v5 adds single-share files via `encrypt-file --format v5`; v6 adds k-of-n quorum files via `encrypt-file --format v6`; v8 adds policy streaming files via `encrypt-file --format v8`; v7 is packet-only); batch/migrate/rotate reject v4/v5/v7; `rotate-file` rejects v5, v6, and v8. v4 packets remain decryptable; v5 remains the Human Wall 2.0 packet format; v6 remains the quorum streaming file format (full workbench UI since 9.0.0: k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn); v7 is the Prism Policy packet format (workbench composer + quorum/policy decrypt); v8 is the Prism Policy Stream file format (workbench Prism Policy file controls + Human Wall policy-file decrypt); both v6 and v8 files are supported in the workbench.
- v7 Prism Policy: policy definition `{schema:"prism-policy/v1", clauses:[{id,label?,threshold,members:[...]}]}`; encrypt with `encrypt --format v7 --participant-file <json> ... --policy-file <json>` (1–16 participant files of the quorum/v6 shape; top-level factors rejected; KDF flags are defaults); decrypt with repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`). Rules: 1–8 clauses, ≤64 clause-member slots, 1–16 humans, every human 1..N referenced, unique clause ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`, labels ≤64 chars without controls (default id), distinct members in positional order, threshold 1..members.length; per-clause duplicate-factor guard for threshold>1; any one satisfied clause unlocks; passkey PRFs required only for passkey humans used in the satisfied clause (card-only clauses decrypt with 0 PRFs); shares from different clauses do not combine. Policy structure/labels/thresholds/members/human descriptors/`policyId`/`packetId`/title/createdAt are public and authenticated; `policyId` = first 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify([schema, clauses.map([id,label,threshold,memberIndices])]))`, bound in AAD, validated as 16 hex, not recomputed synchronously, not a signature/key verifier. No NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, no formal proof, no independent audit (v1–v9). v7 is packet-only: `batch`/`migrate`/`rotate` reject v7; `rotate-file` is unchanged (v2/v3 only, rejects v5/v6/v8); v7 export pages are self-contained and cannot call WebAuthn. Error behavior: explicit missing-card (`A Prism Card is required to decrypt this v7 policy packet.` / `...for one or more human shares...`), missing-passkey, and missing-passphrase messages; `Not enough valid human shares to satisfy any policy clause.`; generic payload failure `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`; multi-human credentials require `shareIndex`; no credentials → `A v7 policy packet requires human credentials.` CLI v7 without credential files → `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).`

- v8 Prism Policy Stream: same policy definition and participant/credential JSON shapes as v7, but file commands. `encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` needs 1–16 participant files and exactly one policy file, no `--threshold`, and rejects top-level factors (KDF/title/mime/chunk/force flags are defaults); `decrypt-file --credential-file <json> ...` auto-detects v8 magic and requires repeated credential JSON, with top-level factor flags rejected for v8. Same policy rules: 1–8 clauses over 1–16 humans (≤64 clause-member slots), every human 1..N referenced, unique clause ids 1–32 chars, labels ≤64 chars, distinct members in positional order, threshold 1..members.length; per-clause duplicate-factor guard for threshold>1 (same card secret or identical factor material among that clause's members rejected at creation; threshold-1 clauses and cross-clause reuse allowed when not co-occurring in a threshold>1 clause). Per human v8 KEK (three colors + optional passphrase + Prism Card + optional passkey PRF, derived once); each clause independently Shamir-splits the same random 32-byte CEK over GF(2^8) into threshold-of-members 32-byte sub-shares wrapped AES-GCM-256 with fresh `wrapIv` and clause AAD; metadata/data records encrypted once under the CEK with v8 chunk AAD binding the complete public header/policy/humans/salt/IV/surface/chunkSize/kind/index/isFinal; any one satisfied clause unlocks; passkey PRFs needed only for passkey humans used in the satisfied clause (0-PRF card-only clauses work); shares from different clauses do not combine. v8 domains: key material `["PrismSeal:key-material","v8",...]`, AAD `["PrismSealAAD","v8",...]`, surface `PrismSeal:v8:surface|`, fileId `PrismSeal:v8:file-id|`, policyId `PrismSeal:v8:policy-id|`; `policyId`/`fileId` are 16 hex, bound in AAD, not recomputed synchronously, not signatures/key verifiers. Public header ≤64 KiB exposes policy structure/labels/thresholds/members/human descriptors/wrapped shares/policyId/fileId/surface/chunkSize; filename/title/MIME/createdAt are encrypted (≤16 KiB metadata); no hidden policy structure. Limits: header JSON ≤64 KiB, metadata ≤16 KiB, data ≤16 GiB, 16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB). v8 is file-only: `encrypt`/`batch`/`decrypt` reject `--format v8`; `rotate-file` rejects v5/v6/v8; no v8 packet/export page/batch/migrate/rotate/re-wrap/resumable path; `--credential-file` applies to v6/v8 only. v6 quorum files and v8 policy files work in the workbench (k-of-n v6 file controls + generalized `.pseal` import/decrypt; Prism Policy file controls + Human Wall policy-file decrypt). No NOT/veto/time/order/weighted/hidden policy, no policy signature/witness/audit log, no formal proof or independent audit (v1–v9); passkey cautions unchanged; CLI cannot perform WebAuthn and accepts PRF files/pasted PRFs (sensitive).

## Safety rules

- v3 is the recommended default for ordinary artifacts; v5 Human Wall 2.0 is recommended for human-gated single/quorum packets and v5 single-share files; v6 Quorum Stream is recommended for k-of-n quorum streaming files (requires an offline Prism Card per share; optional per-share passkey PRF); v7 Prism Policy is recommended only when an OR of threshold ceremony clauses is intended for a packet (packet-only; requires participant and policy JSON files; public policy metadata); v8 Prism Policy Stream is recommended only when an OR of threshold ceremony clauses is intended for a streaming file (file-only; requires participant and policy JSON files; public header ≤64 KiB exposes policy metadata/wrapped shares; encrypted metadata). v4 packets remain decrypt-compatible. `--format v1`/`--format v2` are legacy compatibility only (`v1` prints a warning); v4/v5/v7 packets are rejected by batch/migrate/rotate; v5, v6, and v8 files are rejected by `rotate-file`.
- Passphrase flags/env (`--passphrase`, `--passphrase-file`, `PRISMSEAL_PASSPHRASE`, `--old-passphrase*`, `--new-passphrase*`) and KDF flags apply to v3/v4/v5 (except old/new-passphrase flags, which apply to rotate/rotate-file); they are rejected for legacy v1/v2 formats. For v7/v8, KDF flags act as defaults for all humans, but top-level passphrase flags/`PRISMSEAL_PASSPHRASE` are rejected (passphrases belong in participant/credential JSON); v7 `decrypt` and v8 `decrypt-file` require repeated `--credential-file` JSON; v8 `encrypt-file` and v7 `encrypt` require `--participant-file ... --policy-file ...` and reject top-level colors/card/passkey flags.
- v7 Prism Policy: 1–8 clauses over 1–16 humans (≤64 clause-member slots); every human 1..N referenced; unique clause ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`; labels ≤64 chars without controls (default id); members distinct 1..N in positional order; threshold 1..members.length; per-clause duplicate-factor guard for threshold>1 (same card secret or identical factor material among that clause's members rejected at creation; threshold-1 clauses may repeat; distinct cards sharing colors/passphrase allowed; cards reusable across clauses when no threshold>1 clause contains both duplicates). Any one clause whose threshold of member shares is supplied unlocks the single payload (each clause independently Shamir-splits the same random CEK; per-human KEK derived once; payload encrypted once; shares from different clauses do not combine). Passkey PRFs are needed only for passkey humans used in the satisfied clause; card-only clauses decrypt with 0 PRFs. Policy structure/labels/thresholds/members/human descriptors/`policyId`/`packetId`/title/createdAt are public and authenticated; `policyId` is a public AAD-bound identifier (validated as 16 hex, not recomputed synchronously), not a signature/key verifier. No NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log; no formal proof or independent audit (v1–v9); v7 is packet-only (no v7 files/batch/migrate/rotate/rotation/re-wrap; `rotate-file` rejects v5/v6/v8 and accepts v2/v3 only; v7 export pages exist and cannot call WebAuthn — passkey humans need a manually pasted PRF from the matching origin); v8 is file-only (no v8 packet/export page/batch/migrate/rotate/rotation/re-wrap/resumable path; same policy metadata exposure plus wrapped shares in a ≤64 KiB public header; metadata encrypted).
- Argon2id defaults: m=19,456 KiB, t=2, p=1 (bounds m 19,456–262,144 KiB, t 2–10, p 1–4). PBKDF2 fallback: 600,000–2,000,000 iterations. `--iterations` means `t` for Argon2id and iteration count for PBKDF2.
- v3 batch input: at most 20 items, shared passphrase mode and KDF policy, Argon2id work Σ(m×t) ≤ 1,000,000 KiB-iterations, PBKDF2 work Σ iterations + 600,000 MAC ≤ 32,000,000. Legacy v2: 50 items / 32,000,000 PBKDF2 iterations; legacy v1: 200 items / 50,000,000 iterations.
- v3 files stream up to 16 GiB (chunk size 64 KiB–4 MiB, at most 16,384 chunks; default 1 MiB); legacy v2 `.pseal` files are limited to 64 MiB.
- v4 Human Wall: 1–16 shares, threshold 1..total; per-share KDF uses the same Argon2id/PBKDF2 bounds; aggregate gate budgets Argon2id ≤16,000,000 KiB-iterations, PBKDF2 ≤64,000,000. `encrypt --format v4` requires `--card-code`/`--card-file`; `quorum-encrypt` requires `--threshold` and ≥2 participant files. Card codes are offline bearer secrets.
- v5 Human Wall 2.0: same share/KDF/card limits as v4; adds optional per-share passkey descriptor (`credentialId` unpadded base64url 8–1366 chars / 8–1024 bytes, `salt` 32 bytes, `rpId` hostname) and 32-byte PRF input. `encrypt --format v5` requires `--card-code`/`--card-file`; `--passkey-file`/`passkey`/`passkeyFile` are optional. `quorum-encrypt` with any passkey participant auto-selects v5. Browser WebAuthn needs a user gesture, UV, PRF-capable authenticator, and `localhost`/HTTPS (`127.0.0.1` fails RP ID validation); synced passkeys may replicate; no liveness/attestation/trust policy and no independent audit. When threshold > 1, quorum creation rejects duplicate Prism Card secrets or identical factor material across participants (v4/v5/v6); for v7/v8 the same guard applies per clause with threshold > 1; give each human in a threshold>1 clause a distinct card. v5 files are single human share only (up to 16 GiB, 16,384 chunks, no quorum, no resumable, no v5 rotation/migration).
- v6 Quorum Stream: 1–16 shares, threshold 1..total (CLI requires ≥2 participant files + explicit threshold); header JSON ≤64 KiB; metadata encrypted (≤16 KiB plaintext); same KDF bounds/aggregate budgets as v4/v5; per-share optional passkey. `encrypt-file --format v6` uses participant JSON only (top-level colors/card/passkey/passphrase rejected); `decrypt-file` uses repeated `--credential-file` JSON only. Any k valid shares decrypt; it is threshold-of-shares, not distinct-person proof. When threshold > 1, duplicate Prism Card secrets or identical factor material across participants are rejected at creation. v6 is a single container: no batch, migrate/rotate, `rotate-file`, resumable/seekable, or export-page path; the workbench UI exists since 9.0.0 (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered for Blob download); the separate `npm run verify:invariants` harness is not an independent audit or formal proof.
- v8 Prism Policy Stream: header JSON ≤64 KiB; metadata encrypted (≤16 KiB plaintext); data ≤16 GiB, ≤16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB); per-human KDF bounds/aggregate budgets; per-clause duplicate guard for threshold>1. Public header/JSON exposes policy structure, clause/human labels, thresholds/members, KDF parameters, passphrase modes, passkey descriptors, wrapped shares, `policyId`, `fileId`, surface, and `chunkSize`; filename/title/MIME/`createdAt` are not in the header and remain encrypted. `encrypt-file --format v8` uses participant JSON + exactly one policy file (1–16 participant files, no `--threshold`; top-level factors rejected); `decrypt-file` uses repeated `--credential-file` JSON (top-level factors rejected). Any one satisfied clause unlocks; v6 quorum files and v8 files have full workbench support (v6 k-of-n file controls + generalized `.pseal` import/decrypt; v8 Prism Policy file controls + Human Wall policy-file decrypt); v8 has no batch/migrate/rotate/`rotate-file`/re-wrap/resumable/export-page path; no formal proof or independent audit (v1–v9); the separate `npm run verify:invariants` harness is not an audit or formal proof.
- All commands that write files require `--force` to overwrite existing output paths.
- v2/v3 packets must be inside a signed batch envelope; bare packet arrays remain accepted only for legacy v1 packets. Arrays of signed batch envelopes are accepted (≤200 packets, no duplicate packets, aggregate work budgets enforced).
- Never log the three colors, passphrases, Prism Card codes, passkey JSON/PRF outputs, participant/credential secrets, or plaintext unnecessarily; prefer `--passphrase-file` or environment variables over command-line arguments when shell history/process lists matter, and keep passkey/card files offline.
- Arrays of signed batch envelopes (multi-part outputs from `migrate`/`rotate`) are accepted inputs for `decrypt`, `migrate`, and `rotate`; each envelope is validated and MAC-verified independently.
- When changing cryptography, edit `shared/tri-color-core.js` first, then `cli.js`, `app.js`, docs, and tests.
