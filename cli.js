#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  MAX_FILE_BYTES,
  MAX_FILE_CONTAINER_BYTES,
  MAX_PACKET_BYTES,
  MAX_SOURCE_BYTES,
  TRI_COLOR_FILE_VERSION,
  buildBatchExportEntries,
  buildBatchZipBytes,
  buildExportPage,
  decryptCollection,
  decryptFileBytes,
  encryptBatchText,
  encryptFileBytes,
  encryptPacket,
  migrateCollection,
  parseDecryptSource
} from "./shared/tri-color-core.js";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BOOLEAN_OPTIONS = new Set(["help", "stdin", "force"]);
const VALUE_OPTIONS = new Set([
  "color", "colors", "text", "text-file", "title", "format", "iterations",
  "out", "html-out", "input-file", "input", "prefix", "pages-dir", "zip-out", "mime"
]);
const packageJson = JSON.parse(
  fs.readFileSync(path.join(__dirname, "package.json"), "utf8")
);

const MIME_BY_EXTENSION = {
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json",
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".xml": "application/xml",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4"
};

function printUsage() {
  console.log(`Three-Color-Encryption CLI (PrismSeal ${packageJson.version})

Usage:
  node cli.js help
  node cli.js version
  node cli.js encrypt --color <hex> --color <hex> --color <hex> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--format v1|v2] [--iterations <n>] [--out <packet.json>] [--html-out <page.html>] [--force]
  node cli.js batch --color <hex> --color <hex> --color <hex> (--text <text> | --input-file <file> | --stdin) [--prefix <title>] [--format v1|v2] [--iterations <n>] [--out <batch.json>] [--pages-dir <dir>] [--zip-out <batch.zip>] [--force]
  node cli.js decrypt --color <hex> --color <hex> --color <hex> (--input <json> | --input-file <file> | --stdin)
  node cli.js migrate --color <hex> --color <hex> --color <hex> (--input <json> | --input-file <file> | --stdin) [--prefix <title>] [--iterations <n>] [--out <packet-or-batch.json>] [--html-out <page.html>] [--pages-dir <dir>] [--zip-out <batch.zip>] [--force]
  node cli.js encrypt-file --color <hex> --color <hex> --color <hex> --input-file <file> --out <file.pseal> [--title <title>] [--mime <type>] [--iterations <n>] [--force]
  node cli.js decrypt-file --color <hex> --color <hex> --color <hex> --input-file <file.pseal> --out <file> [--force]

Notes:
  - Repeat --color three times, or use --colors "#FF0033,#00C853,#2979FF".
  - v2 is the default and recommended packet format. v1 is legacy decrypt-compatible only; use --format v1 only for deliberate compatibility tests.
  - --iterations applies to v2 only and must be between 600000 and 2000000 (default: 600000).
  - encrypt and batch write packet/batch JSON to stdout; decrypt writes structured JSON to stdout.
  - v2 batches are limited to 50 items and 32,000,000 combined PBKDF2 iterations (legacy v1: 200 items / 50,000,000 iterations).
  - migrate re-encrypts legacy v1 packets, batches, or exported pages as v2. v2 input is verified and reused unless --force is given. Legacy batches over 50 items are split into multiple v2 envelope parts (file outputs use .part-N suffixes).
  - encrypt-file / decrypt-file accept files up to 64 MiB. File metadata is encrypted inside the .pseal payload.
  - All commands refuse to overwrite existing outputs unless --force is supplied.
  - Use --stdin to stream text input directly from a pipeline.
`);
}

