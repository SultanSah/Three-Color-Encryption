#!/usr/bin/env node
// Verify a dist/ release artifact against release-manifest.json, SHA256SUMS.txt,
// and (when present, or required) the detached Ed25519 signature. No network.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(__filename), "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));

const MANIFEST_FILE = "release-manifest.json";
const SIGNATURE_FILE = "release-manifest.sig";
const SUMS_FILE = "SHA256SUMS.txt";
const MANIFEST_SCHEMA = "prismseal-release-manifest/v1";
const SIGNATURE_SCHEMA = "prismseal-release-signature/v1";
const RESERVED_FILES = new Set([MANIFEST_FILE, SIGNATURE_FILE, SUMS_FILE]);

const USAGE = "Usage: node scripts/verify-release.mjs [--dir dist] [--public-key release/public-key.pem] [--require-signature]";

function parseArgs(argv) {
  const options = { dir: "dist", publicKey: null, requireSignature: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--require-signature") {
      options.requireSignature = true;
    } else if (arg === "--dir" || arg === "--public-key") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`${arg} requires a value.`);
      }
      if (arg === "--dir") options.dir = value;
      else options.publicKey = value;
      index += 1;
    } else if (arg.startsWith("--dir=")) {
      const value = arg.slice("--dir=".length);
      if (!value) throw new Error("--dir requires a value.");
      options.dir = value;
    } else if (arg.startsWith("--public-key=")) {
      const value = arg.slice("--public-key=".length);
      if (!value) throw new Error("--public-key requires a value.");
      options.publicKey = value;
    } else {
      throw new Error(`Unknown argument: ${arg}\n${USAGE}`);
    }
  }
  return options;
}

