# Cryptography Notes

## Purpose

This document explains the current PrismSeal cryptographic design at a practical level.

It is not a formal security proof.

## Input Secret

PrismSeal uses exactly three distinct user-provided color values.

Each value is normalized to `#RRGGBB`.

## Canonicalization

The three colors are sorted numerically by their RGB integer value.

This makes the key:

- order-independent
- deterministic
- reproducible across encryption and decryption

## Ternary Skeleton

Each normalized color is converted to a 24-bit integer and then encoded as a 16-digit base-3 string.

The three segments are joined with `-`.

This produces the ternary skeleton used as part of the password material.

## Key Derivation

The derived password material is:

```text
TriColorCipher:v1|<canonical-color-1>|<canonical-color-2>|<canonical-color-3>|<ternary-skeleton>
```

The application then uses:

- PBKDF2
- SHA-256
- random 16-byte salt
- fixed iteration count

to derive a 256-bit AES-GCM key.

## Encryption

Encryption uses:

- AES-GCM
- random 12-byte IV
- additional authenticated data bound to:
  - mixed color
  - packet title

This ensures tampering with core packet metadata breaks authentication.

## Decryption

Decryption repeats the same tri-color normalization and key derivation process.

If the user fails to reproduce the original color set exactly, decryption fails during AES-GCM authentication.

## Security Limitations

PrismSeal should not be treated as:

- a replacement for audited cryptographic libraries or protocols
- a centralized secret management system
- a recovery-friendly encryption system

Current practical limitations:

- user entropy depends heavily on chosen colors
- all cryptography runs in the browser runtime
- there is no account, recovery, escrow, or server-side policy layer

## Future Hardening Ideas

- configurable KDF cost
- optional second factor
- packet signing for trusted distribution
- schema migration support with strict compatibility checks
- formal threat model documentation