function parseArgv(argv) {
  const args = argv.slice(2);
  const command = args[0];
  const options = {};
  const positionals = [];

  for (let index = 1; index < args.length; index += 1) {
    const token = args[index];

    if (token === "--") {
      positionals.push(...args.slice(index + 1));
      break;
    }

    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }

    const withoutPrefix = token.slice(2);
    if (withoutPrefix.includes("=")) {
      const [key, ...rest] = withoutPrefix.split("=");
      pushOption(options, key, rest.join("="));
      continue;
    }

    const next = args[index + 1];
    if (!next || next.startsWith("--")) {
      pushOption(options, withoutPrefix, true);
      continue;
    }

    pushOption(options, withoutPrefix, next);
    index += 1;
  }

  for (const [key, value] of Object.entries(options)) {
    const values = Array.isArray(value) ? value : [value];
    if (BOOLEAN_OPTIONS.has(key)) {
      if (values.some((item) => item !== true && item !== "true" && item !== "false")) {
        throw new Error("Option --" + key + " does not take a value.");
      }
      continue;
    }
    if (!VALUE_OPTIONS.has(key)) {
      throw new Error("Unknown option: --" + key);
    }
    if (values.some((item) => typeof item !== "string")) {
      throw new Error("Option --" + key + " requires a value.");
    }
  }

  return {
    command,
    options,
    positionals
  };
}

function pushOption(store, key, value) {
  if (Object.hasOwn(store, key)) {
    const previous = store[key];
    store[key] = Array.isArray(previous) ? [...previous, value] : [previous, value];
    return;
  }

  store[key] = value;
}

function getOption(options, key) {
  const value = options[key];
  return Array.isArray(value) ? value[value.length - 1] : value;
}

