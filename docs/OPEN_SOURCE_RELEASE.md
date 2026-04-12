# Open Source Release Checklist

Use this checklist when publishing PrismSeal to GitHub.

## Repository Setup

- Repository name: `Three-Color-Encryption`
- Repository URL: `https://github.com/SultanSah/Three-Color-Encryption`
- Set the repository description
- Add project topics such as `encryption`, `web-crypto`, `github-pages`, `static-site`
- Enable Issues
- Enable Discussions if you want community Q&A
- Enable Security Advisories if available

## Branch and Protection

- Set the default branch
- Protect the default branch
- Require pull request review if working with collaborators
- Require the CI workflow to pass before merge

## Pages Setup

- Enable GitHub Pages
- Use the GitHub Actions deployment mode
- Confirm the Pages workflow publishes from `dist/`

## Community Files

Confirm these files are present and reviewed:

- `README.md`
- `LICENSE`
- `CHANGELOG.md`
- `CONTRIBUTING.md`
- `CODE_OF_CONDUCT.md`
- `SECURITY.md`

## Release Hygiene

- Review branding and text for public visibility
- Remove internal-only notes or placeholders
- Validate that no sensitive data is embedded in examples
- Run `npm run validate`
- Run `npm run build`

## Optional Enhancements

- Add screenshots or demo GIFs
- Add a custom domain for GitHub Pages later if the project moves off the default GitHub address
- Add release notes for each tagged version
- Add browser smoke tests
- Add signed checksums for downloadable release assets
