# Usage Guide

## Shared Key Rules

The tri-color key set follows four rules:

- enter exactly three colors
- colors must be distinct
- order does not matter
- all modes reuse the same active three-color key set

New artifacts use **v2** by default. v1 packets, batches, and exported pages remain decryptable and can be upgraded with `migrate`.

## Human UI Usage

The browser UI is the human-facing application shape.

### Single encryption

Use the single-encryption mode when you want one v2 packet or one export page.

Output options:

- copy packet JSON
- export a standalone HTML page
- copy the ternary skeleton

### Batch processing

Use batch mode when one tri-color key set should protect multiple messages (up to 50 items and 32,000,000 combined PBKDF2 iterations, including the batch HMAC derivation). Legacy v1 batches retain separate 200-item / 50,000,000-iteration compatibility limits.

Each non-empty line becomes one encrypted packet.

Accepted formats:

- `Title | Content`
- `Title :: Content`
- `Content`

Batch outputs:

- one batch JSON envelope (`tri-color-cipher-batch/v2`)
- multiple standalone export pages
- one ZIP archive containing the batch envelope JSON and all exported HTML pages

### Decryption

The decrypt panel accepts:

- a v2 or legacy v1 single packet JSON object
- a v2 or legacy v1 batch envelope JSON object
- an exported HTML page file
- legacy v1 packet arrays (bare v2 packet arrays are rejected to prevent batch-MAC bypass)
- legacy items show a migration reminder

Re-enter the original three colors and PrismSeal attempts decryption.

### File mode

The 文件加解密 tab accepts a file up to 64 MiB:

- encrypt: choose a file, click “加密文件并下载 .pseal”
- decrypt: choose a `.pseal` file, click “解密并下载原文件”

The filename, MIME type, title, and content are encrypted inside the container. The public header only contains KDF parameters and public identifiers.

## CLI Usage

The CLI is the machine-facing application shape.

### Single packet

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

Optional flags:

- `--out <packet.json>`
- `--html-out <page.html>`
- `--title <title>`
- `--iterations <600000..2000000>` (v2 only)
- `--format v1` (legacy compatibility only; prints a warning)

### Batch run

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./inputs/batch.txt"
```

Optional file outputs:

- `--out <batch.json>`
- `--pages-dir <directory>`
- `--zip-out <archive.zip>`
- `--prefix <title>`
- `--iterations <n>`
- `--format v1` (legacy only)

### Decrypt packet, batch, or HTML export

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/packet.json"
```

The decrypt command also accepts:

- batch envelope JSON files
- exported HTML pages
- stdin input via `--stdin`
- legacy v1 artifacts (prints a migration reminder on stderr)

### Migrate legacy v1 → v2

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/legacy.json" --out "./outputs/legacy.v2.json"
```

- Accepts v1 single packets, v1 batches, arrays, and exported HTML pages.
- `--out` writes the v2 packet/envelope JSON.
- For singles: `--html-out <page.html>` writes a v2 export page.
- For batches: `--pages-dir <dir>` and `--zip-out <archive.zip>`.
- `--prefix <title>` overrides the batch title.
- Existing outputs are not overwritten unless `--force` is passed.
- v2 input is verified and reused unless `--force` is passed.
- Legacy v1 batches over 50 items are split into multiple v2 envelope parts; `--out` / `--zip-out` file outputs use `.part-1`, `.part-2`, … suffixes and stdout becomes a JSON array of envelopes.

### Encrypt and decrypt files

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal"

node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

Optional `encrypt-file` flags: `--title <title>`, `--mime <type>`, `--iterations <n>`, `--force`.

Both file commands refuse to overwrite an existing `--out` path unless `--force` is supplied. File limit: 64 MiB.

## Agent Skill Usage

The repository-distributed skill lives at:

```text
skills/three-color-encryption-agent
```

Use it when an agent should call the CLI instead of driving the browser. The skill is appropriate for:

- structured v2 encryption tasks
- repeatable batch packaging
- migration of legacy artifacts
- repeatable decrypt/file workflows
- automation or pipeline use

## Export Pages

Each exported HTML page is self-contained:

- embedded, validated packet JSON
- built-in decrypt UI (v1 + v2 runtime)
- no external asset dependency

The page does not include the original colors. For v1 exports a visible warning recommends re-encryption with v2.

## Error Handling and Limits

- `encrypt`/`batch`: default v2; `--format v1` is legacy and warns.
- `--iterations` only applies to v2; minimum 600,000, maximum 2,000,000.
- Batch limit: 50 items; combined PBKDF2 work budget: 32,000,000 iterations.
- Source import limit: 100 MiB; text packet ciphertext limit: 64 MiB.
- `.pseal` file limit: 64 MiB; metadata/header limit: 16 KiB.
- Decryption failures use one generic message for wrong colors and tampered packets.
- All commands that write files refuse to overwrite existing outputs unless `--force` is supplied.
- Bare JSON arrays are accepted only for legacy v1 packets; v2 packets require a signed batch envelope with `batchMac`.
