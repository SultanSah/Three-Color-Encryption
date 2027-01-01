# Usage Guide

## Shared Key Rules

The tri-color key set follows four rules:

- enter exactly three colors
- colors must be distinct
- order does not matter
- all modes reuse the same active three-color key set

New ordinary artifacts use **v3** by default: Argon2id (19,456 KiB, t=2, p=1) plus an optional fourth-secret passphrase. The shared key sidebar also exposes a KDF selector: **Argon2id** (default, recommended) or **PBKDF2-SHA256** fallback (600,000 iterations). v1 and v2 packets, batches, files, and exported pages remain decryptable and can be upgraded with `migrate`.

**v4 Human Wall** is an opt-in format (`tri-color-cipher/v4`) for single-card and k-of-n quorum packets. It requires an offline **Prism Card** in addition to the human's three colors and optional passphrase. v3 remains the default for ordinary packets, batches, streaming files, rotation, and migration.

## Human UI Usage

The browser UI is the human-facing application shape.

### Key panel

- Enter three distinct `#RRGGBB` colors (order-free).
- Optionally enter a shared passphrase. It is used for encryption, decryption, file mode, and the old passphrase in the rotation panel. Leave it empty for no passphrase.
- Choose the KDF: Argon2id (default) or PBKDF2-SHA256 fallback.

### Single encryption

Use the single-encryption mode when you want one v3 packet or one export page.

Output options:

- copy packet JSON
- export a standalone HTML page (includes an optional passphrase field when the packet has one, and an inline Argon2id runtime for v3 pages)
- copy the ternary skeleton
- optional **v4 人类气闸（Human Wall）** checkbox: requires an active Prism Card; produces a v4 single-card packet whose HTML export contains a per-share credential section

### Batch processing

Use batch mode when one tri-color key set (and optional shared passphrase) should protect multiple messages. v3 batches allow up to 20 items and a KDF work budget:

- Argon2id: Σ(memoryKiB × iterations) ≤ 1,000,000 KiB-iterations
- PBKDF2 fallback: Σ iterations + 600,000 (batch MAC) ≤ 32,000,000
- all items must share the same passphrase mode and KDF policy

Legacy v1 batches retain separate 200-item / 50,000,000-iteration compatibility limits; legacy v2 batches retain 50 items / 32,000,000 PBKDF2 iterations. Batches that exceed v3 limits are split into multiple v3 envelopes (`Part N` titles) when migrated/rotated; CLI file outputs use `.part-N` suffixes.

Each non-empty line becomes one encrypted packet.

Accepted formats:

- `Title | Content`
- `Title :: Content`
- `Content`

Batch outputs:

- one batch JSON envelope (`tri-color-cipher-batch/v3`, or an array of envelopes for split results)
- multiple standalone export pages
- one ZIP archive containing the batch envelope JSON and all exported HTML pages

### Decryption

The decrypt panel accepts:

- a v3, v2, or legacy v1 single packet JSON object
- a v3, v2, or legacy v1 batch envelope JSON object
- an array of signed batch envelopes (for example multi-part output from `migrate` / `rotate`; at most 200 packets total)
- an exported HTML page file
- a v4 single-card packet (requires the active Prism Card; shared passphrase applies if set) or a v4 quorum packet (use the Human Wall quorum decrypt section with k share rows)
- legacy v1 packet arrays and arrays of signed batch envelopes (bare v2/v3 packet arrays are rejected to prevent batch-MAC bypass)
- legacy items show a migration reminder

Re-enter the original three colors and, if the artifact has a passphrase, the passphrase. Missing passphrases fail explicitly for single packets/files; batch decryption reports a generic batch failure.

### File mode

The 文件加解密 tab streams v3 files:

- encrypt: choose a file (up to 16 GiB, limited by 16,384 chunks × chunk size; default 1 MiB chunks), optionally with a passphrase, click “加密文件并下载 .pseal”
- decrypt: choose a `.pseal` file, enter the passphrase if required, click “解密并下载原文件”
- legacy v2 `.pseal` files (up to 64 MiB) are detected and decrypted in memory; v3 files are processed chunk-by-chunk with `File.slice` without loading the whole file at once

The filename, MIME type, title, timestamp, and content are encrypted inside records. The public v3 header only contains KDF parameters, passphrase mode, random salt/IV, public color surface, packet ID, and chunk size.

### Migration / rotation

The **迁移 / 轮换** tab accepts packet JSON, batch envelope JSON, or exported HTML from a textarea or file.

