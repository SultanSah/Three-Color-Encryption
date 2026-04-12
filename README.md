<p align="center">
  <img src="./assets/logo.svg" alt="PrismSeal logo" width="140">
</p>

# Three-Color-Encryption

<p align="center">
  <strong>PrismSeal</strong><br>
  A tri-color, order-free encryption project with one shared core and two application shapes.
</p>

<p align="center">
  <img src="./assets/social-preview.svg" alt="PrismSeal social preview">
</p>

<p align="center">
  <a href="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/ci.yml"><img src="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/pages.yml"><img src="https://github.com/SultanSah/Three-Color-Encryption/actions/workflows/pages.yml/badge.svg" alt="Pages"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption/releases"><img src="https://img.shields.io/github/v/release/SultanSah/Three-Color-Encryption" alt="GitHub Release"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption/blob/main/LICENSE"><img src="https://img.shields.io/github/license/SultanSah/Three-Color-Encryption" alt="MIT License"></a>
  <a href="https://github.com/SultanSah/Three-Color-Encryption"><img src="https://img.shields.io/badge/repository-SultanSah%2FThree--Color--Encryption-24292f?logo=github" alt="Repository"></a>
  <img src="https://img.shields.io/badge/deps-Zero-efba70.svg" alt="Zero Dependencies">
</p>

Repository URL:

```text
https://github.com/SultanSah/Three-Color-Encryption
```

Published GitHub Pages URL:

```text
https://sultansah.github.io/Three-Color-Encryption/
```

## What This Project Is

PrismSeal is the branded application layer inside the `Three-Color-Encryption` repository.

It turns three original color codes into a canonical, order-independent key set, derives a ternary fingerprint from those colors, and uses `PBKDF2 + AES-GCM` to encrypt content that can be rendered as a mixed-color HTML surface.

The repository now ships as one shared cryptographic core with two application shapes:

- a human-facing browser UI published on GitHub Pages
- an AI-facing CLI and repository-distributed Agent skill

## Highlights

- Order-free key logic based on three original color codes
- Single-item encryption and decryption workflow
- Batch encryption for multiple messages under one tri-color key set
- Standalone exportable HTML pages for each encrypted item
- ZIP export for batch HTML pages and batch envelope JSON
- Unified decrypt flow for single packets, batch envelopes, and exported HTML pages
- Shared cryptographic core used by the web UI, CLI, and Agent skill
- Repository-distributed Agent skill for AI-driven workflows
- CLI entry point for automation, batch jobs, and structured tool use
- Zero-dependency static frontend suitable for GitHub Pages
- Built-in project validation, skill validation, and Pages build scripts

## Application Shapes

### 1. Human UI

Use the browser application when a person wants to:

- enter three colors manually
- preview the mixed-color surface
- encrypt or decrypt interactively
- download standalone HTML pages or ZIP bundles

Launch from GitHub Pages or locally with `npm run dev`.

### 2. Agent Interface

Use the CLI and repository skill when an AI agent or automation wants to:

- encrypt one note programmatically
- batch-encrypt a text file
- decrypt packet, batch, or exported HTML artifacts
- generate HTML pages or ZIP bundles without opening the browser

CLI entry:

```bash
node cli.js help
```

Skill path:

```text
./skills/three-color-encryption-agent
```

## Demo Workflow

1. Enter three distinct colors in the shared key sidebar.
2. Choose single encryption, batch processing, or decryption.
3. Generate a JSON packet, a batch envelope, a standalone HTML page, or a ZIP package.
4. Re-enter the original three colors to decrypt. Input order does not matter, but the color set must match exactly.

## Project Structure

```text
.
|- .github/
|  |- ISSUE_TEMPLATE/
|  `- workflows/
|- assets/
|- docs/
|- shared/
|- skills/
|- scripts/
|- 404.html
|- app.js
|- cli.js
|- favicon.svg
|- index.html
|- manifest.webmanifest
|- package.json
|- PROJECT_WHITEPAPER.zh-CN.md
|- README.md
|- USER_MANUAL.zh-CN.md
`- style.css
```

## Local Usage

This project has no runtime dependencies.

```bash
npm install
npm run validate
npm run dev
```

Then open the local preview URL printed by the server, usually:

```text
http://localhost:4173
```

## CLI Usage

Show CLI help:

```bash
node cli.js help
```

Encrypt one item:

```bash
node cli.js encrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --text "hello world"
```

Batch-encrypt a file:

```bash
node cli.js batch --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./inputs/batch.txt"
```

Decrypt a packet or exported HTML page:

```bash
node cli.js decrypt --color "#FF0033" --color "#00C853" --color "#2979FF" --input-file "./outputs/packet.json"
```

## Build for GitHub Pages

```bash
npm run build
```

This generates a `dist/` directory containing the deployable static site.

This release does not enable a custom GitHub Pages domain. It uses the default GitHub Pages project address shown above.

## Batch Input Format

Batch mode accepts one item per line.

- `Title | Content`
- `Title :: Content`
- `Content only`

Example:

```text
Project Token | First message
Release Note | Second message
This third item has no custom title
```

## Security Model

PrismSeal is an application-layer container for theme-driven secrecy, not a replacement for audited enterprise key management.

Current model:

- Three original colors are normalized to `#RRGGBB`
- The three colors are sorted into a canonical set
- Each color becomes a 16-digit ternary segment
- The canonical tri-color fingerprint is used to derive an AES-GCM key with PBKDF2
- Mixed-color visuals are public, while original colors remain the real decryption secret

For production-grade usage, add:

- stronger KDF policies
- key rotation strategy
- access control and audit logging
- optional second factor or server-side approval path

## Documentation

- [Usage Guide](./docs/USAGE.md)
- [Agent Skill Guide](./docs/AGENT_SKILL.md)
- [Project Whitepaper (ZH-CN)](./PROJECT_WHITEPAPER.zh-CN.md)
- [User Manual (ZH-CN)](./USER_MANUAL.zh-CN.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Cryptography Notes](./docs/CRYPTOGRAPHY.md)
- [Packet Schema](./docs/SCHEMA.md)
- [Deployment Guide](./docs/DEPLOYMENT.md)
- [FAQ](./docs/FAQ.md)
- [Open Source Release Checklist](./docs/OPEN_SOURCE_RELEASE.md)
- [Repository Skill](./skills/three-color-encryption-agent/SKILL.md)

## Open Source Files Included

- `LICENSE`
- `CHANGELOG.md`
- `CONTRIBUTING.md`
- `CODE_OF_CONDUCT.md`
- `SECURITY.md`
- `SUPPORT.md`
- GitHub issue templates
- Pull request template
- Dependabot config for GitHub Actions
- CI workflow
- GitHub Pages workflow
- deployment, usage, architecture, release, and FAQ docs
- cryptography and schema docs
- shared core module, CLI interface, and repository-distributed Agent skill
- branding assets, favicon, manifest, robots, and 404 page
- release notes config and optional custom domain template

## Roadmap

- Add import/export schema version migration helpers
- Add optional file encryption flow
- Add visual branding assets and screenshots
- Add automated browser smoke tests

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## Support

For general help, read [SUPPORT.md](./SUPPORT.md).

## Security

If you find a security issue, follow [SECURITY.md](./SECURITY.md).

## License

This project is released under the [MIT License](./LICENSE).
