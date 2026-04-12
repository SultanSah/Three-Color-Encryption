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

### Local build

```bash
npm run build
```

This creates:

- `dist/index.html`
- `dist/style.css`
- `dist/app.js`
- copied static assets and metadata files

### GitHub workflow

The repository includes:

- `.github/workflows/ci.yml`
- `.github/workflows/pages.yml`

The Pages workflow:

1. validates the project
2. builds the static site
3. uploads `dist/`
4. deploys the site to GitHub Pages

## Domain Strategy

The current release uses the default GitHub Pages project URL:

```text
https://sultansah.github.io/Three-Color-Encryption/
```

No custom domain is configured for the first public release.

`CNAME.example` remains in the repository only as an optional future template. If you later decide to move off the default GitHub Pages address, copy it to `CNAME`, replace the placeholder with the real domain, and run `npm run build`.

## Other Static Hosts

You can also deploy `dist/` to:

- Netlify
- Cloudflare Pages
- Vercel static hosting
- any CDN or object storage that serves static files

## Deployment Notes

- no server is required
- no environment variables are required
- all encryption and decryption run in the browser

## Recommended Release Flow

1. Run `npm run validate`
2. Run `npm run build`
3. Review `dist/`
4. Push to the default branch
5. Let the Pages workflow publish automatically
