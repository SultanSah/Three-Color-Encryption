# Usage Guide

## Shared Key Rules

The tri-color key set follows four rules:

- enter exactly three colors
- colors must be distinct
- order does not matter
- all modes reuse the same active three-color key set

## Human UI Usage

The browser UI is the human-facing application shape.

### Single encryption

Use the single-encryption mode when you want one packet or one export page.

Output options:

- copy packet JSON
- export a standalone HTML page
- copy the ternary skeleton

### Batch processing

Use batch mode when one tri-color key set should protect multiple messages.

Each non-empty line becomes one encrypted packet.

Accepted formats:

- `Title | Content`
- `Title :: Content`
- `Content`

Batch outputs:

- one batch JSON envelope
- multiple standalone export pages
- one ZIP archive containing the batch envelope JSON and all exported HTML pages

### Decryption

The decrypt panel accepts:

- a single packet JSON object
- a batch envelope JSON object
- an exported HTML page file

Re-enter the original three colors and PrismSeal attempts decryption.

## CLI Usage

The CLI is the machine-facing application shape.

### Single packet

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

Optional file outputs:

- `--out <packet.json>`
- `--html-out <page.html>`

### Batch run

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./inputs/batch.txt"
```

Optional file outputs:

- `--out <batch.json>`
- `--pages-dir <directory>`
- `--zip-out <archive.zip>`

### Decrypt packet, batch, or HTML export

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/packet.json"
```

The decrypt command also accepts:

- batch envelope JSON files
- exported HTML pages
- stdin input via `--stdin`

## Agent Skill Usage

The repository-distributed skill lives at:

```text
skills/three-color-encryption-agent
```

Use it when an agent should call the CLI instead of driving the browser.

The skill is appropriate for:

- structured encryption tasks
- repeatable batch packaging
- file-based decrypt workflows
- automation or pipeline use

## Export Pages

Each exported HTML page is self-contained:

- embedded packet JSON
- built-in decrypt UI
- no external asset dependency

This makes each page easy to share, archive, or host separately.
