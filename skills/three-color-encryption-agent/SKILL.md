---
name: three-color-encryption-agent
description: PrismSeal tri-color v3/v5 encryption (v4 Human Wall packets remain compatible), optional passphrase, Argon2id, streaming encrypted files, batch export, rotation, migration, Prism Card Human Wall single-card or k-of-n quorum packets with optional per-share WebAuthn Passkey PRF, v5 single-share human-gated files, v6 k-of-n quorum streaming files, and decryption workflows through the repository CLI. Use when Codex needs to generate v3/v5 packets, v5 Human Wall packets/files, v6 quorum streaming files, batch envelopes, standalone HTML pages, ZIP bundles, .pseal files, Prism Cards, passkey JSON workflows, rotate keys or passphrases, migrate legacy v1/v2 artifacts, or decrypt existing artifacts inside this repository.
---

# Three Color Encryption Agent

## Overview

Use the repository CLI as the primary execution surface for AI-driven workflows.

This skill exists so Codex can operate the same shared cryptographic core that powers the human-facing web UI. Do not automate the browser unless the user explicitly asks for UI interaction. Prefer `node cli.js ...` from the repository root.

## Quick start

- Work from the repository root.
- Use exactly three distinct colors; optionally add a fourth-secret passphrase.
- Prefer repeated `--color` flags over `--colors` when constructing commands programmatically.
- Use explicit output paths when the user wants files preserved.
- Read [references/cli-workflows.md](./references/cli-workflows.md) for command shapes, flags, and examples.

## Workflow choice

### Single encryption

Use `node cli.js encrypt` when the user wants to protect one plaintext item. New ordinary packets are v3 by default: Argon2id (19,456 KiB, t=2, p=1) with an optional passphrase and AES-GCM-256. Use `--format v5` for a Human Wall 2.0 packet (Prism Card + optional per-share passkey PRF; see below).

Use `--passphrase <text>` or `--passphrase-file <path>` (or `PRISMSEAL_PASSPHRASE`) to add a fourth secret. Use `--kdf pbkdf2 --iterations 600000` for the explicit PBKDF2-SHA256 fallback. Use `--out` to save packet JSON and `--html-out` to save a standalone HTML page. `--format v1`/`--format v2` are legacy compatibility only (`v1` prints a warning).

### Batch processing

Use `node cli.js batch` when the user wants one tri-color key set (and optional shared passphrase) to protect multiple items. v3 batches allow up to 20 items and a KDF work budget; all items share the passphrase mode and KDF policy.

Use `--out` for batch JSON, `--pages-dir` for standalone HTML pages, and `--zip-out` for the ZIP bundle.

### Decryption

Use `node cli.js decrypt` when the user provides any of:

- a v3, v2, or legacy v1 single packet JSON object, or a v4/v5 Human Wall single/quorum packet (v6 quorum files are decrypted with `decrypt-file`, not `decrypt`)
- a v3, v2, or legacy v1 batch envelope JSON object
- an exported HTML page from PrismSeal (including v4/v5 Human Wall pages)

Provide `--passphrase` if the artifact has one (missing/wrong passphrases fail). Prefer `--input-file` for file artifacts and `--stdin` for streamed content. Legacy v1/v2 input produces a migration reminder on stderr. For v4/v5 single packets provide `--card-code`/`--card-file` (v5 adds optional `--passkey-file`); for v5 quorum provide repeated `--credential-file` JSON with `passkey` or `passkeyFile` inside each credential file (v5 quorum passkey material is rejected at top level). Exported pages are accepted by CLI `decrypt` (as before); v4/v5 export pages are also self-contained in a browser, with v5 passkey shares requiring a pasted PRF in the page.

### Migration

Use `node cli.js migrate` when the user asks to upgrade legacy v1/v2 packets, batches, exported HTML pages, or legacy arrays to v3. Provide the original colors, the input path, `--out` (and optionally `--html-out` / `--zip-out` / `--pages-dir`), and the target `--passphrase`/KDF flags. Existing outputs need `--force`; already-v3 inputs are verified and reused unless `--force`/`--title`/`--prefix` requires re-encryption or envelope rebuild. Already-v3 inputs with passphrases need `--passphrase` to decrypt/verify. To change colors or passphrases, use `rotate` / `rotate-file` instead.

### Rotation

Use `node cli.js rotate` for packets, batches, and pages and `node cli.js rotate-file` for `.pseal` containers. Provide `--color` (old colors), `--new-colors` or repeated `--new-color` (new colors; omit to keep colors and only change/refresh the passphrase), `--old-passphrase`/`--passphrase`, `--new-passphrase` (omit to keep the old passphrase), and target KDF flags. Batches exceeding v3 limits are split into multiple envelopes with `Part N` titles / `.part-N` file outputs.

