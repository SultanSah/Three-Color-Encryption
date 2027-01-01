# CLI Workflows

## Contents

1. [Execution model](#execution-model)
2. [Single encryption](#single-encryption)
3. [Batch encryption](#batch-encryption)
4. [Decryption](#decryption)
5. [Migration](#migration)
6. [File encryption](#file-encryption)
7. [Output conventions](#output-conventions)
8. [Operational guidance](#operational-guidance)

<a id="execution-model"></a>
## 1. Execution model

Run commands from the repository root:

```powershell
node cli.js <command> ...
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

The CLI uses the repository's shared core module at `shared/tri-color-core.js`. v2 is the default for all new artifacts.

<a id="single-encryption"></a>
## 2. Single encryption

Minimal pattern (v2):

```powershell
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

Save packet JSON and standalone HTML page:

```powershell
node cli.js encrypt `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --title "Launch Note" `
  --text-file ".\\inputs\\launch-note.txt" `
  --out ".\\outputs\\launch-note.packet.json" `
  --html-out ".\\outputs\\launch-note.html"
```

Optional: `--iterations 600000` (v2 range 600000–2000000). `--format v1` is legacy-only and prints a warning. Stdout prints the packet JSON.

<a id="batch-encryption"></a>
## 3. Batch encryption

Minimal pattern:

```powershell
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file ".\\inputs\\batch.txt"
```

Save batch JSON, pages, and ZIP:

```powershell
node cli.js batch `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\inputs\\batch.txt" `
  --prefix "Release Batch" `
  --out ".\\outputs\\release-batch.json" `
  --pages-dir ".\\outputs\\pages" `
  --zip-out ".\\outputs\\release-batch.zip"
```

Accepted batch line formats: `Title | Content`, `Title :: Content`, `Content only`. Maximum 50 items and a combined PBKDF2 work budget of 32,000,000 iterations. Stdout prints the batch envelope JSON.

<a id="decryption"></a>
## 4. Decryption

```powershell
node cli.js decrypt `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\launch-note.packet.json"
```

Accepts v1/v2 packets, batch envelopes, and exported HTML pages. Legacy v1 input logs a migration reminder to stderr. Stdout prints a JSON object with `kind`, `version`, `legacy`, `results`, and `formatted`.

<a id="migration"></a>
## 5. Migration

```powershell
node cli.js migrate `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\legacy.packet.json" `
  --out ".\\outputs\\legacy.v2.json"
```

- Use `--html-out` for single packets, `--pages-dir` / `--zip-out` for batches.
- Use `--prefix` to override the batch title.
- Existing outputs are not overwritten unless `--force` is supplied.
- v2 input is verified and reused unless `--force` is supplied.
- Legacy batches over 50 items are split into multiple v2 envelope parts; file outputs get `.part-N` suffixes and stdout is a JSON array of envelopes.

<a id="file-encryption"></a>
## 6. File encryption

```powershell
node cli.js encrypt-file `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\inputs\\secret.pdf" `
  --out ".\\outputs\\secret.pdf.pseal"

node cli.js decrypt-file `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\secret.pdf.pseal" `
  --out ".\\outputs\\secret.restored.pdf"
```

`encrypt-file` accepts optional `--title`, `--mime`, and `--iterations`. Both commands enforce the 64 MiB file limit and refuse to overwrite existing outputs without `--force`.

<a id="output-conventions"></a>
## 7. Output conventions

Use stdout when the user wants an immediate JSON result in chat. Use file outputs when the user wants reusable artifacts (JSON, HTML, ZIP, `.pseal`). File commands never print raw file bytes to stdout.

<a id="operational-guidance"></a>
## 8. Operational guidance

- Prefer repeated `--color` flags for reliability.
- Prefer `--input-file` or `--text-file` for multiline content.
- Never log the color set or plaintext unnecessarily.
- Use v2 for every new artifact; do not use `--format v1` unless explicitly asked for legacy compatibility.
- Keep generated artifacts inside the requested workspace unless the user explicitly asks for another path.
- If the user requests a behavior change, update `shared/tri-color-core.js` first and then adjust CLI, UI, docs, and tests.
