# Contributing

Thanks for contributing to PrismSeal.

## Scope

Contributions are welcome for:

- UI and UX improvements
- crypto flow hardening (v3 default and legacy compatibility, v4/v5 Human Wall and passkey PRF handling)
- batch/file processing improvements
- validation and test tooling
- documentation and release automation

## Local Setup

PrismSeal is a static web project with zero runtime dependencies. Node.js 22+ is recommended (the browser smoke test requires Node 22+ and an installed Chrome/Chromium/Edge; core and CLI support Node 20+).

```bash
npm test
npm run validate
npm run build
npm run smoke:browser
npm run dev
```

Set `CHROME_PATH` to choose a browser for the smoke test; set `REQUIRE_BROWSER=1` to fail rather than skip when no browser is found.

## Development Rules

1. Keep the project dependency-free unless there is a strong reason not to.
2. Preserve the order-free tri-color key behavior.
3. Never reintroduce v1's public ternary fingerprint or cheap key-derived metadata into new formats; v1 and v2 are legacy-compatible only for decryption/migration.
4. Avoid changes that weaken encryption or authenticated metadata assumptions without documenting the tradeoff in `docs/CRYPTOGRAPHY.md` and `docs/THREAT_MODEL.md`.
5. Keep exported HTML pages self-contained and strictly validated.
6. Update docs, CHANGELOG, skill instructions, and tests when user-facing behavior changes.
7. Do not weaken the overwrite/force guards or path containment checks.
8. Keep v3 as the default for ordinary artifacts; do not add v4/v5 content to batch/migrate/rotate without a deliberate format/scope design and docs. Keep v5 passkey PRF output out of packets/files/export pages (descriptor only), and keep exported pages self-contained without WebAuthn calls.

## Pull Request Checklist

Before opening a PR:

- Run `npm test`
- Run `npm run validate`
- Run `npm run build`
- Run `npm run smoke:browser` when a browser is available
- Confirm v3 single/batch encrypt/decrypt with and without a passphrase still works
- Confirm legacy v1/v2 decrypt + migrate still works
- Confirm exported HTML pages (v1, v2, and v3) still decrypt correctly
- Confirm `.pseal` v3 streaming encrypt/decrypt, v2 legacy decrypt, rotation, and overwrite guards still work
- Confirm release manifest/signature verification still passes (`node --test tests/release.test.mjs`)
- Confirm Prism Card generation/import, v4 single-card and k-of-n quorum encryption/decryption, and v4 rejection by batch/migrate/rotate still work (`node --test tests/v4.test.mjs tests/cli.test.mjs`)
- Confirm v5 passkey PRF single/quorum packets, v5 export pages (`.share-prf` input; no card/passphrase/plaintext/PRF embedded), v5 single-share file encrypt/decrypt, passkey JSON handling, missing/wrong PRF errors, and v5 rejection by batch/migrate/rotate plus `rotate-file` rejecting v5 (`node --test tests/v5.test.mjs tests/cli.test.mjs`)
- Confirm v4 packets remain decryptable and v3 remains the default for ordinary packets/batches/files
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

## Reporting Bugs

Please use the GitHub bug report template and include:

- browser and version (for UI issues) or Node.js version (for CLI issues)
- exact steps to reproduce
- expected behavior
- actual behavior
- sample color set format if relevant (never real secrets)

Do not post real secrets, production payloads, or sensitive encrypted material in public issues.
