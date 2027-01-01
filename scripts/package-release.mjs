#!/usr/bin/env node
// Package every file in dist/ (including release-manifest.json,
// release-manifest.sig when present, and SHA256SUMS.txt) into
// release/prismseal-v<version>.zip and write its .sha256 sidecar.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createZipBytes } from "../shared/tri-color-core.js";

const __filename = fileURLToPath(import.meta.url);
const rootDir = path.resolve(path.dirname(__filename), "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));

const MANIFEST_FILE = "release-manifest.json";
const SIGNATURE_FILE = "release-manifest.sig";
const SUMS_FILE = "SHA256SUMS.txt";

// Fixed local-time DOS epoch keeps ZIP bytes reproducible for identical dist
// contents regardless of when or in which timezone packaging runs.
const FIXED_ZIP_DATE = new Date(1980, 0, 1, 0, 0, 0);

const USAGE = "Usage: node scripts/package-release.mjs [--dir dist] [--out release]";

function parseArgs(argv) {
  const options = { dir: "dist", out: "release", help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--dir" || arg === "--out") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`${arg} requires a value.`);
      }
      if (arg === "--dir") options.dir = value;
      else options.out = value;
      index += 1;
    } else if (arg.startsWith("--dir=")) {
      const value = arg.slice("--dir=".length);
      if (!value) throw new Error("--dir requires a value.");
      options.dir = value;
    } else if (arg.startsWith("--out=")) {
      const value = arg.slice("--out=".length);
      if (!value) throw new Error("--out requires a value.");
      options.out = value;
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

function listAllFiles(baseDir) {
  const files = [];
  const walk = (dir, prefix) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`Refusing to package symbolic link: ${rel}`);
      }
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        files.push({ path: rel, full });
      } else {
        throw new Error(`Unsupported file type in dist directory: ${rel}`);
      }
    }
  };
  walk(baseDir, "");
  files.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return files;
}

function writeFileAtomic(targetPath, data) {
  const dir = path.dirname(targetPath);
  const tempPath = path.join(
    dir,
    `.${path.basename(targetPath)}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`
  );
  try {
    fs.writeFileSync(tempPath, data);
    fs.renameSync(tempPath, targetPath);
  } catch (error) {
    try {
      fs.rmSync(tempPath, { force: true });
    } catch {
      // Best-effort temp cleanup; surface the original error.
    }
    throw error;
  }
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
    throw new Error(`Release directory not found: ${distDir}. Run "npm run build" and generate the manifest first.`);
  }
  if (!distStat.isDirectory()) {
    throw new Error(`Release path is not a directory: ${distDir}`);
  }

  const manifestPath = path.join(distDir, MANIFEST_FILE);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`${MANIFEST_FILE} not found in ${displayPath(distDir)}. Run "node scripts/release-manifest.mjs" before packaging.`);
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(`${MANIFEST_FILE} is not valid JSON: ${error.message}`);
  }
  if (manifest.version !== packageJson.version) {
    throw new Error(`Manifest version "${manifest.version}" does not match package.json version "${packageJson.version}". Re-run "node scripts/release-manifest.mjs" before packaging.`);
  }
  if (!fs.existsSync(path.join(distDir, SUMS_FILE))) {
    throw new Error(`${SUMS_FILE} not found in ${displayPath(distDir)}. Run "node scripts/release-manifest.mjs" before packaging.`);
  }
  const hasSignature = fs.existsSync(path.join(distDir, SIGNATURE_FILE));
  if (!hasSignature) {
    console.warn(`WARNING: ${SIGNATURE_FILE} not found in ${displayPath(distDir)}; packaging an unsigned release.`);
  }

  const files = listAllFiles(distDir);
  if (files.length === 0) {
    throw new Error(`No files found to package in ${displayPath(distDir)}.`);
  }

  const entries = files.map((file) => ({
    name: file.path,
    content: fs.readFileSync(file.full),
    date: FIXED_ZIP_DATE
  }));

  let zipBytes;
  try {
    zipBytes = createZipBytes(entries);
  } catch (error) {
    throw new Error(`ZIP packaging failed: ${error.message}`);
  }
  const zipBuffer = Buffer.from(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const zipSha256 = sha256Hex(zipBuffer);

  const outDir = path.resolve(process.cwd(), options.out);
  fs.mkdirSync(outDir, { recursive: true });
  const zipName = `prismseal-v${packageJson.version}.zip`;
  const zipPath = path.join(outDir, zipName);
  const checksumPath = path.join(outDir, `${zipName}.sha256`);
  const checksumText = `${zipSha256}  ${zipName}\n`;

  try {
    writeFileAtomic(zipPath, zipBuffer);
    writeFileAtomic(checksumPath, checksumText);
  } catch (error) {
    throw new Error(`Could not write release archive to ${outDir}: ${error.message}`);
  }

  console.log(`Release package: ${displayPath(zipPath)}`);
  console.log(`Entries: ${entries.length} | Bytes: ${zipBuffer.length} | SHA-256: ${zipSha256}`);
  console.log(`Checksum file: ${displayPath(checksumPath)}`);
}

try {
  main();
} catch (error) {
  console.error(`package-release failed: ${error.message}`);
  process.exit(1);
}