- Without “更换三色密钥”: source artifacts are migrated/rotated to v3 with the same three colors. The shared passphrase is the old passphrase and the textarea “新口令” is the new passphrase; if the new-passphrase field is empty, the shared passphrase is carried over. v1/v2 input is upgraded to v3 with the shared passphrase and KDF.
- With “更换三色密钥”: enter three new colors. The old artifact is decrypted with the old colors + shared passphrase and re-encrypted as v3 with the new colors + “新口令”. If “新口令” is empty, the new ciphertext has no passphrase.
- Outputs: single packets can be downloaded as JSON or HTML; batches can be downloaded as JSON (array when split into multiple envelopes) or ZIP containing all pages and envelopes. HTML is for single packets only.

### Human Wall / Prism Card

The **人类气闸 / Human Wall** tab manages offline Prism Cards and v4 packets:

- **Prism Card**: enter a label and generate a card. Download the printable HTML card (QR + printed card code + 12 verification swatches) and/or card JSON. Keep both offline — they contain the secret card code. Import a card by typing/pasting its `PSPC1-…` code, importing a card JSON/HTML/text file, or scanning its QR with the local camera scanner (browser camera frames are processed locally and never uploaded). Manual code entry works even without a camera. The active card is held in memory only and can be cleared.
- **Single-card human gate**: enable “v4 人类气闸（需已载入 Prism Card）” in the single encryption panel, enter the shared passphrase (optional) and KDF, then encrypt. Decryption requires the three colors, passphrase (if set), and the matching Prism Card. The export HTML page is self-contained and renders one credential section per share.
- **Quorum encryption (k-of-n)**: add 2–16 participants. Each row has its own label, three colors, optional passphrase, and Prism Card code (each participant may use a different card/colors/passphrase). Choose threshold k (1 ≤ k ≤ n) and encrypt. Any k valid human shares recover the content key; fewer than k cannot.
- **Quorum decryption**: import/paste a v4 quorum packet, fill in at least k share rows (colors, passphrase if required, Prism Card code), and decrypt. Each share row shows the public label and index.
- **Scope**: v4 is limited to single/quorum packets and exported HTML pages. Batch envelopes, `.pseal` files, `migrate`, and `rotate` continue to use v3 and reject v4 inputs. The Prism Card is a bearer possession factor; keep it offline and do not share it together with the colors/passphrase.

## CLI Usage

The CLI is the machine-facing application shape.

### Passphrase and KDF options

- Passphrase: `--passphrase <text>`, `--passphrase-file <path>` (one trailing newline is stripped), or `PRISMSEAL_PASSPHRASE`.
- Rotation old/new passphrases: `--old-passphrase` / `--old-passphrase-file` (or `--passphrase`) and `--new-passphrase` / `--new-passphrase-file` (or `PRISMSEAL_NEW_PASSPHRASE`). When `--new-passphrase` is omitted, the old passphrase is kept; use `--new-passphrase=` to remove it.
- KDF (v3/v4; rejected for v1/v2): `--kdf argon2id` (default) or `--kdf pbkdf2`. For Argon2id: `--iterations` (t, 2–10, default 2), `--memory-kib` (m, 19,456–262,144, default 19,456), `--parallelism` (p, 1–4, default 1). For PBKDF2: `--iterations` (600,000–2,000,000, default 600,000).
- Passphrase and KDF flags are rejected for `--format v1` / `--format v2` artifacts.

### Single packet

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "secret text"
```

Optional flags:

- `--out <packet.json>`
- `--html-out <page.html>`
- `--title <title>`
- `--passphrase <text>` / `--passphrase-file <path>`
- `--kdf argon2id|pbkdf2`, `--iterations`, `--memory-kib`, `--parallelism`
- `--format v1|v2` (legacy compatibility only; v1 prints a warning)

### Batch run

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./inputs/batch.txt" --passphrase "fourth secret"
```

Optional file outputs:

- `--out <batch.json>`
- `--pages-dir <directory>`
- `--zip-out <archive.zip>`
- `--prefix <title>`
- passphrase/KDF flags as above
- `--format v1|v2` (legacy only)

### Decrypt packet, batch, or HTML export

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/packet.json" --passphrase "fourth secret"
```

The decrypt command also accepts batch envelopes, exported HTML pages, `--stdin`, legacy v1/v2 artifacts (prints a migration reminder on stderr), v4 single packets with `--card-code`/`--card-file`, and v4 quorum packets with repeated `--credential-file`.

### Migrate v1/v2 → v3

```bash
node cli.js migrate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./outputs/legacy.json" --out "./outputs/legacy.v3.json" \
  --passphrase "target passphrase"
