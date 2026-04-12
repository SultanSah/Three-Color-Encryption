# Security Policy

## Supported Versions

PrismSeal is currently maintained on the latest default branch only.

| Version | Supported |
| --- | --- |
| 1.x | Yes |
| < 1.0 | No |

## Reporting a Vulnerability

Please do not disclose security issues in public issues.

When reporting a vulnerability, include:

- a short summary
- affected files or flow
- reproduction steps
- impact assessment
- proposed mitigation if known

Preferred handling:

1. Open a private security advisory on GitHub if repository settings allow it.
2. If not available, contact maintainers through a private channel tied to the repository.
3. Wait for triage before public disclosure.

## Scope Notes

PrismSeal is a client-side encryption tool and should not be treated as a replacement for enterprise-grade secret management or audited cryptographic protocols.

Security reports are especially useful for:

- weaknesses in key derivation assumptions
- packet tampering edge cases
- export page injection paths
- unexpected plaintext exposure
- browser compatibility issues that weaken cryptographic guarantees
