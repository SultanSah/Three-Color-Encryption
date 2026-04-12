# Architecture

## Overview

PrismSeal now uses a single shared cryptographic core with two application shapes:

- a browser UI for human interaction
- a CLI plus Agent skill for AI and automation workflows

The goal is to avoid algorithm drift. The web UI, CLI, skill, export-page generator, and batch ZIP packaging all rely on the same implementation.

## Layer map

### 1. Shared core

File:

```text
shared/tri-color-core.js
```

Responsibilities:

- color normalization
- order-free canonicalization
- ternary skeleton generation
- PBKDF2 key derivation
- AES-GCM encryption and decryption
- packet and batch-envelope creation
- standalone HTML export-page generation
- ZIP archive byte generation
- decrypt-source parsing

This is the source of truth for cryptographic behavior.

### 2. Human-facing browser UI

Files:

```text
index.html
app.js
style.css
```

Responsibilities:

- collect user input
- render the mixed-color interface
- call shared core functions
- trigger browser downloads for JSON, HTML, and ZIP outputs

The browser layer should stay thin. It should orchestrate user interaction, not own cryptographic logic.

### 3. CLI interface

File:

```text
cli.js
```

Responsibilities:

- expose `encrypt`, `batch`, and `decrypt` commands
- read text from flags, files, or stdin
- write packet, HTML, batch, and ZIP outputs to disk when requested
- print structured JSON to stdout for agent-friendly workflows

### 4. Agent skill

Directory:

```text
skills/three-color-encryption-agent
```

Responsibilities:

- tell an agent when to use the CLI
- define the preferred workflow for single, batch, and decrypt tasks
- keep AI execution aligned with the shared core and CLI contracts

## Runtime model

### Shared tri-color key input

Users or agents provide three distinct color codes.

The shared core:

- normalizes them to `#RRGGBB`
- sorts them numerically
- treats the sorted result as the canonical key set

### Ternary fingerprint

Each color is converted from a 24-bit RGB integer into a 16-digit base-3 segment.

The three segments are joined into a ternary skeleton.

### Key derivation

The canonical colors plus ternary skeleton are fed into PBKDF2 with:

- SHA-256
- random salt
- fixed iteration count

The derived key is then used for AES-GCM encryption and decryption.

### Output families

The system currently supports:

- single packet JSON
- batch envelope JSON
- standalone HTML page per packet
- ZIP package for batch exports

### Decryption

Decryption accepts:

- single packet JSON
- batch envelope JSON
- standalone export HTML containing embedded packet JSON

If the original three-color set is not reproduced exactly, AES-GCM verification fails.

## Why no backend

The current release remains intentionally static so it can be:

- audited more easily
- hosted on GitHub Pages
- forked and modified without infrastructure
- used as a portable demo and reference implementation

## Tradeoffs

Advantages:

- zero infrastructure
- simple deployment
- one cryptographic source of truth
- portable encrypted pages
- agent-friendly automation interface

Limitations:

- no centralized key governance
- no server-side audit trail
- no recovery flow if original colors are lost
- trust remains bound to the browser or local runtime environment
