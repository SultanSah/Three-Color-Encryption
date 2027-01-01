# Usage Guide

## Shared Key Rules

The tri-color key set follows four rules:

- enter exactly three colors
- colors must be distinct
- order does not matter
- all modes reuse the same active three-color key set

New ordinary artifacts use **v3** by default: Argon2id (19,456 KiB, t=2, p=1) plus an optional fourth-secret passphrase. The shared key sidebar also exposes a KDF selector: **Argon2id** (default, recommended) or **PBKDF2-SHA256** fallback (600,000 iterations). v1 and v2 packets, batches, files, and exported pages remain decryptable and can be upgraded with `migrate`.

**v5 Human Wall 2.0** is the current opt-in human-gate packet format (`tri-color-cipher/v5`, gate `prism-seal-human-gate/v2`) for single-card and k-of-n quorum packets, plus single-share streaming `.pseal` files (`tri-color-file/v5`). It requires an offline **Prism Card** in addition to the human's three colors and optional passphrase, and adds an **optional per-share WebAuthn Passkey PRF** factor. **v6.0.0 "Quorum Stream"** adds opt-in **k-of-n quorum streaming files** (`tri-color-file/v6`, `PRISMSEALFILEv6\n`): one `.pseal` holds 1–16 human shares with threshold 1..total (CLI encryption requires ≥2 participant files and an explicit threshold), per-share Prism Card/optional passphrase/optional passkey, Shamir-split CEK, v6-specific key/AAD/surface/fileId domains, encrypted metadata, and a 64 KiB max header JSON. v4 packets remain decryptable; v3 remains the default for ordinary packets, batches, streaming files (other than opt-in v5/v6 files), rotation, and migration. The workbench UI supports v4+v5 quorum packets; **v6 quorum files are CLI/core only**.

## Human UI Usage

The browser UI is the human-facing application shape.

### Key panel

- Enter three distinct `#RRGGBB` colors (order-free).
- Optionally enter a shared passphrase. It is used for encryption, decryption, file mode, and the old passphrase in the rotation panel. Leave it empty for no passphrase.
- Choose the KDF: Argon2id (default) or PBKDF2-SHA256 fallback.

### Single encryption

Use the single-encryption mode when you want one v3 packet or one export page (or a v4/v5 Human Wall packet).

Output options:

- copy packet JSON
- export a standalone HTML page (includes an optional passphrase field when the packet has one, and an inline Argon2id runtime for v3 pages)
- copy the ternary skeleton
- **人类气闸（v4 Prism Card / v5 Passkey PRF；需已载入 Prism Card）** checkbox (`singleHumanGate`): requires an active Prism Card; without the passkey option it produces a v4 1-of-1 packet whose HTML export contains a per-share credential section.
- **v5 Passkey PRF 用户验证（WebAuthn PRF；需同时持有 Prism Card 与验证器）** checkbox (`singlePasskeyGate`, shown only when the Human Wall checkbox is on): produces a v5 1-of-1 packet. On “生成”, the browser runs WebAuthn create + get (user gesture, `userVerification: "required"`, 32-byte salt) and binds the 32-byte PRF to the share; the packet stores only the passkey descriptor. A **下载 Passkey PRF JSON（含秘密 · 仅 CLI 互操作）** button (`v5PasskeyDownloadBtn`) appears after v5 passkey generation; the file contains `{credentialId, salt, rpId, prf}` and must be handled offline. `127.0.0.1` fails WebAuthn RP ID validation — use `localhost` or HTTPS. The UI single-packet flow generates v5 only when the passkey option is checked; card-only v5 packets can be created with the CLI/core. See [HUMAN-WALL.md](./HUMAN-WALL.md).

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
- a v5 single-card packet (requires the active Prism Card and shared passphrase if set; if the share has a passkey descriptor, the panel shows a **使用 Passkey 验证并解密** button (`passkeyDecryptBtn`) that runs WebAuthn user verification on the original origin and requires `rpId === location.hostname`; card-only v5 packets decrypt without that button). Mis-origin v5 passkey packets show an explicit origin-mismatch message. **v4/v5 multi-human quorum packets** are routed by the Decrypt panel to the Human Wall quorum decrypt section (v5 passkey shares use its Passkey button; see the Human Wall section). v6 quorum files are not `.pseal` text decrypt inputs and are not supported by the workbench — use `decrypt-file --credential-file` or the core API.
- legacy v1 packet arrays and arrays of signed batch envelopes (bare v2/v3 packet arrays are rejected to prevent batch-MAC bypass)
- legacy items show a migration reminder

