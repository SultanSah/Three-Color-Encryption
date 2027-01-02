# Deployment

## GitHub Pages

PrismSeal is designed for GitHub Pages. The current release line is PrismSeal v9.1.0 “Prism Atelier / 极简工坊” (a UI/UX-only redesign; latest stable baseline v9.0.0 “Quorum Gate / 阈值工作台”).

Repository:

```text
https://github.com/SultanSah/Three-Color-Encryption
```

Default project Pages URL:

```text
https://sultansah.github.io/Three-Color-Encryption/
```

### Local verification and build

Node.js 22+ is recommended (core/CLI work on Node 20+; the browser smoke test needs Node 22+).

```bash
npm test
npm run validate
npm run verify:invariants
npm run build
npm run smoke:browser
```

The build creates:

- `dist/index.html`
- `dist/style.css`
- `dist/app.js`
- `dist/shared/tri-color-core.js`
- `dist/shared/argon2-runtime.js` and `dist/vendor/noble-hashes/` (Argon2id runtime for v3/v4/v5/v7 export pages and the shared core used by v3/v4/v5/v6/v7/v8 flows)
- `dist/shared/prism-card.js`, `dist/vendor/qrcode-generator/`, and `dist/vendor/jsqr/` (v4/v5/v6/v7/v8 Prism Cards in the core, v4/v5/v6/v7/v8 Prism Card workbench UI, QR generation, and local camera scanning)
- copied static assets and metadata files
- `dist/version.json`

### GitHub workflows

The repository includes:

- `.github/workflows/ci.yml` — tests, validation, core invariant verification (`npm run verify:invariants`), build, and headless browser smoke test
- `.github/workflows/pages.yml` — tests, validation, core invariant verification (`npm run verify:invariants`), build, Pages artifact upload, and deployment
- `.github/workflows/release.yml` — tag-triggered tests, core invariant verification (`npm run verify:invariants`), build, signed manifest, verification, ZIP packaging, and GitHub Release assets

The Pages workflow:

1. runs the test suite and validates the project
2. verifies core invariants (`npm run verify:invariants`; separate from the 91-test count; not an independent audit or formal proof)
3. builds the static site
4. uploads `dist/`
5. deploys the site to GitHub Pages

CI uses Node 22 and current major versions of the official GitHub Actions (`checkout@v6`, `setup-node@v6`, `configure-pages@v6`, `upload-pages-artifact@v4`, `deploy-pages@v5`).

The release workflow uses Node 24 and requires the repository secret `PRISMSEAL_SIGNING_KEY` (Ed25519 private key PEM) plus the committed `release/public-key.pem`. It refuses to publish an unsigned release (`PRISMSEAL_REQUIRE_SIGNATURE=1`). See `release/README.md`.

## Domain Strategy

The current release uses the default GitHub Pages project URL:

```text
https://sultansah.github.io/Three-Color-Encryption/
```

No custom domain is configured. `CNAME.example` remains as an optional future template. If moving to a custom domain, copy it to `CNAME`, replace the placeholder, and run `npm run build`.

## Other Static Hosts

You can deploy `dist/` to:

- Netlify
- Cloudflare Pages
- Vercel static hosting
- any CDN or object storage that serves static files

## Deployment Notes

- no server is required
- no environment variables are required
- all encryption and decryption run in the browser
- `dist/` must include `shared/tri-color-core.js` alongside `app.js` (the build script copies it)
- `dist/` must include `shared/argon2-runtime.js` and `vendor/noble-hashes/` (the build script copies both; v3/v4/v5/v7 export pages, Argon2id, and the shared v3/v4/v5/v6/v7/v8 core depend on them)
- `dist/` must include `shared/prism-card.js`, `vendor/qrcode-generator/`, and `vendor/jsqr/` (the build script copies them; v4/v5/v6/v7/v8 Human Wall/Prism Policy workbench/export pages, Prism Card scanning, and v6/v7/v8 core quorum/policy-file flows depend on them)
- The deployed browser workbench supports v4/v5 quorum packets, v5 single/file flows, **v6 Quorum Stream files** (k-of-n card controls `#quorumFileInput`/`#quorumFileRunBtn`/`#quorumFileStatus` with fixed 1 MiB chunks, `validateQuorumFileSetup` before WebAuthn, no active Prism Card, metadata title = selected filename; decryption through the generalized `#quorumPolicyFileInput` “导入 v6 阈值流 / v8 策略流 .pseal 文件” import: 65,556-byte header prefix, gate share rows, any k valid shares unlock, PRFs only for filled passkey rows, k card-only rows at 0 PRFs, restored file downloads directly with the plaintext box empty; no v6 JSON/HTML export), **v7 Prism Policy packets** (Prism Policy composer + quorum/policy decrypt), and **v8 Prism Policy Stream files** (Prism Policy file controls `#policyFileInput`/`#policyFileRunBtn`/`#policyFileStatus` + Human Wall policy-file decrypt via the same generalized `#quorumPolicyFileInput`; fixed 1 MiB chunks; metadata title = selected filename; restored file downloads directly with the plaintext box empty; no v8 JSON/HTML export); the File panel still handles v3/v5/v2 single-share files and redirects both v6 and v8 `.pseal` files to the Human Wall decrypt section; v7 is packet-only (no v7 file mode); v8 is file-only (no v8 packet/export page); v6/v8 files are single containers (not resumable/seekable; the browser buffers chunks for Blob download). The page loads no external assets; v8 has no export page. v9.1.0 presents the same workbench in the minimal Obsidian Prism / Atelier design (slim topbar, hero + three-step guide, compact key dock/console, technical prose in 10 collapsed `details.spec-details` blocks, minimal footer; no external fonts/CDNs/assets) with all 147 existing IDs, 6 tab order, controls, v3–v8 functionality, and WebAuthn flows unchanged; visible initial copy is ~1,023 chars / 348 CJK (budget ≤1,100 chars / ≤380 CJK in smoke).
- `index.html` references only relative assets; keep them together when deploying

## Recommended Release Flow

1. Run `npm test` (91 tests locally; unchanged in v9.1.0)
2. Run `npm run validate`
3. Run `npm run verify:invariants` (separate core invariant harness; not part of the 91-test count; not an independent audit or formal proof)
4. Run `npm run build`
5. Run `npm run smoke:browser` when a browser is available
6. Review `dist/`
7. Push to the default branch
8. Let the Pages workflow publish automatically
9. Verify the live Pages URL and the CI/Pages workflow runs
10. For a version release: tag `v<version>`, push the tag, and let the release workflow sign, verify, package, and publish assets; verify the downloaded release with `node scripts/verify-release.mjs --dir dist --public-key release/public-key.pem --require-signature`