function getOptionList(options, key) {
  const value = options[key];
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function getStringOption(options, key) {
  const value = getOption(options, key);
  return typeof value === "string" ? value : undefined;
}

function getBooleanOption(options, key) {
  const value = getOption(options, key);
  return value === true || value === "true";
}

function resolveColors(options) {
  const repeated = getOptionList(options, "color").map(String);
  const combined = getOption(options, "colors");
  if (combined && combined !== true) {
    repeated.push(...String(combined).split(",").map((item) => item.trim()).filter(Boolean));
  }

  if (repeated.length !== 3) {
    throw new Error("Provide exactly three colors with --color or --colors.");
  }

  return repeated;
}

function resolveFormat(options) {
  const format = getStringOption(options, "format");
  if (format === undefined || format === "v2") {
    return "v2";
  }
  if (format === "v1") {
    return "v1";
  }
  throw new Error("--format must be either v1 or v2.");
}

function parseIterationsOption(options) {
  const raw = getOption(options, "iterations");
  if (raw === undefined) {
    return undefined;
  }
  if (raw === true) {
    throw new Error("--iterations requires a numeric value.");
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new Error("--iterations must be an integer.");
  }
  return value;
}

function resolvePathFromCwd(targetPath) {
  return path.resolve(process.cwd(), String(targetPath));
}

function ensureParentDirectory(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function writeTextFile(targetPath, content, { force = true } = {}) {
  const resolvedPath = resolvePathFromCwd(targetPath);
  ensureParentDirectory(resolvedPath);
  try {
    fs.writeFileSync(resolvedPath, content, { encoding: "utf8", flag: force ? "w" : "wx" });
  } catch (error) {
    if (error && error.code === "EEXIST") {
      throw new Error("Output already exists: " + resolvedPath + " (use --force to overwrite).");
    }
    throw error;
  }
  return resolvedPath;
}

function writeBinaryFile(targetPath, content, { force = true } = {}) {
  const resolvedPath = resolvePathFromCwd(targetPath);
  ensureParentDirectory(resolvedPath);
  try {
    fs.writeFileSync(resolvedPath, content, { flag: force ? "w" : "wx" });
  } catch (error) {
    if (error && error.code === "EEXIST") {
      throw new Error("Output already exists: " + resolvedPath + " (use --force to overwrite).");
    }
    throw error;
  }
  return resolvedPath;
}

function readBinaryFile(targetPath, label, maxBytes) {
  if (!targetPath || targetPath === true) {
    throw new Error("Provide " + label + ".");
  }
  const resolvedPath = resolvePathFromCwd(targetPath);
  const size = fs.statSync(resolvedPath).size;
  if (size > maxBytes) {
    throw new Error(label + " exceeds the size limit of " + maxBytes + " bytes.");
  }
  return fs.readFileSync(resolvedPath);
}

async function readStdin(maxBytes) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of process.stdin) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) {
      throw new Error("Standard input exceeds the size limit of " + maxBytes + " bytes.");
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readTextSource(options, spec, maxBytes = MAX_SOURCE_BYTES) {
  const inlineValue = getOption(options, spec.inlineKey);
  if (typeof inlineValue === "string") {
    if (Buffer.byteLength(inlineValue, "utf8") > maxBytes) {
      throw new Error("Inline input exceeds the size limit of " + maxBytes + " bytes.");
    }
    return inlineValue;
  }

  const fileValue = getOption(options, spec.fileKey);
  if (typeof fileValue === "string") {
    const resolvedPath = resolvePathFromCwd(fileValue);
    const size = fs.statSync(resolvedPath).size;
    if (size > maxBytes) {
      throw new Error("Input file exceeds the size limit of " + maxBytes + " bytes.");
    }
    return fs.readFileSync(resolvedPath, "utf8");
  }

  if (getBooleanOption(options, "stdin")) {
    return readStdin(maxBytes);
  }

  throw new Error(spec.errorMessage);
}

function inferMimeType(filename) {
  const extension = path.extname(String(filename || "")).toLowerCase();
  return MIME_BY_EXTENSION[extension] || "application/octet-stream";
}

function pathExists(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

function partOutputPath(basePath, index, total) {
  if (total <= 1) {
    return basePath;
  }
  const parsed = path.parse(basePath);
  return path.join(parsed.dir, parsed.name + ".part-" + (index + 1) + parsed.ext);
}

function writeBatchPages(pagesDir, envelopeOrEnvelopes, { force = true } = {}) {
  const resolvedDir = path.resolve(process.cwd(), String(pagesDir));
  const envelopes = Array.isArray(envelopeOrEnvelopes) ? envelopeOrEnvelopes : [envelopeOrEnvelopes];
  const entries = envelopes.flatMap((envelope) => buildBatchExportEntries(envelope));
  const targets = [];

  for (const entry of entries) {
    const targetPath = path.resolve(resolvedDir, entry.name);
    if (targetPath !== resolvedDir && !targetPath.startsWith(resolvedDir + path.sep)) {
      throw new Error("Refusing to write outside the pages directory: " + entry.name);
    }
    targets.push({ targetPath, content: entry.content });
  }

  const seenTargets = new Set();
  for (const target of targets) {
    if (seenTargets.has(target.targetPath)) {
      throw new Error("Duplicate batch export target: " + target.targetPath);
    }
    seenTargets.add(target.targetPath);
  }

  if (!force) {
    const existing = targets.find((target) => pathExists(target.targetPath));
    if (existing) {
      throw new Error("Output already exists: " + existing.targetPath + " (use --force to overwrite).");
    }
  }

  for (const target of targets) {
    ensureParentDirectory(target.targetPath);
    try {
      fs.writeFileSync(target.targetPath, target.content, {
        encoding: "utf8",
        flag: force ? "w" : "wx"
      });
    } catch (error) {
      if (error && error.code === "EEXIST") {
        throw new Error("Output already exists: " + target.targetPath + " (use --force to overwrite).");
      }
      throw error;
    }
  }

  return resolvedDir;
}

async function runEncrypt(options) {
  const colors = resolveColors(options);
  const format = resolveFormat(options);
  const iterations = parseIterationsOption(options);
  const force = getBooleanOption(options, "force");
  if (format === "v1") {
    if (iterations !== undefined) {
      throw new Error("--iterations is only supported for v2 packets.");
    }
    process.stderr.write("Warning: v1 is legacy and its public metadata weakens the color key. Use v2 for new secrets.\n");
  }
  const plainText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "text-file",
    errorMessage: "Provide plaintext with --text, --text-file, or --stdin."
  }, MAX_PACKET_BYTES);
  const title = getStringOption(options, "title") || "";
  const packet = await encryptPacket(plainText, title, colors, { version: format, iterations });

  const outPath = getOption(options, "out");
  if (typeof outPath === "string") {
    writeTextFile(outPath, JSON.stringify(packet, null, 2) + "\n", { force });
  }

  const htmlOutPath = getOption(options, "html-out");
  if (typeof htmlOutPath === "string") {
    writeTextFile(htmlOutPath, buildExportPage(packet), { force });
  }

  process.stdout.write(JSON.stringify(packet, null, 2) + "\n");
}

