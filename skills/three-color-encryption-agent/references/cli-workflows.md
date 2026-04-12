# CLI Workflows

## Contents

1. [Execution model](#execution-model)
2. [Single encryption](#single-encryption)
3. [Batch encryption](#batch-encryption)
4. [Decryption](#decryption)
5. [Output conventions](#output-conventions)
6. [Operational guidance](#operational-guidance)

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
- `help`
- `version`

The CLI uses the repository's shared core module at `shared/tri-color-core.js`.

<a id="single-encryption"></a>
## 2. Single encryption

Minimal pattern:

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

Stdout behavior:

- Prints the generated packet JSON object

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

Accepted batch line formats:

- `Title | Content`
- `Title :: Content`
- `Content only`

Stdout behavior:

- Prints the generated batch envelope JSON object

<a id="decryption"></a>
## 4. Decryption

Decrypt a packet file:

```powershell
node cli.js decrypt `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\launch-note.packet.json"
```

Decrypt an exported HTML page:

```powershell
node cli.js decrypt `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\launch-note.html"
```

Stream JSON through stdin:

```powershell
Get-Content ".\\outputs\\launch-note.packet.json" -Raw | node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --stdin
```

Stdout behavior:

- Prints a JSON object with:
  - `kind`
  - `results`
  - `formatted`

<a id="output-conventions"></a>
## 5. Output conventions

Use stdout when:

- the user wants an immediate result in-chat
- the payload is small enough to inspect directly
- no durable artifact is required

Use file outputs when:

- the user wants reusable files
- the workflow should create HTML pages or ZIP bundles
- the payload is large

<a id="operational-guidance"></a>
## 6. Operational guidance

- Prefer repeated `--color` flags for reliability.
- Prefer `--input-file` or `--text-file` for multiline content.
- Keep generated artifacts inside the requested workspace unless the user explicitly asks for another path.
- If the user requests a behavior change, update `shared/tri-color-core.js` first and only then adjust the CLI or web UI wrappers.
