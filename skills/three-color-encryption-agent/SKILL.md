---
name: three-color-encryption-agent
description: PrismSeal tri-color v3/v4 encryption, optional passphrase, Argon2id, streaming encrypted files, batch export, rotation, migration, Prism Card Human Wall single-card or k-of-n quorum packets, and decryption workflows through the repository CLI. Use when Codex needs to generate v3/v4 packets, batch envelopes, standalone HTML pages, ZIP bundles, .pseal files, Prism Cards, rotate keys or passphrases, migrate legacy v1/v2 artifacts, or decrypt existing artifacts inside this repository.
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

Use `node cli.js encrypt` when the user wants to protect one plaintext item. New packets are v3 by default: Argon2id (19,456 KiB, t=2, p=1) with an optional passphrase and AES-GCM-256.

Use `--passphrase <text>` or `--passphrase-file <path>` (or `PRISMSEAL_PASSPHRASE`) to add a fourth secret. Use `--kdf pbkdf2 --iterations 600000` for the explicit PBKDF2-SHA256 fallback. Use `--out` to save packet JSON and `--html-out` to save a standalone HTML page. `--format v1`/`--format v2` are legacy compatibility only (`v1` prints a warning).

### Batch processing

Use `node cli.js batch` when the user wants one tri-color key set (and optional shared passphrase) to protect multiple items. v3 batches allow up to 20 items and a KDF work budget; all items share the passphrase mode and KDF policy.

Use `--out` for batch JSON, `--pages-dir` for standalone HTML pages, and `--zip-out` for the ZIP bundle.

### Decryption

Use `node cli.js decrypt` when the user provides any of:

- a v3, v2, or legacy v1 single packet JSON object
- a v3, v2, or legacy v1 batch envelope JSON object
- an exported HTML page from PrismSeal

Provide `--passphrase` if the artifact has one (missing/wrong passphrases fail). Prefer `--input-file` for file artifacts and `--stdin` for streamed content. Legacy v1/v2 input produces a migration reminder on stderr.

### Migration

Use `node cli.js migrate` when the user asks to upgrade legacy v1/v2 packets, batches, exported HTML pages, or legacy arrays to v3. Provide the original colors, the input path, `--out` (and optionally `--html-out` / `--zip-out` / `--pages-dir`), and the target `--passphrase`/KDF flags. Existing outputs need `--force`; already-v3 inputs are verified and reused unless `--force`/`--title`/`--prefix` requires re-encryption or envelope rebuild. Already-v3 inputs with passphrases need `--passphrase` to decrypt/verify. To change colors or passphrases, use `rotate` / `rotate-file` instead.

### Rotation

Use `node cli.js rotate` for packets, batches, and pages and `node cli.js rotate-file` for `.pseal` containers. Provide `--color` (old colors), `--new-colors` or repeated `--new-color` (new colors; omit to keep colors and only change/refresh the passphrase), `--old-passphrase`/`--passphrase`, `--new-passphrase` (omit to keep the old passphrase), and target KDF flags. Batches exceeding v3 limits are split into multiple envelopes with `Part N` titles / `.part-N` file outputs.

### File encryption

Use `node cli.js encrypt-file` / `decrypt-file` for binary files. v3 containers stream up to 16 GiB in 1 MiB chunks (`--chunk-size` 65,536–4,194,304; at most 16,384 chunks); metadata is encrypted inside the container. `decrypt-file` auto-detects v2/v3 magic; legacy v2 `.pseal` files are limited to 64 MiB. `rotate-file` upgrades/rekeys containers to v3 and preserves the input chunk size for v3 input. All file commands refuse to overwrite an existing output unless `--force` is passed.

### Human Wall v4 / Prism Card

Use `node cli.js card generate --out <card.html> [--json-out <card.json>] [--label <name>]` to create an offline **Prism Card** (160-bit bearer card code + QR + verification swatches). Treat the card HTML/JSON as an offline secret; stdout never prints the code.