### File encryption

Use `node cli.js encrypt-file` / `decrypt-file` for binary files. v3 containers stream up to 16 GiB in 1 MiB chunks (`--chunk-size` 65,536–4,194,304; at most 16,384 chunks); metadata is encrypted inside the container. `--format v5` creates a single-human-share Human Wall 2.0 container (`PRISMSEALFILEv5\n`) requiring `--card-code`/`--card-file` plus optional `--passphrase` and `--passkey-file`; v5 files are single share only (no v5 quorum variant), not resumable, and up to 16 GiB / 16,384 chunks. `--format v6` creates a **k-of-n quorum Human Wall container** (`PRISMSEALFILEv6\n`): `encrypt-file --format v6 --threshold <k> --participant-file <json> ...` requires at least two participant files and an explicit threshold (1..n); each participant JSON is `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}` (paths from cwd; passkey optional per participant and mixable). Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options are rejected for v6. `decrypt-file` auto-detects v2/v3/v5/v6 magic and, for v6, requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`) with top-level colors/card/passkey/global passphrase rejected; `--credential-file` on file decryption is v6-only and `--participant-file`/`--threshold` on `encrypt-file` are v6-only. Card/passkey options apply only to v5 containers; legacy v2 `.pseal` files are limited to 64 MiB. `rotate-file` upgrades/rekeys v3 containers and preserves the input chunk size for v3 input; it rejects v5 and v6 with a clear message (decrypt with `decrypt-file`, re-encrypt with the matching `--format`). All file commands refuse to overwrite an existing output unless `--force` is passed.

### Human Wall v6 / v5 / v4 and Prism Cards

Use `node cli.js card generate --out <card.html> [--json-out <card.json>] [--label <name>]` to create an offline **Prism Card** (160-bit bearer card code + QR + verification swatches). Treat the card HTML/JSON as an offline secret; stdout never prints the code.

Use `node cli.js encrypt --format v5 --card-code <code>|--card-file <file> [--passkey-file <passkey.json>]` for a single-card Human Wall 2.0 packet (optional `--passphrase`, KDF flags, `--html-out`). Decrypt single-card v5 packets with the original colors + `--card-code|--card-file` + optional `--passphrase` + optional `--passkey-file`. v4 packets remain decryptable with the v4 flags (no passkey); v4 CLI behavior is unchanged.

`passkey.json` is `{credentialId, salt, rpId, prf}`: `credentialId` unpadded base64url (8–1366 chars; decoded 8–1024 bytes), `salt` 32-byte base64, `rpId` hostname, `prf` 32-byte standard base64. It is a secret factor file; the CLI cannot perform WebAuthn, so the PRF must be obtained from the browser/workbench or another WebAuthn tool. `--passkey-file` is rejected for non-v5 `encrypt`; v5 passkey shares may be mixed with non-passkey shares.

Use `node cli.js quorum-encrypt --threshold <k> --participant-file <json> ...` for a k-of-n quorum packet (2–16 participant files: `{label, colors, passphrase, cardCode|cardFile}`; v5 adds optional `passkey` inline or `passkeyFile`). v5 is auto-selected when any participant has `passkey`/`passkeyFile`; otherwise v4. Decrypt with repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile}`; v5 adds `passkey` or `passkeyFile`); top-level colors may be omitted when credential files supply them; top-level `--passkey-file` is rejected with `--credential-file`. Any k valid human shares recover the content key; fewer fail. A passkey-required share is needed only if it is among the k shares used.

v4/v5 packets are single-packet/quorum artifacts: `batch`, `migrate`, and `rotate` reject v4/v5; `rotate-file` rejects v5 and v6 (v4 has no file format). v5 adds single-share `.pseal` files via `encrypt-file --format v5`; there are no v5 quorum-file variants, v5 migration/rotation, or resumable files. **v6 Quorum Stream** adds k-of-n quorum streaming files via `encrypt-file --format v6` / `decrypt-file --credential-file` (1–16 shares, threshold 1..total, optional per-share passkey, v6 key-material/AAD/surface/fileId domains, header JSON ≤64 KiB, encrypted metadata, up to 16 GiB / 16,384 chunks); any k valid shares decrypt. v6 files are CLI/core only (not in the workbench UI), a single container (not resumable), and have no batch/migrate/rotate/`rotate-file`/export-page path. The Human Wall assumes offline cards are not copied/exfiltrated and that k distinct humans hold the cards; a single human holding k cards/passkeys can satisfy k-of-n (v6 included). v5/v6 passkeys are optional per share; browser UI flows (v5 single/quorum/file) bind origin/RP ID, passkeys may be synced across devices, and user verification is not liveness/attestation/trust policy. A local agent can invoke WebAuthn and obtain user approval; a leaked PRF is a reusable factor. There is no independent third-party audit.

