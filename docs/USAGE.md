# Usage Guide

## Shared Key Rules

The tri-color key set follows four rules:

- enter exactly three colors
- colors must be distinct
- order does not matter
- all modes reuse the same active three-color key set

New ordinary artifacts use **v3** by default: Argon2id (19,456 KiB, t=2, p=1) plus an optional fourth-secret passphrase. The shared key dock (三色密钥) also exposes a KDF selector: **Argon2id** (default, recommended) or **PBKDF2-SHA256** fallback (600,000 iterations). v1 and v2 packets, batches, files, and exported pages remain decryptable and can be upgraded with `migrate`.

**v5 Human Wall 2.0** is the opt-in human-gate packet format (`tri-color-cipher/v5`, gate `prism-seal-human-gate/v2`) for single-card and k-of-n quorum packets, plus single-share streaming `.pseal` files (`tri-color-file/v5`). It requires an offline **Prism Card** in addition to the human's three colors and optional passphrase, and adds an **optional per-share WebAuthn Passkey PRF** factor. **v6 "Quorum Stream"** provides opt-in **k-of-n quorum streaming files** (`tri-color-file/v6`, `PRISMSEALFILEv6\n`): one `.pseal` holds 1–16 human shares with threshold 1..total (CLI encryption requires ≥2 participant files and an explicit threshold), per-share Prism Card/optional passphrase/optional passkey, Shamir-split CEK, v6-specific key/AAD/surface/fileId domains, encrypted metadata, and a 64 KiB max header JSON. **v7.0.0 "Prism Policy / 棱镜条款"** adds opt-in **policy packets** (`tri-color-cipher/v7`, policy schema `prism-policy/v1`): a disjunction (OR) of **1–8 threshold ceremony clauses** over **1–16 human shares** (≤64 clause-member slots), each clause an independent Shamir GF(2^8) split of the same random CEK with per-human KEK wrapping (colors + optional passphrase + Prism Card + optional passkey PRF), payload encrypted once, any one clause whose threshold of member shares is supplied unlocks the packet. **v8.0.0 "Prism Policy Stream / 棱镜策略流"** extends the same policy schema to opt-in **streaming `.pseal` files** (`tri-color-file/v8`, magic `PRISMSEALFILEv8\n`): per-human v8 KEKs, per-clause independent Shamir splits of the same random CEK, clause-member wrap AAD, v8 chunk AAD binding the full public header/policy/humans and record fields, metadata/data records encrypted once under the CEK, public header ≤64 KiB, encrypted metadata ≤16 KiB, data up to 16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB (default 1 MiB), any one satisfied clause unlocks (0-PRF card-only clauses work). v8 is **file-only** (no v8 packet/export page/batch/migrate/rotate/re-wrap/resumable path; `rotate-file` rejects v5/v6/v8). v7 is packet-only. v4/v5/v7 packets remain decryptable/opt-in; v3 remains the default for ordinary packets, batches, streaming files (other than opt-in v5/v6/v8 files), rotation, and migration. The workbench UI supports v4+v5 quorum packets, **v6 quorum streaming files** (k-of-n v6 file encrypt controls + generalized Human Wall `.pseal` import/decrypt; `validateQuorumFileSetup` before any WebAuthn), v7 Prism Policy packets (composer + quorum/policy decrypt), v8 Prism Policy Stream files (Prism Policy file encrypt controls + Human Wall policy-file decrypt via the shared generalized `#quorumPolicyFileInput`), and v5 single/file flows; the File panel still handles v3/v5/v2 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section. `npm run verify:invariants` is a separate repeatable core invariant harness (not part of the 91-test count; not an independent audit or formal proof).

**v9.1.0 "Prism Atelier / 极简工坊"** is the current release (latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台") and is a UI/UX redesign only: no format, crypto, AAD, key-material, CLI, core API, invariant-harness, or test-behavior changes; `npm test` remains 91 tests and `npm run verify:invariants` is unchanged. The live workbench uses the minimal Obsidian Prism / Atelier design (near-black obsidian `#05060a`, warm ivory text, rose/mint/azure/champagne accents, system-only fonts, inline SVG hero prism, no external fonts/CDNs/assets; slim topbar with `使用方法` / `工作台` / `安全边界` anchors; hero “三色为钥。/ 人为闸。/ 光为证。”; three-step `#how-to`; compact key dock/console; minimal footer). All **147 existing IDs** (0 missing), 6 tab order, controls, v3–v8 functionality, and WebAuthn flows are preserved; technical prose is moved into **10 collapsed `<details class="spec-details">` blocks** (not deleted; docs keep full details). Visible initial copy is ~1,023 chars / 348 CJK (smoke budget ≤1,100 chars / ≤380 CJK); browser smoke also asserts hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 steps 01/02/03, topbar anchors + GitHub, `svg.prism-art`, hero preview, 10 closed details, and 4 footer links. Browser smoke runs on the final UI with no page errors; screenshot 1440 × 2390 px / 1,492,414 bytes.

## Human UI Usage

The browser UI is the human-facing application shape.

The v9.1.0 live page presents the controls below in the minimal Atelier layout: slim topbar, hero + live preview, three-step guide, then the compact key dock (三色密钥) and console tabs with technical prose in collapsed `<details class="spec-details">` blocks. Tab order, control IDs, and functional behavior are unchanged; tab labels were shortened to 单条 / 批量 / 解密 / 文件 / 轮换 / 人类气闸.

### Key dock (三色密钥)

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
- a v4/v5/v7 packet or exported page summary: **v4/v5 multi-human quorum packets and v7 Prism Policy packets** are routed by the Decrypt panel to the Human Wall quorum/policy decrypt section (v5 passkey shares use its Passkey button; v7 packets render one row per human and use the Passkey button when passkey-required humans exist; single-human v7 is also routed there). v6 quorum files and v8 policy files are not JSON/text packet inputs: load them in the Human Wall multi-human/policy decrypt section via the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”), which routes v6/v8 by magic (other files error directing v3/v5 to the File panel); the File panel redirects both v6 and v8 `.pseal` files there.
- a v5 single-card packet (requires the active Prism Card and shared passphrase if set; if the share has a passkey descriptor, the panel shows a **使用 Passkey 验证并解密** button (`passkeyDecryptBtn`) that runs WebAuthn user verification on the original origin and requires `rpId === location.hostname`; card-only v5 packets decrypt without that button). Mis-origin v5 passkey packets show an explicit origin-mismatch message.
- legacy v1 packet arrays and arrays of signed batch envelopes (bare v2/v3 packet arrays are rejected to prevent batch-MAC bypass)
- legacy items show a migration reminder

Re-enter the original three colors and, if the artifact has a passphrase, the passphrase. Missing passphrases fail explicitly for single packets/files; batch decryption reports a generic batch failure.

### File mode

The 文件 tab streams v3 files by default and offers an opt-in v5 single-share human-gated file flow:

