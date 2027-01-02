# Contributing

Thanks for contributing to PrismSeal.

## Scope

Contributions are welcome for:

- UI and UX improvements
- crypto flow hardening (v3 default and legacy compatibility, v4/v5/v6/v7/v8 Human Wall/Prism Policy, v5/v6/v8 files, v7 policy clauses/export pages, v8 policy stream files, and passkey PRF handling)
- batch/file processing improvements
- validation and test tooling
- documentation and release automation

## Local Setup

PrismSeal is a static web project with zero runtime dependencies. Node.js 22+ is recommended (the browser smoke test requires Node 22+ and an installed Chrome/Chromium/Edge; core and CLI support Node 20+).

```bash
npm test
npm run validate
npm run verify:invariants
npm run build
npm run smoke:browser
npm run dev
```

Set `CHROME_PATH` to choose a browser for the smoke test; set `REQUIRE_BROWSER=1` to fail rather than skip when no browser is found. `npm run verify:invariants` runs the repeatable core invariant harness (separate from the 91-test `npm test` count; it supplements tests and is not an independent audit or formal proof).

The current release is **v9.1.0 "Prism Atelier / 极简工坊"** (latest stable baseline v9.0.0 "Quorum Gate / 阈值工作台"): a UI/UX redesign only — no format, crypto, AAD, key-material, CLI, core API, invariant-harness, or test-behavior changes. The live workbench keeps all 147 existing IDs, 6 tab order, and v3–v8/WebAuthn flows while using the minimal Atelier layout; technical prose lives in 10 collapsed `<details class="spec-details">` blocks and in the docs. Keep the visible-copy budget (≤1,100 chars / ≤380 CJK at initial load) and the design smoke assertions intact.

## Development Rules

1. Keep the project dependency-free unless there is a strong reason not to.
2. Preserve the order-free tri-color key behavior.
3. Never reintroduce v1's public ternary fingerprint or cheap key-derived metadata into new formats; v1 and v2 are legacy-compatible only for decryption/migration.
4. Avoid changes that weaken encryption or authenticated metadata assumptions without documenting the tradeoff in `docs/CRYPTOGRAPHY.md` and `docs/THREAT_MODEL.md`.
5. Keep exported HTML pages self-contained and strictly validated.
6. Update docs, CHANGELOG, skill instructions, and tests when user-facing behavior changes.
7. Do not weaken the overwrite/force guards or path containment checks.
8. Keep v3 as the default for ordinary artifacts; do not add v4/v5/v7 packet content to batch/migrate/rotate without a deliberate format/scope design and docs. Keep v5/v6/v7/v8 passkey PRF output out of packets/files/export pages (descriptor only), keep exported pages self-contained without WebAuthn calls, keep v6/v8 64 KiB header bounds and v6/v7/v8 AAD domains intact, and keep v7's per-clause Shamir splits, clause-member wrap AAD (packetId, policyId, schema, clause fields, ordered members, position, human descriptor, wrapIv), full-policy payload AAD, 64 clause-member slot cap, per-clause duplicate-factor guard, and `policyId` AAD binding intact. Keep v8's per-human KEK once, per-clause Shamir splits, clause-member wrap AAD (fileId, policyId, schema, clause fields, ordered members, position, human descriptor, wrapIv), v8 chunk AAD (full header/policy/humans + salt/IV/surface/chunkSize + kind/index/isFinal), 64 clause-member slot cap, per-clause duplicate-factor guard, encrypted metadata ≤16 KiB, header JSON ≤64 KiB, and 16 GiB / 16,384 chunks / chunk size 64 KiB–4 MiB limits intact. Streaming encryptors (v3/v5/v6/v8) must reject a second `encryptRecord` call for the same `(kind, index)` on the same instance (one record encrypted once, fresh nonce); CLI strict participant/credential JSON must reject unknown fields, non-string/non-array values, conflicting aliases (color+colors, cardCode+cardFile, passkey+passkeyFile), and non-string base64 fields. `rotate-file` accepts v2/v3 only and rejects v5/v6/v8. v6 quorum files have full workbench support (k-of-n v6 file controls + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn); v7 is packet-only (no v7 files/batch/migrate/rotate; v7 export pages and workbench composer exist); v9 is file-only for v8 and adds no new format (workbench Prism Policy file controls + Human Wall policy-file decrypt exist; no v8 packet/export page/batch/migrate/rotate/re-wrap/resumable path). Keep `validateQuorumFileSetup` behavior/errors in sync with `createFileEncryptorV6` through the shared setup helper, and keep `scripts/verify-invariants.mjs` / `npm run verify:invariants` passing (it checks v7/v8 truth tables, v6 threshold matrix, policy structure guards + v6 setup guards with exact-error checks, magic separation, and v6/v8 multi-chunk tamper probes; it is not an audit or formal proof).

