---
name: three-color-encryption-agent
description: Tri-color encryption, decryption, batch export, and PrismSeal packet workflows through the repository CLI. Use when Codex needs to generate single packets, batch envelopes, standalone HTML pages, ZIP bundles, or decrypt existing packet, batch, or exported HTML artifacts inside this repository.
---

# Three Color Encryption Agent

## Overview

Use the repository CLI as the primary execution surface for AI-driven workflows.

This skill exists so Codex can operate on the same shared cryptographic core that powers the human-facing web UI. Do not automate the browser unless the user explicitly asks for UI interaction. Prefer `node cli.js ...` from the repository root.

## Quick start

- Work from the repository root.
- Use exactly three distinct colors.
- Prefer repeated `--color` flags over `--colors` when constructing commands programmatically.
- Use explicit output paths when the user wants files preserved.
- Read [references/cli-workflows.md](./references/cli-workflows.md) when you need command shapes, output behavior, or example workflows.

## Workflow choice

### Single encryption

Use `node cli.js encrypt` when the user wants to protect one plaintext item.

Prefer this when the request says things like:

- encrypt this note
- make one packet
- export one standalone HTML page
- create one tri-color secret

Use `--out` to save the packet JSON and `--html-out` to save the standalone HTML page.

### Batch processing

Use `node cli.js batch` when the user wants one tri-color key set to protect multiple items.

Prefer this when the request says things like:

- batch encrypt these lines
- turn this list into multiple pages
- package these items into one ZIP
- make a batch envelope

Use `--out` for the batch JSON, `--pages-dir` for standalone HTML pages, and `--zip-out` for the ZIP bundle.

### Decryption

Use `node cli.js decrypt` when the user provides any of the following:

- a single packet JSON object
- a batch envelope JSON object
- an exported HTML page from PrismSeal

Prefer `--input-file` for file artifacts and `--stdin` for streamed content. The CLI returns structured JSON with `kind`, `results`, and a preformatted text block.

## Operating rules

- Treat the original three colors as the real secret. Do not log them unnecessarily.
- When the user provides large multiline content, prefer `--text-file`, `--input-file`, or `--stdin` over long inline arguments.
- When the user wants reusable artifacts, write them to explicit paths instead of leaving them only on stdout.
- When the user asks to change cryptography behavior, edit `shared/tri-color-core.js` first. The web UI, CLI, and this skill must keep using the same implementation.
- When the user asks how the skill works, explain that the skill is a CLI interface layered on top of the same shared core as the browser app.

## Output expectations

- `encrypt` prints a single packet JSON object to stdout.
- `batch` prints a batch envelope JSON object to stdout.
- `decrypt` prints a JSON object containing decrypted `results` and `formatted` text.

Use the stdout JSON directly when the user wants immediate results in-chat. Use file outputs when the user wants artifacts that can be stored, shared, or reused.