- encrypt: choose a file (up to 16 GiB, limited by 16,384 chunks × chunk size; default 1 MiB chunks), optionally with a passphrase, click “分块加密并下载 .pseal”. For v5, check **v5 人类气闸（使用当前 Prism Card）** (`fileHumanGate`; requires an active Prism Card) and optionally **Passkey PRF 用户验证（WebAuthn PRF；需先勾选 v5 人类气闸）** (`filePasskeyGate`, enabled only when the v5 gate is checked). With passkey checked, a new passkey is created and bound while writing; a **下载 Passkey PRF JSON（含秘密 · 仅 CLI 互操作）** button (`filePasskeyDownloadBtn`) appears after encryption. Without passkey, the v5 file is card-only. The v5 gate is unchecked by default and the file flow returns to v3 when unchecked.
- decrypt: choose a `.pseal` file, enter the passphrase if required, click “解密并下载原文件”; the workbench auto-detects v2/v3/v5 containers. A v5 file requires the active Prism Card; if its share has a passkey descriptor, it runs WebAuthn with the stored descriptor on the current origin (origin mismatch is reported clearly), otherwise it decrypts with the card + colors/passphrase. Passkey JSON download is available for v5 passkey files for CLI interop.
- legacy v2 `.pseal` files (up to 64 MiB) are detected and decrypted in memory; v3/v5 files are processed chunk-by-chunk with `File.slice` without loading the whole file at once

The filename, MIME type, title, timestamp, and content are encrypted inside records. The public v3 header only contains KDF parameters, passphrase mode, random salt/IV, public color surface, packet ID, and chunk size. The public v5 header contains the single-share gate v2 (including the optional passkey descriptor), random salt/IV, public surface, fileId, and chunk size — no filename/title/MIME/timestamp. v5 files are single human share only (no v5 quorum-file variant; v6 is the separate quorum-file format) and no resumable file. `rotate-file` does not support v5, v6, or v8; decrypt with `decrypt-file` and re-encrypt with the matching `--format`.

**v6 quorum files and v8 policy files are not handled by the File panel's encrypt/decrypt controls.** v6 encryption lives in the Human Wall panel's k-of-n card: choose a file in `#quorumFileInput`, keep at least 2 complete participant rows and threshold `k` (1..count), and click `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”) to stream fixed 1 MiB chunks into `<sanitized original>.pseal` (sequential WebAuthn passkeys only for checked rows; `validateQuorumFileSetup` validates participant rows, KDF budget, duplicate Prism Card/identical-factor guard for threshold>1, and chunk size before any WebAuthn; no active Prism Card; no v6 JSON/HTML export; metadata title = selected file name; `#quorumFileStatus` reports v6/threshold/total/chunks/KDF/passkey info/metadata-encrypted note and the download name). v6 decryption lives in the Human Wall multi-human/policy decrypt section: choose the `.pseal` in `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”), which reads ≤65,556 header bytes and routes by magic (`PRISMSEALFILEv6` / `PRISMSEALFILEv8`; other files error directing v3/v5 to the File panel), fill the rendered share rows (colors, passphrase/card code, passkey rows for filled passkey rows), and decrypt: PRFs are requested only for filled passkey rows; k card-only rows decrypt with 0 PRFs; any k valid shares unlock; the restored file downloads while `#quorumDecryptOutput` stays empty and exact core errors are displayed; the normal button shows a neutral prompt only when the v6 file has passkey shares. The public v6 header contains the full k-of-n gate (1–16 shares, including every wrapped share and passkey descriptor), packetSalt/IV, public surface, fileId, and chunk size (header JSON ≤64 KiB) — no filename/title/MIME/timestamp; metadata is encrypted inside record 0. v6 files are a single container (not resumable), have no export page, rotation, migration, re-wrap, batch, or `rotate-file` path, and must be decrypted with the original factors (`rotate-file` rejects v5/v6/v8). Loading a v6/v8 file clears textarea/packet rows/output; loading/pasting/importing JSON/HTML packets clears v6/v8 state; replacement/invalid/non-v6/v8 files clear rows/buttons; `解析密文包` keeps a loaded v6/v8 file/rows when the textarea is empty; all Human Wall encrypt flows share one busy/source-lock and v6/v8 file snapshots are verified across WebAuthn.

**v8 policy files in the workbench are not handled by the File panel's encrypt/decrypt controls.** v8 encryption lives in the Human Wall panel's Prism Policy card: choose the file in `#policyFileInput`, keep the participant rows and policy JSON filled, and click `#policyFileRunBtn` (“加密所选文件为 v8 策略流”) to stream a `<original>.pseal` download in fixed 1 MiB chunks (real WebAuthn PRF only for checked passkey rows; policy setup including the per-clause duplicate-card guard is validated before any WebAuthn; no active Prism Card needed; no v8 JSON/HTML export). v8 decryption lives in the Human Wall multi-human/policy decrypt section: choose the `.pseal` in the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”), fill the rendered human rows (colors, passphrase if required, Prism Card code, and PRF/passkey verification for filled passkey rows), and decrypt; the header is parsed up to ~65,556 bytes, human rows and clauses are displayed, PRF is requested only for filled passkey rows, and a satisfied clause streams the restored file to a download. A 0-PRF card-only clause works; the normal decrypt button shows a neutral prompt when passkey humans exist; loading a JSON/HTML packet source clears the v8 loaded state and loading a v8 file clears packet state. The File panel's decrypt path redirects both v6 quorum and v8 policy `.pseal` files to this section via the generalized `#quorumPolicyFileInput` import. The public v8 header (≤64 KiB) exposes policy structure, clause/human labels, KDF parameters, passphrase modes, passkey descriptors, wrapped shares, `policyId`, `fileId`, surface, and `chunkSize` — no filename/title/MIME/`createdAt`; metadata is encrypted in record 0 (≤16 KiB plaintext). v8 files are a single container (not resumable/seekable) with no batch/migrate/rotate/re-wrap/export-page path; `rotate-file` rejects v5/v6/v8.

### Migration / rotation

The **轮换** tab accepts packet JSON, batch envelope JSON, or exported HTML from a textarea or file.

- Without “更换三色密钥”: source artifacts are migrated/rotated to v3 with the same three colors. The shared passphrase is the old passphrase and the textarea “新口令” is the new passphrase; if the new-passphrase field is empty, the shared passphrase is carried over. v1/v2 input is upgraded to v3 with the shared passphrase and KDF.
- With “更换三色密钥”: enter three new colors. The old artifact is decrypted with the old colors + shared passphrase and re-encrypted as v3 with the new colors + “新口令”. If “新口令” is empty, the new ciphertext has no passphrase.
- Outputs: single packets can be downloaded as JSON or HTML; batches can be downloaded as JSON (array when split into multiple envelopes) or ZIP containing all pages and envelopes. HTML is for single packets only.

### Human Wall / Prism Card

The **人类气闸 / Human Wall** tab manages offline Prism Cards and v4/v5/v6/v7/v8 human-gate flows; the workbench quorum sections support **v4/v5 quorum packets, v6 quorum streaming files, v7 Prism Policy packets, and v8 Prism Policy Stream files**:

