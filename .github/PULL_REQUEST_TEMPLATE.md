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
- [ ] Prism Card generation/import, v4 Human Wall single-card and k-of-n quorum flows still work
- [ ] v4 is still rejected by batch/file/migrate/rotate paths

## Notes

- Any security or compatibility impact? (v1/v2 are legacy decrypt/migrate-only; do not reintroduce public key-derived verifiers or weaker KDF defaults)
- Any follow-up work?
