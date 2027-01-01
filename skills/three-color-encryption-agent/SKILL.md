---
name: three-color-encryption-agent
description: PrismSeal tri-color v2 encryption, migration, encrypted file, batch export, and decryption workflows through the repository CLI. Use when Codex needs to generate v2 packets, batch envelopes, standalone HTML pages, ZIP bundles, .pseal files, migrate legacy v1 artifacts, or decrypt existing artifacts inside this repository.
---

# Three Color Encryption Agent

## Overview

Use the repository CLI as the primary execution surface for AI-driven workflows.

This skill exists so Codex can operate the same shared cryptographic core that powers the human-facing web UI. Do not automate the browser unless the user explicitly asks for UI interaction. Prefer `node cli.js ...` from the repository root.

## Quick start

- Work from the repository root.
- Use exactly three distinct colors.
- Prefer repeated `--color` flags over `--colors` when constructing commands programmatically.
- Use explicit output paths when the user wants files preserved.
- Read [references/cli-workflows.md](./references/cli-workflows.md) for command shapes, flags, and examples.

## Workflow choice

### Single encryption

Use `node cli.js encrypt` when the user wants to protect one plaintext item. New packets are v2 by default (PBKDF2-SHA256 600,000 iterations + AES-GCM-256).

Use `--out` to save packet JSON and `--html-out` to save a standalone HTML page. `--format v1` is legacy compatibility only and prints a warning.

### Batch processing

Use `node cli.js batch` when the user wants one tri-color key set to protect multiple items (up to 50, with a combined PBKDF2 budget).

Use `--out` for batch JSON, `--pages-dir` for standalone HTML pages, and `--zip-out` for the ZIP bundle.

### Decryption

Use `node cli.js decrypt` when the user provides any of:

- a v2 or legacy v1 single packet JSON object
- a v2 or legacy v1 batch envelope JSON object
- an exported HTML page from PrismSeal

Prefer `--input-file` for file artifacts and `--stdin` for streamed content. Legacy v1 input produces a migration reminder on stderr.

### Migration

Use `node cli.js migrate` when the user asks to upgrade legacy v1 packets, batches, or exported HTML pages to v2. Provide the original colors and input path, plus `--out` (and optionally `--html-out` / `--zip-out` / `--pages-dir`). Existing outputs need `--force`; already-v2 inputs are verified and reused unless forced.

### File encryption

Use `node cli.js encrypt-file` / `decrypt-file` for binary files up to 64 MiB. Outputs are `.pseal` containers with encrypted metadata. Both commands refuse to overwrite an existing output unless `--force` is passed.

## Operating rules

- Treat the original three colors as the real secret. Do not log them unnecessarily.
- Prefer v2 for every new artifact; do not use `--format v1` unless the user explicitly needs legacy compatibility.
- When the user provides large multiline content, prefer `--text-file`, `--input-file`, or `--stdin` over long inline arguments.
- When the user wants reusable artifacts, write them to explicit paths instead of leaving them only on stdout.
- `--iterations` only applies to v2 and must be 600000–2000000.
- All output-writing commands need `--force` to overwrite existing files.
- v2 batches are limited to 50 items / 32,000,000 combined PBKDF2 iterations; bare v2 packet arrays are rejected (legacy v1 arrays only). Legacy batches over 50 items migrate in `.part-N` chunks.
- When the user asks to change cryptography behavior, edit `shared/tri-color-core.js` first. The web UI, CLI, and this skill must keep using the same implementation.
- When the user asks how the skill works, explain that the skill is a CLI interface layered on top of the same shared core as the browser app.

## Output expectations

- `encrypt` prints a single v2 packet JSON object to stdout.
- `batch` prints a batch envelope JSON object to stdout.
- `decrypt` prints a JSON object containing decrypted `results`, `version`, `legacy`, and `formatted` text.
- `migrate` prints the resulting v2 packet/envelope JSON to stdout.
- `encrypt-file` / `decrypt-file` print JSON summary objects to stdout (never binary file content).

Use the stdout JSON directly when the user wants immediate results in-chat. Use file outputs when the user wants artifacts that can be stored, shared, or reused.