- **Prism Card**: enter a label and generate a card. Download the printable HTML card (QR + printed card code + 12 verification swatches) and/or card JSON. Keep both offline — they contain the secret card code. Import a card by typing/pasting its `PSPC1-…` code, importing a card JSON/HTML/text file, or scanning its QR with the local camera scanner (browser camera frames are processed locally and never uploaded). Manual code entry works even without a camera. The active card is held in memory only and can be cleared.
- **Single-card human gate (v4)**: check “人类气闸（v4 Prism Card / v5 Passkey PRF；需已载入 Prism Card）” (`singleHumanGate`) in the single-encryption panel, enter the shared passphrase (optional) and KDF, leave “v5 Passkey PRF 用户验证” (`singlePasskeyGate`) unchecked, then encrypt. Decryption requires the three colors, passphrase (if set), and the matching Prism Card. The export HTML page is self-contained and renders one credential section per share.
- **Single-card human gate (v5, passkey)**: check the same Human Wall option and also check “v5 Passkey PRF 用户验证（WebAuthn PRF；需同时持有 Prism Card 与验证器）” (`singlePasskeyGate`). The browser creates a passkey credential with the PRF extension and extracts a 32-byte PRF using WebAuthn (`navigator.credentials.create` then `get`, `userVerification: "required"`, user gesture, 32-byte salt); the packet stores only the descriptor `{credentialId, salt, rpId}`. Decrypt a v5 single passkey packet in the Decrypt panel with the active Prism Card and key dock colors/passphrase, then click **使用 Passkey 验证并解密** (`passkeyDecryptBtn`): the workbench re-invokes WebAuthn with the stored descriptor and requires `rpId === location.hostname`; an origin mismatch is shown explicitly. The workbench can download the passkey JSON (`{credentialId, salt, rpId, prf}`) after encryption for CLI interop; treat it as a secret. `127.0.0.1` fails WebAuthn RP ID validation — use `localhost` or HTTPS. Authenticators without PRF support fail clearly. (The browser single-packet flow creates v5 only with the passkey option; a v5 card-only single packet can be created via the core/CLI and decrypted via the core/CLI or exported v5 page, and the UI can decrypt v5 card-only packets with the card + colors/passphrase.)
- **Quorum encryption (k-of-n, v4 or v5)**: add 2–16 complete participants. Each row has its own label, three colors, optional passphrase, Prism Card code, and a **Passkey PRF 用户验证（v5）** checkbox (`.quorum-participant-passkey`, unchecked by default). If any row is checked, clicking **“生成 v4/v5 阈值密文包”** (`#quorumRunBtn`) sequentially registers a fresh passkey per checked participant (real WebAuthn create+get, PRF extension, user gesture, `userVerification: "required"`, `localhost`/HTTPS) and creates a **v5 quorum packet** via `encryptQuorumPacketV5`; unchecked participants remain card-only, so mixed passkey/card-only quorums are allowed. If no row is checked, it creates a **v4 quorum packet** via `encryptQuorumPacket`. Choose threshold k (1 ≤ k ≤ complete participants). Any k valid shares recover the content key; fewer fail. JSON and standalone HTML downloads work for both v4 and v5 (v5 HTML keeps the manual pasted-PRF input for passkey shares). **There is no quorum passkey JSON download** — quorum PRFs are used only for that encryption and stay in page memory. When threshold k > 1, duplicate Prism Card codes or identical factor material across participant rows are rejected by the core (use a distinct Prism Card per participant; threshold 1 may repeat). A row with only the passkey checkbox checked (no colors/card) is rejected as incomplete.
- **v6 Quorum Stream file encryption (k-of-n card)**: keep at least 2 complete participant rows and threshold `k` (1..count) in the same k-of-n card; choose any file in `#quorumFileInput` and click `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”). The UI calls `validateQuorumFileSetup` first (participant colors/card/passphrase/KDF bounds, aggregate KDF budget, duplicate Prism Card/identical-factor guard for threshold>1, chunk size 64 KiB–4 MiB default 1 MiB) so invalid setups are rejected **before any WebAuthn**; only checked passkey rows sequentially create fresh passkeys (unchecked rows stay card-only); chunks stream in fixed 1 MiB slices via `File.slice` (the workbench UI fixes 1 MiB chunks; CLI/core and the core API support 64 KiB–4 MiB, default 1 MiB); metadata `title` = selected file name; the download is `<sanitized original>.pseal`; no active Prism Card is needed; there is no v6 JSON/HTML export. `#quorumFileStatus` shows v6/threshold/total/chunks/KDF/passkey info/metadata-encrypted note and the download name. All Human Wall encrypt flows (v4/v5 quorum packets, v6 files, v7 packets, v8 files) share one busy/source-lock; buttons are disabled/restored accordingly.
- **Quorum decryption (v4 or v5)**: paste/import a v4 or v5 multi-human quorum packet or exported HTML, click **解析密文包**, fill at least k share rows (three colors required; passphrase/card code as indicated), and decrypt. Each row shows the public label and index. For v4 and v5 packets without passkey shares, click **用人类份额解密** (`#quorumDecryptBtn`). For a v5 packet containing passkey-required shares, the section shows the **使用 Passkey PRF 验证并解密** button (`#quorumPasskeyDecryptBtn`, `.quorum-passkey-decrypt`) and note (`#quorumPasskeyDecryptNote`). That button calls `acquirePasskeyPrf()` only for filled rows whose share has a passkey descriptor (verifying `rpId` against the current hostname; origin mismatch is reported and highlighted in red), leaves filled card-only rows without a passkey, and decrypts with any k valid shares. If k filled card-only rows meet the threshold, decryption succeeds with **0 PRFs**. Rows for passkey shares carry `data-passkey-required="true"` / `.quorum-passkey-share`, meta **需要 Passkey PRF**, and `.quorum-share-passkey-note` with credentialId/rpId. On a v5 packet with passkey shares, the normal **用人类份额解密** button only shows a neutral prompt to use the Passkey button and does not decrypt. The generic Decrypt panel routes v4/v5 multi-human quorum packets here; v5 single-card packets stay in the Decrypt panel. v6 quorum files are decrypted in this same section via the generalized `#quorumPolicyFileInput` import (see the v6 file decryption bullet below).
- **v6 Quorum Stream file decryption (multi-human/policy decrypt section)**: choose the `.pseal` in `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”, `.pseal`). Import reads ≤65,556 bytes (16-byte magic + 4-byte length + ≤64 KiB header JSON) and routes by magic: `PRISMSEALFILEv6` → `parseFileHeaderV6` + gate share rows; `PRISMSEALFILEv8` → existing v8 policy flow; other files → error directing v3/v5 to the File panel (never attempts v6). v6 metadata displays v6, threshold/total, local filename, `fileId`, share labels, passkey info, public header bytes, and the metadata-encrypted note (the encrypted title is not shown). Share rows show “份额 x / n”, passphrase/passkey requirements, and credentialId/rpId notes with origin-mismatch marking. Fill at least k complete share rows: for passkey-bearing v6 files click “使用 Passkey PRF 验证并解密” (PRFs only for filled passkey rows; any k valid shares unlock, so k card-only rows can decrypt with 0 PRFs); for no-passkey files click “用人类份额解密” (the normal button only shows a neutral prompt when passkey shares exist). Decryption calls `createFileDecryptorV6(header, null, {credentials})`, streams metadata/data records with the same framing/bounds checks as v8 (meta 16..16 KiB+16, data 16..chunkSize+16, final/trailing/no-final, 1..16,384 chunks, ≤16 GiB), validates metadata, and auto-downloads the restored file; `#quorumDecryptOutput` stays empty; exact core errors (`Not enough valid human shares to decrypt this v6 file (k of n required).`, missing card/passkey, generic record failure) are displayed. Inputs are locked during decrypt; the loaded file snapshot is re-verified after any WebAuthn prompt. Replacement v6 files re-render fresh rows/metadata; invalid/non-v6/v8 files clear rows/buttons; loading/pasting/importing JSON/HTML packets clears v6/v8 state and loading v6/v8 files clears textarea/packet rows/output; `解析密文包` keeps a loaded v6/v8 file/rows when the textarea is empty.
- **v5 file mode**: check “v5 人类气闸（使用当前 Prism Card）” (`fileHumanGate`) and optionally “Passkey PRF 用户验证” (`filePasskeyGate`) in the 文件 tab. With passkey, the browser creates a new passkey while encrypting and binds it to the file; without passkey the file is card-only. A passkey JSON download is offered after v5 passkey file encryption. Decrypting a v5 file requires the matching card, passphrase if required, and (if the file's single share has a passkey descriptor) WebAuthn verification on the matching origin. `rotate-file` does not support v5; decrypt and re-encrypt manually.
- **Prism Policy composer (v7)**: in the Human Wall panel, the **Prism Policy** card has `#policyText` (prefilled 2-human single-clause example), `#policyTemplateBtn` (“按当前参与者生成模板” — builds a single-clause template from the current complete participant count and current k; template only, no encryption/output change), `#policyRunBtn` (“生成 v7 棱镜条款密文包”), `#policyStatus`, `#policyOutput` (readonly JSON), `#policyDownloadJsonBtn`, and `#policyDownloadHtmlBtn`. It reuses the quorum rows (`#quorumTitle`, `#quorumPlain`, `#quorumParticipants`: labels, colors, optional passphrase, Prism Card code, per-row **Passkey PRF 用户验证（v5）** checkbox), `#quorumThreshold` only for the template, and the KDF selector. At least 1 complete participant (2+ recommended); empty rows are skipped; incomplete rows error. The policy JSON is parsed and validated via `validatePrismPolicy` **before** any WebAuthn; only checked participants sequentially register fresh passkeys via `createPasskeyPrf`; `encryptPolicyPacket` runs with `{kdf:getKdf()}`; **no active Prism Card is needed** (each row's manual card code is used). Example policy JSON: `{"schema":"prism-policy/v1","clauses":[{"id":"board","label":"Board","threshold":2,"members":[1,2,3]},{"id":"chair-legal","label":"Chair + Legal","threshold":2,"members":[1,4]}]}` (any one satisfied clause unlocks). Status shows v7/policyId/clause summaries/human count/KDF/passkey labels/rpIds; JSON/HTML downloads use `sanitizeFilename`; the HTML note explains exported pages cannot call WebAuthn and passkey shares need a manually pasted PRF from the matching origin. Busy state disables template/run/download/add-participant and restores. No v7 passkey JSON download; PRFs stay in page memory for the encryption operation. **v7 decrypt** uses the quorum/policy decrypt section below: v7 renders one row per human (`data-share-index` = `human.index`), “Human x / N”, passphrase/Prism Card inputs, and passkey descriptor notes (`.quorum-share-passkey-note`, `data-passkey-required`, `.quorum-passkey-share`, origin-mismatch red); metadata shows “any one clause unlocks” plus clause summaries with labels/thresholds/member labels. `#quorumPasskeyDecryptBtn`/`#quorumPasskeyDecryptNote` appear for passkey-required humans; only filled passkey rows acquire PRFs, filled card-only rows need none, and any satisfied clause decrypts (e.g. 0 PRF via humans 2+3 of the pure-card `board` clause). The normal `#quorumDecryptBtn` on a v7 packet with passkey humans shows a neutral prompt (no decryption); on no-passkey v7 packets it decrypts normally. Core errors are displayed; stale rows re-render on replacement packets (fingerprint includes version/packetId/policyId/full humans/full policy); the general Decrypt panel routes v7 packets (including single-human v7) here; v5 single flow unchanged.
- **v8 Prism Policy Stream file encryption (Prism Policy card)**: `#policyFileInput` chooses the file to protect, `#policyFileRunBtn` (“加密所选文件为 v8 策略流”) starts streaming encryption, and `#policyFileStatus` reports progress/status. It reuses the participant rows (`#quorumTitle`, `#quorumPlain`, `#quorumParticipants`: labels, colors, optional passphrase, Prism Card code, per-row **Passkey PRF 用户验证（v5）** checkbox), the policy JSON (`#policyText`), and the KDF selector. At least 1 complete participant (2+ recommended); empty rows are skipped and incomplete rows error. Policy setup is validated (including the per-clause duplicate-card guard) **before any WebAuthn**; only checked rows sequentially register fresh WebAuthn passkeys via `createPasskeyPrf`; encryption streams fixed 1 MiB chunks and downloads `<original>.pseal`; no active Prism Card is needed; there is no v8 JSON/HTML export; no v8 passkey JSON download (PRFs stay in page memory for the encryption operation). Example policy JSON is the same as v7: `{"schema":"prism-policy/v1","clauses":[{"id":"board","label":"Board","threshold":2,"members":[1,2,3]},{"id":"chair-legal","label":"Chair + Legal","threshold":2,"members":[1,4]}]}`. Status shows v8/`policyId`/clause summaries/human count/KDF/passkey labels/rpIds and progress; busy state disables the file controls.
- **v8 Prism Policy Stream file decryption (Human Wall policy-file decrypt)**: choose a `.pseal` file in the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”; v8 files are also redirected here from the File panel). The workbench parses the public header up to ~65,556 bytes and renders one row per human (`data-share-index` = `human.index`) with “Human x / N”, colors/passphrase/Prism Card inputs, and passkey descriptor notes; clause metadata/summaries are displayed. `#quorumPasskeyDecryptBtn`/`#quorumPasskeyDecryptNote` appear when passkey humans exist; only filled passkey rows acquire PRFs (origin check via stored `rpId`), filled card-only rows need none, and any satisfied clause decrypts (0-PRF card-only clauses work). The normal `#quorumDecryptBtn` on a file with passkey humans shows a neutral prompt and does not decrypt; no-passkey policy files decrypt normally. Decryption streams to a download; core errors are displayed. Loading a JSON/HTML packet source clears the v8 loaded state and loading a v8 file clears packet state. The generic Decrypt panel routes v7 packets (including single-human v7) here; v6/v8 files are not text/JSON packet inputs. v6 quorum files are supported in the UI (k-of-n v6 file block + generalized `.pseal` import/decrypt).
- **Scope**: v4/v5/v7 packets are limited to single/quorum/policy packets and exported HTML pages; v4 has no file container, v5 adds single-share `.pseal` files, v6 adds k-of-n quorum `.pseal` files (full workbench UI since 9.0.0: k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn), v7 is packet-only (no file container), and v8 adds Prism Policy Stream `.pseal` files (file-only; workbench Prism Policy file controls + Human Wall policy-file decrypt). Batch envelopes, `migrate`, and `rotate` continue to use v3 and reject v4/v5/v7 inputs; `rotate-file` rejects v5, v6, and v8. The Prism Card is a bearer possession factor; keep it offline and do not share it together with the colors/passphrase/PRF. Passkeys are optional per share/human; synced passkeys may replicate, and PRF output is a reusable secret if leaked. Prism Policy rules (v7/v8): clauses 1–8, unique ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`, optional label (default id) ≤64 chars without controls, distinct members 1..totalHumans (array order = Shamir positions), threshold 1..members.length, ≤64 clause-member slots, every human 1..N referenced at least once. Duplicate-factor guard applies per clause with threshold>1 (same card secret or identical factor material among that clause's members rejected); threshold-1 clauses may repeat; cards may be reused across clauses when no threshold>1 clause contains both duplicates. Policy structure/labels/thresholds/members/KDF parameters/passkey descriptors/`policyId` are public and authenticated (v7 also has public title/`createdAt`; v8 keeps filename/title/MIME/`createdAt` encrypted and adds a public header ≤64 KiB with `fileId`/policy/wrapped shares/chunkSize); `policyId` is a public AAD-bound identifier, not a signature/key verifier, and not recomputed synchronously. There is no NOT/veto/time/order/weighted/hidden policy, no audit log/clause witness, no formal proof, and no independent audit (v1–v9). One human holding enough cards/passkeys for a clause can satisfy it. v8 files are a single container (not resumable/seekable) with no batch/migrate/rotate/re-wrap/export-page path. v6 quorum files are supported in the UI.

## CLI Usage

The CLI is the machine-facing application shape.

### Passphrase and KDF options

- Passphrase: `--passphrase <text>`, `--passphrase-file <path>` (one trailing newline is stripped), or `PRISMSEAL_PASSPHRASE`.
- Rotation old/new passphrases: `--old-passphrase` / `--old-passphrase-file` (or `--passphrase`) and `--new-passphrase` / `--new-passphrase-file` (or `PRISMSEAL_NEW_PASSPHRASE`). When `--new-passphrase` is omitted, the old passphrase is kept; use `--new-passphrase=` to remove it.
- KDF (v3/v4/v5/v7 packets and v5/v6/v8 files; rejected for v1/v2): `--kdf argon2id` (default) or `--kdf pbkdf2`. For Argon2id: `--iterations` (t, 2–10, default 2), `--memory-kib` (m, 19,456–262,144, default 19,456), `--parallelism` (p, 1–4, default 1). For PBKDF2: `--iterations` (600,000–2,000,000, default 600,000). For v7/v8 these act as defaults for all humans (factors come from participant/credential JSON).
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
- `--format v7 --participant-file <json> ... --policy-file <json>` (Prism Policy packet; 1–16 participant files + policy definition JSON; top-level colors/card/passkey/passphrase flags rejected; KDF flags allowed as defaults; supports `--text`/`--text-file`/`--stdin`, `--out`, `--html-out`, `--force`)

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

The decrypt command also accepts batch envelopes, exported HTML pages, `--stdin`, legacy v1/v2 artifacts (prints a migration reminder on stderr), v4 single packets with `--card-code`/`--card-file`, v4 quorum packets with repeated `--credential-file`, v5 single packets with `--card-code`/`--card-file` + optional `--passphrase` + optional `--passkey-file`, v5 quorum packets with repeated `--credential-file` (passkey inline or via `passkeyFile` inside each credential file; a top-level `--passkey-file` is rejected with `--credential-file`), and **v7 Prism Policy packets with repeated `--credential-file <json>`** (one per supplied human; fields `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`; required for v7 — a v7 input with no credential files reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).`; top-level card/passkey/passphrase flags are rejected alongside credential files; top-level colors are optional/ignored; exported HTML and `--stdin` work). v6 quorum **files** are not handled by `decrypt`; use `decrypt-file --credential-file`.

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
- v4/v5/v7 Human Wall/Prism Policy packets are rejected by `migrate`; decrypt with their human shares/clause (and PRF) and create a new packet if needed. There is no v4/v5/v7 packet migration path and no v5/v6 file migration path.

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
- v4/v5/v7 Human Wall/Prism Policy packets are rejected by `rotate`; `rotate-file` accepts v2/v3 only and rejects v5, v6, and v8. To change v4/v5/v6/v7/v8 factors, decrypt with the required shares/clause (and PRF) and create a new packet/file.

