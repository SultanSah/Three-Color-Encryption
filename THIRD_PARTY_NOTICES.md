# Third-Party Notices

## @noble/hashes 2.5.1 (Argon2id subset)

PrismSeal v3 bundles a minimal subset of `@noble/hashes` version 2.5.1 for
Argon2id key derivation:

- Source: <https://github.com/paulmillr/noble-hashes>
- Files: `vendor/noble-hashes/{utils.js,_u64.js,_md.js,_blake.js,blake2.js,argon2.js}`
- License: MIT — full text in [`vendor/noble-hashes/LICENSE`](./vendor/noble-hashes/LICENSE)
- Copyright: Paul Miller (<https://paulmillr.com>)

The files are vendored (not installed as npm dependencies) so browsers, Node.js,
and self-contained exported HTML pages share the same Argon2id implementation
without runtime network or package requirements. `shared/argon2-runtime.js` is
generated from this subset by `scripts/vendor-argon2.mjs`.

No other third-party runtime code is included in this repository.
