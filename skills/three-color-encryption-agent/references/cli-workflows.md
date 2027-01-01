# CLI Workflows

## Contents

1. [Execution model](#execution-model)
2. [Single encryption](#single-encryption)
3. [Batch encryption](#batch-encryption)
4. [Decryption](#decryption)
5. [Migration](#migration)
6. [Rotation](#rotation)
7. [File encryption](#file-encryption)
8. [Human Wall v4/v5/v6 and Prism Cards](#human-wall)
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

The CLI uses the repository's shared core module at `shared/tri-color-core.js`. v3 is the default for ordinary new artifacts: Argon2id + AES-GCM-256, with an optional fourth-secret passphrase and explicit PBKDF2-SHA256 fallback. v5 "Human Wall 2.0" is the current opt-in human-gate packet format and single-share streaming file format; **v6.0.0 "Quorum Stream"** adds k-of-n quorum streaming files (`tri-color-file/v6`, 1–16 shares, threshold 1..total, per-share optional passkey); v4 Human Wall packets remain decryptable. The browser workbench supports v4/v5 quorum packets; v6 quorum files are CLI/core only.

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

KDF flags (v3/v4/v5; rejected for v1/v2): `--kdf argon2id|pbkdf2`; Argon2id `--iterations` (t, 2–10, default 2), `--memory-kib` (m, 19,456–262,144, default 19,456), `--parallelism` (p, 1–4, default 1); PBKDF2 `--iterations` 600,000–2,000,000 (default 600,000). Passphrase: `--passphrase`, `--passphrase-file`, or `PRISMSEAL_PASSPHRASE` (applies to v3/v4/v5). `--format v1`/`--format v2` are legacy-only and reject passphrase/KDF flags (`v1` prints a warning). `--format v4`/`--format v5` create Human Wall packets (see section 8); `--passkey-file` is v5-only. Stdout prints the packet JSON.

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

Accepts v1/v2/v3 packets, batch envelopes, exported HTML pages (including v4/v5 pages), and v4/v5 Human Wall single/quorum packets with the matching flags (see section 8). Legacy v1/v2 input logs a migration reminder to stderr. Missing/wrong passphrases fail (single packets report an explicit passphrase-required message; batch envelopes report a generic batch failure). Stdout prints a JSON object with `kind`, `version`, `legacy`, `results`, and `formatted`.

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
- v4/v5 Human Wall packets are rejected by `migrate`; decrypt with their human shares (and PRF) and create a new packet if needed.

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
- v4/v5 Human Wall packets are rejected by `rotate`; `rotate-file` accepts v2/v3 only and rejects v5 and v6.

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

`encrypt-file` streams v3 files up to 16 GiB (default 1 MiB chunks; `--chunk-size` 65,536–4,194,304; at most 16,384 chunks; effective max `min(16 GiB, 16,384 × chunkSize)`). Optional `--title`, `--mime`, KDF flags; `--format v2` writes the legacy in-memory container (64 MiB limit). `--format v5` writes a single-share human-gated container (`PRISMSEALFILEv5\n`) and requires `--card-code`/`--card-file`; optional `--passphrase` and `--passkey-file`. v5 files are single human share only (no v5 quorum-file variant), not resumable, and use the same size/chunk limits as v3. `decrypt-file` auto-detects v2/v3/v5/v6 magic; card/passkey options apply only to v5 containers and are rejected for v2/v3/v6. `rotate-file` preserves the input chunk size for v3 input; v2 input is upgraded to v3; v5 and v6 input is rejected with a clear message (decrypt with `decrypt-file`, re-encrypt with the matching `--format`). All file commands refuse to overwrite existing outputs without `--force`; failed streaming operations leave no partial output.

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

Participant JSON fields: `label?`, `colors`, `passphrase`, `cardCode|cardFile`, `passkey?|passkeyFile?`, `kdf?`, `iterations?`, `memoryKiB?`, `parallelism?`. Credential JSON fields: `colors`, `passphrase`, `shareIndex`, `cardCode|cardFile`, `passkey?|passkeyFile?`. `cardFile`/`passkeyFile` paths resolve from cwd. `encrypt-file --format v6` requires at least two participant files and an explicit `--threshold` (1..n); top-level `--color`/`--colors`, `--card-code`/`--card-file`, `--passkey-file`, and explicit/global passphrase options are rejected for v6. `decrypt-file` auto-detects v6 and requires repeated `--credential-file` JSON; top-level colors/card/passkey/global passphrase are rejected for v6. `--credential-file` on `decrypt-file` is v6-only; `--participant-file`/`--threshold` on `encrypt-file` are v6-only. v6 files are a single container: header JSON ≤64 KiB, metadata plaintext ≤16 KiB, same 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunk limits; not resumable; no batch/migrate/rotate/rotate-file/export-page/UI path; any k valid shares decrypt. Output summaries include `version:"tri-color-file/v6"`, `threshold`, `total`, `chunks`, and `packetId` (= `fileId`); `decrypt-file` includes `threshold`/`total`. Missing card/passphrase/passkey and credentialId mismatch are explicit; wrong factors/tamper give generic `File decryption failed...`; too few shares gives `Not enough valid human shares to decrypt this v6 file (k of n required).`

<a id="human-wall"></a>
## 8. Human Wall v4/v5/v6 and Prism Cards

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

- v4 is single-card or k-of-n quorum only and has no file container (`encrypt-file --format v4` is rejected); `batch`/`migrate`/`rotate` reject v4/v5 packets. v5 adds single-share files via `encrypt-file --format v5` / `decrypt-file`; v6 adds k-of-n quorum streaming files via `encrypt-file --format v6` / `decrypt-file --credential-file`. `rotate-file` accepts v2/v3 only and rejects v5 and v6.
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

- v5 files: `encrypt-file --format v5` / `decrypt-file` auto-detect; single human share only (threshold=1, total=1); card required, passphrase/passkey optional; max 16 GiB / 16,384 chunks / 64 KiB–4 MiB chunks (default 1 MiB); metadata encrypted; `rotate-file` rejects v5 and v6; not resumable. No v5 quorum-file variant, v5 batch envelopes, or v5 migrate/rotate.
- v6 quorum files (CLI/core only (not in the workbench UI)): `encrypt-file --format v6 --threshold <k> --participant-file ...` (≥2 participants) / `decrypt-file --credential-file ...` (repeated; auto-detected magic); 1–16 shares, threshold 1..total, per-share optional passkey, header JSON ≤64 KiB, metadata encrypted, same 16 GiB / 16,384 chunks / 64 KiB–4 MiB limits; any k valid shares decrypt; single container, not resumable; no v6 packet/batch/export-page/migrate/rotate/`rotate-file` variant; top-level factor flags rejected for v6; `rotate-file` rejects v5 and v6.
- Browser WebAuthn PRF: the workbench supports v5 single passkey packets/files and v4/v5 quorum packets. Quorum participant rows have `.quorum-participant-passkey` (“Passkey PRF 用户验证（v5）”, unchecked by default); any checked row creates a fresh passkey via WebAuthn create+get and calls `encryptQuorumPacketV5` (mixed passkey/card-only allowed); none checked produces v4. v5 quorum decrypt uses `#quorumPasskeyDecryptBtn` (“使用 Passkey PRF 验证并解密”) only for filled passkey rows; k card-only rows can decrypt with 0 PRFs; the normal `#quorumDecryptBtn` on a v5 packet with passkey shares only shows a neutral prompt. No quorum passkey JSON download is offered; v6 quorum files are not supported in the UI. User gesture + `userVerification: "required"` + PRF-capable authenticator; decrypt uses stored credentialId/salt/rpId and requires `rpId === location.hostname`; `127.0.0.1` fails RP ID validation (use `localhost` or HTTPS); non-PRF authenticators fail clearly. Synced passkeys may replicate; no liveness/attestation/trust policy; a local agent can trigger WebAuthn prompts if the user approves; leaked PRF is a reusable factor; no independent third-party audit.

<a id="output-conventions"></a>
## 9. Output conventions

Use stdout when the user wants an immediate JSON result in chat. Use file outputs when the user wants reusable artifacts (JSON, HTML, ZIP, `.pseal`). File commands never print raw file bytes to stdout.

<a id="operational-guidance"></a>
## 10. Operational guidance

- Prefer repeated `--color` flags for reliability.
- Prefer `--input-file` or `--text-file` for multiline content.
- Never log the color set, passphrases, or plaintext unnecessarily; prefer `--passphrase-file` or environment variables over command-line arguments when shell history is a concern.
- Use v3 for ordinary new artifacts; use v5 for human-gated packets/v5 single-share files, and v6 for k-of-n quorum streaming files; do not use `--format v1`/`--format v2` unless explicitly asked for legacy compatibility.
- Keep generated artifacts inside the requested workspace unless the user explicitly asks for another path.
- If the user requests a behavior change, update `shared/tri-color-core.js` first and then adjust CLI, UI, docs, and tests.
- For v4/v5/v6, never expose Prism Card codes, passkey JSON/PRF outputs, participant/credential files, or share secrets in chat/logs; keep them offline. Remind the user that the Human Wall is a possession/knowledge/user-verification barrier, not an absolute proof of humanity, that synced passkeys/PRF leakage/compromised devices/coercion are outside the guarantee, that k-of-n is threshold-of-shares rather than distinct-person proof, that v6 quorum files are CLI/core only and non-resumable, and that no independent third-party audit exists.
