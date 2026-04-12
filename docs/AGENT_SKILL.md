# Agent Skill Guide

## Overview

`Three-Color-Encryption` now ships with a repository-distributed Agent skill:

```text
skills/three-color-encryption-agent
```

This skill is not a separate cryptographic implementation. It is an AI-facing interface layered on top of the same shared core used by:

- the browser UI in `index.html` + `app.js`
- the Node CLI in `cli.js`
- the standalone export-page generator

That shared implementation lives in:

```text
shared/tri-color-core.js
```

## What the skill is for

Use the skill when an AI agent should:

- encrypt one message without opening the browser
- batch-encrypt a list or text file
- decrypt a packet JSON file
- decrypt a batch envelope
- decrypt an exported HTML page
- generate standalone HTML pages
- generate a ZIP bundle for batch output

## How the skill executes work

The skill tells the agent to call the repository CLI:

```bash
node cli.js help
```

The CLI supports three operational commands:

- `encrypt`
- `batch`
- `decrypt`

## Core commands

### Single packet

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

### Batch run

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./inputs/batch.txt"
```

### Decrypt packet or exported page

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/packet.json"
```

## Output behavior

- `encrypt` prints the generated packet JSON to stdout
- `batch` prints the generated batch envelope JSON to stdout
- `decrypt` prints structured JSON with `kind`, `results`, and `formatted`

Optional file outputs:

- `encrypt --out <packet.json>`
- `encrypt --html-out <page.html>`
- `batch --out <batch.json>`
- `batch --pages-dir <directory>`
- `batch --zip-out <archive.zip>`

## Why this matters

The project now follows a single-core architecture:

- humans use the browser UI
- agents use the skill and CLI
- both rely on the same tri-color cryptographic implementation

That means bug fixes or algorithm changes should be made in `shared/tri-color-core.js` first, then allowed to flow outward to both application shapes.
