# Third-Party Notices

PrismSeal has no npm runtime dependencies, but it vendors the following
third-party runtime libraries so browsers, Node.js, CLI, and standalone HTML
pages can share the same code without runtime network or package requirements.
The vendored files are unmodified except where noted (`@noble/hashes` utility
files have trailing whitespace trimmed, as recorded in
`vendor/noble-hashes/README.md`).

## @noble/hashes 2.5.1 (Argon2id subset)

PrismSeal v3 and v4 bundle a minimal subset of `@noble/hashes` version 2.5.1 for
Argon2id key derivation:

- Source: <https://github.com/paulmillr/noble-hashes>
- Files: `vendor/noble-hashes/{utils.js,_u64.js,_md.js,_blake.js,blake2.js,argon2.js}`
- License: MIT — full text in [`vendor/noble-hashes/LICENSE`](./vendor/noble-hashes/LICENSE)
- Copyright: Paul Miller (<https://paulmillr.com>)

The files are vendored (not installed as npm dependencies) so browsers, Node.js,
and self-contained exported HTML pages share the same Argon2id implementation
without runtime network or package requirements. `shared/argon2-runtime.js` is
generated from this subset by `scripts/vendor-argon2.mjs`. The utility files in
this subset have trailing whitespace stripped (see
`vendor/noble-hashes/README.md`); `vendor/noble-hashes/LICENSE` is the upstream
MIT license text.

## qrcode-generator 2.0.4 (QR generation)

PrismSeal v4 uses `qrcode-generator` to render the QR SVG on printable Prism
Cards:

- Source: <https://github.com/kazuhikoarase/qrcode-generator>
- Files: `vendor/qrcode-generator/{qrcode.mjs,README.md,LICENSE}`
- Module: `qrcode.mjs` (ES module build, unmodified)
- License: MIT — full text in [`vendor/qrcode-generator/LICENSE`](./vendor/qrcode-generator/LICENSE)
- Copyright: Copyright (c) 2009 Kazuhiko Arase
- License/copyright notice: `qrcode.mjs` carries the `Copyright (c) 2009
  Kazuhiko Arase` and MIT license header. The upstream `qrcode-generator@2.0.4`
  npm package declares `"license": "MIT"` in `package.json` but does not ship a
  standalone `LICENSE` file in the package (a fetch of
  `https://unpkg.com/qrcode-generator@2.0.4/LICENSE` returns 404). The MIT text
  is included in `vendor/qrcode-generator/LICENSE` based on the package license
  metadata and the file header.

It is imported by `shared/prism-card.js` and used only to generate card QR
SVG locally; it is not used in packets or the v4 decrypt runtime.

## jsQR 1.4.0 (QR decoding)

PrismSeal v4 optionally uses `jsQR` in the web workbench for local camera
scanning of Prism Card QR codes:

- Source: <https://github.com/cozmo/jsQR>
- Files: `vendor/jsqr/{jsQR.js,README.md,LICENSE}`
- Module: `jsQR.js` (browser UMD build, unmodified; exposes the classic-script global `jsQR`)
- License: Apache-2.0 — full text in [`vendor/jsqr/LICENSE`](./vendor/jsqr/LICENSE)
- Copyright/attribution: upstream `jsqr@1.4.0` package metadata lists
  contributors Cosmo Wolfe and "Jefff Nelson" (as spelled in the upstream
  `package.json`). The bundled `vendor/jsqr/LICENSE` is the standard Apache-2.0
  text with the generic appendix copyright placeholder and names no copyright
  holder.

`jsQR.js` is loaded as a classic script in the workbench. Camera frames used for
scanning are decoded locally in the browser by PrismSeal and are not uploaded by
PrismSeal; manual card-code entry is always available. PrismSeal maintainers do
not audit `jsQR`, and the vendored QR libraries are not covered by an
independent security audit.

No other third-party runtime code is included in this repository.
