## Summary

- What does this change do?
- Why is it needed?

## Validation

- [ ] `npm test`
- [ ] `npm run validate`
- [ ] `npm run smoke:browser` (when a browser is available)
- [ ] Single-item v2 encryption/decryption still works
- [ ] Bulk v2 encryption/decryption still works
- [ ] Exported HTML pages (v2 and legacy v1) still decrypt correctly
- [ ] `.pseal` file encryption/decryption and overwrite guards still work
- [ ] Legacy v1 migrate flow still works

## Notes

- Any security or compatibility impact? (v1 is legacy decrypt-only; do not reintroduce public key-derived verifiers)
- Any follow-up work?
