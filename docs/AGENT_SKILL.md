# Agent Skill Guide

## Overview

`Three-Color-Encryption` ships with a repository-distributed Agent skill:

```text
skills/three-color-encryption-agent
```

This skill is not a separate cryptographic implementation. It is an AI-facing interface layered on top of the same shared core used by the browser UI, Node CLI, export-page generator, migration/rotation commands, and streaming file implementation.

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
- stream-encrypt or stream-decrypt a binary file as a v3 `.pseal` container
- generate/import Prism Cards and create/decrypt v4 Human Wall single-card or k-of-n quorum packets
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

## Output behavior

- `encrypt` prints the generated v3 packet JSON to stdout
- `batch` prints the generated v3 batch envelope JSON to stdout
- `decrypt` prints structured JSON with `kind`, `version`, `legacy`, `results`, and `formatted`
- `migrate` / `rotate` print the resulting v3 packet/envelope JSON (or a JSON array when a batch splits into multiple parts); progress is written to stderr
- `encrypt-file` / `decrypt-file` / `rotate-file` print JSON summaries (never file bytes) to stdout

Optional file outputs:

- `encrypt --out <packet.json>` / `--html-out <page.html>`
- `batch --out <batch.json>` / `--pages-dir <directory>` / `--zip-out <archive.zip>`
- `migrate` / `rotate`: `--out <json>` / `--html-out <page.html>` / `--pages-dir <dir>` / `--zip-out <zip>`
- `encrypt-file --out <file.pseal>`; `decrypt-file --out <file>`; `rotate-file --out <file.pseal>`

### Prism Card and Human Wall v4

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

Participant JSON: `{label, colors:[3], passphrase, cardCode|cardFile}`; credential JSON: `{colors, passphrase, shareIndex, cardCode|cardFile}`. v4 is single/quorum packet only; batch/file/migrate/rotate reject it. Prism Card HTML/JSON contain a secret bearer card code — keep offline and never log it.

## Safety rules

- v3 is the recommended default for ordinary artifacts; v4 Human Wall is recommended for human-gated single/quorum packets (requires an offline Prism Card). `--format v1`/`--format v2` are legacy compatibility only (`v1` prints a warning); v4 is single/quorum packet only and rejected by batch/file/migrate/rotate.
- Passphrase flags/env (`--passphrase`, `--passphrase-file`, `PRISMSEAL_PASSPHRASE`, `--old-passphrase*`, `--new-passphrase*`) and KDF flags apply to v3/v4 (except old/new-passphrase flags, which apply to rotate/rotate-file); they are rejected for legacy v1/v2 formats.
- Argon2id defaults: m=19,456 KiB, t=2, p=1 (bounds m 19,456–262,144 KiB, t 2–10, p 1–4). PBKDF2 fallback: 600,000–2,000,000 iterations. `--iterations` means `t` for Argon2id and iteration count for PBKDF2.
- v3 batch input: at most 20 items, shared passphrase mode and KDF policy, Argon2id work Σ(m×t) ≤ 1,000,000 KiB-iterations, PBKDF2 work Σ iterations + 600,000 MAC ≤ 32,000,000. Legacy v2: 50 items / 32,000,000 PBKDF2 iterations; legacy v1: 200 items / 50,000,000 iterations.
- v3 files stream up to 16 GiB (chunk size 64 KiB–4 MiB, at most 16,384 chunks; default 1 MiB); legacy v2 `.pseal` files are limited to 64 MiB.
- v4 Human Wall: 1–16 shares, threshold 1..total; per-share KDF uses the same Argon2id/PBKDF2 bounds; aggregate gate budgets Argon2id ≤16,000,000 KiB-iterations, PBKDF2 ≤64,000,000. `encrypt --format v4` requires `--card-code`/`--card-file`; `quorum-encrypt` requires `--threshold` and ≥2 participant files. Card codes are offline bearer secrets.
- All commands that write files require `--force` to overwrite existing output paths.
- v2/v3 packets must be inside a signed batch envelope; bare packet arrays remain accepted only for legacy v1 packets. Arrays of signed batch envelopes are accepted (≤200 packets, no duplicate packets, aggregate work budgets enforced).
- Never log the three colors, passphrases, or plaintext unnecessarily; prefer `--passphrase-file` or environment variables over command-line arguments when shell history/process lists matter.
- Arrays of signed batch envelopes (multi-part outputs from `migrate`/`rotate`) are accepted inputs for `decrypt`, `migrate`, and `rotate`; each envelope is validated and MAC-verified independently.
- When changing cryptography, edit `shared/tri-color-core.js` first, then `cli.js`, `app.js`, docs, and tests.
