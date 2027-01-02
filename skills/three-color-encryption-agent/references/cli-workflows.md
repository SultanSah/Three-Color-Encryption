# CLI Workflows

## Contents

1. [Execution model](#execution-model)
2. [Single encryption](#single-encryption)
3. [Batch encryption](#batch-encryption)
4. [Decryption](#decryption)
5. [Migration](#migration)
6. [Rotation](#rotation)
7. [File encryption](#file-encryption)
8. [Human Wall v4/v5/v6/v7/v8, Prism Cards, and Prism Policy](#human-wall)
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

The CLI uses the repository's shared core module at `shared/tri-color-core.js`. v3 is the default for ordinary new artifacts: Argon2id + AES-GCM-256, with an optional fourth-secret passphrase and explicit PBKDF2-SHA256 fallback. v5 "Human Wall 2.0" is the opt-in human-gate packet format and single-share streaming file format; **v6 "Quorum Stream"** adds k-of-n quorum streaming files (`tri-color-file/v6`, 1–16 shares, threshold 1..total, per-share optional passkey); **v7 "Prism Policy / 棱镜条款"** adds policy packets (`tri-color-cipher/v7`, policy schema `prism-policy/v1`: OR of 1–8 threshold clauses over 1–16 human shares, ≤64 member slots); **v8.0.0 "Prism Policy Stream / 棱镜策略流"** adds policy streaming files (`tri-color-file/v8`, same policy schema, magic `PRISMSEALFILEv8\n`, per-human v8 KEKs, clause/chunk AAD, header JSON ≤64 KiB, encrypted metadata ≤16 KiB, up to 16 GiB / 16,384 chunks / chunk 64 KiB–4 MiB); v4 Human Wall packets remain decryptable. The browser workbench supports v4/v5 quorum packets, v6 quorum streaming files (k-of-n card encrypt controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; full UI since 9.0.0), v7 Prism Policy packets, and v8 Prism Policy Stream files (Prism Policy file controls + Human Wall policy-file decrypt via the shared generalized `#quorumPolicyFileInput`); v7 is packet-only (no files); v8 is file-only (no packet/export page). Repository release v9.1.0 "Prism Atelier / 极简工坊" is a UI/UX-only redesign over the v9.0.0 baseline: CLI/core/format/tests/invariants are unchanged; the live workbench uses the minimal Atelier layout with technical prose in collapsed `<details class="spec-details">` blocks (not deleted) and all 147 existing IDs/6 tabs preserved.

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

KDF flags (v3/v4/v5/v7; rejected for v1/v2): `--kdf argon2id|pbkdf2`; Argon2id `--iterations` (t, 2–10, default 2), `--memory-kib` (m, 19,456–262,144, default 19,456), `--parallelism` (p, 1–4, default 1); PBKDF2 `--iterations` 600,000–2,000,000 (default 600,000). Passphrase: `--passphrase`, `--passphrase-file`, or `PRISMSEAL_PASSPHRASE` (applies to v3/v4/v5; rejected at top level for v7). `--format v1`/`--format v2` are legacy-only and reject passphrase/KDF flags (`v1` prints a warning). `--format v4`/`--format v5` create Human Wall packets; `--format v7` creates a Prism Policy packet (participants + policy definition; see section 8); `--passkey-file` is v5-only. Stdout prints the packet JSON.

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

Accepts v1/v2/v3 packets, batch envelopes, exported HTML pages (including v4/v5/v7 pages), and v4/v5/v7 Human Wall/Prism Policy single/quorum packets with the matching flags (see section 8). v6 quorum files are not handled by `decrypt`; use `decrypt-file --credential-file`. Legacy v1/v2 input logs a migration reminder to stderr. Missing/wrong passphrases fail (single packets report an explicit passphrase-required message; batch envelopes report a generic batch failure). Stdout prints a JSON object with `kind`, `version`, `legacy`, `results`, and `formatted`.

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
- v4/v5/v7 Human Wall/Prism Policy packets are rejected by `migrate`; decrypt with their human shares (and PRF) and create a new packet if needed.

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
- v4/v5/v7 Human Wall/Prism Policy packets are rejected by `rotate`; `rotate-file` accepts v2/v3 only and rejects v5, v6, and v8.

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

v5 single-share human-gated file:

```powershell
node cli.js encrypt-file --format v5 `
  --color "#FF0033" --color "#00C853" --color "#2979FF" `
  --input-file ".\\inputs\\secret.pdf" `
  --out ".\\outputs\\secret.v5.pdf.pseal" `
  --card-file ".\\outputs\\alice-card.json" `
  --passkey-file ".\\outputs\\alice-passkey.json" `
  --passphrase "fourth secret"

node cli.js decrypt-file `
  --color "#FF0033" --color "#00C853" --color "#2979FF" `
  --input-file ".\\outputs\\secret.v5.pdf.pseal" `
  --out ".\\outputs\\secret.restored.pdf" `
  --card-file ".\\outputs\\alice-card.json" `
  --passkey-file ".\\outputs\\alice-passkey.json" `
  --passphrase "fourth secret"
```

`encrypt-file` streams v3 files up to 16 GiB (default 1 MiB chunks; `--chunk-size` 65,536–4,194,304; at most 16,384 chunks; effective max `min(16 GiB, 16,384 × chunkSize)`). Optional `--title`, `--mime`, KDF flags; `--format v2` writes the legacy in-memory container (64 MiB limit). `--format v5` writes a single-share human-gated container (`PRISMSEALFILEv5\n`) and requires `--card-code`/`--card-file`; optional `--passphrase` and `--passkey-file`. v5 files are single human share only (no v5 quorum-file variant), not resumable, and use the same size/chunk limits as v3. `decrypt-file` auto-detects v2/v3/v5/v6/v8 magic; card/passkey options apply only to v5 containers and are rejected for v2/v3/v6/v8; `--credential-file` applies to v6/v8 containers. `rotate-file` preserves the input chunk size for v3 input; v2 input is upgraded to v3; v5, v6, and v8 input is rejected with a clear message (decrypt with `decrypt-file`, re-encrypt with the matching `--format`; for v8, decrypt with the original participants and policy and re-encrypt with the desired participants and policy; keep the original only when rotating colors/passphrases). All file commands refuse to overwrite existing outputs without `--force`; failed streaming operations leave no partial output. v7 Prism Policy is packet-only: `encrypt-file --format v7` is rejected; `--format v7` with participant/policy files applies only to `encrypt` (see section 8).

v6 k-of-n quorum streaming file:

```powershell
node cli.js encrypt-file --format v6 --threshold 2 `
  --participant-file ".\\outputs\\p1.json" `
  --participant-file ".\\outputs\\p2.json" `
  --participant-file ".\\outputs\\p3.json" `
  --input-file ".\\inputs\\secret.pdf" `
  --out ".\\outputs\\secret.v6.pdf.pseal" `
  --title "Board-only file" --kdf pbkdf2 --iterations 600000

node cli.js decrypt-file `
  --credential-file ".\\outputs\\c1.json" `
  --credential-file ".\\outputs\\c3.json" `
  --input-file ".\\outputs\\secret.v6.pdf.pseal" `
  --out ".\\outputs\\secret.restored.pdf"
```

Participant JSON fields: `label?`, `colors`, `passphrase`, `cardCode|cardFile`, `passkey?|passkeyFile?`, `kdf?`, `iterations?`, `memoryKiB?`, `parallelism?`. Credential JSON fields: `colors`, `passphrase`, `shareIndex`, `cardCode|cardFile`, `passkey?|passkeyFile?`. `cardFile`/`passkeyFile` paths resolve from cwd. `encrypt-file --format v6` requires at least two participant files and an explicit `--threshold` (1..n); top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options are rejected for v6. `decrypt-file` auto-detects v6 and requires repeated `--credential-file` JSON; top-level colors/card/passkey/global passphrase are rejected for v6. `--credential-file` on `decrypt-file` applies to v6/v8 only; `--participant-file` applies to v6/v8 (`--policy-file` v8 only) and `--threshold` to v6 only on `encrypt-file`. v6 files are a single container: header JSON ≤64 KiB, metadata plaintext ≤16 KiB, same 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunk limits; not resumable; no batch/migrate/rotate/rotate-file/export-page/UI path; any k valid shares decrypt. Output summaries include `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` includes `threshold`/`total`. Missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper give generic `File decryption failed...`; too few shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`

<a id="human-wall"></a>
## 8. Human Wall v4/v5/v6/v7/v8, Prism Cards, and Prism Policy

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

- v4 is single-card or k-of-n quorum only and has no file container (`encrypt-file --format v4` is rejected); `batch`/`migrate`/`rotate` reject v4/v5/v7 packets. v5 adds single-share files via `encrypt-file --format v5` / `decrypt-file`; v6 adds k-of-n quorum streaming files via `encrypt-file --format v6` / `decrypt-file --credential-file`; v7 adds Prism Policy packets via `encrypt --format v7` / `decrypt` with repeated credential files (packet-only; no file format, no batch/migrate/rotate); v8 adds Prism Policy Stream files via `encrypt-file --format v8` / `decrypt-file --credential-file` (file-only; no packet/export page/batch/migrate/rotate/re-wrap/resumable path). `rotate-file` accepts v2/v3 only and rejects v5, v6, and v8.
- Card HTML/JSON contain a secret bearer card code; keep offline, never print/log/exfiltrate. Stdout summary of `card generate` omits the code.
- Quorum: 1–16 shares, `--threshold` required and must be ≤ participant count; each human has own colors/passphrase/card; any k valid shares decrypt; a single human holding k cards can satisfy k-of-n.

### v5 passkey packets and quorum

`passkey.json` (sensitive; never log/embed in artifacts):

```json
{
  "credentialId": "Y3JlZGVudGlhbC1pZC0xMjM0",
  "salt": "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=",
  "rpId": "localhost",
  "prf": "AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA="
}
```

- `credentialId`: unpadded base64url, 8–1366 chars (decodes to 8–1024 bytes); `salt`: 32-byte standard base64; `rpId`: hostname; `prf`: 32-byte standard base64. The PRF output is never stored in packets/files/export pages; only `{credentialId, salt, rpId}` is stored in the share.
- The CLI cannot perform WebAuthn; obtain the PRF from the browser workbench or another WebAuthn PRF tool. The core checks the optional `credentialId` against the share descriptor and requires a 32-byte PRF for a passkey-required share; it does not verify origin/UV itself.

```powershell
node cli.js encrypt --format v5 `
  --color "#FF0033" --color "#00C853" --color "#2979FF" `
  --card-file ".\\outputs\\alice-card.json" `
  --passkey-file ".\\outputs\\alice-passkey.json" `
  --passphrase "fourth secret" --title "Human Wall 2.0 note" `
  --text-file ".\\inputs\\note.txt" `
  --out ".\\outputs\\note.v5.json" --html-out ".\\outputs\\note.v5.html"

node cli.js decrypt `
  --color "#FF0033" --color "#00C853" --color "#2979FF" `
  --card-file ".\\outputs\\alice-card.json" `
  --passkey-file ".\\outputs\\alice-passkey.json" `
  --passphrase "fourth secret" --input-file ".\\outputs\\note.v5.json"
```

- `--passkey-file` is rejected for non-v5 `encrypt` (v1/v2/v3/v4). Omit it for a v5 share without a passkey.
- v5 quorum: participant JSON may include `passkey` inline or `passkeyFile`; credential JSON may include `passkey` or `passkeyFile`. `quorum-encrypt` auto-selects v5 when any participant has `passkey`/`passkeyFile`; otherwise v4. A top-level `--passkey-file` with `--credential-file` is rejected.
- Mixed passkey/no-passkey participants are allowed; any k valid shares decrypt. A passkey-required share needs its PRF only if it is among the k shares used; k other valid shares can decrypt without a PRF.
- Export pages: v5 pages show a `.share-prf` base64 input for passkey shares; the page cannot call WebAuthn (origin-bound), so the user pastes a PRF obtained on the matching origin/CLI. The page never embeds the PRF/card/passphrase/plaintext.

```powershell
# participant1.json: { "label": "Alice", "colors": [...], "passphrase": "...", "cardFile": "...", "passkeyFile": "..." }
# participant2.json: { "label": "Bob", "colors": [...], "passphrase": "", "cardFile": "..." }
node cli.js quorum-encrypt --threshold 2 `
  --participant-file ".\\outputs\\p1.json" `
  --participant-file ".\\outputs\\p2.json" `
  --participant-file ".\\outputs\\p3.json" `
  --title "Board memo v5" --text-file ".\\inputs\\memo.txt" `
  --out ".\\outputs\\memo.v5.json"

node cli.js decrypt `
  --credential-file ".\\outputs\\c1.json" `
  --credential-file ".\\outputs\\c3.json" `
  --input-file ".\\outputs\\memo.v5.json"
```

### v5 files, limits, and browser notes

- v5 files: `encrypt-file --format v5` / `decrypt-file` auto-detect; single human share only (threshold=1, total=1); card required, passphrase/passkey optional; max 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunks (default 1 MiB); metadata encrypted; `rotate-file` rejects v5, v6, and v8; not resumable. No v5 quorum-file variant, v5 batch envelopes, or v5 migrate/rotate.
- v6 quorum files (full workbench UI since 9.0.0 — k-of-n card controls `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` + generalized `#quorumPolicyFileInput` `.pseal` import/decrypt; `validateQuorumFileSetup` validates setup before WebAuthn; CLI/core also supported): `encrypt-file --format v6 --threshold <k> --participant-file ...` (≥2 participants) / `decrypt-file --credential-file ...` (repeated; auto-detected magic); 1–16 shares, threshold 1..total, per-share optional passkey, header JSON ≤64 KiB, metadata encrypted, same 16 GiB / 16,384 chunks / 64 KiB–4 MiB limits; any k valid shares decrypt; single container, not resumable; no v6 packet/batch/export-page/migrate/rotate/`rotate-file` variant; top-level factor flags rejected for v6; `rotate-file` rejects v5, v6, and v8. v8 policy stream files are described in the next subsection; both v6 and v8 files have workbench encrypt/decrypt UI (v6 via k-of-n card + generalized `.pseal` import; v8 via Prism Policy card + generalized `.pseal` import). v6 still has no export page/batch/migrate/rotate/rotation/re-wrap/resumable path; the v6 UI buffers chunks for Blob download. Added in v9.0.0: `validateQuorumFileSetup(participants, options)` core export (synchronous setup validation returning `{threshold, total, chunkSize}` without key derivation; `createFileEncryptorV6` shares internal `prepareQuorumFileSetupV6`; CLI unchanged) and the separate `npm run verify:invariants` invariant harness (v7/v8 truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards with exact-error checks, magic separation, v6/v8 multi-chunk tamper probes; run in CI/Pages/Release; not part of the 91-test count and not an audit/formal proof).
- Browser WebAuthn PRF: the workbench supports v5 single passkey packets/files, v4/v5 quorum packets, v7 Prism Policy packets, and v8 Prism Policy Stream files. Quorum participant rows have `.quorum-participant-passkey` (“Passkey PRF 用户验证（v5）”, unchecked by default); any checked row creates a fresh passkey via WebAuthn create+get and calls `encryptQuorumPacketV5` (mixed passkey/card-only allowed); none checked produces v4. v5 quorum decrypt uses `#quorumPasskeyDecryptBtn` (“使用 Passkey PRF 验证并解密”) only for filled passkey rows; k card-only rows can decrypt with 0 PRFs; the normal `#quorumDecryptBtn` on a v5 packet with passkey shares only shows a neutral prompt. No quorum passkey JSON download is offered; v6 quorum files are supported in the workbench UI since 9.0.0 (k-of-n card encrypt controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn; PRFs only for filled passkey rows; k card-only rows at 0 PRFs; normal button neutral prompt when passkey shares exist; chunks buffered for Blob download). For v8, the Prism Policy card adds `#policyFileInput`/`#policyFileRunBtn`/`#policyFileStatus` (policy setup including per-clause duplicate-card guard validated before WebAuthn; checked rows register sequential passkeys; fixed 1 MiB chunk streaming; `<original>.pseal` download; no active Prism Card; no v8 JSON/HTML export), and the Human Wall multi-human/policy decrypt section uses the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”, accepts `.pseal`; reads ≤65,556 header bytes and routes v6/v8 by magic; v8 human rows/clauses rendered; v6 gate share rows/passkey notes/metadata without encrypted title; PRF only for filled passkey rows; neutral prompt on the normal button when passkey humans/shares exist; no-passkey files decrypt normally; 0-PRF card-only clauses/rows work; loading a JSON/HTML packet source clears v6/v8 state and vice versa; the File panel redirects both v6 and v8 `.pseal` files there and still handles v3/v5/v2 single-share files). User gesture + `userVerification: "required"` + PRF-capable authenticator; decrypt uses stored credentialId/salt/rpId and requires `rpId === location.hostname`; `127.0.0.1` fails RP ID validation (use `localhost` or HTTPS); non-PRF authenticators fail clearly. Synced passkeys may replicate; no liveness/attestation/trust policy; a local agent can trigger WebAuthn prompts if the user approves; leaked PRF is a reusable factor; no independent third-party audit.

### v7 Prism Policy packets (OR of threshold clauses)

Policy definition file (`--policy-file`, schema `prism-policy/v1`; 1–8 clauses, ≤64 total member slots, every human 1..n referenced at least once; unique ids 1–32 chars `[A-Za-z0-9][A-Za-z0-9_-]*`; optional label defaults to id, ≤64 chars, no control chars; distinct members 1..totalHumans in positional order; threshold 1..members.length):

```json
{
  "schema": "prism-policy/v1",
  "clauses": [
    { "id": "board", "label": "Board", "threshold": 2, "members": [1, 2, 3] },
    { "id": "chair-legal", "label": "Chair + Legal", "threshold": 2, "members": [1, 4] }
  ]
}
```

Interpretation: any **one** clause whose threshold of member shares is supplied unlocks the single payload. `board` needs 2 of humans 1,2,3 (e.g. 2+3 pure-card -> 0 PRFs); `chair-legal` needs both humans 1 and 4 (e.g. Alice's passkey PRF + Dave's card). `Alice AND (Bob OR Carol)` is expressed as two clauses `[Alice,Bob]` and `[Alice,Carol]` — not a single clause. Threshold-1 clauses are allowed (e.g. `{"id":"solo","threshold":1,"members":[1]}`). Humans may appear in multiple clauses. Each clause independently Shamir-splits the same random 32-byte CEK over GF(2^8) (AES polynomial `0x11b`) into `m` 32-byte shares at x=1..m in member order; each member share is wrapped AES-GCM-256 under that human's v7 KEK (colors + optional passphrase + Prism Card secret + optional PRF; KEK derived once per supplied human). Shares from different clauses are not interchangeable (independent polynomials; clause/member positions bound in AAD). The payload is encrypted once under the CEK.

Participant JSON (`--participant-file`, 1–16 files; same shape as quorum/encrypt-file; top-level colors/card/passkey/passphrase flags are rejected for v7 — KDF flags act as defaults):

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

Credential JSON (`--credential-file`, repeated once per supplied human; `shareIndex` is 1..human count and is required for multi-human v7; passkey is optional per human but required when a passkey-descriptor human's share is used):

```json
{
  "colors": ["#FF0033", "#00C853", "#2979FF"],
  "passphrase": "alice's optional passphrase",
  "shareIndex": 1,
  "cardFile": "./alice-card.json",
  "passkeyFile": "./alice-passkey.json"
}
```

```powershell
node cli.js encrypt --format v7 `
  --participant-file ".\\outputs\\p1.json" `
  --participant-file ".\\outputs\\p2.json" `
  --participant-file ".\\outputs\\p3.json" `
  --participant-file ".\\outputs\\p4.json" `
  --policy-file ".\\outputs\\policy.board-or-chair-legal.json" `
  --title "Board or Chair+Legal" --text-file ".\\inputs\\memo.txt" `
  --out ".\\outputs\\memo.v7.json" --html-out ".\\outputs\\memo.v7.html" `
  --kdf pbkdf2 --iterations 600000

# Pure-card board clause: humans 2+3 -> 0 PRFs
node cli.js decrypt `
  --credential-file ".\\outputs\\c2.json" `
  --credential-file ".\\outputs\\c3.json" `
  --input-file ".\\outputs\\memo.v7.json"

# chair-legal clause: humans 1+4 -> Alice's credential carries passkey/passkeyFile
node cli.js decrypt `
  --credential-file ".\\outputs\\c1.json" `
  --credential-file ".\\outputs\\c4.json" `
  --input-file ".\\outputs\\memo.v7.json"
```

- `encrypt --format v7 --participant-file <json> ... --policy-file <json> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--kdf ...] [--out packet.json] [--html-out page.html] [--force]`. Missing participant/policy files give clear errors; policy violations (for example a clause not referencing every human, duplicate clause ids, out-of-range members, >64 member slots) surface before KDF/WebAuthn. Top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, passphrase flags, and `PRISMSEAL_PASSPHRASE` are rejected for v7; factors belong in participant JSON.
- `decrypt` v7 requires repeated `--credential-file <json>`; a v7 input with no credential files reports `v7 policy packets require repeated --credential-file JSON files (one per supplied human share).` Existing strict checks reject top-level `--card-code`/`--card-file`/`--passkey-file` and passphrase flags/`PRISMSEAL_PASSPHRASE` alongside credential files; top-level colors are optional/ignored with credential files. `--input-file`, exported HTML, and `--stdin` work.
- Decryption semantics: KEK derived once per supplied human (already-resolved humans skipped); every clause-member wrap for that index is unwrapped; missing card/passphrase/passkey are tracked; wrong factors/tamper fail unwrap; extra malformed credentials are ignored once a clause is satisfied. Clauses are tried in stored order: once a clause has at least `threshold` unwrapped member shares, the first `threshold` by member position combine via Lagrange -> candidate CEK -> payload decrypt attempt; first success returns. Errors: `A Prism Card is required to decrypt this v7 policy packet.` (single human) or `A Prism Card is required for one or more human shares of this v7 policy packet.`; analogous `Passkey verification is required ...` / `A passphrase is required ...`; insufficient valid shares -> `Not enough valid human shares to satisfy any policy clause.`; enough shares but payload failure -> `Decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the packet.` A passkey-required human needs a PRF only if their share is used in the satisfied clause.
- Duplicate-factor guard: when a clause has `threshold > 1`, creation rejects using the same Prism Card secret or identical human factor material among that clause's members (clear error naming the participants); threshold-1 clauses may repeat, distinct cards sharing colors/passphrase are allowed, and cards may be reused across clauses when no threshold>1 clause contains both duplicates. This is a creation-time sanity check, not proof of distinct people.
- Public metadata / limits: `policy.schema`, clause ids/labels/thresholds/members (stored as wrapped member objects in the packet), human labels, KDF parameters, passphrase modes, passkey descriptors, `policyId`, `packetId`, title, `createdAt`, surface are public and authenticated. `policyId` is the first 16 hex of `SHA-256("PrismSeal:v7:policy-id|" + JSON.stringify([schema, clauses.map([id,label,threshold,memberIndices])]))`, bound in AAD and format-checked as 16 hex; it is a public identifier, not a signature/key verifier, and is not recomputed synchronously at decryption. There is no NOT/veto/ordered/time/weighted policy, no hiding of policy structure, no policy signature/witness/audit log, and no formal proof/independent audit. `batch --format v7`, `migrate` v7, and `rotate` v7 are rejected; `rotate-file` accepts v2/v3 only and rejects v5/v6/v8; v7 has no file container, batch, migration/rotation/re-wrap, or resumable path. v6 quorum files and v8 policy files are supported in the UI (v6 via k-of-n card + generalized `.pseal` import/decrypt; v8 via Prism Policy card + generalized `.pseal` import).
- v7 export pages: self-contained (`--html-out` / UI download); hero shows clause summaries (`label (id): threshold of members humans — member labels`), policy stats, `policyId`, `packetId`, mixed color, `createdAt`; one section per human with colors, optional passphrase, Prism Card code, and `.share-prf` for passkey humans; handler validates the packet and calls `decryptPacketV7`; exported pages cannot call WebAuthn (origin-bound), so passkey humans need a PRF pasted from the matching origin/CLI; no card codes/passphrases/plaintext/PRF embedded; labels/descriptors escaped.

### v8 Prism Policy Stream files (OR of threshold clauses, streaming)

Same `policy.json` and participant/credential JSON shapes as v7, but file commands and no `--threshold`:

```powershell
node cli.js encrypt-file --format v8 `
  --participant-file ".\\outputs\\p1.json" `
  --participant-file ".\\outputs\\p2.json" `
  --participant-file ".\\outputs\\p3.json" `
  --participant-file ".\\outputs\\p4.json" `
  --policy-file ".\\outputs\\policy.board-or-chair-legal.json" `
  --input-file ".\\inputs\\secret.pdf" `
  --out ".\\outputs\\secret.v8.pdf.pseal" `
  --title "Board or Chair+Legal file" --mime "application/pdf" `
  --kdf pbkdf2 --iterations 600000 --chunk-size 1048576

# Pure-card board clause: humans 2+3 -> 0 PRFs
node cli.js decrypt-file `
  --credential-file ".\\outputs\\c2.json" `
  --credential-file ".\\outputs\\c3.json" `
  --input-file ".\\outputs\\secret.v8.pdf.pseal" `
  --out ".\\outputs\\secret.restored.pdf"

# chair-legal clause: humans 1+4 -> Alice's credential carries passkey/passkeyFile
node cli.js decrypt-file `
  --credential-file ".\\outputs\\c1.json" `
  --credential-file ".\\outputs\\c4.json" `
  --input-file ".\\outputs\\secret.v8.pdf.pseal" `
  --out ".\\outputs\\secret.restored.pdf"
```

- `encrypt-file --format v8 --participant-file <json> ... --policy-file <json> --input-file <file> --out <file.pseal>`: 1–16 participant files (at least one) and exactly one policy file, **no `--threshold`**; top-level `--color`/`--colors`, card flags, `--passkey-file`, `--passphrase`/`--passphrase-file`, and `PRISMSEAL_PASSPHRASE` are rejected for v8 (factors live in participant JSON; KDF flags, `--title`, `--mime`, `--chunk-size`, `--force` work as defaults). `--policy-file` is v8-only for `encrypt-file`; v6 still requires `--threshold` and rejects `--policy-file`. Participant JSON remains strict (`label?`, `colors`/`color`, `passphrase`, `cardCode|cardFile`, `passkey?|passkeyFile?`, KDF overrides); unknown fields/non-string values/non-array colors fail, conflicting aliases (`color`+`colors`, `cardCode`+`cardFile`, `passkey`+`passkeyFile`) fail with `<label> must use either <X> or <Y>, not both: <path>`, and non-string base64 fields are rejected with `<field> must be valid base64.` (all formats). Streaming encryptors (v3/v5/v6/v8) also reject re-encrypting the same `(kind, index)` on one instance (`File record <kind> <index> has already been encrypted by this encryptor; each record must be encrypted once with a fresh nonce.`).
- `decrypt-file` auto-detects v8 magic and requires repeated `--credential-file <json>` (`{colors, passphrase, shareIndex, cardCode|cardFile, passkey?|passkeyFile?}`); top-level colors/card/passkey/global passphrase are rejected for v8; missing `shareIndex` on multi-human fails. Any one satisfied clause unlocks; passkey PRFs are needed only for passkey humans used in the satisfied clause (0-PRF card-only clauses work). Output summaries include `version`, `packetId` (= `fileId`), `policyId`, `clauses`, `humans`, `title`, `filename`, `mimeType`, `bytes`, `chunks`, `out`; encrypt summaries include `version`, `filename`, `mimeType`, `bytes`, `encryptedBytes`, `chunks`, `packetId`, `policyId`, `clauses`, `humans`, `out`.
- Errors: no credentials → `A v8 policy file requires human credentials.` (CLI without credential files: `v8 policy files require at least one --credential-file JSON (repeat it for each supplied human share).`); missing `shareIndex` on multi-human → `Provide shareIndex for each credential of a multi-human v8 file.`; missing card/passkey/passphrase → explicit single/multi v8 messages; insufficient/wrong shares → `Not enough valid human shares to satisfy any policy clause for this v8 file.`; record failure → `File decryption failed. Check that the three colors, passphrases, Prism Cards, passkey verifications, and policy clauses match the container and it has not been modified.`
- Policy rules and per-clause duplicate-factor guard match v7 (threshold>1 only; threshold-1 clauses and cross-clause reuse allowed when duplicates do not co-occur in a threshold>1 clause; not proof of distinct humans). v8 domains: key material `["PrismSeal:key-material","v8",...]`, AAD `["PrismSealAAD","v8",...]`, surface `PrismSeal:v8:surface|`, fileId `PrismSeal:v8:file-id|`, policyId `PrismSeal:v8:policy-id|`; `fileId`/`policyId` are 16 hex, bound in AAD, not recomputed synchronously, not signatures/key verifiers. Public header ≤64 KiB exposes policy structure/labels/thresholds/members, human descriptors, wrapped shares, `policyId`, `fileId`, surface, `chunkSize`; filename/title/MIME/`createdAt` stay encrypted in a ≤16 KiB metadata record. Limits: header JSON ≤64 KiB, metadata ≤16 KiB, data ≤16 GiB, ≤16,384 chunks, chunk size 64 KiB–4 MiB (default 1 MiB).
- Scope: `--credential-file` on `decrypt-file` applies to v6/v8 only; `--participant-file` applies to v6/v8 and `--policy-file` to v8 only on `encrypt-file`; v8 rejects `--threshold`. `rotate-file` rejects v8 (and v5/v6); `encrypt`/`batch`/`decrypt` packet commands reject `--format v8`; v8 has no batch/migrate/rotate/re-wrap/resumable path and no export page. v6 quorum files and v8 policy files are supported in the workbench (v6: k-of-n card controls + generalized `.pseal` import/decrypt; v8: Prism Policy file controls + generalized `.pseal` import). The separate `npm run verify:invariants` harness (v7/v8 truth table 16/16, v6 2-of-3 matrix 8/8, policy structure guards + v6 setup guards with exact-error checks, magic separation, v6/v8 multi-chunk tamper probes; CI/Pages/Release; not part of the 91-test count) is not an independent audit or formal proof. No formal proof or independent audit (v1–v9).

### v9.0.0 baseline Quorum Gate: v6 file UI, validateQuorumFileSetup, and invariant harness (unchanged in v9.1.0)

- **v6 workbench UI**: Human Wall k-of-n card controls `#quorumFileInput`, `#quorumFileRunBtn` (“加密所选文件为 v6 阈值流”), `#quorumFileStatus` — reuses participant rows/threshold/KDF; ≥2 complete participants and threshold 1..count; calls `validateQuorumFileSetup` (KDF budget + duplicate Prism Card/identical-factor guard for threshold>1) before any WebAuthn; sequential passkeys only for checked rows; fixed 1 MiB `File.slice` chunks; metadata title = selected file name; downloads `<sanitized original>.pseal`; no active Prism Card; no v6 JSON/HTML export. Decryption uses the generalized `#quorumPolicyFileInput` (“导入 v6 阈值流 / v8 策略流 .pseal 文件”): ≤65,556 header bytes, magic-routed v6/v8, other files error directing v3/v5 to the File panel; v6 renders gate share rows (“份额 x / n”), passkey notes/origin mismatch, threshold/total/local filename/`fileId`/public-header-bytes metadata without the encrypted title; streams `createFileDecryptorV6(header, null, {credentials})` meta/data records with framing/bounds checks (meta 16..16 KiB+16, data 16..chunkSize+16, final/trailing/no-final, 1..16,384 chunks, ≤16 GiB), validates metadata, downloads the restored file with `#quorumDecryptOutput` empty, and surfaces exact core errors; any k valid shares unlock; PRFs only for filled passkey rows; k card-only rows at 0 PRFs; neutral normal-button prompt only when v6 has passkey shares. All Human Wall encrypt flows share one busy/source-lock; v6/v8 snapshots verified across WebAuthn; inputs locked during decrypt; v6/v8 files and JSON/HTML packet state clear each other; replacement/invalid/non-v6/v8 files clear rows/buttons; `解析密文包` keeps a loaded v6/v8 file/rows when the textarea is empty. v6 still has no export page/batch/migrate/rotate/rotation/re-wrap/resumable path; `rotate-file` rejects v5/v6/v8; CLI unchanged. The v6 UI buffers chunks in a Blob for download.
- **validateQuorumFileSetup(participants, options)** (core export): synchronous, returns `{threshold, total, chunkSize}`, validates the exact v6 quorum-file setup **without deriving keys** — 1–16 participants, threshold default total / integer 1..total, participant colors/card/passphrase/KDF validation, aggregate KDF work budget, per-quorum duplicate Prism Card/identical-factor guard for threshold>1 (threshold-1 duplicates allowed; distinct cards may share colors/passphrase), chunk size 64 KiB–4 MiB default 1 MiB. `createFileEncryptorV6` shares internal `prepareQuorumFileSetupV6`; behavior/errors unchanged; the CLI still validates inside `createFileEncryptorV6`.
- **Invariant harness**: `scripts/verify-invariants.mjs` / `npm run verify:invariants` (also run in CI/Pages/Release; ~25 s locally) uses only public core APIs and PBKDF2 600k: v7 policy packet + v8 policy file truth table 16/16 subsets (4-human `board` 2-of-3 [1,2,3] OR `chair-legal` 2-of-2 [1,4]), v6 2-of-3 quorum-file threshold matrix 8/8 subsets, policy structure guards (unreferenced human, duplicate member, duplicate clause id), `validateQuorumFileSetup` valid setup / duplicate-card threshold>1 rejection / threshold=1 allowance / threshold out-of-range rejection / Argon2id aggregate budget rejection, cross-format parser magic separation, and v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes (header JSON, metadata record, non-final data, final data, truncation, trailing-byte append) with exact-error negative assertions. Output lines include “v7 policy packet + v8 policy file truth table: 16/16 subsets match OR-of-threshold semantics”, “v6 quorum file threshold matrix: 8/8 subsets match 2-of-3 semantics”, “policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK”, “v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK”, and “Note: this is a repeatable invariant harness, not an independent audit or formal proof.” `npm test` remains 91 tests (85 prior + 5 v8 core + 1 v8 CLI; v6 assertions extended in place); the harness is not part of the 91 count.

- **v9.1.0 UI-only (current release; latest stable baseline v9.0.0)**: "Prism Atelier / 极简工坊" is a UI/UX redesign — no CLI command/flag, format, crypto, core API, test, or invariant-harness changes; all 147 existing IDs, 6 tab order, v3–v8/WebAuthn flows, and 91 tests are preserved. The workbench uses the minimal Atelier layout with technical prose in 10 collapsed `<details class="spec-details">` blocks (not deleted; docs keep full detail).

<a id="output-conventions"></a>
## 9. Output conventions

Use stdout when the user wants an immediate JSON result in chat. Use file outputs when the user wants reusable artifacts (JSON, HTML, ZIP, `.pseal`). File commands never print raw file bytes to stdout.

<a id="operational-guidance"></a>
## 10. Operational guidance

- Prefer repeated `--color` flags for reliability.
- Prefer `--input-file` or `--text-file` for multiline content.
- Never log the color set, passphrases, or plaintext unnecessarily; prefer `--passphrase-file` or environment variables over command-line arguments when shell history is a concern.
- Use v3 for ordinary new artifacts; use v5 for human-gated packets/v5 single-share files, v6 for k-of-n quorum streaming files, v7 for Prism Policy packets when an OR of threshold ceremony clauses is intended for a packet, and v8 for Prism Policy Stream files when that policy is intended for a streaming file; do not use `--format v1`/`--format v2` unless explicitly asked for legacy compatibility.
- Keep generated artifacts inside the requested workspace unless the user explicitly asks for another path.
- If the user requests a behavior change, update `shared/tri-color-core.js` first and then adjust CLI, UI, docs, and tests.
- For v4/v5/v6/v7/v8, never expose Prism Card codes, passkey JSON/PRF outputs, participant/credential/policy files, or share secrets in chat/logs; keep them offline. Remind the user that the Human Wall/Prism Policy is a possession/knowledge/user-verification barrier, not an absolute proof of humanity, that synced passkeys/PRF leakage/compromised devices/coercion are outside the guarantee, that k-of-n and policy clauses are share thresholds rather than distinct-person proof, that v6 quorum files have a full workbench UI (k-of-n card encrypt + generalized `.pseal` import/decrypt; chunks buffered for Blob download) and are non-resumable, that v7 is packet-only with public policy metadata and no policy signature/audit log, that v8 is file-only with public policy/header metadata (wrapped shares, labels, descriptors) and a ≤64 KiB header, no packet/export page/batch/migrate/rotate/re-wrap/resumable path, and no policy signature/audit log, and that no independent third-party audit or formal proof exists (v1–v9); the separate `npm run verify:invariants` harness is not an audit or formal proof. The CLI cannot perform WebAuthn and accepts PRF files/pasted PRFs (sensitive).
