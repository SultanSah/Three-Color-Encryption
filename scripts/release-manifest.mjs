#!/usr/bin/env node
// Build dist/release-manifest.json, dist/SHA256SUMS.txt, and (when
// PRISMSEAL_SIGNING_KEY is set) a detached Ed25519 signature over the exact
// manifest bytes. See release/README.md for the provenance model.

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

const USAGE = "Usage: node scripts/release-manifest.mjs [--dir dist]";

function parseArgs(argv) {
  const options = { dir: "dist", help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--dir") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error("--dir requires a value.");
      }
      options.dir = value;
      index += 1;
    } else if (arg.startsWith("--dir=")) {
      const value = arg.slice("--dir=".length);
      if (!value) {
        throw new Error("--dir requires a value.");
      }
      options.dir = value;
    } else {
      throw new Error(`Unknown argument: ${arg}\n${USAGE}`);
    }
  }
  return options;
}

function displayPath(target) {
  const rel = path.relative(process.cwd(), target);
  return rel === "" ? target : rel;
}

function sha256Hex(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function listReleaseFiles(baseDir) {
  const files = [];
  const walk = (dir, prefix) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`Refusing to include symbolic link in release directory: ${rel}`);
      }
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        if (rel.includes("\\")) {
          throw new Error(`Unsupported file name containing a backslash: ${JSON.stringify(rel)}`);
        }
        if (!RESERVED_FILES.has(rel)) {
          files.push({ path: rel, full });
        }
      } else {
        throw new Error(`Unsupported file type in release directory: ${rel}`);
      }
    }
  };
  walk(baseDir, "");
  files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return files;
}

function loadSigningKey(rawValue) {
  const value = rawValue.trim();
  let pem;
  if (value.includes("BEGIN")) {
    pem = value;
  } else {
    const keyPath = path.resolve(process.cwd(), value);
    if (!fs.existsSync(keyPath)) {
      throw new Error(`PRISMSEAL_SIGNING_KEY looks like a file path, but the file does not exist: ${keyPath}`);
    }
    try {
      pem = fs.readFileSync(keyPath, "utf8");
    } catch (error) {
      throw new Error(`PRISMSEAL_SIGNING_KEY file could not be read: ${keyPath} (${error.code || error.message})`);
    }
  }

  let key;
  try {
    key = crypto.createPrivateKey(pem);
  } catch {
    // Never echo the key material or the parser's view of it.
    throw new Error("PRISMSEAL_SIGNING_KEY could not be parsed as a PEM private key. Provide the Ed25519 private key as PEM text (containing BEGIN) or as a path to a readable key file.");
  }
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error(`PRISMSEAL_SIGNING_KEY must be an Ed25519 private key (got ${key.asymmetricKeyType || "unknown"}).`);
  }
  return key;
}

function signManifestText(manifestText, privateKey) {
  const messageBytes = Buffer.from(manifestText, "utf8");
  const signature = crypto.sign(null, messageBytes, privateKey);
  const publicKey = crypto.createPublicKey(privateKey);
  const keyFingerprint = crypto
    .createHash("sha256")
    .update(publicKey.export({ type: "spki", format: "der" }))
    .digest("hex");
  const signatureDocument = {
    schema: SIGNATURE_SCHEMA,
    algorithm: "ed25519",
    keyFingerprint,
    signature: signature.toString("base64")
  };
  const verified = crypto.verify(
    null,
    messageBytes,
    publicKey,
    Buffer.from(signatureDocument.signature, "base64")
  );
  if (!verified) {
    throw new Error("Self-check failed: the generated Ed25519 signature does not verify against the derived public key.");
  }
  return { signatureDocument, keyFingerprint };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  if (typeof packageJson.version !== "string" || packageJson.version.length === 0) {
    throw new Error("package.json is missing a version string.");
  }

  const distDir = path.resolve(process.cwd(), options.dir);
  let distStat;
  try {
    distStat = fs.statSync(distDir);
  } catch {
    throw new Error(`Release directory not found: ${distDir}. Run "npm run build" first.`);
  }
  if (!distStat.isDirectory()) {
    throw new Error(`Release path is not a directory: ${distDir}`);
  }

  const files = listReleaseFiles(distDir);
  if (files.length === 0) {
    throw new Error(`No release files found in ${distDir}. Run "npm run build" first.`);
  }

  const manifestEntries = files.map((file) => {
    const bytes = fs.readFileSync(file.full);
    return { path: file.path, bytes: bytes.length, sha256: sha256Hex(bytes) };
  });

  const manifest = {
    schema: MANIFEST_SCHEMA,
    name: "prismseal",
    version: packageJson.version,
    gitCommit: process.env.GITHUB_SHA || process.env.PRISMSEAL_GIT_COMMIT || "",
    builtAt: new Date().toISOString(),
    files: manifestEntries
  };
  const manifestText = JSON.stringify(manifest, null, 2) + "\n";
  const sumsText = manifestEntries.map((entry) => `${entry.sha256}  ${entry.path}`).join("\n") + "\n";

  const signingKeyValue = process.env.PRISMSEAL_SIGNING_KEY ?? "";
  const requireSignature = process.env.PRISMSEAL_REQUIRE_SIGNATURE === "1";
  let signatureText = null;
  let keyFingerprint = "";

  if (signingKeyValue.trim() === "") {
    if (requireSignature) {
      throw new Error("PRISMSEAL_SIGNING_KEY is not set but PRISMSEAL_REQUIRE_SIGNATURE=1; refusing to produce an unsigned release.");
    }
    console.warn("WARNING: PRISMSEAL_SIGNING_KEY is not set; skipping manifest signature (unsigned release). Set PRISMSEAL_REQUIRE_SIGNATURE=1 to make this an error.");
  } else {
    const privateKey = loadSigningKey(signingKeyValue);
    const { signatureDocument, keyFingerprint: fingerprint } = signManifestText(manifestText, privateKey);
    signatureText = JSON.stringify(signatureDocument, null, 2) + "\n";
    keyFingerprint = fingerprint;
  }

  const manifestPath = path.join(distDir, MANIFEST_FILE);
  const sumsPath = path.join(distDir, SUMS_FILE);
  const signaturePath = path.join(distDir, SIGNATURE_FILE);

  fs.writeFileSync(manifestPath, manifestText, "utf8");
  fs.writeFileSync(sumsPath, sumsText, "utf8");
  if (signatureText !== null) {
    fs.writeFileSync(signaturePath, signatureText, "utf8");
  } else if (fs.existsSync(signaturePath)) {
    // A stale signature from a previous run would no longer match this manifest.
    fs.rmSync(signaturePath, { force: true });
    console.warn(`Removed stale signature: ${displayPath(signaturePath)}`);
  }

  const signed = signatureText !== null;
  console.log(`Release manifest: ${manifestEntries.length} file(s), version ${manifest.version}, signed ${signed}, manifest ${displayPath(manifestPath)}`);
  if (signed) {
    console.log(`Ed25519 key fingerprint (sha256 of SPKI DER): ${keyFingerprint}`);
  }
}

try {
  main();
} catch (error) {
  console.error(`release-manifest failed: ${error.message}`);
  process.exit(1);
}
