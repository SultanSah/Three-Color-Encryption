# PrismSeal release provenance

PrismSeal releases are built from a signed tag by `.github/workflows/release.yml`. Each GitHub Release ships these assets:

| Asset | Purpose |
| --- | --- |
| `prismseal-v<version>.zip` | Every file in `dist/`, including `release-manifest.json`, `release-manifest.sig`, and `SHA256SUMS.txt`. |
| `prismseal-v<version>.zip.sha256` | Convenience checksum for the ZIP archive (`<sha256>  <zip filename>`). |
| `release-manifest.json` | Schema `prismseal-release-manifest/v1`: name, version, commit, build time, and the size + SHA-256 of every release file. |
| `release-manifest.sig` | Detached Ed25519 signature over the exact bytes of `release-manifest.json` (schema `prismseal-release-signature/v1`). |
| `SHA256SUMS.txt` | `<sha256>  <path>` lines for the manifest files, usable with `sha256sum -c`. |
| `public-key.pem` | Ed25519 public key of the release signing key (`release/public-key.pem` in the repository). |

The manifest lists every file under `dist/` **except** `release-manifest.json`, `release-manifest.sig`, and `SHA256SUMS.txt` (those three are release metadata). Entries are in lexicographic order of POSIX-style relative paths. Apart from `builtAt` and `gitCommit`, the manifest is deterministic for the same built files.

## Verify a downloaded release

### 1. Check the ZIP checksum

Download the ZIP and its `.sha256` sidecar into the same directory.

Linux (GNU coreutils):

```bash
sha256sum -c prismseal-v<version>.zip.sha256
```

macOS:

```bash
shasum -a 256 -c prismseal-v<version>.zip.sha256
```

PowerShell:

```powershell
$expected = ((Get-Content .\prismseal-v<version>.zip.sha256 -Raw).Trim() -split '\s+')[0]
(Get-FileHash .\prismseal-v<version>.zip -Algorithm SHA256).Hash.ToLower() -eq $expected
```

This sidecar is an unsigned download-integrity convenience; it is produced by the same release workflow. The authoritative check is the signed manifest below.

### 2. Run the verifier from a checkout of the matching tag

The verifier compares the manifest version with `package.json`, so use a checkout of the tag that matches the artifact (for example `v<version>`).

```bash
git clone --branch v<version> --depth 1 https://github.com/SultanSah/Three-Color-Encryption.git
cd Three-Color-Encryption
unzip /path/to/prismseal-v<version>.zip -d dist
node scripts/verify-release.mjs --dir dist --public-key release/public-key.pem --require-signature
```

The verifier runs entirely offline and checks:

- manifest schema (`prismseal-release-manifest/v1`), name, version, and `files` entries (safe relative POSIX paths; no `..`, absolute paths, or duplicates);
- every manifest file exists as a regular file, with the exact byte size and SHA-256 from the manifest;
- no extra files exist under `dist/` other than the three release metadata files;
- `SHA256SUMS.txt` equals the manifest's canonical `<sha256>  <path>` list exactly;
- when `release-manifest.sig` is present: schema `prismseal-release-signature/v1`, algorithm `ed25519`, `keyFingerprint` equals the SHA-256 of the supplied public key's SPKI DER, and the Ed25519 signature verifies over the exact bytes of `release-manifest.json`.

It exits `0` with a short summary on success and `1` with an actionable message on any mismatch. Without `--require-signature`, a missing `release-manifest.sig` only produces a warning; CI always passes `--require-signature`.

### 3. Offline manual verification

The signature covers the raw bytes of `release-manifest.json` directly (PureEdDSA — do **not** hash the file first). No network is needed.

Fingerprint (`keyFingerprint` is the full 64-character lowercase hex SHA-256 of the DER-encoded SubjectPublicKeyInfo):

```bash
openssl pkey -pubin -in release/public-key.pem -outform DER | sha256sum
```

Extract the base64 signature and verify it (OpenSSL 3):

```bash
node -e "const fs=require('fs');const s=JSON.parse(fs.readFileSync('dist/release-manifest.sig','utf8'));fs.writeFileSync('release-manifest.sig.bin',Buffer.from(s.signature,'base64'))"
openssl pkeyutl -verify -pubin -inkey release/public-key.pem -rawin -in dist/release-manifest.json -sigfile release-manifest.sig.bin
```