```

- Accepts v1/v2/v3 single packets, batches, legacy v1 arrays, and exported HTML pages.
- Also accepts an array of signed v2/v3 batch envelopes (multi-part outputs); each envelope is validated and MAC-verified, and part boundaries are merged/split as needed.
- `--out` writes the v3 packet/envelope JSON (`.part-1`, `.part-2`, … when a batch splits).
- For singles: `--html-out <page.html>` writes a v3 export page; `--title` overrides the title.
- For batches: `--pages-dir <dir>` and `--zip-out <archive.zip>`; `--prefix <title>` overrides/rebuilds the batch title.
- Already-v3 input is verified and reused unless `--force`, `--title`, or `--prefix` requires re-encryption/envelope rebuild.
- v1/v2 batch items are re-encrypted as v3 with the supplied `--passphrase` and KDF; batches exceeding the v3 limits are split into multiple v3 envelopes (`Part N`).
- Existing outputs are not overwritten unless `--force` is passed.
- To change colors or passphrases, use `rotate` / `rotate-file` instead.

### Rotate packet/batch/page keys and passphrases

```bash
node cli.js rotate --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" \
  --old-passphrase "old secret" --new-passphrase "new secret" \
  --input-file "./outputs/packet.json" --out "./outputs/packet.rotated.json"
```

- Always decrypts with old colors/passphrase and re-encrypts v3 with the target colors/passphrase using fresh randomness.
- Accepts single packets, batches, exported HTML pages, legacy v1 arrays, and arrays of signed batch envelopes (multi-part outputs).
- `--new-color` (repeat three times) or `--new-colors`; omit to keep the same colors and only change the passphrase (or refresh randomness).
- Supports `--html-out`, `--pages-dir`, `--zip-out`, `--prefix`, `--title`, `--force` and KDF flags for the target artifact.
- Batch rotation splits into multiple v3 envelopes when item/work budgets require it.

### Prism Card and Human Wall v4

```bash
# 1. Generate and print an offline card (keep both files offline)
node cli.js card generate --out "./alice-card.html" --json-out "./alice-card.json" --label "Alice"

# 2. Single-card v4 packet
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --format v4 --card-file "./alice-card.json" --passphrase "fourth secret" \
  --title "Human-only note" --text "secret" --out "./note.v4.json" --html-out "./note.v4.html"

node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passphrase "fourth secret" --input-file "./note.v4.json"

# 3. k-of-n quorum packet
node cli.js quorum-encrypt --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --kdf pbkdf2 --iterations 600000 \
  --title "Board memo" --text "requires two humans" --out "./memo.v4.json"

node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v4.json"
```

- `card generate`: writes the printable HTML card (`--out`, required), optional card JSON (`--json-out`), label (`--label`), overwrite guard (`--force`). Stdout prints a summary (id/label/paths) and never prints the card code; stderr warns that the files contain the secret card code.
- `encrypt --format v4`: requires `--card-code` or `--card-file` (card HTML/card JSON/text containing `PSPC1-…`); supports `--passphrase`, KDF flags, `--title`, `--out`, `--html-out`, `--force`. Card code is never written into the packet.
- `decrypt` v4: single packets use `--color`s + `--card-code`/`--card-file` + optional `--passphrase`; quorum packets use repeated `--credential-file <json>` (fields: `colors` array of three hex strings, `passphrase`, `shareIndex`, and `cardCode` or `cardFile`); top-level `--color` may be omitted when credential files are supplied. At least the packet's threshold of valid credentials is required; extra credentials are allowed.
- `quorum-encrypt`: `--threshold <k>` required; repeated `--participant-file <json>` (2–16 participants; fields: `label`, `colors` array, `passphrase`, and `cardCode` or `cardFile`; optional per-participant `kdf`/`iterations`/`memoryKiB`/`parallelism`). Supports `--title`, `--out`, `--html-out`, KDF flags, `--force`.
- Relative `cardFile` paths inside participant/credential JSON resolve from the current working directory.
- v4 is rejected by `batch`, `encrypt-file`, `decrypt-file`, `migrate`, and `rotate`; decrypt/encrypt existing v3/v4 flows remain separate.

### Encrypt, decrypt, and rotate files

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" --passphrase "fourth secret"

node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf" --passphrase "fourth secret"

node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" --old-passphrase "fourth secret" --new-passphrase "new secret" \
  --input-file "./secret.pdf.pseal" --out "./secret.pdf.rotated.pseal"
```

