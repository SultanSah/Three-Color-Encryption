# Agent Skill Guide

## Overview

`Three-Color-Encryption` ships with a repository-distributed Agent skill:

```text
skills/three-color-encryption-agent
```

This skill is not a separate cryptographic implementation. It is an AI-facing interface layered on top of the same shared core used by the browser UI, Node CLI, export-page generator, migration commands, and file-container implementation.

Shared implementation:

```text
shared/tri-color-core.js
```

## What the skill is for

Use the skill when an AI agent should:

- encrypt one message as a v2 packet without opening the browser
- batch-encrypt a list or text file
- decrypt a packet JSON file, batch envelope, or exported HTML page
- migrate a legacy v1 artifact to v2
- encrypt or decrypt a binary file as a `.pseal` container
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
- `encrypt-file`
- `decrypt-file`
- `help`
- `version`

## Core commands

### Single packet (v2 default)

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

### Batch run

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./inputs/batch.txt"
```

### Decrypt packet, batch, or exported page

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/packet.json"
```

### Migrate legacy v1 artifact

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/legacy.json" --out "./outputs/legacy.v2.json"
```

### Encrypt / decrypt a file

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal"

node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

## Output behavior

- `encrypt` prints the generated v2 packet JSON to stdout
- `batch` prints the generated v2 batch envelope JSON to stdout
- `decrypt` prints structured JSON with `kind`, `version`, `legacy`, `results`, and `formatted`
- `migrate` prints the resulting v2 packet/envelope JSON to stdout; progress is written to stderr
- `encrypt-file` / `decrypt-file` print JSON summaries (not file bytes) to stdout

Optional file outputs:

- `encrypt --out <packet.json>` / `--html-out <page.html>`
- `batch --out <batch.json>` / `--pages-dir <directory>` / `--zip-out <archive.zip>`
- `migrate --out <json>` / `--html-out <page.html>` / `--pages-dir <dir>` / `--zip-out <zip>`
- `encrypt-file --out <file.pseal>`
- `decrypt-file --out <file>`

## Safety rules

- v2 is the only recommended format for new secrets; `--format v1` is legacy compatibility only and prints a warning.
- `--iterations` only applies to v2 and must be 600000–2000000.
- Batch input is limited to 50 items and 32,000,000 combined PBKDF2 iterations; files are limited to 64 MiB.
- All commands that write files require `--force` to overwrite existing output paths.
- v2 batch input is limited to 50 items / 32,000,000 combined PBKDF2 iterations; legacy v1 batches keep 200 items / 50,000,000 iterations and migrate in `.part-N` chunks over 50 items.
- v2 packets must be inside a signed batch envelope; bare v2 packet arrays are rejected. Bare arrays remain accepted only for legacy v1 packets.
- Never log the three colors or plaintext unnecessarily.
- When changing cryptography, edit `shared/tri-color-core.js` first, then `cli.js`, `app.js`, docs, and tests.
