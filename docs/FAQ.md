# FAQ

## Does input order matter?

No. PrismSeal sorts the three colors into a canonical set before key derivation.

## Can I reuse one tri-color set for many messages?

Yes. That is the purpose of batch mode.

## Can exported HTML pages decrypt without the main app?

Yes. Export pages are self-contained and include their own decrypt flow.

## Is this a replacement for enterprise secret management?

No. PrismSeal is a browser-side application-layer container, not an audited enterprise key management platform.

## What happens if I lose the original three colors?

The encrypted content becomes unrecoverable in the current design.

## Why are there mixed-color previews?

The preview is the public visual surface. The original colors remain the actual secret needed for decryption.

## Can I publish PrismSeal on GitHub Pages?

Yes. The repository already includes a GitHub Pages workflow and a static build script.

## Can batch export produce one ZIP file instead of many separate downloads?

Yes. Batch mode supports ZIP export that bundles the batch envelope JSON together with all standalone HTML pages.