- `encrypt-file` streams v3 files up to 16 GiB in 1 MiB chunks (`--chunk-size` 65,536–4,194,304; at most 16,384 chunks; effective maximum `min(16 GiB, 16,384 × chunkSize)`).
- `decrypt-file` auto-detects v2/v3 magic; v3 decrypts record-by-record, v2 uses the legacy in-memory 64 MiB path.
- `rotate-file` decrypts with old colors/passphrase and re-encrypts v3 with new colors/passphrase. For v3 input it preserves the container's chunk size; for v2 input it upgrades to v3 (`--chunk-size` optional).
- `--format v2` on `encrypt-file` writes the legacy in-memory v2 container (64 MiB limit).
- Optional `--title`, `--mime`; all file commands refuse to overwrite an existing `--out` path unless `--force` is supplied.
- Streaming outputs use a temp file and rename on success; failed decryptions leave no output file.

## Agent Skill Usage

The repository-distributed skill lives at:

```text
skills/three-color-encryption-agent
```

Use it when an agent should call the CLI instead of driving the browser. The skill is appropriate for:

- structured v3 encryption tasks with optional passphrases and KDF selection
- v4 Human Wall tasks: Prism Card generation/import, single-card or k-of-n quorum encryption/decryption (v4 is single/quorum packet only)
- repeatable batch packaging
- migration of legacy artifacts and key/passphrase rotation
- repeatable decrypt/file workflows
- automation or pipeline use

## Export Pages

Each exported HTML page is self-contained:

- embedded, validated packet JSON
- built-in decrypt UI (v1 + v2 + v3 runtime; v4 Human Wall runtime for v4 packets)
- for v3 pages: inline vendored Argon2id runtime and an optional passphrase field when the packet has a passphrase; v1/v2 pages omit the Argon2id runtime to stay smaller
- for v4 Human Wall pages: inline vendored Argon2id runtime and v4 decrypt runtime, one local credential section per share (three colors, optional passphrase, Prism Card code); fill in at least k share sections to decrypt. No external assets or QR libraries are needed on the page.
- no external asset dependency

The page does not include the original colors, passphrase, or Prism Card code. v1 exports carry a visible key-leak warning; v2 exports carry a migration note recommending v3.

## Error Handling and Limits

- `encrypt`: default v3; `--format v1|v2` is legacy (`v1` warns); `--format v4` selects the Human Wall packet format and requires a Prism Card. `batch`: default v3; v1/v2 legacy only; v4 is rejected.
- Argon2id defaults: m=19,456 KiB, t=2, p=1; bounds m 19,456–262,144 KiB, t 2–10, p 1–4, m ≥ 8p.
- PBKDF2 fallback: 600,000–2,000,000 iterations (v3); legacy v2 same range; legacy v1 100,000–2,000,000.
- v3 batch: ≤20 items, shared passphrase mode and KDF policy, Argon2id work ≤1,000,000 KiB-iterations, PBKDF2 work + 600,000 MAC ≤32,000,000.
- Source import limit: 100 MiB; text packet ciphertext limit: 64 MiB.
- v3 `.pseal`: ≤16 GiB, chunk size 64 KiB–4 MiB, ≤16,384 chunks, header/metadata ≤16 KiB. Legacy v2 `.pseal`: ≤64 MiB.
- v4 Human Wall: 1–16 human shares, threshold 1..total; per-share KDF uses the same Argon2id/PBKDF2 bounds as v3; aggregate gate budgets Argon2id Σ(m×t) ≤16,000,000 KiB-iterations and PBKDF2 Σ iterations ≤64,000,000; packet payload ≤64 MiB. Card codes carry a 160-bit secret with a CRC20 typo checksum; the card is a bearer factor (if copied/photographed it can be used).
- Missing passphrase fails with an explicit message for v3 packets/files; wrong colors/passphrase/tampering use unified failure messages. Batch envelope MAC failures use the generic batch failure message.
- All commands that write files refuse to overwrite existing outputs unless `--force` is supplied.
- Bare JSON arrays are accepted only for legacy v1 packets or arrays of signed batch envelopes (≤200 packets, duplicate packets rejected, aggregate work budgets enforced); v2/v3 packets require a signed batch envelope with `batchMac`.
- A passphrase (or any secret) passed as a command-line argument may appear in shell history/process lists; prefer `--passphrase-file` or environment variables where that matters.
- v4 error behavior: missing Prism Card → explicit error; missing single-share passphrase → explicit error; wrong card/colors/passphrase or tampering → generic decryption failure; insufficient quorum shares → “Not enough valid human shares…”.
