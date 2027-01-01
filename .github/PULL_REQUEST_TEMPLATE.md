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
- [ ] v5 Human Wall passkey single/quorum packets, v5 export pages (pasted PRF for passkey shares), v5 single-share file flows, and **v5 quorum workbench encrypt/decrypt** (v4 + v5 packets) still work (`node --test tests/v5.test.mjs`; `npm run smoke:browser`)
- [ ] v6 Quorum Stream k-of-n quorum streaming files (any-k decrypt, header/gate/passkey/record tamper, 64 KiB header bound, single-share/1-of-n, aggregate KDF budget) and CLI v6 participant/credential flows still work (`node --test tests/v6.test.mjs`; `node --test tests/cli.test.mjs`)
- [ ] v4/v5 packets are still rejected by batch/migrate/rotate paths; v5 files remain single-share only; v6 files are k-of-n quorum only; `rotate-file` still rejects v5 and v6 while accepting v2/v3
- [ ] Workbench UI scope stays accurate: quorum panels support v4 + v5 packets, v6 quorum files are CLI/core only, and no quorum passkey JSON download is advertised for v5 quorum

## Notes

- Any security or compatibility impact? (v1/v2 are legacy decrypt/migrate-only; v3 stays the default for ordinary artifacts; v4/v5 packets remain decrypt-compatible; v5 single-share files remain unchanged; v5/v6 passkey PRF descriptors/PRF handling and v5/v6 AAD must stay authenticated; v6 v6-specific key-material/AAD/surface/fileId domains and the 64 KiB header bound must stay enforced; do not reintroduce public key-derived verifiers or weaker KDF defaults)
- Any follow-up work?
