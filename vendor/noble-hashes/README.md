# Vendored @noble/hashes (Argon2id subset)

This directory contains the minimal MIT-licensed subset of
`@noble/hashes@2.5.1` needed for Argon2id:

- `LICENSE` — upstream MIT license
- `utils.js`, `_u64.js`, `_md.js`, `_blake.js`, `blake2.js`, `argon2.js` — upstream files (trailing whitespace stripped)

Upstream: <https://github.com/paulmillr/noble-hashes>
Version: `2.5.1`
License: MIT (see `LICENSE`)

The files are vendored so PrismSeal can offer Argon2id in browsers, Node.js,
and self-contained exported HTML pages without adding npm runtime dependencies.
`scripts/vendor-argon2.mjs` bundles these files into
`shared/argon2-runtime.js` for the standalone export-page runtime; the expected
Argon2id test vector is checked in `tests/v3.test.mjs`.

To update: replace the six files with the matching release from
`@noble/hashes`, update the version above, run `npm run vendor:argon2`, and
re-run `npm test`.