### Prism Card and Human Wall v4/v5/v6/v7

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
- Relative `cardFile`/`passkeyFile` paths inside participant/credential JSON resolve from the current working directory. Participant/credential JSON is strict: unknown fields (including misspellings such as `passPhrase`), non-string `passphrase`/`label`/`cardCode`/`cardFile` values, and non-array/non-string `colors` entries are rejected instead of being ignored; conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) are rejected with `<label> must use either <X> or <Y>, not both: <path>`, and non-string base64 fields are rejected with `<field> must be valid base64.` (all formats). Streaming encryptors (`createFileEncryptor`/`createFileEncryptorV5`/`V6`/`V8`) reject a second `encryptRecord` for the same `(kind, index)` on one instance with `File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.` Participant/credential/passkey/card files may contain secret card codes or PRF outputs; keep them offline and never log them.
- v4/v5/v7 packets are rejected by `batch`, `migrate`, and `rotate`; `encrypt-file`/`decrypt-file` handle v2/v3/v5/v6/v8 files (v5 requires the Prism Card and accepts optional passkey options; card/passkey CLI options are v5-only; v6/v8 use participant/credential JSON only); `rotate-file` rejects v5, v6, and v8. There is no v4/v7 file container; v7 is packet-only (`encrypt --format v7` / `decrypt` with repeated credential files; see the v7 section above).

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
- `decrypt-file` auto-detects v6 and requires repeated `--credential-file` JSON (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`). Top-level colors/card/passkey/global passphrase are rejected for v6. `--credential-file` on `decrypt-file` applies to v6/v8 only (rejected for v2/v3/v5); `--participant-file` applies to v6/v8 (`--policy-file` v8 only) and `--threshold` to v6 only on `encrypt-file`.
- Output summaries include `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` includes threshold/total. Missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper give generic `File decryption failed...`; too few shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`
- v6 files are a single container: not resumable, no rotation/migration/re-wrap, no batch, and no export page; since 9.0.0 they have a full workbench UI (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered in a Blob for download). The separate `npm run verify:invariants` harness is not an independent audit or formal proof. Header JSON is limited to 64 KiB; metadata plaintext is ≤16 KiB. `rotate-file` rejects v5, v6, and v8.

### v7 Prism Policy packets

Policy definition JSON (`--policy-file`, also pasteable into the UI `#policyText`; schema `prism-policy/v1`):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

Rules: 1–8 clauses; clause ids 1–32 chars matching `[A-Za-z0-9][A-Za-z0-9_-]*` and unique; optional label defaults to id, ≤64 chars without control characters; `members` distinct human indices 1..totalHumans (array order = Shamir positions); `threshold` 1..members.length; ≤64 total clause-member slots; every human 1..N referenced at least once; humans 1–16. Clauses may share humans. Examples: `board` 2-of-3 `[1,2,3]` OR `chair-legal` 2-of-2 `[1,4]`; `Alice AND (Bob OR Carol)` as two clauses `[1,2]` and `[1,3]` (not one clause); a threshold-1 clause is allowed; a pure-card clause (no passkey humans) decrypts with 0 PRFs. The policy definition is not the packet format: the packet stores wrapped member objects.

Participant JSON (`--participant-file`, 1–16 files; same shape as the quorum/v6 participant JSON):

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

Credential JSON (`--credential-file`; repeat for each supplied human; `shareIndex` is the human's 1-based index and is required for multi-human v7):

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
# 4 humans: board 2-of-3 [1,2,3] OR chair-legal 2-of-2 [1,4]; Alice (1) is the only passkey human
node cli.js encrypt --format v7 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --title "Board or Chair+Legal" --text "any one clause unlocks this" \
  --out "./memo.v7.json" --html-out "./memo.v7.html"

# Satisfy the pure-card board clause with Bob + Carol (0 PRFs)
node cli.js decrypt \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.json"

# Satisfy chair-legal with Alice (passkey PRF inside her credential JSON) + Dave (card)
node cli.js decrypt \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./memo.v7.json"

# Exported HTML pages and --stdin work as decrypt input too
node cli.js decrypt --credential-file "./bob.credential.json" --credential-file "./carol.credential.json" \
  --input-file "./memo.v7.html"
```

- `encrypt --format v7 --participant-file <json> ... --policy-file <json> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--kdf ...] [--out packet.json] [--html-out page.html] [--force]`; 1–16 participants; top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7 (factors belong in participant files; KDF flags are allowed as defaults). Missing participant/policy files give clear errors; policy validation errors surface before KDF/WebAuthn.
- `decrypt` v7 requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); v7 input without credential files reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Existing strict checks reject top-level card/passkey/passphrase alongside credential files; top-level colors are optional/ignored with credential files. `--input-file`, exported HTML, and `--stdin` work.
- Semantics and errors: any one clause whose threshold of member shares is supplied unlocks the packet; shares from different clauses cannot be combined (each clause independently Shamir-splits the same random CEK; per-human KEK derived once and reused across that human's clauses; payload encrypted once). A passkey-required human needs a PRF only if their share is used in the satisfied clause; a card-only clause decrypts with 0 PRFs. Missing card → `A Prism Card is required to decrypt this v7 policy packet.` (single human) / `A Prism Card is required for one or more human shares of this v7 policy packet.`; analogous missing-passkey/missing-passphrase messages; insufficient valid shares → `Not enough valid human shares to satisfy any policy clause.`; enough shares but payload failure → `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.` Malformed PRF/credentialId mismatch follow the v5 messages.
- Duplicate guard: for every clause with `threshold > 1`, creation rejects the same Prism Card secret or identical factor material among that clause's members. Threshold-1 clauses may repeat; distinct cards sharing colors/passphrase remain allowed; cards may be reused across clauses when no threshold>1 clause contains both duplicates. This is a creation-time sanity check, not proof of distinct people.
- Public metadata and limits: policy schema/clause ids/labels/thresholds/members (wrapped member objects), human labels, KDF params, passphrase modes, passkey descriptors, `policyId`, `packetId`, title, `createdAt`, surface are public and authenticated. `policyId` = first 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify([schema, clauses.map([id,label,threshold,memberIndices])]))`, bound in AAD and validated as 16 hex; it is a public identifier, not a signature/key verifier, and not recomputed synchronously at decryption. No NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, no formal proof, no independent audit. v7 is packet-only: `batch --format v7`, `migrate` v7, and `rotate` v7 are rejected; `rotate-file` is unchanged (v2/v3 only, rejects v5/v6); v7 export pages exist and are self-contained (no WebAuthn; passkey humans need a manually pasted PRF from the matching origin).

### v8 Prism Policy Stream files

Policy definition JSON (`--policy-file`) and participant/credential JSON use the same shapes and rules as v7 (1–16 participant files, participant JSON `{label?, colors, passphrase, cardCode|cardFile, passkey?|passkeyFile?, kdf?, iterations?, memoryKiB?, parallelism?}`, credential JSON `{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`; unknown fields/non-string values/non-array colors are rejected for participant/credential files). See the v7 section above for the full policy rules and JSON examples; the same `policy.json` works for v8.

```bash
# Encrypt: 1-16 participant files (at least 1) + exactly one policy file + input file; no --threshold.
node cli.js encrypt-file --format v8 \
  --participant-file "./alice.participant.json" \
  --participant-file "./bob.participant.json" \
  --participant-file "./carol.participant.json" \
  --participant-file "./dave.participant.json" \
  --policy-file "./policy.json" \
  --input-file "./secret.pdf" --out "./secret.pdf.pseal" \
  --title "Board or Chair+Legal file" --mime "application/pdf" \
  --kdf pbkdf2 --iterations 600000 --chunk-size 1048576

# Decrypt with any humans satisfying one clause (repeated --credential-file JSON)
node cli.js decrypt-file \
  --credential-file "./bob.credential.json" \
  --credential-file "./carol.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"

# Alternative clause: Alice's credential carries passkey/passkeyFile inside her JSON
node cli.js decrypt-file \
  --credential-file "./alice.credential.json" \
  --credential-file "./dave.credential.json" \
  --input-file "./secret.pdf.pseal" --out "./secret.restored.pdf"
```

- `encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>` accepts 1–16 participant JSON files (at least one) and exactly one policy file, rejects `--threshold`, and rejects top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` (factors live in participant JSON; KDF flags, `--title`, `--mime`, `--chunk-size`, and `--force` work as defaults). `--policy-file` is v8-only for `encrypt-file`; v6 still requires `--threshold` and rejects `--policy-file`. Missing participant files, missing/multiple policy files, and invalid policy definitions fail clearly before encryption.
- `decrypt-file` auto-detects v8 magic and requires repeated `--credential-file <json>`; top-level colors/card/passkey/global passphrase are rejected for v8; missing `shareIndex` on a multi-human file fails. Any one satisfied clause unlocks; passkey PRFs are needed only for passkey humans used in the satisfied clause (0-PRF card-only clauses work). Output summaries include `version`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, `title`, `filename`, `mimeType`, `bytes`, `chunks`, and `out`; encrypt summaries include `version`, `filename`, `mimeType`, `bytes`, `encryptedBytes`, `chunks`, `packetId`, `policyId`, `clauses`, `humans`, and `out`.
- Errors: no credentials → `A v8 policy file requires human credentials.` (CLI without credential files reports `v8 policy files require at least one --credential-file JSON ...`); missing `shareIndex` on multi-human → `Provide shareIndex for each credential of a multi-human v8 file.`; missing card/passkey/passphrase → single/multi explicit v8 messages; insufficient/wrong shares → `Not enough valid human shares to satisfy any policy clause for this v8 file.`; record failure → `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.`
- Scope: v8 is file-only. `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; `rotate-file` rejects v8 (and v5/v6) and accepts v2/v3 only (`decrypt-file` then `encrypt-file --format v8` with the desired participants and policy (keep the original only when rotating colors/passphrases)); v8 has no batch/migrate/rotate/re-wrap/resumable path and no export page. `--credential-file` on `decrypt-file` applies to v6/v8 only (rejected for v2/v3/v5). Limits: header JSON ≤64 KiB, metadata record ≤16 KiB, data ≤16 GiB, 16,384 chunks, chunk size 64 KiB–4 MiB. v6 quorum files and v8 policy files are supported in the UI (v6 via k-of-n v6 file controls + generalized `.pseal` import/decrypt; v8 via Prism Policy file controls + Human Wall policy-file decrypt).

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
- `decrypt-file` auto-detects v2/v3/v5/v6/v8 magic; v3/v5/v6/v8 decrypt record-by-record, v2 uses the legacy in-memory 64 MiB path. Card/passkey options apply only to v5 containers and are rejected for v2/v3/v6/v8; `--credential-file` applies to v6/v8 containers (required for both). A v5 file with a passkey share requires `--passkey-file`, a card, and the passphrase if required; a v6 quorum file uses repeated `--credential-file` JSON (see the v6 section above). `rotate-file` rejects v5, v6, and v8.
- `rotate-file` decrypts with old colors/passphrase and re-encrypts v3 with new colors/passphrase. For v3 input it preserves the container's chunk size; for v2 input it upgrades to v3 (`--chunk-size` optional). v5/v6/v8 containers are rejected with a clear message; decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format v5` (single-share), `--format v6` (k-of-n quorum), or `--format v8` with the desired participants and policy (keep the original only when rotating colors/passphrases). There is no v5/v6/v8 rotation/migration; v6 and v8 files are supported in the workbench (k-of-n v6 file controls + generalized `.pseal` import/decrypt; Prism Policy file controls + Human Wall policy-file decrypt).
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
- v4/v5/v6/v7/v8 Human Wall/Prism Policy tasks: Prism Card generation/import, single-card or k-of-n quorum encryption/decryption (v4 packets remain supported; v5 adds optional per-share passkey PRF, v5 single/quorum packets, and single-share v5 files; v6 adds k-of-n quorum streaming files with participant/credential JSON and a full workbench UI (k-of-n file controls + generalized `.pseal` decrypt); v7 adds Prism Policy packets with policy/participant/credential JSON files; v8 adds Prism Policy Stream files with policy/participant/credential JSON files; v5 files are not quorum; v7 is packet-only; v8 is file-only and has workbench policy-file encrypt/decrypt)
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
- for **v7 Prism Policy pages**: inline vendored Argon2id runtime and v7 decrypt runtime; hero shows clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, and `createdAt`; one section per human (`data-share-index`, `data-passkey`, `data-passkey-id`; `.share-color-one/two/three`, `.share-passphrase`, `.share-card-code`, `.share-prf` for passkey humans) with a manual PRF input. Exported pages cannot call WebAuthn (origin-bound); passkey humans need a PRF obtained on the matching origin/CLI and pasted in. The handler validates the packet and calls `decryptPacketV7`; no card codes, passphrases, plaintext, or PRF outputs are embedded; labels/descriptors/title/clause labels are escaped and XSS-tested; wrong/missing factors or insufficient clauses surface locally. The Prism Policy card's `#policyDownloadHtmlBtn` and CLI `--html-out` write v7 pages.
- **v6 has no export-page format** (v6 is a `.pseal` quorum file only; use the CLI/core with participant/credential JSON); **v8 has no export-page format** (v8 is a `.pseal` Prism Policy Stream file only; use the Prism Policy file controls in the workbench or the CLI/core). v5 export pages remain unchanged.
- no external asset dependency

The page does not include the original colors, passphrase, Prism Card code, or passkey PRF output. v1 exports carry a visible key-leak warning; v2 exports carry a migration note recommending v3.

## Error Handling and Limits

- `encrypt`: default v3; `--format v1|v2` is legacy (`v1` warns); `--format v4` selects the v4 Human Wall packet format and requires a Prism Card; `--format v5` selects Human Wall 2.0 and requires a Prism Card plus optional `--passphrase` and `--passkey-file`; `--format v7` selects Prism Policy and requires 1–16 `--participant-file` inputs plus `--policy-file` (1–8 clauses, ≤64 member slots, unique ids, distinct in-range members, threshold 1..members.length, every human referenced; top-level factors rejected). `--format v8` is rejected for packet commands (v8 is file-only; use `encrypt-file --format v8 --participant-file ... --policy-file ... --input-file ... --out ...`). `batch`: default v3; v1/v2 legacy only; `--format v4/v5/v7/v8` is rejected.
- Argon2id defaults: m=19,456 KiB, t=2, p=1; bounds m 19,456–262,144 KiB, t 2–10, p 1–4, m ≥ 8p.
- PBKDF2 fallback: 600,000–2,000,000 iterations (v3); legacy v2 same range; legacy v1 100,000–2,000,000.
- v3 batch: ≤20 items, shared passphrase mode and KDF policy, Argon2id work ≤1,000,000 KiB-iterations, PBKDF2 work + 600,000 MAC ≤32,000,000.
- Source import limit: 100 MiB; text packet ciphertext limit: 64 MiB.
- v3 `.pseal`: ≤16 GiB, chunk size 64 KiB–4 MiB, ≤16,384 chunks, header/metadata ≤16 KiB. Legacy v2 `.pseal`: ≤64 MiB.
- v5 `.pseal`: single human share only (threshold=1, total=1); same size/chunk/header/metadata limits as v3; Prism Card required, optional passphrase and optional passkey; public header includes gate v2 and no filename; `rotate-file` rejects v5, v6, and v8; not resumable.
- v6 `.pseal`: 1–16 human shares, threshold 1..total (CLI requires ≥2 participants + explicit threshold); header JSON ≤64 KiB, metadata ≤16 KiB; same 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunk limits; full gate + wrapped shares + passkey descriptors in public header and chunk AAD; Prism Card required per share, optional passphrase/passkey; full workbench UI since 9.0.0 (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; chunks buffered for Blob download); `rotate-file` rejects v6; not resumable.
- v4 Human Wall: 1–16 human shares, threshold 1..total; per-share KDF uses the same Argon2id/PBKDF2 bounds as v3; aggregate gate budgets Argon2id Σ(m×t) ≤16,000,000 KiB-iterations and PBKDF2 Σ iterations ≤64,000,000; packet payload ≤64 MiB. Card codes carry a 160-bit secret with a CRC20 typo checksum; the card is a bearer factor (if copied/photographed it can be used).
- v5 Human Wall 2.0: same share/KDF/card limits as v4, plus optional per-share passkey descriptor (`credentialId` unpadded base64url 8–1366 chars / 8–1024 bytes, `salt` 32 bytes, `rpId` hostname) and 32-byte PRF input; PRF never stored in packet/file/export page. Browser WebAuthn needs a user gesture, UV (PIN/biometric), a PRF-capable authenticator, and `localhost`/HTTPS (`127.0.0.1` fails RP ID validation). Synced passkeys may replicate; no liveness/attestation/trust policy; not independent-audited. v5 files are single-share only; v4/v5 packets rejected by batch/migrate/rotate; `rotate-file` rejects v5, v6, and v8.
- v7 Prism Policy: 1–16 humans; 1–8 clauses; ≤64 clause-member slots; every human 1..N referenced at least once; unique clause ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`; human/clause labels 1–64 chars without controls; distinct members in 1..N (positional); threshold 1..members.length; per-human KDF within v3 bounds + aggregate budgets Argon2id `Σ(m×t) ≤ 16,000,000` KiB-iterations / PBKDF2 `Σiterations ≤ 64,000,000`; `wrappedShare` 48 bytes, `wrapIv` 12 bytes, `packetSalt` 32 bytes, `iv` 12 bytes, `policyId`/`packetId` 16 hex; ciphertext ≤ 64 MiB, plaintext ≤ 64 MiB − 16 bytes; per-clause duplicate-factor guard for threshold>1; packet-only (no v7 file/batch/migrate/rotate, `rotate-file` unchanged at v2/v3 only and rejects v5/v6/v8). Policy structure/labels/thresholds/members/passkey descriptors/`policyId`/title/createdAt are public and authenticated; `policyId` is a public AAD-bound identifier, not a signature/key verifier, not recomputed synchronously. Any one satisfied clause unlocks; passkey PRFs are required only for passkey humans used in the satisfied clause (card-only clauses decrypt with 0 PRFs). No NOT/veto/time/order/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, no formal proof, no independent audit (v1–v9).
- v8 Prism Policy Stream `.pseal`: 1–16 humans; 1–8 clauses; ≤64 clause-member slots; every human 1..N referenced at least once; unique clause ids/labels/member/threshold rules identical to v7; header JSON ≤64 KiB; metadata record plaintext ≤16 KiB; data ≤16 GiB and ≤16,384 chunks; chunk size 64 KiB–4 MiB (default 1 MiB); public header exposes `version`, `policyId`, `humans`, `policy` (clause members with `wrapIv`/`wrappedShare`), `packetSalt`, `iv`, surface, `fileId`, `chunkSize` (no filename/title/MIME/`createdAt`); per-human KDF within v3 bounds + aggregate budgets; per-clause duplicate-factor guard for threshold>1; file-only (no v8 packet/export page/batch/migrate/rotate/re-wrap/resumable path); `rotate-file` rejects v8; CLI/core + workbench policy-file encrypt/decrypt; v6 quorum files are supported in the UI.
- Missing passphrase fails with an explicit message for v3 packets/files; wrong colors/passphrase/tampering use unified failure messages. Batch envelope MAC failures use the generic batch failure message.
- All commands that write files refuse to overwrite existing outputs unless `--force` is supplied.
- Bare JSON arrays are accepted only for legacy v1 packets or arrays of signed batch envelopes (≤200 packets, duplicate packets rejected, aggregate work budgets enforced); v2/v3 packets require a signed batch envelope with `batchMac`.
- A passphrase (or any secret) passed as a command-line argument may appear in shell history/process lists; prefer `--passphrase-file` or environment variables where that matters.
- v4 error behavior: missing Prism Card → explicit error; missing single-share passphrase → explicit error; wrong card/colors/passphrase or tampering → generic decryption failure; insufficient quorum shares → “Not enough valid human shares…”.
- v5 error behavior: missing Prism Card/passphrase/passkey → explicit error (single/1-of-1); malformed PRF → explicit 32-byte error; credentialId mismatch → explicit mismatch; wrong PRF/card/colors/passphrase or tampering → generic decryption failure; insufficient quorum shares → “Not enough valid human shares…” or passkey/card-required messages when applicable. v5 files report missing card/passphrase/passkey explicitly and use generic `File decryption failed...` for wrong factors/tampering; `rotate-file` rejects v5, v6, and v8.
- v6 error behavior: missing Prism Card/passphrase/passkey and credentialId mismatch are explicit (single-share vs multi-share wording); wrong factors/tampering → generic `File decryption failed...`; insufficient valid shares → `Not enough valid human shares to decrypt this v6 file (k of n required).`; no credentials → `A v6 human-gate file requires human credentials.`; CLI v6 top-level factor flags and `--credential-file` on non-v6 containers are rejected with clear errors.
- v7 error behavior: missing Prism Card → `A Prism Card is required to decrypt this v7 policy packet.` (single human) / `A Prism Card is required for one or more human shares of this v7 policy packet.`; missing passkey → `Passkey verification is required to decrypt ...` / `...for one or more human shares...`; missing passphrase → `A passphrase is required to decrypt ...` / `...for one or more human shares...`; malformed PRF/credentialId mismatch follow v5 wording; insufficient valid shares across every clause → `Not enough valid human shares to satisfy any policy clause.`; enough shares for a clause but payload failure → `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.`; multi-human credentials need `shareIndex` (only single-human v7 defaults to 1); no credentials → `A v7 policy packet requires human credentials.`; CLI v7 requires repeated `--credential-file` JSON (`v7 policy packets require repeated --credential-file JSON files (one per supplied human share).`) and rejects top-level factor flags; `batch`/`migrate`/`rotate` reject v7; `rotate-file` unchanged.
- v8 error behavior: no credentials → `A v8 policy file requires human credentials.` (CLI without credential files reports `v8 policy files require at least one --credential-file JSON (repeat it for each supplied human share).`); missing `shareIndex` on multi-human → `Provide shareIndex for each credential of a multi-human v8 file.`; missing Prism Card → `A Prism Card is required to decrypt this v8 policy file.` / `A Prism Card is required for one or more human shares of this v8 policy file.`; missing passkey → `Passkey verification is required to decrypt this v8 policy file.` / `...for one or more human shares...`; missing passphrase → `A passphrase is required to decrypt this v8 policy file.` / `...for one or more human shares...`; insufficient/wrong shares across every clause → `Not enough valid human shares to satisfy any policy clause for this v8 file.`; record failure → `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.`; malformed header → structural errors (`Invalid tri-color file header length.`, `Invalid tri-color file header JSON.`, `Unsupported or invalid tri-color file container.`, etc.). CLI v8 requires repeated `--credential-file` JSON, rejects top-level factor flags, and `rotate-file` rejects v8; `encrypt`/`batch`/`decrypt` reject `--format v8`.

## Verification

```bash
npm test
npm run validate
npm run verify:invariants
npm run build
npm run smoke:browser
```

- `npm test` passes **91 tests** locally in 9.1.0 (unchanged from 9.0.0; 85 prior + 5 v8 core + 1 v8 CLI; v6 test assertions extended in place for `validateQuorumFileSetup`; no new test files/tests).
- `npm run verify:invariants` (`scripts/verify-invariants.mjs`; also run in `ci.yml`, `pages.yml`, and `release.yml`) is a separate repeatable public-API harness (~25 s locally; PBKDF2 600k): v7 policy packet + v8 policy file truth table 16/16 subsets, v6 2-of-3 quorum-file threshold matrix 8/8 subsets, policy structure guards (unreferenced human, duplicate member, duplicate clause id) and v6 setup guards (valid setup, duplicate-card threshold>1 rejection, threshold=1 allowance, threshold out-of-range rejection, Argon2id aggregate budget rejection; all negative assertions check specific error messages and reject TypeError/RangeError), cross-format magic separation, and v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes (header JSON, metadata record, non-final data, final data, truncation, trailing-byte append). It is **not** part of the 91-test count and **not** an independent audit or formal proof.
- `npm run smoke:browser` on the final v9.1.0 UI (`npm run build` + `npm run smoke:browser`; no page errors) covers v3–v8 regressions plus v6 Quorum Stream UI end to end: invalid setup rejection before WebAuthn (0 new credentials/PRFs/no download), 4-human 2-of-4 2 MiB+333 B 3-chunk real WebAuthn PRF encryption with only Alice passkey and no active Prism Card, busy-state mutual exclusion, container/header checks (`PRISMSEALFILEv6\n`, 64 KiB-bounded public header with no filename/title/MIME/plaintext/card/passphrase/`prf`, encrypted metadata), 65,556-byte prefix import, neutral prompt, 1-PRF and 0-PRF decryption, exact core errors for insufficient shares/missing card, replacement/bad-input/state-clear, v7 JSON clearing v6 state, no-passkey normal decrypt, File-panel v6/v8 redirect, and no page errors (screenshot 1440×2390 px / 1,492,414 bytes). Browser smoke also asserts the v9.1.0 Atelier design contract (hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 how-to steps 01/02/03, 3 topbar anchors + GitHub, `svg.prism-art`, hero live preview, 10 collapsed `details.spec-details` initially closed, 4 footer links) and visible copy ≤1,100 chars / ≤380 CJK at initial load.
- No independent third-party security audit or formal proof exists for v1–v9.