function sha256Hex(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function assertSafeManifestPath(relPath, where) {
  if (typeof relPath !== "string" || relPath.length === 0) {
    throw new Error(`${where} has a missing or empty path.`);
  }
  if (/[\u0000-\u001f]/.test(relPath)) {
    throw new Error(`${where} path contains control characters.`);
  }
  if (relPath.includes("\\")) {
    throw new Error(`${where} path must use POSIX separators ("/"): ${JSON.stringify(relPath)}`);
  }
  if (relPath.startsWith("/") || relPath.includes(":")) {
    throw new Error(`${where} path must be relative and cannot start with "/" or contain ":": ${JSON.stringify(relPath)}`);
  }
  for (const segment of relPath.split("/")) {
    if (segment === "" || segment === "." || segment === "..") {
      throw new Error(`${where} contains an unsafe path segment: ${JSON.stringify(relPath)}`);
    }
  }
}

function resolveInside(baseDir, relPath) {
  const target = path.resolve(baseDir, ...relPath.split("/"));
  const rel = path.relative(baseDir, target);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Manifest path escapes the release directory: ${relPath}`);
  }
  return target;
}

function validateManifest(manifest, expectedVersion) {
  if (manifest === null || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error(`${MANIFEST_FILE} must contain a JSON object.`);
  }
  if (manifest.schema !== MANIFEST_SCHEMA) {
    throw new Error(`Unsupported manifest schema: ${JSON.stringify(manifest.schema)} (expected "${MANIFEST_SCHEMA}").`);
  }
  if (manifest.name !== "prismseal") {
    throw new Error(`Unexpected manifest name: ${JSON.stringify(manifest.name)} (expected "prismseal").`);
  }
  if (typeof manifest.version !== "string" || manifest.version.length === 0) {
    throw new Error("Manifest version must be a non-empty string.");
  }
  if (manifest.version !== expectedVersion) {
    throw new Error(`Manifest version "${manifest.version}" does not match package.json version "${expectedVersion}". Check out the release tag that matches this artifact.`);
  }
  if (typeof manifest.gitCommit !== "string") {
    throw new Error("Manifest gitCommit must be a string.");
  }
  if (typeof manifest.builtAt !== "string" || Number.isNaN(Date.parse(manifest.builtAt))) {
    throw new Error("Manifest builtAt must be an ISO-8601 timestamp string.");
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error("Manifest files must be a non-empty array.");
  }

  const seen = new Set();
  const entries = [];
  for (let index = 0; index < manifest.files.length; index += 1) {
    const entry = manifest.files[index];
    const where = `files[${index}]`;
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`${where} must be an object.`);
    }
    const { path: relPath, bytes, sha256 } = entry;
    assertSafeManifestPath(relPath, where);
    if (RESERVED_FILES.has(relPath)) {
      throw new Error(`${where} must not list reserved release metadata file "${relPath}".`);
    }
    if (seen.has(relPath)) {
      throw new Error(`${where} duplicates manifest path "${relPath}".`);
    }
    if (!Number.isSafeInteger(bytes) || bytes < 0) {
      throw new Error(`${where} has an invalid byte size for "${relPath}".`);
    }
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) {
      throw new Error(`${where} has an invalid sha256 for "${relPath}" (expected 64 lowercase hex characters).`);
    }
    seen.add(relPath);
    entries.push({ path: relPath, bytes, sha256 });
  }
  return entries;
}

function listAllFiles(baseDir) {
  const files = [];
  const walk = (dir, prefix) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`Refusing to follow symbolic link in release directory: ${rel}`);
      }
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        files.push({ path: rel, full });
      } else {
        throw new Error(`Unsupported file type in release directory: ${rel}`);
      }
    }
  };
  walk(baseDir, "");
  files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return files;
}

function loadPublicKey(publicKeyArg) {
  const keyPath = path.resolve(process.cwd(), publicKeyArg);
  let pem;
  try {
    pem = fs.readFileSync(keyPath, "utf8");
  } catch (error) {
    throw new Error(`Public key file could not be read: ${keyPath} (${error.code || error.message})`);
  }
  if (/PRIVATE KEY/.test(pem)) {
    throw new Error(`--public-key must point to a public key, not a private key: ${keyPath}`);
  }
  let publicKey;
  try {
    publicKey = crypto.createPublicKey(pem);
  } catch {
    throw new Error(`Not a valid PEM public key: ${keyPath}`);
  }
  if (publicKey.asymmetricKeyType !== "ed25519") {
    throw new Error(`Public key must be Ed25519 (got ${publicKey.asymmetricKeyType || "unknown"}): ${keyPath}`);
  }
  const fingerprint = crypto
    .createHash("sha256")
    .update(publicKey.export({ type: "spki", format: "der" }))
    .digest("hex");
  return { publicKey, fingerprint, keyPath };
}

function verifySignature({ distDir, manifestBuffer, publicKeyInfo, requireSignature }) {
  const signaturePath = path.join(distDir, SIGNATURE_FILE);
  if (!fs.existsSync(signaturePath)) {
    if (requireSignature) {
      throw new Error(`Signature required but ${signaturePath} is missing. Run "node scripts/release-manifest.mjs" with PRISMSEAL_SIGNING_KEY set and package the signed manifest.`);
    }
    console.warn(`WARNING: ${SIGNATURE_FILE} not found; manifest is unsigned. Signature verification skipped (pass --require-signature to make this fatal).`);
    return null;
  }
  if (!publicKeyInfo) {
    throw new Error(`${SIGNATURE_FILE} is present but --public-key was not provided. Pass --public-key release/public-key.pem.`);
  }

  let signatureRaw;
  try {
    signatureRaw = fs.readFileSync(signaturePath, "utf8");
  } catch (error) {
    throw new Error(`${SIGNATURE_FILE} could not be read: ${error.message}`);
  }
  let signatureDoc;
  try {
    signatureDoc = JSON.parse(signatureRaw);
  } catch (error) {
    throw new Error(`${SIGNATURE_FILE} is not valid JSON: ${error.message}`);
  }
  if (signatureDoc === null || typeof signatureDoc !== "object" || Array.isArray(signatureDoc)) {
    throw new Error(`${SIGNATURE_FILE} must contain a JSON object.`);
  }
  if (signatureDoc.schema !== SIGNATURE_SCHEMA) {
    throw new Error(`Unsupported signature schema: ${JSON.stringify(signatureDoc.schema)} (expected "${SIGNATURE_SCHEMA}").`);
  }
  if (signatureDoc.algorithm !== "ed25519") {
    throw new Error(`Unsupported signature algorithm: ${JSON.stringify(signatureDoc.algorithm)} (expected "ed25519").`);
  }
  if (typeof signatureDoc.keyFingerprint !== "string" || !/^[0-9a-f]{64}$/.test(signatureDoc.keyFingerprint)) {
    throw new Error(`${SIGNATURE_FILE} has an invalid keyFingerprint (expected 64 lowercase hex characters).`);
  }
  if (signatureDoc.keyFingerprint !== publicKeyInfo.fingerprint) {
    throw new Error(`Signing key fingerprint mismatch: signature keyFingerprint is ${signatureDoc.keyFingerprint}, but the supplied public key has fingerprint ${publicKeyInfo.fingerprint}. Use the release/public-key.pem from the matching release/tag.`);
  }
  if (typeof signatureDoc.signature !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(signatureDoc.signature)) {
    throw new Error(`${SIGNATURE_FILE} has an invalid base64 signature.`);
  }
  const signatureBytes = Buffer.from(signatureDoc.signature, "base64");
  if (signatureBytes.length !== 64) {
    throw new Error(`${SIGNATURE_FILE} signature must decode to 64 bytes (got ${signatureBytes.length}).`);
  }
  let valid = false;
  try {
    valid = crypto.verify(null, manifestBuffer, publicKeyInfo.publicKey, signatureBytes);
  } catch (error) {
    throw new Error(`Ed25519 signature verification errored: ${error.message}`);
  }
  if (!valid) {
    throw new Error(`Ed25519 signature verification FAILED for ${SIGNATURE_FILE}: ${MANIFEST_FILE} was modified or was signed with a different key.`);
  }
  return { fingerprint: publicKeyInfo.fingerprint };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }
  if (options.requireSignature && !options.publicKey) {
    throw new Error("--require-signature needs --public-key <path> (for example --public-key release/public-key.pem).");
  }

  if (typeof packageJson.version !== "string" || packageJson.version.length === 0) {
    throw new Error("package.json is missing a version string.");
  }

  const distDir = path.resolve(process.cwd(), options.dir);
  let distStat;
  try {
    distStat = fs.statSync(distDir);
  } catch {
    throw new Error(`Release directory not found: ${distDir}. Unzip the release archive into it or pass --dir <path>.`);
  }
  if (!distStat.isDirectory()) {
    throw new Error(`Release path is not a directory: ${distDir}`);
  }

  const manifestPath = path.join(distDir, MANIFEST_FILE);
  let manifestBuffer;
  try {
    manifestBuffer = fs.readFileSync(manifestPath);
  } catch (error) {
    throw new Error(`Manifest not found or unreadable: ${manifestPath} (${error.code || error.message}).`);
  }
  let manifest;
  try {
    manifest = JSON.parse(manifestBuffer.toString("utf8"));
  } catch (error) {
    throw new Error(`${MANIFEST_FILE} is not valid JSON: ${error.message}`);
  }
  const files = validateManifest(manifest, packageJson.version);

  const publicKeyInfo = options.publicKey ? loadPublicKey(options.publicKey) : null;
  const signature = verifySignature({
    distDir,
    manifestBuffer,
    publicKeyInfo,
    requireSignature: options.requireSignature
  });

  const issues = [];
  const manifestPaths = new Set();
  for (const entry of files) {
    manifestPaths.add(entry.path);
    const target = resolveInside(distDir, entry.path);
    let stat;
    try {
      stat = fs.lstatSync(target);
    } catch {
      issues.push(`missing file: ${entry.path}`);
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
      issues.push(`not a regular file: ${entry.path}`);
      continue;
    }
    let data;
    try {
      data = fs.readFileSync(target);
    } catch (error) {
      issues.push(`cannot read ${entry.path}: ${error.message}`);
      continue;
    }
    if (data.length !== entry.bytes) {
      issues.push(`size mismatch for ${entry.path}: manifest ${entry.bytes} bytes, actual ${data.length} bytes`);
    }
    const actualSha256 = sha256Hex(data);
    if (actualSha256 !== entry.sha256) {
      issues.push(`sha256 mismatch for ${entry.path}: manifest ${entry.sha256}, actual ${actualSha256}`);
    }
  }

  const actualFiles = listAllFiles(distDir);
  for (const file of actualFiles) {
    if (manifestPaths.has(file.path) || RESERVED_FILES.has(file.path)) {
      continue;
    }
    issues.push(`extra file not listed in manifest: ${file.path}`);
  }

  const expectedSums = files.map((entry) => `${entry.sha256}  ${entry.path}`).join("\n") + "\n";
  let actualSums = null;
  try {
    actualSums = fs.readFileSync(path.join(distDir, SUMS_FILE), "utf8");
  } catch {
    issues.push(`missing or unreadable ${SUMS_FILE}`);
  }
  if (actualSums !== null && actualSums !== expectedSums) {
    issues.push(`${SUMS_FILE} does not match the manifest exactly (expected ${files.length} sorted "<sha256>  <path>" line(s) derived from the manifest)`);
  }

  if (issues.length > 0) {
    throw new Error(`${issues.length} verification problem(s):\n  - ${issues.join("\n  - ")}`);
  }

  if (signature) {
    console.log(`Release verification OK: ${files.length} file(s), version ${manifest.version}, Ed25519 signature verified (key fingerprint ${signature.fingerprint}).`);
  } else {
    console.log(`Release verification OK: ${files.length} file(s), version ${manifest.version}, no signature present (unsigned manifest).`);
  }
}

try {
  main();
} catch (error) {
  console.error(`Release verification FAILED: ${error.message}`);
  process.exit(1);
}