Use `node cli.js encrypt --format v4 --card-code <code>|--card-file <file>` for a single-card Human Wall packet (optional `--passphrase`, KDF flags, `--html-out`). Decrypt single-card v4 packets with the original colors + `--card-code|--card-file` + optional `--passphrase`.

Use `node cli.js quorum-encrypt --threshold <k> --participant-file <json> ...` for a k-of-n quorum packet (2–16 participant files: `{label, colors, passphrase, cardCode|cardFile}`). Decrypt with repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile}`); top-level colors may be omitted when credential files supply them. Any k valid human shares recover the content key; fewer fail.

v4 packets are single-packet/quorum artifacts: `batch`, `encrypt-file`, `decrypt-file`, `migrate`, and `rotate` reject v4. The Human Wall assumes the offline card is not copied/exfiltrated and that k distinct humans hold the cards; a single human holding k cards can satisfy k-of-n. It is not proof of biology or liveness, and no independent third-party audit exists.

## Operating rules

- Treat the original three colors (and any passphrase) as the real secret. Do not log them unnecessarily.
- Prefer v3 for every new artifact; do not use `--format v1`/`--format v2` unless the user explicitly needs legacy compatibility.
- When the user provides large multiline content, prefer `--text-file`, `--input-file`, or `--stdin` over long inline arguments.
- When the user wants reusable artifacts, write them to explicit paths instead of leaving them only on stdout.
- Argon2id defaults: m=19,456 KiB, t=2, p=1; bounds m 19,456–262,144 KiB, t 2–10, p 1–4. PBKDF2 fallback: 600,000–2,000,000 iterations. `--iterations` is `t` for Argon2id and the iteration count for PBKDF2; pass `--kdf pbkdf2` when using PBKDF2 numbers.
- All output-writing commands need `--force` to overwrite existing files.
- v3 batches are limited to 20 items / KDF work budgets; v2 batches to 50 items / 32,000,000 PBKDF2 iterations; bare v2/v3 packet arrays are rejected (legacy v1 packet arrays only). Arrays of signed batch envelopes are accepted with ≤200 packets, duplicate-packet rejection, and aggregate work budgets. Legacy batches over limits migrate in `.part-N` chunks.
- Avoid passing secrets as command-line arguments when shell history/process lists are a concern; prefer `--passphrase-file` (single trailing newline stripped) or the `PRISMSEAL_*PASSPHRASE` environment variables. Streaming file outputs use temp files and clean them up on failure.
- When the user asks to change cryptography behavior, edit `shared/tri-color-core.js` first. The web UI, CLI, and this skill must keep using the same implementation.
- When the user asks how the skill works, explain that the skill is a CLI interface layered on top of the same shared core as the browser app.
- For v4 Human Wall tasks, never log or echo Prism Card codes, card JSON/HTML contents, participant/credential files, or share secrets; treat cards as offline bearer credentials. Prefer `--card-file` over inline `--card-code` where shell history/process lists matter.

## Output expectations

- `encrypt` prints a single v3 packet JSON object to stdout.
- `batch` prints a v3 batch envelope JSON object to stdout.
- `decrypt` prints a JSON object containing decrypted `results`, `version`, `legacy`, and `formatted` text.
- `migrate` / `rotate` print the resulting v3 packet/envelope JSON (or an array when split) to stdout.
- `encrypt-file` / `decrypt-file` / `rotate-file` print JSON summary objects to stdout (never binary file content).

Use the stdout JSON directly when the user wants immediate results in-chat. Use file outputs when the user wants artifacts that can be stored, shared, or reused.

Multi-part `migrate`/`rotate` outputs are JSON arrays of signed envelope parts (CLI also writes `.part-N` files). Those arrays can be passed back to `decrypt`, `migrate`, or `rotate`; avoid splitting them into bare packet arrays.
