# Contributing

Thanks for contributing to PrismSeal.

## Scope

Contributions are welcome for:

- UI and UX improvements
- crypto flow hardening
- batch processing improvements
- validation and test tooling
- documentation and release automation

## Local Setup

PrismSeal is a static web project with zero runtime dependencies.

```bash
npm run validate
npm run dev
```

## Development Rules

1. Keep the project dependency-free unless there is a strong reason not to.
2. Preserve the order-free tri-color key behavior.
3. Avoid changes that weaken the current encryption assumptions without documenting the tradeoff.
4. Keep exported HTML pages self-contained.
5. Update docs when user-facing behavior changes.

## Pull Request Checklist

Before opening a PR:

- Run `npm run validate`
- Confirm single-item encryption/decryption still works
- Confirm batch mode still works
- Confirm exported HTML pages still decrypt correctly
- Update `CHANGELOG.md` when appropriate
- Keep changes focused and explain the reasoning in the PR description

## Commit Guidance

Preferred style:

- `feat: add zip export for batch pages`
- `fix: reject duplicate colors in key input`
- `docs: clarify batch input format`
- `chore: improve pages workflow`

## Reporting Bugs

Please use the GitHub bug report template and include:

- browser and version
- exact steps to reproduce
- expected behavior
- actual behavior
- sample color set format if relevant

Do not post real secrets, production payloads, or sensitive encrypted material in public issues.
