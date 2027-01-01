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
- [ ] v7 Prism Policy packets (any-satisfied-clause decrypt incl. shared human across clauses and 0-PRF card-only clause, policy validation and per-clause duplicate-factor guards/limits, clause-member/payload AAD tamper, v7 export page VM + XSS, batch/migrate/rotate/bare-array rejection) and CLI v7 `encrypt --format v7 --participant-file ... --policy-file ...` / `decrypt --credential-file ...` flows, top-level-flag rejections, and insufficient-share/no-credential errors still work (`node --test tests/v7.test.mjs`; `node --test tests/cli.test.mjs`)
- [ ] v4/v5/v7 packets are still rejected by batch/migrate/rotate paths; v5 files remain single-share only; v6 files are k-of-n quorum only; v7 is packet-only (no v7 files/batch/migrate/rotate); `rotate-file` still rejects v5 and v6 while accepting v2/v3
- [ ] Workbench UI scope stays accurate: quorum panels support v4 + v5 packets and v7 Prism Policy packets (composer validates policy before WebAuthn, registers fresh passkeys only for checked rows, needs no active Prism Card, no v7/quorum passkey JSON download; v7 decrypt uses per-human rows, passkey button for passkey-required humans, 0-PRF card-only clauses, neutral normal-button prompt on passkey v7, Decrypt-panel routing incl. single-human v7, replacement-packet re-render); v6 quorum files remain CLI/core only; v7 export pages are self-contained and cannot call WebAuthn

## Notes

- Any security or compatibility impact? (v1/v2 are legacy decrypt/migrate-only; v3 stays the default for ordinary artifacts; v4/v5 packets and v5 single-share files remain decrypt-compatible; v6 quorum files unchanged; v5/v6/v7 passkey PRF descriptors/PRF handling and v5/v6/v7 AAD must stay authenticated; v6-specific key-material/AAD/surface/fileId domains and the 64 KiB header bound must stay enforced; v7 requires per-clause independent Shamir splits of the same CEK, clause-member wrap AAD binding packetId/policyId/schema/clause fields/ordered members/position/human descriptor/wrapIv, full-policy payload AAD, per-clause duplicate-factor guards for threshold>1, 1–8 clauses/≤64 member slots/1–16 humans/every human referenced, and `policyId` AAD binding; policy structure/labels/policyId are public and authenticated; do not reintroduce public key-derived verifiers or weaker KDF defaults)
- Any follow-up work?
