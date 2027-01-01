# Deployment

## GitHub Pages

PrismSeal is designed for GitHub Pages.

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
npm run build
npm run smoke:browser
```

The build creates:

- `dist/index.html`
- `dist/style.css`
- `dist/app.js`
- `dist/shared/tri-color-core.js`
- `dist/shared/argon2-runtime.js` and `dist/vendor/noble-hashes/` (Argon2id runtime for v3/v4/v5/v7 export pages and the shared core used by v3/v4/v5/v6/v7/v8 flows)
- `dist/shared/prism-card.js`, `dist/vendor/qrcode-generator/`, and `dist/vendor/jsqr/` (v4/v5/v6/v7/v8 Prism Cards in the core, v4/v5/v7/v8 Prism Card workbench UI, QR generation, and local camera scanning)
- copied static assets and metadata files
- `dist/version.json`

### GitHub workflows

The repository includes:

- `.github/workflows/ci.yml` — tests, legacy validation, build, and headless browser smoke test
- `.github/workflows/pages.yml` — validation, build, Pages artifact upload, and deployment
- `.github/workflows/release.yml` — tag-triggered tests, build, signed manifest, verification, ZIP packaging, and GitHub Release assets

The Pages workflow:

1. validates the project
2. builds the static site
3. uploads `dist/`
4. deploys the site to GitHub Pages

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
- `dist/` must include `shared/prism-card.js`, `vendor/qrcode-generator/`, and `vendor/jsqr/` (the build script copies them; v4/v5/v7/v8 Human Wall/Prism Policy pages/workbench, Prism Card scanning, and v6/v7/v8 core quorum/policy-file flows depend on them)
- The deployed browser workbench supports v4/v5 quorum packets, v5 single/file flows, **v7 Prism Policy packets** (Prism Policy composer + quorum/policy decrypt), and **v8 Prism Policy Stream files** (Prism Policy file controls `#policyFileInput`/`#policyFileRunBtn`/`#policyFileStatus` + Human Wall policy-file decrypt `#quorumPolicyFileInput`; fixed 1 MiB chunks; metadata title = selected filename; restored file downloads directly with the plaintext box empty; no v8 JSON/HTML export); **v6 quorum streaming files are CLI/core only** and are not exposed by the static UI (the File panel rejects v6 and redirects v8 `.pseal` files to the Human Wall decrypt section); v7 is packet-only (no v7 file mode); v8 is file-only (no v8 packet/export page). The page loads no external assets; v8 has no export page.
- `index.html` references only relative assets; keep them together when deploying

## Recommended Release Flow

1. Run `npm test`
2. Run `npm run validate`
3. Run `npm run build`
4. Run `npm run smoke:browser` when a browser is available
5. Review `dist/`
6. Push to the default branch
7. Let the Pages workflow publish automatically
8. Verify the live Pages URL and the CI/Pages workflow runs
9. For a version release: tag `v<version>`, push the tag, and let the release workflow sign, verify, package, and publish assets; verify the downloaded release with `node scripts/verify-release.mjs --dir dist --public-key release/public-key.pem --require-signature`