## Pull Request Checklist

Before opening a PR:

- Run `npm test` (91 tests)
- Run `npm run validate`
- Run `npm run verify:invariants` (separate from the 91-test count; not an audit or formal proof)
- Confirm `validateQuorumFileSetup` accepts a valid threshold=1 setup and rejects out-of-range thresholds / duplicate Prism Card (threshold>1) / identical factor material / KDF-budget violations, and that `createFileEncryptorV6` behavior and errors are unchanged (`node --test tests/v6.test.mjs`; `npm run verify:invariants`)
- Confirm `npm run verify:invariants` passes (v7/v8 truth table 16/16 subsets, v6 2-of-3 matrix 8/8 subsets, policy structure guards + v6 setup guards with exact-error checks incl. threshold out-of-range, magic separation, v6/v8 multi-chunk (2 chunks, 70,000 B) tamper probes; separate from the 91-test count; not an independent audit or formal proof)
- Run `npm run build`
- Run `npm run smoke:browser` when a browser is available
- Confirm the v9.1.0 Atelier design contract passes in `npm run smoke:browser`: hero motif/eyebrow, 2 CTAs, 3 trust chips, 3 how-to steps 01/02/03, 3 topbar anchors + GitHub, `svg.prism-art`, hero preview, 10 collapsed `details.spec-details` initially closed, 4 footer links, visible copy ≤1,100 chars / ≤380 CJK at initial load; all 147 existing IDs, 6 tab order, and technical prose retained in collapsed details (not deleted)
- Confirm v3 single/batch encrypt/decrypt with and without a passphrase still works
- Confirm legacy v1/v2 decrypt + migrate still works
- Confirm exported HTML pages (v1, v2, and v3) still decrypt correctly
- Confirm `.pseal` v3 streaming encrypt/decrypt, v2 legacy decrypt, rotation, and overwrite guards still work
- Confirm release manifest/signature verification still passes (`node --test tests/release.test.mjs`)
- Confirm Prism Card generation/import, v4 single-card and k-of-n quorum encryption/decryption, and v4 rejection by batch/migrate/rotate still work (`node --test tests/v4.test.mjs tests/cli.test.mjs`)
- Confirm v5 passkey PRF single/quorum packets, v5 export pages (`.share-prf` input; no card/passphrase/plaintext/PRF embedded), v5 single-share file encrypt/decrypt, passkey JSON handling, missing/wrong PRF errors, duplicate `encryptRecord` rejection on the same streaming encryptor instance, and v5 rejection by batch/migrate/rotate plus `rotate-file` rejecting v5, v6, and v8 (`node --test tests/v5.test.mjs tests/cli.test.mjs`)
- Confirm v6 quorum streaming files (any-k decrypt, mixed passkey/card-only shares, single-share convenience/1-of-n, header/gate/passkey/fileId/record tamper, 64 KiB header bound, structural/aggregate-KDF limits, duplicate `encryptRecord` rejection, `validateQuorumFileSetup` valid/invalid threshold cases) and CLI v6 `encrypt-file --format v6` / `decrypt-file --credential-file` flows, top-level-flag rejections, alias-conflict JSON rejections, and `rotate-file` rejecting v6 (`node --test tests/v6.test.mjs tests/cli.test.mjs`)
- Confirm v7 Prism Policy packets: any-satisfied-clause encrypt/decrypt (shared human across clauses, 0-PRF card-only clause), policy validation (1–8 clauses, unique ids, labels, distinct members, threshold range, ≤64 member slots, every human referenced), per-clause duplicate-factor guards/limits, clause/payload AAD tamper rejection, v7 export page VM + XSS, batch/migrate/rotate/bare-array rejection, and CLI `encrypt --format v7 --participant-file ... --policy-file ...` / `decrypt --credential-file ...` flows, top-level-flag rejections, insufficient-share/no-credential errors (`node --test tests/v7.test.mjs tests/cli.test.mjs`)
- Confirm v8 Prism Policy Stream files: any-satisfied-clause streaming decrypt (shared human across clauses, 0-PRF card-only clause, reordered colors, malformed/duplicate extras), policy validation + per-clause duplicate-factor guards + aggregate work limits, header/clause-wrap/policy/human/record tamper rejection, 64 KiB header bound (large multi-human descriptors), streaming APIs + single-human convenience, duplicate `encryptRecord` rejection (same `(kind, index)`), and CLI `encrypt-file --format v8 --participant-file ... --policy-file ... --input-file ... --out ...` / `decrypt-file --credential-file ...` flows, top-level-flag rejections, alias-conflict JSON rejections, `--threshold` rejected for v8 / `--policy-file` rejected for v6, and `rotate-file` rejecting v8 (`node --test tests/v8.test.mjs tests/cli.test.mjs`)
- Confirm the workbench supports v4 + v5 quorum packets (per-participant v5 Passkey PRF checkbox, JSON/HTML exports, Passkey-button decrypt, 0-PRF card-only decrypt, neutral normal-button prompt, decrypt-panel routing), the **v7 Prism Policy composer + quorum/policy decrypt** (default+template policy; invalid policy rejected before WebAuthn with downloads disabled; 4-human 2-clause encryption with Alice passkey-only and no active card; JSON/HTML validity/no secrets; 1-PRF passkey clause decrypt; 0-PRF pure-card clause decrypt; insufficient-share rejection; no-passkey v7 normal decrypt; Decrypt-panel routing for passkey and single-human v7; replacement-packet re-render), **v8 Prism Policy Stream file encrypt/decrypt** (invalid policy and duplicate card rejected before WebAuthn with 0 PRFs/0 credentials/no download; real WebAuthn PRF encryption of a 2 MiB+333 B 3-chunk file; fixed 1 MiB chunk slices; metadata title = selected filename; `<sanitized original>.pseal` download; v8 header has no filename/title; 1-PRF passkey + card-only decrypt; 0-PRF pure-card clause decrypt; insufficient-clause rejection with no download; neutral normal-button prompt; replacement file re-render; non-v8/bad header clears state; v7 JSON clears v8 state and vice versa; no-passkey v8 normal decrypt; public header ≤64 KiB and encrypted metadata; no v8 JSON/HTML export), and **v6 Quorum Stream file encrypt/decrypt** (missing file / <2 complete participants / threshold > count / duplicate Prism Card at threshold>1 rejected before WebAuthn with 0 new credentials, 0 PRFs, no download; 4-human 2-of-4 2 MiB+333 B 3-chunk real WebAuthn PRF encryption with only Alice passkey and no active card; 64 KiB-bounded v6 header with no filename/title/MIME/plaintext/card/passphrase/`prf`; 65,556-byte prefix import and 4 rows; `解析密文包` keeps the loaded file/rows; normal-button neutral prompt; Alice+Bob 1-PRF decrypt matching SHA-256; Bob+Carol 0-PRF card-only decrypt; single-share insufficient-shares and missing-card core errors with no download; replacement re-render; non-v6/v8 and malformed v6 header clearing; v7 JSON clearing v6 state; no-passkey v6 normal decrypt; busy-state mutual exclusion; File panel redirects both v6 and v8 `.pseal` files without downloading); quorum passkey JSON download is still not offered (`npm run smoke:browser`; UI agent ran `npm run build` + `npm run smoke:browser` on the final UI and the lead re-ran them for 9.0.0 with no page errors; historical 9.0.0 screenshot 984×3051; current v9.1.0 screenshot 1440×2390 px / 1,492,414 bytes)
- Confirm v4/v5/v7 packets remain decryptable, v5 single-share files remain unchanged, v6 quorum files remain format-unchanged and are supported in the UI (k-of-n v6 file block + generalized `.pseal` import/decrypt; `validateQuorumFileSetup` before WebAuthn), v8 policy files are supported in the UI, and v3 remains the default for ordinary packets/batches/files
- Update `CHANGELOG.md` when appropriate
- Keep changes focused and explain the reasoning in the PR description

## Commit Guidance

Preferred style:

- `feat: add v3 packets with Argon2id and optional passphrase`
- `feat: add streaming file containers and key rotation`
- `feat: add encrypted .pseal file containers`
- `fix: reject unsafe batch filename traversal`
- `security: harden export page metadata validation`
- `docs: explain v1 legacy key-space weakness`
- `feat: add v6 quorum streaming files with 64 KiB headers and CLI participant/credential files`
- `feat: add v7 Prism Policy packets with OR threshold clauses, export pages, CLI, and workbench composer`
- `feat: add v8 Prism Policy Stream files with clause/chunk AAD, streaming APIs, CLI, and workbench file encrypt/decrypt`
- `feat: add v9 Quorum Gate v6 file workbench UI, validateQuorumFileSetup, and invariant verification harness`
- `docs: update v9.1 Prism Atelier UI redesign documentation and screenshot`

## Reporting Bugs

Please use the GitHub bug report template and include:

- browser and version (for UI issues) or Node.js version (for CLI issues)
- exact steps to reproduce
- expected behavior
- actual behavior
- sample color set format if relevant (never real secrets)

Do not post real secrets, production payloads, or sensitive encrypted material in public issues.