Re-enter the original three colors and, if the artifact has a passphrase, the passphrase. Missing passphrases fail explicitly for single packets/files; batch decryption reports a generic batch failure.

### File mode

The 文件加解密 tab streams v3 files by default and offers an opt-in v5 single-share human-gated file flow:

- encrypt: choose a file (up to 16 GiB, limited by 16,384 chunks × chunk size; default 1 MiB chunks), optionally with a passphrase, click “分块加密并下载 .pseal”. For v5, check **v5 人类气闸（使用当前 Prism Card）** (`fileHumanGate`; requires an active Prism Card) and optionally **Passkey PRF 用户验证（WebAuthn PRF；需先勾选 v5 人类气闸）** (`filePasskeyGate`, enabled only when the v5 gate is checked). With passkey checked, a new passkey is created and bound while writing; a **下载 Passkey PRF JSON（含秘密 · 仅 CLI 互操作）** button (`filePasskeyDownloadBtn`) appears after encryption. Without passkey, the v5 file is card-only. The v5 gate is unchecked by default and the file flow returns to v3 when unchecked.
- decrypt: choose a `.pseal` file, enter the passphrase if required, click “解密并下载原文件”; the workbench auto-detects v2/v3/v5 containers. A v5 file requires the active Prism Card; if its share has a passkey descriptor, it runs WebAuthn with the stored descriptor on the current origin (origin mismatch is reported clearly), otherwise it decrypts with the card + colors/passphrase. Passkey JSON download is available for v5 passkey files for CLI interop.
- legacy v2 `.pseal` files (up to 64 MiB) are detected and decrypted in memory; v3/v5 files are processed chunk-by-chunk with `File.slice` without loading the whole file at once

The filename, MIME type, title, timestamp, and content are encrypted inside records. The public v3 header only contains KDF parameters, passphrase mode, random salt/IV, public color surface, packet ID, and chunk size. The public v5 header contains the single-share gate v2 (including the optional passkey descriptor), random salt/IV, public surface, fileId, and chunk size — no filename/title/MIME/timestamp. v5 files are single human share only (no v5 quorum-file variant; v6 is the separate quorum-file format) and no resumable file. `rotate-file` does not support v5 or v6; decrypt with `decrypt-file` and re-encrypt with the matching `--format`.

**v6 quorum files are not supported in the browser UI.** The public v6 header contains the full k-of-n gate (1–16 shares, including every wrapped share and passkey descriptor), packetSalt/IV, public surface, fileId, and chunk size (header JSON ≤64 KiB) — no filename/title/MIME/timestamp; metadata is encrypted inside record 0. v6 files are a single container (not resumable), have no UI, rotation, migration, or export-page path, and must be created/decrypted with the CLI or core API (see the v6 CLI section below). `rotate-file` rejects both v5 and v6; decrypt with `decrypt-file` and re-encrypt with the matching `--format`.

### Migration / rotation

The **迁移 / 轮换** tab accepts packet JSON, batch envelope JSON, or exported HTML from a textarea or file.

- Without “更换三色密钥”: source artifacts are migrated/rotated to v3 with the same three colors. The shared passphrase is the old passphrase and the textarea “新口令” is the new passphrase; if the new-passphrase field is empty, the shared passphrase is carried over. v1/v2 input is upgraded to v3 with the shared passphrase and KDF.
- With “更换三色密钥”: enter three new colors. The old artifact is decrypted with the old colors + shared passphrase and re-encrypted as v3 with the new colors + “新口令”. If “新口令” is empty, the new ciphertext has no passphrase.
- Outputs: single packets can be downloaded as JSON or HTML; batches can be downloaded as JSON (array when split into multiple envelopes) or ZIP containing all pages and envelopes. HTML is for single packets only.

