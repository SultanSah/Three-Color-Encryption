# FAQ

## What is the difference between v1 and v2?

v2 is the current format. It uses PBKDF2-HMAC-SHA256 with 600,000 default iterations and a 32-byte salt, AES-GCM-256, structured authenticated data, and no public ternary fingerprint. v1 is retained for decryption and migration only.

## Why are there mixed-color previews?

The local preview is the visual surface for the three entered colors. In v2, the public packet/file surface is derived from the actual PBKDF2 output plus random salt/IV; computing it for a guessed color set requires the full KDF cost. It is not a cheap key verifier.

## Is v1 still safe?

No. v1 publishes `triFingerprint` and `mixedColor`, which reduce the offline search from about 2^69.42 color triples to thousands of candidates in reproduced samples. Do not use v1 for new secrets. Migrate existing v1 artifacts with `node cli.js migrate ...`; treat old v1 exported pages as compromised if they protect something important.

## Does input order matter?

No. PrismSeal sorts the three colors into a canonical set before key derivation.

## Can I reuse one tri-color set for many messages?

Yes. Each packet gets a fresh salt, IV, and ciphertext. Batch mode packages multiple packets; v2 batch envelopes no longer share a key-derived fingerprint.

## Can exported HTML pages decrypt without the main app?

Yes. Export pages are self-contained and include a validated embedded packet plus a decrypt runtime supporting both v2 and legacy v1 packets. v1 pages show a legacy warning.

## What is a `.pseal` file?

A binary PrismSeal v2 file container. Its public header contains KDF parameters, random salt/IV, derived surface, and packet ID. Filename, MIME type, title, timestamp, and content are encrypted inside the AES-GCM payload. Files are currently limited to 64 MiB.

## Can I overwrite output files by accident?

`encrypt-file`, `decrypt-file`, and `migrate` refuse to overwrite an existing `--out` path unless you pass `--force`. Batch page export and existing `encrypt`/`batch` behavior remain compatible with earlier versions.

## Is this a replacement for enterprise secret management?

No. PrismSeal is a client-side application-layer container, not an audited enterprise key management platform. Three colors also have only about 2^69.42 possible sets; treat them as a passphrase-like secret.

## What happens if I lose the original three colors?

The encrypted content becomes unrecoverable in the current design. There is no recovery, escrow, or key rotation flow yet.

## Can batch export produce one ZIP file instead of many separate downloads?

Yes. Batch mode supports ZIP export that bundles the batch envelope JSON together with all standalone HTML pages. ZIP filenames are UTF-8 flagged and traversal-checked.

## How do I run the tests?

```bash
npm test
npm run validate
npm run build
npm run smoke:browser
```

`smoke:browser` needs Node.js 22+ and a Chrome/Chromium/Edge executable. Set `CHROME_PATH` to choose one.

## Can I publish PrismSeal on GitHub Pages?

Yes. The repository includes a GitHub Pages workflow and a static build script.