Or in one Node step (Node 20+):

```bash
node -e "const c=require('node:crypto'),fs=require('node:fs');const m=fs.readFileSync('dist/release-manifest.json');const s=JSON.parse(fs.readFileSync('dist/release-manifest.sig','utf8'));const k=c.createPublicKey(fs.readFileSync('release/public-key.pem'));const fp=c.createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex');console.log(fp===s.keyFingerprint&&c.verify(null,m,k,Buffer.from(s.signature,'base64'))?'signature OK':'signature FAILED')"
```

After the signature checks out, verify each file's size and SHA-256 against the manifest (or run `sha256sum -c SHA256SUMS.txt` inside `dist/` for the listed files). The manifest itself must only be trusted after its signature verifies.

The signature document is JSON of the form:

```json
{
  "schema": "prismseal-release-signature/v1",
  "algorithm": "ed25519",
  "keyFingerprint": "<64 lowercase hex characters: sha256 of SPKI DER>",
  "signature": "<base64 Ed25519 signature over the exact manifest bytes>"
}
```

### Current release signing key fingerprint

`0084fa7872cc117143c688c4a5a1673d92fd5a707076cd4008c32bfe400feab2`

Compare this value with the `keyFingerprint` in `release-manifest.sig` and with the repository copy of `release/public-key.pem` at the matching tag. Trust in the public key comes from how you obtained it (the repository at the signed tag, cross-checked with this fingerprint); the signature alone cannot bootstrap that trust.

## What the signature does and does not authenticate

- **Authenticated:** the exact `release-manifest.json` bytes — schema, name, version, `gitCommit`, `builtAt`, and the ordered list of file paths, byte sizes, and SHA-256 hashes — and therefore the contents of every file the manifest lists (assuming SHA-256 collision resistance). `SHA256SUMS.txt` is required to match the manifest exactly. The signature proves the artifact is what the holder of the private key signed for that release.
- **Not authenticated:** the ZIP bytes as an archive (check the sidecar checksum; the unzipped contents are what the manifest authenticates), and anything outside the listed files (extra files make verification fail).
- **Not a safety claim:** the signature proves artifact integrity and key possession only. It does not prove the absence of bugs or vulnerabilities, does not certify cryptographic correctness, and is not an endorsement by GitHub or any third party.
- **No third-party audit:** this is self-attestation by the PrismSeal project. No independent third-party security audit has been performed.
- If `release-manifest.sig` is absent the manifest is unsigned; the verifier warns unless `--require-signature` is passed.

## Maintainers: signing setup

Generate an Ed25519 key pair once (example with OpenSSL 3). Keep the private key offline or in a secret store; never commit it or place it in `dist/`.

```bash
openssl genpkey -algorithm ed25519 -out prismseal-release-private-key.pem
openssl pkey -in prismseal-release-private-key.pem -pubout -out release/public-key.pem
```

Commit only `release/public-key.pem` and set the repository secret `PRISMSEAL_SIGNING_KEY` (Settings → Secrets and variables → Actions) to the private key PEM text. The scripts accept either:

- PEM text (any value containing `BEGIN`), which is how the GitHub Actions secret is used; or
- a path to a readable private key file (resolved from the current working directory), for local runs.

Set `PRISMSEAL_REQUIRE_SIGNATURE=1` to make a missing signing key a hard failure; the release workflow always sets it so an unsigned release cannot be published. The scripts never print or write the private key, and only the derived public fingerprint appears in `release-manifest.sig`.

Local end-to-end run (no network):

```bash
npm run build
PRISMSEAL_SIGNING_KEY="$HOME/.config/prismseal/release-key.pem" node scripts/release-manifest.mjs --dir dist
node scripts/verify-release.mjs --dir dist --public-key release/public-key.pem --require-signature
node scripts/package-release.mjs --dir dist --out release
```

Running `node scripts/release-manifest.mjs` without `PRISMSEAL_SIGNING_KEY` prints a warning, writes an unsigned manifest, and removes any stale `release-manifest.sig` so an old signature cannot silently accompany a new manifest.

To rotate the signing key: generate a new key pair, replace `release/public-key.pem`, update the fingerprint above, and update the `PRISMSEAL_SIGNING_KEY` secret. Existing releases remain verifiable with the `release/public-key.pem` committed at their matching tag (and the signature's `keyFingerprint` will differ from the new key).