### Human Wall / Prism Card

The **人类气闸 / Human Wall** tab manages offline Prism Cards and v4/v5 human-gate flows; the workbench quorum sections support **v4 and v5 quorum packets**:

- **Prism Card**: enter a label and generate a card. Download the printable HTML card (QR + printed card code + 12 verification swatches) and/or card JSON. Keep both offline — they contain the secret card code. Import a card by typing/pasting its `PSPC1-…` code, importing a card JSON/HTML/text file, or scanning its QR with the local camera scanner (browser camera frames are processed locally and never uploaded). Manual code entry works even without a camera. The active card is held in memory only and can be cleared.
- **Single-card human gate (v4)**: check “人类气闸（v4 Prism Card / v5 Passkey PRF；需已载入 Prism Card）” (`singleHumanGate`) in the single-encryption panel, enter the shared passphrase (optional) and KDF, leave “v5 Passkey PRF 用户验证” (`singlePasskeyGate`) unchecked, then encrypt. Decryption requires the three colors, passphrase (if set), and the matching Prism Card. The export HTML page is self-contained and renders one credential section per share.
- **Single-card human gate (v5, passkey)**: check the same Human Wall option and also check “v5 Passkey PRF 用户验证（WebAuthn PRF；需同时持有 Prism Card 与验证器）” (`singlePasskeyGate`). The browser creates a passkey credential with the PRF extension and extracts a 32-byte PRF using WebAuthn (`navigator.credentials.create` then `get`, `userVerification: "required"`, user gesture, 32-byte salt); the packet stores only the descriptor `{credentialId, salt, rpId}`. Decrypt a v5 single passkey packet in the Decrypt panel with the active Prism Card and sidebar colors/passphrase, then click **使用 Passkey 验证并解密** (`passkeyDecryptBtn`): the workbench re-invokes WebAuthn with the stored descriptor and requires `rpId === location.hostname`; an origin mismatch is shown explicitly. The workbench can download the passkey JSON (`{credentialId, salt, rpId, prf}`) after encryption for CLI interop; treat it as a secret. `127.0.0.1` fails WebAuthn RP ID validation — use `localhost` or HTTPS. Authenticators without PRF support fail clearly. (The browser single-packet flow creates v5 only with the passkey option; a v5 card-only single packet can be created via the core/CLI and decrypted via the core/CLI or exported v5 page, and the UI can decrypt v5 card-only packets with the card + colors/passphrase.)
- **Quorum encryption (k-of-n, v4 or v5)**: add 2–16 complete participants. Each row has its own label, three colors, optional passphrase, Prism Card code, and a **Passkey PRF 用户验证（v5）** checkbox (`.quorum-participant-passkey`, unchecked by default). If any row is checked, clicking **“生成 v4/v5 阈值密文包”** (`#quorumRunBtn`) sequentially registers a fresh passkey per checked participant (real WebAuthn create+get, PRF extension, user gesture, `userVerification: "required"`, `localhost`/HTTPS) and creates a **v5 quorum packet** via `encryptQuorumPacketV5`; unchecked participants remain card-only, so mixed passkey/card-only quorums are allowed. If no row is checked, it creates a **v4 quorum packet** via `encryptQuorumPacket`. Choose threshold k (1 ≤ k ≤ complete participants). Any k valid shares recover the content key; fewer fail. JSON and standalone HTML downloads work for both v4 and v5 (v5 HTML keeps the manual pasted-PRF input for passkey shares). **There is no quorum passkey JSON download** — quorum PRFs are used only for that encryption and stay in page memory. When threshold k > 1, duplicate Prism Card codes or identical factor material across participant rows are rejected by the core (use a distinct Prism Card per participant; threshold 1 may repeat). A row with only the passkey checkbox checked (no colors/card) is rejected as incomplete.
- **Quorum decryption (v4 or v5)**: paste/import a v4 or v5 multi-human quorum packet or exported HTML, click **解析密文包**, fill at least k share rows (three colors required; passphrase/card code as indicated), and decrypt. Each row shows the public label and index. For v4 and v5 packets without passkey shares, click **用人类份额解密** (`#quorumDecryptBtn`). For a v5 packet containing passkey-required shares, the section shows the **使用 Passkey PRF 验证并解密** button (`#quorumPasskeyDecryptBtn`, `.quorum-passkey-decrypt`) and note (`#quorumPasskeyDecryptNote`). That button calls `acquirePasskeyPrf()` only for filled rows whose share has a passkey descriptor (verifying `rpId` against the current hostname; origin mismatch is reported and highlighted in red), leaves filled card-only rows without a passkey, and decrypts with any k valid shares. If k filled card-only rows meet the threshold, decryption succeeds with **0 PRFs**. Rows for passkey shares carry `data-passkey-required="true"` / `.quorum-passkey-share`, meta **需要 Passkey PRF**, and `.quorum-share-passkey-note` with credentialId/rpId. On a v5 packet with passkey shares, the normal **用人类份额解密** button only shows a neutral prompt to use the Passkey button and does not decrypt. The generic Decrypt panel routes v4/v5 multi-human quorum packets here; v5 single-card packets stay in the Decrypt panel. **v6 quorum files are not supported in the UI** — use `decrypt-file --credential-file` or the core API.
- **v5 file mode**: check “v5 人类气闸（使用当前 Prism Card）” (`fileHumanGate`) and optionally “Passkey PRF 用户验证” (`filePasskeyGate`) in the 文件加解密 tab. With passkey, the browser creates a new passkey while encrypting and binds it to the file; without passkey the file is card-only. A passkey JSON download is offered after v5 passkey file encryption. Decrypting a v5 file requires the matching card, passphrase if required, and (if the file's single share has a passkey descriptor) WebAuthn verification on the matching origin. `rotate-file` does not support v5; decrypt and re-encrypt manually.
- **Scope**: v4/v5 packets are limited to single/quorum packets and exported HTML pages; v4 has no file container, v5 adds single-share `.pseal` files, and v6 adds k-of-n quorum `.pseal` files (CLI/core only (not in the workbench UI)). Batch envelopes, `migrate`, and `rotate` continue to use v3 and reject v4/v5 inputs; `rotate-file` rejects v5 and v6. The Prism Card is a bearer possession factor; keep it offline and do not share it together with the colors/passphrase/PRF. Passkeys are optional per share; synced passkeys may replicate, and PRF output is a reusable secret if leaked.

## CLI Usage

The CLI is the machine-facing application shape.

### Passphrase and KDF options

- Passphrase: `--passphrase <text>`, `--passphrase-file <path>` (one trailing newline is stripped), or `PRISMSEAL_PASSPHRASE`.
- Rotation old/new passphrases: `--old-passphrase` / `--old-passphrase-file` (or `--passphrase`) and `--new-passphrase` / `--new-passphrase-file` (or `PRISMSEAL_NEW_PASSPHRASE`). When `--new-passphrase` is omitted, the old passphrase is kept; use `--new-passphrase=` to remove it.
- KDF (v3/v4/v5 packets and v5/v6 files; rejected for v1/v2): `--kdf argon2id` (default) or `--kdf pbkdf2`. For Argon2id: `--iterations` (t, 2–10, default 2), `--memory-kib` (m, 19,456–262,144, default 19,456), `--parallelism` (p, 1–4, default 1). For PBKDF2: `--iterations` (600,000–2,000,000, default 600,000).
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
- `--format v4` (Human Wall, Prism Card) or `--format v5` (Human Wall 2.0, Prism Card + optional `--passkey-file`); `--passkey-file` is accepted for v5 single encrypt/decrypt (rejected for non-v5 `encrypt` formats)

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

The decrypt command also accepts batch envelopes, exported HTML pages, `--stdin`, legacy v1/v2 artifacts (prints a migration reminder on stderr), v4 single packets with `--card-code`/`--card-file`, v4 quorum packets with repeated `--credential-file`, v5 single packets with `--card-code`/`--card-file` + optional `--passphrase` + optional `--passkey-file`, and v5 quorum packets with repeated `--credential-file` (passkey inline or via `passkeyFile` inside each credential file; a top-level `--passkey-file` is rejected with `--credential-file`). v6 quorum **files** are not handled by `decrypt`; use `decrypt-file --credential-file`.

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
- v4/v5 human-gate packets are rejected by `migrate`; decrypt with their human shares (and PRF) and create a new packet if needed. There is no v4/v5 packet migration path and no v5/v6 file migration path.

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
- v4/v5 human-gate packets are rejected by `rotate`; `rotate-file` accepts v2/v3 only and rejects v5 and v6. To change v4/v5/v6 factors, decrypt with the required shares (and PRF) and create a new packet/file.

### Prism Card and Human Wall v4/v5/v6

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

# 4. v5 single packet with passkey PRF (passkey.json is a sensitive secret)
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --format v5 --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "fourth secret" --title "Human Wall 2.0 note" \
  --text "secret" --out "./note.v5.json" --html-out "./note.v5.html"

node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" \
  --passphrase "fourth secret" --input-file "./note.v5.json"

# 5. v5 quorum (auto-selected when any participant has passkey/passkeyFile)
node cli.js quorum-encrypt --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --title "Board memo v5" --text "requires two humans" --out "./memo.v5.json"

node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v5.json"
```

- `card generate`: writes the printable HTML card (`--out`, required), optional card JSON (`--json-out`), label (`--label`), overwrite guard (`--force`). Stdout prints a summary (id/label/paths) and never prints the card code; stderr warns that the files contain the secret card code.
- `encrypt --format v4`: requires `--card-code` or `--card-file` (card HTML/card JSON/text containing `PSPC1-…`); supports `--passphrase`, KDF flags, `--title`, `--out`, `--html-out`, `--force`. Card code is never written into the packet.
- `encrypt --format v5`: requires `--card-code` or `--card-file`; supports `--passphrase`, KDF flags, `--title`, `--out`, `--html-out`, `--force`, and optional `--passkey-file <json>` (`{credentialId, salt, rpId, prf}`; `prf` is 32-byte standard base64; credentialId is unpadded base64url 8–1366 chars; salt 32-byte base64; rpId hostname). `--passkey-file` is rejected for v1/v2/v3/v4 `encrypt`. The PRF is never written into the packet or export page; the passed passkey descriptor (credentialId, salt, rpId) is stored in the share.
- `decrypt` v4: single packets use `--color`s + `--card-code`/`--card-file` + optional `--passphrase`; quorum packets use repeated `--credential-file <json>` (fields: `colors` array of three hex strings, `passphrase`, `shareIndex`, and `cardCode` or `cardFile`); top-level `--color` may be omitted when credential files are supplied. At least the packet's threshold of valid credentials is required; extra credentials are allowed. Do not combine `--credential-file` with top-level `--card-code`/`--card-file` or a global passphrase (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`); these are rejected — put per-share values inside each credential file.
- `decrypt` v5: single packets add optional `--passkey-file <json>` to the v4 single flags. v5 quorum uses repeated `--credential-file <json>` where each credential may include inline `passkey: {credentialId, salt, rpId, prf}` or `passkeyFile: <path>`; a top-level `--passkey-file`, `--card-code`/`--card-file`, or global passphrase with `--credential-file` is rejected. `--passkey-file` is rejected when the input has no passkey-protected v5 share (v3/v4, card-only v5), and card flags are rejected for v1/v2/v3 input. The core checks the optional credentialId against the share's stored credentialId and requires a 32-byte PRF for a passkey-required share; the CLI does not perform WebAuthn, so the PRF must have been obtained separately (browser/workbench or another WebAuthn tool).
- `quorum-encrypt`: `--threshold <k>` required; repeated `--participant-file <json>` (2–16 participants; fields: `label`, `colors` array, `passphrase`, and `cardCode` or `cardFile`; optional per-participant `kdf`/`iterations`/`memoryKiB`/`parallelism`; for v5 optional `passkey` inline object or `passkeyFile`). v5 is auto-selected when any participant has `passkey` or `passkeyFile`; otherwise v4. Supports `--title`, `--out`, `--html-out`, KDF flags, `--force`.
- Relative `cardFile`/`passkeyFile` paths inside participant/credential JSON resolve from the current working directory. Participant/credential/passkey/card files may contain secret card codes or PRF outputs; keep them offline and never log them.
- v4/v5 packets are rejected by `batch`, `migrate`, and `rotate`; `encrypt-file`/`decrypt-file` handle v2/v3/v5/v6 files (v5 requires the Prism Card and accepts optional passkey options; card/passkey CLI options are v5-only; v6 uses participant/credential JSON only); `rotate-file` rejects v5 and v6. There is no v4 file container.

