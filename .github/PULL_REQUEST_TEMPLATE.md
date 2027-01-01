## Summary

- What does this change do?
- Why is it needed?

## Validation

- [ ] `npm test`
- [ ] `npm run validate`
- [ ] `npm run smoke:browser` (when a browser is available)
- [ ] Single-item v3 encryption/decryption (with and without passphrase) still works
- [ ] Bulk v3 encryption/decryption still works
- [ ] Exported HTML pages (v3, v2, and legacy v1) still decrypt correctly
- [ ] `.pseal` v3 streaming encryption/decryption, v2 legacy decrypt, rotation, and overwrite guards still work
- [ ] Legacy v1/v2 migrate flow still works
- [ ] Release manifest/signature verification tests pass
- [ ] Prism Card generation/import, v4 Human Wall single-card and k-of-n quorum flows still work (`node --test tests/v4.test.mjs`)
- [ ] v5 Human Wall passkey single/quorum packets, v5 export pages (pasted PRF for passkey shares), and v5 single-share file flows still work (`node --test tests/v5.test.mjs`)
- [ ] v4/v5 packets are still rejected by batch/migrate/rotate paths; v5 files are supported single-share only and `rotate-file` still rejects v5 while accepting v2/v3

## Notes

- Any security or compatibility impact? (v1/v2 are legacy decrypt/migrate-only; v3 stays the default for ordinary artifacts; v4 packets remain decrypt-compatible; v5 passkey PRF descriptors/PRF handling and v5 AAD must stay authenticated; do not reintroduce public key-derived verifiers or weaker KDF defaults)
- Any follow-up work?