async function runBatch(options) {
  const colors = resolveColors(options);
  const format = resolveFormat(options);
  const iterations = parseIterationsOption(options);
  const force = getBooleanOption(options, "force");
  if (format === "v1") {
    if (iterations !== undefined) {
      throw new Error("--iterations is only supported for v2 packets.");
    }
    process.stderr.write("Warning: v1 is legacy and its public metadata weakens the color key. Use v2 for new secrets.\n");
  }
  const rawBatchText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "input-file",
    errorMessage: "Provide batch input with --text, --input-file, or --stdin."
  }, MAX_PACKET_BYTES);
  const prefix = getStringOption(options, "prefix") || "";
  const envelope = await encryptBatchText(rawBatchText, prefix, colors, { version: format, iterations });

  const outPath = getOption(options, "out");
  if (typeof outPath === "string") {
    writeTextFile(outPath, JSON.stringify(envelope, null, 2) + "\n", { force });
  }

  const pagesDir = getOption(options, "pages-dir");
  if (typeof pagesDir === "string") {
    writeBatchPages(pagesDir, envelope, { force });
  }

  const zipOutPath = getOption(options, "zip-out");
  if (typeof zipOutPath === "string") {
    writeBinaryFile(zipOutPath, buildBatchZipBytes(envelope), { force });
  }

  process.stdout.write(JSON.stringify(envelope, null, 2) + "\n");
}

async function runDecrypt(options) {
  const colors = resolveColors(options);
  const rawInput = await readTextSource(options, {
    inlineKey: "input",
    fileKey: "input-file",
    errorMessage: "Provide decrypt input with --input, --input-file, or --stdin."
  }, MAX_SOURCE_BYTES);
  const decryptResult = await decryptCollection(parseDecryptSource(rawInput), colors);
  if (decryptResult.legacy) {
    process.stderr.write("Warning: legacy v1 input decrypted. Use `migrate` to re-encrypt it as v2.\n");
  }

  process.stdout.write(JSON.stringify(decryptResult, null, 2) + "\n");
}

async function runMigrate(options) {
  const colors = resolveColors(options);
  const iterations = parseIterationsOption(options);
  const force = getBooleanOption(options, "force");
  const rawInput = await readTextSource(options, {
    inlineKey: "input",
    fileKey: "input-file",
    errorMessage: "Provide v1 packet, batch, or exported HTML with --input, --input-file, or --stdin."
  }, MAX_SOURCE_BYTES);
  const source = parseDecryptSource(rawInput);
  const migration = await migrateCollection(source, colors, {
    prefix: getStringOption(options, "prefix"),
    iterations,
    force
  });
  const envelopes = migration.kind === "batch"
    ? (Array.isArray(migration.envelopes) && migration.envelopes.length > 0
      ? migration.envelopes
      : [migration.envelope])
    : [];
  const payload = migration.kind === "single"
    ? migration.packet
    : (envelopes.length === 1 ? envelopes[0] : envelopes);

  const outPath = getOption(options, "out");
  if (typeof outPath === "string") {
    if (migration.kind === "single" || envelopes.length === 1) {
      writeTextFile(outPath, JSON.stringify(payload, null, 2) + "\n", { force });
    } else {
      envelopes.forEach((envelope, index) => {
        writeTextFile(
          partOutputPath(outPath, index, envelopes.length),
          JSON.stringify(envelope, null, 2) + "\n",
          { force }
        );
      });
      process.stderr.write("Large legacy batch split into " + envelopes.length + " v2 envelope parts.\n");
    }
  }

  if (migration.kind === "single") {
    const htmlOutPath = getOption(options, "html-out");
    if (typeof htmlOutPath === "string") {
      writeTextFile(htmlOutPath, buildExportPage(migration.packet), { force });
    }
  } else {
    const pagesDir = getOption(options, "pages-dir");
    if (typeof pagesDir === "string") {
      writeBatchPages(pagesDir, envelopes, { force });
    }
    const zipOutPath = getOption(options, "zip-out");
    if (typeof zipOutPath === "string") {
      envelopes.forEach((envelope, index) => {
        writeBinaryFile(
          partOutputPath(zipOutPath, index, envelopes.length),
          buildBatchZipBytes(envelope),
          { force }
        );
      });
    }
  }

  if (migration.reencrypted && String(migration.fromVersion).endsWith("/v1")) {
    process.stderr.write("Migrated " + migration.fromVersion + " to v2 with fresh randomness.\n");
  } else if (migration.reencrypted) {
    process.stderr.write("Re-encrypted " + migration.fromVersion + " with fresh randomness (--force).\n");
  } else if (migration.envelopeRebuilt) {
    process.stderr.write("v2 input verified; batch envelope rebuilt.\n");
  } else {
    process.stderr.write("Input already uses v2; verified and reused without re-encryption.\n");
  }
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
}