### v6 quorum streaming files

Participant JSON (for `encrypt-file --format v6`; same shape as `quorum-encrypt`, with `cardCode` or `cardFile` required and optional `passkey` or `passkeyFile`):

```json
{
  "label": "Alice",
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json",
  "kdf": "pbkdf2",
  "iterations": 600000
}
```

Credential JSON (for `decrypt-file --credential-file`; repeat for each supplied share; `shareIndex` is 1..total):

```json
{
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "shareIndex": 1,
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json"
}
```

```bash
# 2-of-3 v6 quorum streaming file (at least two participant files + explicit threshold)
node cli.js encrypt-file --format v6 --threshold 2 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --input-file "./secret.pdf" --out "./secret.v6.pseal" \
  --title "Board-only file" --kdf pbkdf2 --iterations 600000

# Decrypt with any k valid credential files; v6 magic is auto-detected
node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.v6.pseal" --out "./secret.restored.pdf"
```

- `--format v6` requires at least two `--participant-file` inputs and an explicit `--threshold` (1..participant count). Participant JSON fields: `label?`, `colors`, `passphrase`, `cardCode|cardFile`, `passkey?|passkeyFile?`, `kdf?`, `iterations?`, `memoryKiB?`, `parallelism?`. `cardFile`/`passkeyFile` paths resolve from cwd; passkey is optional per participant and mixable with card-only participants.
- Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options (`--passphrase`/`--passphrase-file`/`PRISMSEAL_PASSPHRASE`) are rejected for v6; every factor goes in participant JSON. KDF flags, `--chunk-size`, `--title`, `--mime`, and `--force` are accepted.
- `decrypt-file` auto-detects v6 and requires repeated `--credential-file` JSON (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`). Top-level colors/card/passkey/global passphrase are rejected for v6. `--credential-file` on `decrypt-file` is v6-only (rejected for v2/v3/v5); `--participant-file`/`--threshold` on `encrypt-file` are v6-only.
- Output summaries include `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` includes threshold/total. Missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper give generic `File decryption failed...`; too few shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`
- v6 files are a single container: not resumable, no rotation/migration/re-wrap, no batch, no export page, and no workbench UI. Header JSON is limited to 64 KiB; metadata plaintext is ≤16 KiB. `rotate-file` rejects v5 and v6.

### Encrypt, decrypt, and rotate files

```bash
node cli.js encrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" --passphrase "fourth secret"

node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf" --passphrase "fourth secret"

node cli.js rotate-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --new-colors "#112233,#445566,#778899" --old-passphrase "fourth secret" --new-passphrase "new secret" \
  --input-file "./secret.pdf.pseal" --out "./secret.pdf.rotated.pseal"

# v5 single-share human-gated file
node cli.js encrypt-file --format v5 --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.pdf" --out "./secret.v5.pdf.pseal" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" --passphrase "fourth secret"

node cli.js decrypt-file --color "#FF0033" --color "#00C853" --color "#2979FF" \
  --input-file "./secret.v5.pdf.pseal" --out "./secret.restored.pdf" \
  --card-file "./alice-card.json" --passkey-file "./alice-passkey.json" --passphrase "fourth secret"
```

- `encrypt-file` streams v3 files up to 16 GiB in 1 MiB chunks (`--chunk-size` 65,536–4,194,304; at most 16,384 chunks; effective maximum `min(16 GiB, 16,384 × chunkSize)`).
- `encrypt-file --format v5` writes a single-share human-gated v5 container (`PRISMSEALFILEv5\n`) and requires `--card-code` or `--card-file`; optional `--passphrase`, KDF flags, `--chunk-size`, and `--passkey-file`. `--card-code`/`--card-file`/`--passkey-file` require `--format v5` (rejected for v2/v3).
- `decrypt-file` auto-detects v2/v3/v5/v6 magic; v3/v5/v6 decrypt record-by-record, v2 uses the legacy in-memory 64 MiB path. Card/passkey options apply only to v5 containers and are rejected for v2/v3/v6; `--credential-file` applies only to v6 containers. A v5 file with a passkey share requires `--passkey-file`, a card, and the passphrase if required; a v6 quorum file uses repeated `--credential-file` JSON (see the v6 section above). `rotate-file` rejects v5 and v6.
- `rotate-file` decrypts with old colors/passphrase and re-encrypts v3 with new colors/passphrase. For v3 input it preserves the container's chunk size; for v2 input it upgrades to v3 (`--chunk-size` optional). v5/v6 containers are rejected with a clear message; decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format v5` (single-share) or `--format v6` (k-of-n quorum). There is no v5/v6 rotation/migration or v6 UI.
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
- v4/v5/v6 Human Wall tasks: Prism Card generation/import, single-card or k-of-n quorum encryption/decryption (v4 packets remain supported; v5 adds optional per-share passkey PRF, v5 single/quorum packets, and single-share v5 files; v6 adds k-of-n quorum streaming files with participant/credential JSON; v5 files are not quorum; v6 has no UI yet)
- repeatable batch packaging
- migration of legacy artifacts and key/passphrase rotation
- repeatable decrypt/file workflows
- automation or pipeline use

## Export Pages

Each exported HTML page is self-contained:

- embedded, validated packet JSON
- built-in decrypt UI (v1 + v2 + v3 runtime; v4 Human Wall runtime for v4 packets; v5 Human Wall runtime for v5 packets)
- for v3 pages: inline vendored Argon2id runtime and an optional passphrase field when the packet has a passphrase; v1/v2 pages omit the Argon2id runtime to stay smaller
- for v4 Human Wall pages: inline vendored Argon2id runtime and v4 decrypt runtime, one local credential section per share (three colors, optional passphrase, Prism Card code); fill in at least k share sections to decrypt. No external assets or QR libraries are needed on the page.
- for v5 Human Wall pages: inline vendored Argon2id runtime and v5 decrypt runtime, one local credential section per share (three colors, optional passphrase, Prism Card code, and for passkey-required shares a `.share-prf` base64 input plus the credential ID/`rpId` note). Exported pages cannot call WebAuthn (origin-bound); obtain the 32-byte PRF on the origin that created the passkey (workbench) or via CLI/other tool and paste it. PRF inputs are sensitive; use a trusted page and offline handling. The page does not embed card codes, passphrases, plaintext, or PRF output. The workbench's “导出独立页面” button exports the latest single packet (including v5 passkey packets; the recipient needs the card + colors/passphrase + pasted PRF). The browser smoke does not exercise v5 exported pages; the v5 test suite simulates them with a pasted PRF.
- **v6 has no export-page format** (v6 is a `.pseal` quorum file only; use the CLI/core with participant/credential JSON). v5 export pages remain unchanged.
- no external asset dependency

The page does not include the original colors, passphrase, Prism Card code, or passkey PRF output. v1 exports carry a visible key-leak warning; v2 exports carry a migration note recommending v3.

## Error Handling and Limits

- `encrypt`: default v3; `--format v1|v2` is legacy (`v1` warns); `--format v4` selects the v4 Human Wall packet format and requires a Prism Card; `--format v5` selects Human Wall 2.0 and requires a Prism Card plus optional `--passphrase` and `--passkey-file`. `batch`: default v3; v1/v2 legacy only; `--format v4/v5` is rejected.
- Argon2id defaults: m=19,456 KiB, t=2, p=1; bounds m 19,456–262,144 KiB, t 2–10, p 1–4, m ≥ 8p.
- PBKDF2 fallback: 600,000–2,000,000 iterations (v3); legacy v2 same range; legacy v1 100,000–2,000,000.
- v3 batch: ≤20 items, shared passphrase mode and KDF policy, Argon2id work ≤1,000,000 KiB-iterations, PBKDF2 work + 600,000 MAC ≤32,000,000.
- Source import limit: 100 MiB; text packet ciphertext limit: 64 MiB.
- v3 `.pseal`: ≤16 GiB, chunk size 64 KiB–4 MiB, ≤16,384 chunks, header/metadata ≤16 KiB. Legacy v2 `.pseal`: ≤64 MiB.
- v5 `.pseal`: single human share only (threshold=1, total=1); same size/chunk/header/metadata limits as v3; Prism Card required, optional passphrase and optional passkey; public header includes gate v2 and no filename; `rotate-file` rejects v5 and v6; not resumable.
- v6 `.pseal`: 1–16 human shares, threshold 1..total (CLI requires ≥2 participants + explicit threshold); header JSON ≤64 KiB, metadata ≤16 KiB; same 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunk limits; full gate + wrapped shares + passkey descriptors in public header and chunk AAD; Prism Card required per share, optional passphrase/passkey; CLI/core only (not in the workbench UI); `rotate-file` rejects v6; not resumable.
- v4 Human Wall: 1–16 human shares, threshold 1..total; per-share KDF uses the same Argon2id/PBKDF2 bounds as v3; aggregate gate budgets Argon2id Σ(m×t) ≤16,000,000 KiB-iterations and PBKDF2 Σ iterations ≤64,000,000; packet payload ≤64 MiB. Card codes carry a 160-bit secret with a CRC20 typo checksum; the card is a bearer factor (if copied/photographed it can be used).
- v5 Human Wall 2.0: same share/KDF/card limits as v4, plus optional per-share passkey descriptor (`credentialId` unpadded base64url 8–1366 chars / 8–1024 bytes, `salt` 32 bytes, `rpId` hostname) and 32-byte PRF input; PRF never stored in packet/file/export page. Browser WebAuthn needs a user gesture, UV (PIN/biometric), a PRF-capable authenticator, and `localhost`/HTTPS (`127.0.0.1` fails RP ID validation). Synced passkeys may replicate; no liveness/attestation/trust policy; not independent-audited. v5 files are single-share only; v4/v5 packets rejected by batch/migrate/rotate; `rotate-file` rejects v5 and v6.
- Missing passphrase fails with an explicit message for v3 packets/files; wrong colors/passphrase/tampering use unified failure messages. Batch envelope MAC failures use the generic batch failure message.
- All commands that write files refuse to overwrite existing outputs unless `--force` is supplied.
- Bare JSON arrays are accepted only for legacy v1 packets or arrays of signed batch envelopes (≤200 packets, duplicate packets rejected, aggregate work budgets enforced); v2/v3 packets require a signed batch envelope with `batchMac`.
- A passphrase (or any secret) passed as a command-line argument may appear in shell history/process lists; prefer `--passphrase-file` or environment variables where that matters.
- v4 error behavior: missing Prism Card → explicit error; missing single-share passphrase → explicit error; wrong card/colors/passphrase or tampering → generic decryption failure; insufficient quorum shares → “Not enough valid human shares…”.
- v5 error behavior: missing Prism Card/passphrase/passkey → explicit error (single/1-of-1); malformed PRF → explicit 32-byte error; credentialId mismatch → explicit mismatch; wrong PRF/card/colors/passphrase or tampering → generic decryption failure; insufficient quorum shares → “Not enough valid human shares…” or passkey/card-required messages when applicable. v5 files report missing card/passphrase/passkey explicitly and use generic `File decryption failed...` for wrong factors/tampering; `rotate-file` rejects v5 and v6.
- v6 error behavior: missing Prism Card/passphrase/passkey and credentialId mismatch are explicit (single-share vs multi-share wording); wrong factors/tampering → generic `File decryption failed...`; insufficient valid shares → `Not enough valid human shares to decrypt this v6 file (k of n required).`; no credentials → `A v6 human-gate file requires human credentials.`; CLI v6 top-level factor flags and `--credential-file` on non-v6 containers are rejected with clear errors.