## Operating rules

- Treat the original three colors (and any passphrase) as the real secret. Do not log them unnecessarily.
- Prefer v3 for ordinary new artifacts; use v5 only when a human-gate ceremony (Prism Card, optional passkey PRF, optional quorum) is intended; v4 remains for compatibility. Do not use `--format v1`/`--format v2` unless the user explicitly needs legacy compatibility.
- When the user provides large multiline content, prefer `--text-file`, `--input-file`, or `--stdin` over long inline arguments.
- When the user wants reusable artifacts, write them to explicit paths instead of leaving them only on stdout.
- Argon2id defaults: m=19,456 KiB, t=2, p=1; bounds m 19,456–262,144 KiB, t 2–10, p 1–4. PBKDF2 fallback: 600,000–2,000,000 iterations. `--iterations` is `t` for Argon2id and the iteration count for PBKDF2; pass `--kdf pbkdf2` when using PBKDF2 numbers.
- All output-writing commands need `--force` to overwrite existing files.
- v3 batches are limited to 20 items / KDF work budgets; v2 batches to 50 items / 32,000,000 PBKDF2 iterations; bare v2/v3 packet arrays are rejected (legacy v1 packet arrays only). Arrays of signed batch envelopes are accepted with ≤200 packets, duplicate-packet rejection, and aggregate work budgets. Legacy batches over limits migrate in `.part-N` chunks.
- Avoid passing secrets as command-line arguments when shell history/process lists are a concern; prefer `--passphrase-file` (single trailing newline stripped) or the `PRISMSEAL_*PASSPHRASE` environment variables. Streaming file outputs use temp files and clean them up on failure.
- When the user asks to change cryptography behavior, edit `shared/tri-color-core.js` first. The web UI, CLI, and this skill must keep using the same implementation.
- When the user asks how the skill works, explain that the skill is a CLI interface layered on top of the same shared core as the browser app.
- For v4/v5/v6 Human Wall tasks, never log or echo Prism Card codes, card JSON/HTML contents, passkey JSON/PRF outputs, participant/credential files, or share secrets; treat cards and passkey/PRF files as offline secrets. Prefer `--card-file`/`--passkey-file` over inline secrets where shell history/process lists matter. Passkey JSON files and pasted PRFs are factors; never embed them in packets, files, export pages, chat, or logs.
- v5 browser flow requirements: WebAuthn PRF extension, user gesture, user verification (`userVerification: "required"`), RP ID equal to the origin hostname; `127.0.0.1` fails WebAuthn RP ID validation (use `localhost` or HTTPS); non-PRF authenticators fail clearly. In the workbench, v5 quorum packets use a per-participant **Passkey PRF 用户验证（v5）** checkbox (any checked -> fresh passkey per checked participant and `encryptQuorumPacketV5`; none -> v4); v5 quorum decrypt uses **使用 Passkey PRF 验证并解密** only for filled passkey rows, and k card-only rows can decrypt with 0 PRFs; no quorum passkey JSON download is offered. Exported v5 pages cannot call WebAuthn and accept a pasted 32-byte base64 PRF for passkey shares. Synced passkeys may replicate; no liveness/attestation/trust policy, no independent audit. v6 quorum files are CLI/core only and are not supported by the workbench UI.

## Output expectations

- `encrypt` prints a single v3 packet JSON object to stdout by default (v4/v5 packet JSON when `--format v4|v5`).
- `batch` prints a v3 batch envelope JSON object to stdout.
- `decrypt` prints a JSON object containing decrypted `results`, `version`, `legacy`, and `formatted` text (v4/v5 supported with the appropriate card/passkey/credential flags).
- `migrate` / `rotate` print the resulting v3 packet/envelope JSON (or an array when split) to stdout.
- `encrypt-file` / `decrypt-file` / `rotate-file` print JSON summary objects to stdout (never binary file content). v6 summaries include `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` also includes `threshold`/`total`.

Use the stdout JSON directly when the user wants immediate results in-chat. Use file outputs when the user wants artifacts that can be stored, shared, or reused.

Multi-part `migrate`/`rotate` outputs are JSON arrays of signed envelope parts (CLI also writes `.part-N` files). Those arrays can be passed back to `decrypt`, `migrate`, or `rotate`; avoid splitting them into bare packet arrays. v4/v5 packets are not accepted by batch/migrate/rotate; v5 and v6 files are not accepted by `rotate-file`.