async function runEncryptFile(options) {
  const colors = resolveColors(options);
  const iterations = parseIterationsOption(options);
  const force = getBooleanOption(options, "force");
  const inputPath = getOption(options, "input-file");
  const outPath = getOption(options, "out");
  if (!inputPath || inputPath === true) {
    throw new Error("Provide the input file with --input-file.");
  }
  if (!outPath || outPath === true) {
    throw new Error("Provide the output container path with --out.");
  }

  const rawBytes = readBinaryFile(inputPath, "an input file", MAX_FILE_BYTES);
  const filename = path.basename(String(inputPath));
  const mimeType = getStringOption(options, "mime") || inferMimeType(filename);
  const container = await encryptFileBytes(rawBytes, filename, mimeType, colors, {
    title: getStringOption(options, "title"),
    iterations
  });
  const writtenPath = writeBinaryFile(outPath, container, { force });

  process.stdout.write(JSON.stringify({
    version: TRI_COLOR_FILE_VERSION,
    filename,
    mimeType,
    bytes: rawBytes.length,
    encryptedBytes: container.length,
    out: writtenPath
  }, null, 2) + "\n");
}

async function runDecryptFile(options) {
  const colors = resolveColors(options);
  const force = getBooleanOption(options, "force");
  const inputPath = getOption(options, "input-file");
  const outPath = getOption(options, "out");
  if (!inputPath || inputPath === true) {
    throw new Error("Provide the .pseal container with --input-file.");
  }
  if (!outPath || outPath === true) {
    throw new Error("Provide the output file path with --out.");
  }

  const container = readBinaryFile(inputPath, "a .pseal input file", MAX_FILE_CONTAINER_BYTES);
  const result = await decryptFileBytes(container, colors);
  const writtenPath = writeBinaryFile(outPath, result.data, { force });

  process.stdout.write(JSON.stringify({
    packetId: result.header.packetId,
    title: result.metadata.title,
    filename: result.metadata.filename,
    mimeType: result.metadata.mimeType,
    bytes: result.data.length,
    out: writtenPath
  }, null, 2) + "\n");
}

async function main() {
  const { command, options } = parseArgv(process.argv);

  if (!command || command === "help" || getOption(options, "help")) {
    printUsage();
    return;
  }

  if (command === "version") {
    process.stdout.write(packageJson.version + "\n");
    return;
  }

  if (command === "encrypt") {
    await runEncrypt(options);
    return;
  }

  if (command === "batch") {
    await runBatch(options);
    return;
  }

  if (command === "decrypt") {
    await runDecrypt(options);
    return;
  }

  if (command === "migrate") {
    await runMigrate(options);
    return;
  }

  if (command === "encrypt-file") {
    await runEncryptFile(options);
    return;
  }

  if (command === "decrypt-file") {
    await runDecryptFile(options);
    return;
  }

  throw new Error("Unknown command: " + command);
}

try {
  await main();
} catch (error) {
  process.stderr.write("Three-Color-Encryption CLI error: " + error.message + "\n");
  process.exitCode = 1;
}
