import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));

const baseEnv = { ...process.env };
for (const key of [
  "PRISMSEAL_SIGNING_KEY",
  "PRISMSEAL_REQUIRE_SIGNATURE",
  "PRISMSEAL_GIT_COMMIT",
  "GITHUB_SHA"
]) {
  delete baseEnv[key];
}

function runScript(scriptName, args, options = {}) {
  return spawnSync(process.execPath, [path.join(rootDir, "scripts", scriptName), ...args], {
    cwd: rootDir,
    encoding: "utf8",
    env: baseEnv,
    maxBuffer: 8 * 1024 * 1024,
    ...options
  });
}

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function writeDist(root, files) {
  for (const [relativePath, content] of Object.entries(files)) {
    const target = path.join(root, ...relativePath.split("/"));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

test("release manifest, Ed25519 signature, verification, and packaging work end-to-end", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-release-"));
  try {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
    const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });
    const publicPem = publicKey.export({ type: "spki", format: "pem" });
    const publicKeyPath = path.join(temp, "public-key.pem");
    const privateKeyPath = path.join(temp, "private-key.pem");
    fs.writeFileSync(publicKeyPath, publicPem, "utf8");
    fs.writeFileSync(privateKeyPath, privatePem, "utf8");

    const distDir = path.join(temp, "dist");
    const files = {
      "index.html": "<!doctype html><title>PrismSeal</title>",
      "version.json": JSON.stringify({ name: "three-color-encryption", version: packageJson.version }) + "\n",
      "shared/tri-color-core.js": "export const marker = 'release-test';\n",
      "assets/logo.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"
    };
    writeDist(distDir, files);

    const manifestRun = runScript("release-manifest.mjs", ["--dir", distDir], {
      env: {
        ...baseEnv,
        PRISMSEAL_SIGNING_KEY: privatePem,
        PRISMSEAL_REQUIRE_SIGNATURE: "1",
        PRISMSEAL_GIT_COMMIT: "test-commit-123"
      }
    });
    assert.equal(manifestRun.status, 0, manifestRun.stderr);
    assert.match(manifestRun.stdout, /version 4\.0\.0, signed true/);

    const manifest = JSON.parse(fs.readFileSync(path.join(distDir, "release-manifest.json"), "utf8"));
    assert.equal(manifest.schema, "prismseal-release-manifest/v1");
    assert.equal(manifest.name, "prismseal");
    assert.equal(manifest.version, packageJson.version);
    assert.equal(manifest.gitCommit, "test-commit-123");
    assert.deepEqual(
      manifest.files.map((file) => file.path),
      Object.keys(files).sort()
    );
    for (const entry of manifest.files) {
      const content = fs.readFileSync(path.join(distDir, ...entry.path.split("/")));
      assert.equal(entry.bytes, content.length);
      assert.equal(entry.sha256, sha256(content));
    }

    const sumsText = fs.readFileSync(path.join(distDir, "SHA256SUMS.txt"), "utf8");
    assert.equal(
      sumsText,
      manifest.files.map((entry) => `${entry.sha256}  ${entry.path}`).join("\n") + "\n"
    );

    const signatureDoc = JSON.parse(fs.readFileSync(path.join(distDir, "release-manifest.sig"), "utf8"));
    assert.equal(signatureDoc.schema, "prismseal-release-signature/v1");
    assert.equal(signatureDoc.algorithm, "ed25519");
    assert.match(signatureDoc.keyFingerprint, /^[0-9a-f]{64}$/);
    assert.equal(signatureDoc.keyFingerprint, sha256(publicKey.export({ type: "spki", format: "der" })));
    for (const name of [...Object.keys(files), "release-manifest.json", "release-manifest.sig", "SHA256SUMS.txt"]) {
      const content = fs.readFileSync(path.join(distDir, ...name.split("/")));
      assert.equal(content.includes("PRIVATE KEY"), false, name + " must not contain private key material");
      assert.equal(content.includes("BEGIN PRIVATE"), false);
    }

    const verifyRun = runScript("verify-release.mjs", [
      "--dir", distDir,
      "--public-key", publicKeyPath,
      "--require-signature"
    ]);
    assert.equal(verifyRun.status, 0, verifyRun.stderr);
    assert.match(verifyRun.stdout, /Ed25519 signature verified/);
    assert.match(verifyRun.stdout, new RegExp(`version ${packageJson.version.replace(/\./g, "\\.")}`));

    const outDir = path.join(temp, "release");
    const packageRun = runScript("package-release.mjs", ["--dir", distDir, "--out", outDir]);
    assert.equal(packageRun.status, 0, packageRun.stderr);
    const zipPath = path.join(outDir, `prismseal-v${packageJson.version}.zip`);
    const checksumPath = zipPath + ".sha256";
    assert.equal(fs.existsSync(zipPath), true);
    assert.equal(fs.existsSync(checksumPath), true);
    const zipBytes = fs.readFileSync(zipPath);
    assert.equal(zipBytes[0], 0x50);
    assert.equal(zipBytes[1], 0x4b);
    const zipHash = sha256(zipBytes);
    assert.equal(fs.readFileSync(checksumPath, "utf8"), `${zipHash}  prismseal-v${packageJson.version}.zip\n`);
    assert.equal(zipBytes.includes(Buffer.from("release-manifest.json")), true);
    assert.equal(zipBytes.includes(Buffer.from("release-manifest.sig")), true);
    assert.equal(zipBytes.includes(Buffer.from("shared/tri-color-core.js")), true);

    const repeatRun = runScript("package-release.mjs", ["--dir", distDir, "--out", outDir]);
    assert.equal(repeatRun.status, 0, repeatRun.stderr);
    assert.equal(sha256(fs.readFileSync(zipPath)), zipHash, "packaging must be reproducible for identical dist");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("release verification rejects tampering, wrong keys, extra files, and missing signatures", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-release-neg-"));
  try {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
    const other = crypto.generateKeyPairSync("ed25519");
    const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });
    const publicKeyPath = path.join(temp, "public-key.pem");
    const otherPublicKeyPath = path.join(temp, "other-public-key.pem");
    fs.writeFileSync(publicKeyPath, publicKey.export({ type: "spki", format: "pem" }), "utf8");
    fs.writeFileSync(otherPublicKeyPath, other.publicKey.export({ type: "spki", format: "pem" }), "utf8");

    const signedDir = path.join(temp, "signed");
    writeDist(signedDir, { "index.html": "<h1>ok</h1>", "nested/data.txt": "payload" });
    const manifestRun = runScript("release-manifest.mjs", ["--dir", signedDir], {
      env: { ...baseEnv, PRISMSEAL_SIGNING_KEY: privatePem, PRISMSEAL_REQUIRE_SIGNATURE: "1" }
    });
    assert.equal(manifestRun.status, 0, manifestRun.stderr);

    const verifyArgs = ["--dir", signedDir, "--public-key", publicKeyPath, "--require-signature"];
    assert.equal(runScript("verify-release.mjs", verifyArgs).status, 0);

    // Wrong public key.
    const wrongKey = runScript("verify-release.mjs", [
      "--dir", signedDir, "--public-key", otherPublicKeyPath, "--require-signature"
    ]);
    assert.notEqual(wrongKey.status, 0);
    assert.match(wrongKey.stderr, /fingerprint mismatch/);

    // Missing public key with --require-signature.
    const noKey = runScript("verify-release.mjs", ["--dir", signedDir, "--require-signature"]);
    assert.notEqual(noKey.status, 0);
    assert.match(noKey.stderr, /needs --public-key/);

    // Tampered file content.
    const tamperedDir = path.join(temp, "tampered");
    fs.cpSync(signedDir, tamperedDir, { recursive: true });
    fs.writeFileSync(path.join(tamperedDir, "index.html"), "<h1>tampered</h1>", "utf8");
    const tampered = runScript("verify-release.mjs", [
      "--dir", tamperedDir, "--public-key", publicKeyPath, "--require-signature"
    ]);
    assert.notEqual(tampered.status, 0);
    assert.match(tampered.stderr, /sha256 mismatch|size mismatch/);

    // Extra file.
    const extraDir = path.join(temp, "extra");
    fs.cpSync(signedDir, extraDir, { recursive: true });
    fs.writeFileSync(path.join(extraDir, "extra.txt"), "unexpected", "utf8");
    const extra = runScript("verify-release.mjs", [
      "--dir", extraDir, "--public-key", publicKeyPath, "--require-signature"
    ]);
    assert.notEqual(extra.status, 0);
    assert.match(extra.stderr, /extra file not listed in manifest/);

    // Tampered manifest breaks the signature even when files still match.
    const signedManifestPath = path.join(signedDir, "release-manifest.json");
    const originalManifestText = fs.readFileSync(signedManifestPath, "utf8");
    const modifiedManifest = JSON.parse(originalManifestText);
    modifiedManifest.builtAt = new Date(0).toISOString();
    fs.writeFileSync(signedManifestPath, JSON.stringify(modifiedManifest, null, 2) + "\n", "utf8");
    const badSignature = runScript("verify-release.mjs", verifyArgs);
    assert.notEqual(badSignature.status, 0);
    assert.match(badSignature.stderr, /signature verification FAILED/);
    fs.writeFileSync(signedManifestPath, originalManifestText, "utf8");

    // Tampered SHA256SUMS.txt.
    const sumsPath = path.join(signedDir, "SHA256SUMS.txt");
    const originalSums = fs.readFileSync(sumsPath, "utf8");
    fs.writeFileSync(sumsPath, originalSums.replace(/^[0-9a-f]/, (char) => (char === "0" ? "1" : "0")), "utf8");
    const badSums = runScript("verify-release.mjs", verifyArgs);
    assert.notEqual(badSums.status, 0);
    assert.match(badSums.stderr, /does not match the manifest/);
    fs.writeFileSync(sumsPath, originalSums, "utf8");
    assert.equal(runScript("verify-release.mjs", verifyArgs).status, 0);

    // Missing signature: strict fails, default warns.
    const unsignedDir = path.join(temp, "unsigned");
    writeDist(unsignedDir, { "index.html": "<h1>unsigned</h1>" });
    const requireUnsigned = runScript("release-manifest.mjs", ["--dir", unsignedDir], {
      env: { ...baseEnv, PRISMSEAL_REQUIRE_SIGNATURE: "1" }
    });
    assert.notEqual(requireUnsigned.status, 0);
    assert.match(requireUnsigned.stderr, /PRISMSEAL_SIGNING_KEY is not set/);

    const unsignedRun = runScript("release-manifest.mjs", ["--dir", unsignedDir]);
    assert.equal(unsignedRun.status, 0, unsignedRun.stderr);
    assert.match(unsignedRun.stderr, /skipping manifest signature/);
    assert.equal(fs.existsSync(path.join(unsignedDir, "release-manifest.sig")), false);

    const verifyUnsigned = runScript("verify-release.mjs", ["--dir", unsignedDir]);
    assert.equal(verifyUnsigned.status, 0, verifyUnsigned.stderr);
    assert.match(verifyUnsigned.stdout, /unsigned manifest/);
    const verifyUnsignedStrict = runScript("verify-release.mjs", [
      "--dir", unsignedDir, "--public-key", publicKeyPath, "--require-signature"
    ]);
    assert.notEqual(verifyUnsignedStrict.status, 0);
    assert.match(verifyUnsignedStrict.stderr, /Signature required/);

    // Manifest version mismatch is rejected.
    const wrongVersion = runScript("verify-release.mjs", [
      "--dir", signedDir, "--public-key", publicKeyPath, "--require-signature"
    ]);
    assert.equal(wrongVersion.status, 0);
    const manifestPath = path.join(signedDir, "release-manifest.json");
    const versionManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    versionManifest.version = "0.0.0-test";
    fs.writeFileSync(manifestPath, JSON.stringify(versionManifest, null, 2) + "\n", "utf8");
    const versionMismatch = runScript("verify-release.mjs", [
      "--dir", signedDir, "--public-key", publicKeyPath
    ]);
    assert.notEqual(versionMismatch.status, 0);
    assert.match(versionMismatch.stderr, /does not match package\.json version/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
