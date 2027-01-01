# CLI Workflows

## Contents

1. [Execution model](#execution-model)
2. [Single encryption](#single-encryption)
3. [Batch encryption](#batch-encryption)
4. [Decryption](#decryption)
5. [Migration](#migration)
6. [Rotation](#rotation)
7. [File encryption](#file-encryption)
8. [Human Wall v4 and Prism Cards](#human-wall)
9. [Output conventions](#output-conventions)
10. [Operational guidance](#operational-guidance)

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
- `rotate`
- `encrypt-file`
- `decrypt-file`
- `rotate-file`
- `card`
- `quorum-encrypt`
- `help`
- `version`

The CLI uses the repository's shared core module at `shared/tri-color-core.js`. v3 is the default for all new artifacts: Argon2id + AES-GCM-256, with an optional fourth-secret passphrase and explicit PBKDF2-SHA256 fallback.

<a id="single-encryption"></a>
## 2. Single encryption

Minimal pattern (v3):

```powershell
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

With passphrase and PBKDF2 fallback, saving packet JSON and HTML:

```powershell
node cli.js encrypt `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --title "Launch Note" `
  --text-file ".\\inputs\\launch-note.txt" `
  --passphrase-file ".\\secrets\\passphrase.txt" `
  --kdf pbkdf2 --iterations 600000 `
  --out ".\\outputs\\launch-note.packet.json" `
  --html-out ".\\outputs\\launch-note.html"
```

KDF flags (v3/v4; rejected for v1/v2): `--kdf argon2id|pbkdf2`; Argon2id `--iterations` (t, 2–10, default 2), `--memory-kib` (m, 19,456–262,144, default 19,456), `--parallelism` (p, 1–4, default 1); PBKDF2 `--iterations` 600,000–2,000,000 (default 600,000). Passphrase: `--passphrase`, `--passphrase-file`, or `PRISMSEAL_PASSPHRASE` (applies to v3/v4). `--format v1`/`--format v2` are legacy-only and reject passphrase/KDF flags (`v1` prints a warning). Stdout prints the packet JSON.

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
  --passphrase "fourth secret" `
  --out ".\\outputs\\release-batch.json" `
  --pages-dir ".\\outputs\\pages" `
  --zip-out ".\\outputs\\release-batch.zip"
```

Accepted batch line formats: `Title | Content`, `Title :: Content`, `Content only`. v3 limits: 20 items; shared passphrase mode and KDF policy; Argon2id work Σ(memoryKiB × iterations) ≤ 1,000,000 KiB-iterations; PBKDF2 work Σ iterations + 600,000 MAC ≤ 32,000,000. Legacy v2: 50 items / 32,000,000 PBKDF2 iterations; legacy v1: 200 items / 50,000,000 iterations. Bare v2/v3 arrays are rejected. Stdout prints the batch envelope JSON (or an array when split).

<a id="decryption"></a>
## 4. Decryption

```powershell
node cli.js decrypt `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\launch-note.packet.json" `
  --passphrase "fourth secret"
```

Accepts v1/v2/v3 packets, batch envelopes, and exported HTML pages. Legacy v1/v2 input logs a migration reminder to stderr. Missing/wrong passphrases fail (single packets report an explicit passphrase-required message; batch envelopes report a generic batch failure). Stdout prints a JSON object with `kind`, `version`, `legacy`, `results`, and `formatted`.

<a id="migration"></a>
## 5. Migration

```powershell
node cli.js migrate `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\legacy.packet.json" `
  --passphrase "target passphrase" `
  --out ".\\outputs\\legacy.v3.json"
```

- Use `--html-out` for single packets, `--pages-dir` / `--zip-out` for batches, `--title`/`--prefix` for overrides.
- Existing outputs are not overwritten unless `--force` is supplied.
- v3 input is verified and reused unless `--force`, `--title`, or `--prefix` requires re-encryption or envelope rebuild. Already-v3 passphrase artifacts need `--passphrase`.
- Batches exceeding v3 limits are split into multiple v3 envelope parts; file outputs get `.part-N` suffixes and stdout is a JSON array of envelopes.
- That JSON array of signed envelopes (or the `.part-N` files) can be fed back to `decrypt`, `migrate`, and `rotate`; each envelope is validated and MAC-verified. Bare v2/v3 packet arrays are rejected.
- `migrate` uses `--passphrase` for both decryption and target encryption; use `rotate` to change colors or passphrases.

<a id="rotation"></a>
## 6. Rotation

```powershell
node cli.js rotate `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --new-colors "#112233,#445566,#778899" `
  --old-passphrase "old secret" `
  --new-passphrase "new secret" `
  --input-file ".\\outputs\\launch-note.packet.json" `
  --out ".\\outputs\\launch-note.rotated.json"
```

- Always decrypts with old colors/passphrase and re-encrypts v3 with fresh randomness.
- Omit `--new-colors`/`--new-color` to keep the colors and only change the passphrase (or refresh randomness). Omit `--new-passphrase` to keep the old passphrase; use `--new-passphrase=` to remove it.
- Supports `--html-out`, `--pages-dir`, `--zip-out`, `--prefix`, `--title`, `--force`, and target KDF flags; batches may split into multiple envelopes.

<a id="file-encryption"></a>
## 7. File encryption

```powershell
node cli.js encrypt-file `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\inputs\\secret.pdf" `
  --out ".\\outputs\\secret.pdf.pseal" `
  --passphrase "fourth secret"

node cli.js decrypt-file `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --input-file ".\\outputs\\secret.pdf.pseal" `
  --out ".\\outputs\\secret.restored.pdf" `
  --passphrase "fourth secret"

node cli.js rotate-file `
  --color "#FF0033" `
  --color "#00C853" `
  --color "#2979FF" `
  --new-colors "#112233,#445566,#778899" `
  --old-passphrase "fourth secret" `
  --new-passphrase "new secret" `
  --input-file ".\\outputs\\secret.pdf.pseal" `
  --out ".\\outputs\\secret.pdf.rotated.pseal"
```

`encrypt-file` streams v3 files up to 16 GiB (default 1 MiB chunks; `--chunk-size` 65,536–4,194,304; at most 16,384 chunks; effective max `min(16 GiB, 16,384 × chunkSize)`). Optional `--title`, `--mime`, KDF flags; `--format v2` writes the legacy in-memory container (64 MiB limit). `decrypt-file` auto-detects v2/v3 magic. `rotate-file` preserves the input chunk size for v3 input; v2 input is upgraded to v3. All file commands refuse to overwrite existing outputs without `--force`; failed streaming operations leave no partial output.

<a id="human-wall"></a>
## 8. Human Wall v4 and Prism Cards

```powershell
node cli.js card generate --label "Alice" --out ".\\outputs\\alice-card.html" --json-out ".\\outputs\\alice-card.json"

node cli.js encrypt `
  --color "#FF0033" --color "#00C853" --color "#2979FF" `
  --format v4 --card-file ".\\outputs\\alice-card.json" `
  --passphrase "fourth secret" --title "Human-only note" `
  --text-file ".\\inputs\\note.txt" `
  --out ".\\outputs\\note.v4.json" --html-out ".\\outputs\\note.v4.html"

node cli.js decrypt `
  --color "#FF0033" --color "#00C853" --color "#2979FF" `
  --card-file ".\\outputs\\alice-card.json" --passphrase "fourth secret" `
  --input-file ".\\outputs\\note.v4.json"
```

Quorum (2-of-3 example): participant JSON files `{label, colors:[3], passphrase, cardCode|cardFile}`; credential JSON files for decrypt `{colors, passphrase, shareIndex, cardCode|cardFile}`.

```powershell
node cli.js quorum-encrypt --threshold 2 `
  --participant-file ".\\outputs\\p1.json" `
  --participant-file ".\\outputs\\p2.json" `
  --participant-file ".\\outputs\\p3.json" `
  --title "Board memo" --text-file ".\\inputs\\memo.txt" `
  --out ".\\outputs\\memo.v4.json"

node cli.js decrypt `
  --credential-file ".\\outputs\\c1.json" `
  --credential-file ".\\outputs\\c3.json" `
  --input-file ".\\outputs\\memo.v4.json"
```

- v4 is single-card or k-of-n quorum only; `batch`/`encrypt-file`/`decrypt-file`/`migrate`/`rotate` reject v4.
- Card HTML/JSON contain a secret bearer card code; keep offline, never print/log/exfiltrate. Stdout summary of `card generate` omits the code.
- Quorum: 1–16 shares, `--threshold` required and must be ≤ participant count; each human has own colors/passphrase/card; any k valid shares decrypt; a single human holding k cards can satisfy k-of-n.

<a id="output-conventions"></a>
## 9. Output conventions

Use stdout when the user wants an immediate JSON result in chat. Use file outputs when the user wants reusable artifacts (JSON, HTML, ZIP, `.pseal`). File commands never print raw file bytes to stdout.

<a id="operational-guidance"></a>
## 10. Operational guidance

- Prefer repeated `--color` flags for reliability.
- Prefer `--input-file` or `--text-file` for multiline content.
- Never log the color set, passphrases, or plaintext unnecessarily; prefer `--passphrase-file` or environment variables over command-line arguments when shell history is a concern.
- Use v3 for every new artifact; do not use `--format v1`/`--format v2` unless explicitly asked for legacy compatibility.
- Keep generated artifacts inside the requested workspace unless the user explicitly asks for another path.
- If the user requests a behavior change, update `shared/tri-color-core.js` first and then adjust CLI, UI, docs, and tests.
- For v4, never expose Prism Card codes or credential files in chat/logs; remind the user that the Human Wall is a possession/quorum barrier, not an absolute proof of humanity, and no independent third-party audit exists.
