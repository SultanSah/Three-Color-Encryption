#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  buildBatchExportEntries,
  buildBatchZipBytes,
  buildExportPage,
  decryptCollection,
  encryptBatchText,
  encryptPacket,
  parseDecryptSource
} from "./shared/tri-color-core.js";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packageJson = JSON.parse(
  fs.readFileSync(path.join(__dirname, "package.json"), "utf8")
);

function printUsage() {
  console.log(`Three-Color-Encryption CLI

Usage:
  node cli.js help
  node cli.js version
  node cli.js encrypt --color <hex> --color <hex> --color <hex> --text <text> [--title <title>] [--out <packet.json>] [--html-out <page.html>]
  node cli.js batch --color <hex> --color <hex> --color <hex> --input-file <batch.txt> [--prefix <title>] [--out <batch.json>] [--pages-dir <dir>] [--zip-out <batch.zip>]
  node cli.js decrypt --color <hex> --color <hex> --color <hex> (--input <json> | --input-file <file> | --stdin)

Notes:
  - Repeat --color three times, or use --colors "#FF0033,#00C853,#2979FF".
  - For encrypt and batch, stdout prints the generated packet or batch envelope JSON.
  - For decrypt, stdout prints a JSON object containing kind, results, and formatted text.
  - Use --stdin when an agent or shell pipeline should stream input directly.
`);
}

function parseArgv(argv) {
  const args = argv.slice(2);
  const command = args[0];
  const options = {};
  const positionals = [];

  for (let index = 1; index < args.length; index += 1) {
    const token = args[index];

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

function resolveColors(options) {
  const repeated = getOptionList(options, "color").map(String);
  const combined = getOption(options, "colors");
  if (combined) {
    repeated.push(...String(combined).split(",").map((item) => item.trim()).filter(Boolean));
  }

  if (repeated.length !== 3) {
    throw new Error("Provide exactly three colors with --color or --colors.");
  }

  return repeated;
}

function resolvePathFromCwd(targetPath) {
  return path.resolve(process.cwd(), String(targetPath));
}

function ensureParentDirectory(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function writeTextFile(targetPath, content) {
  const resolvedPath = resolvePathFromCwd(targetPath);
  ensureParentDirectory(resolvedPath);
  fs.writeFileSync(resolvedPath, content, "utf8");
  return resolvedPath;
}

function writeBinaryFile(targetPath, content) {
  const resolvedPath = resolvePathFromCwd(targetPath);
  ensureParentDirectory(resolvedPath);
  fs.writeFileSync(resolvedPath, content);
  return resolvedPath;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return chunks.join("");
}

async function readTextSource(options, spec) {
  const inlineValue = getOption(options, spec.inlineKey);
  if (inlineValue && inlineValue !== true) {
    return String(inlineValue);
  }

  const fileValue = getOption(options, spec.fileKey);
  if (fileValue && fileValue !== true) {
    return fs.readFileSync(resolvePathFromCwd(fileValue), "utf8");
  }

  if (getOption(options, "stdin")) {
    return readStdin();
  }

  throw new Error(spec.errorMessage);
}

function writeBatchPages(pagesDir, envelope) {
  const resolvedDir = resolvePathFromCwd(pagesDir);
  const entries = buildBatchExportEntries(envelope);

  for (const entry of entries) {
    const targetPath = path.join(resolvedDir, entry.name);
    ensureParentDirectory(targetPath);
    fs.writeFileSync(targetPath, entry.content, "utf8");
  }

  return resolvedDir;
}

async function runEncrypt(options) {
  const colors = resolveColors(options);
  const plainText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "text-file",
    errorMessage: "Provide plaintext with --text, --text-file, or --stdin."
  });
  const title = getOption(options, "title") || "";
  const packet = await encryptPacket(plainText, title, colors);

  const outPath = getOption(options, "out");
  if (outPath && outPath !== true) {
    writeTextFile(outPath, JSON.stringify(packet, null, 2) + "\n");
  }

  const htmlOutPath = getOption(options, "html-out");
  if (htmlOutPath && htmlOutPath !== true) {
    writeTextFile(htmlOutPath, buildExportPage(packet));
  }

  process.stdout.write(JSON.stringify(packet, null, 2) + "\n");
}

async function runBatch(options) {
  const colors = resolveColors(options);
  const rawBatchText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "input-file",
    errorMessage: "Provide batch input with --text, --input-file, or --stdin."
  });
  const prefix = getOption(options, "prefix") || "";
  const envelope = await encryptBatchText(rawBatchText, prefix, colors);

  const outPath = getOption(options, "out");
  if (outPath && outPath !== true) {
    writeTextFile(outPath, JSON.stringify(envelope, null, 2) + "\n");
  }

  const pagesDir = getOption(options, "pages-dir");
  if (pagesDir && pagesDir !== true) {
    writeBatchPages(pagesDir, envelope);
  }

  const zipOutPath = getOption(options, "zip-out");
  if (zipOutPath && zipOutPath !== true) {
    writeBinaryFile(zipOutPath, buildBatchZipBytes(envelope));
  }

  process.stdout.write(JSON.stringify(envelope, null, 2) + "\n");
}

async function runDecrypt(options) {
  const colors = resolveColors(options);
  const rawInput = await readTextSource(options, {
    inlineKey: "input",
    fileKey: "input-file",
    errorMessage: "Provide decrypt input with --input, --input-file, or --stdin."
  });
  const decryptResult = await decryptCollection(parseDecryptSource(rawInput), colors);

  process.stdout.write(JSON.stringify(decryptResult, null, 2) + "\n");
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

  throw new Error("Unknown command: " + command);
}

try {
  await main();
} catch (error) {
  process.stderr.write("Three-Color-Encryption CLI error: " + error.message + "\n");
  process.exitCode = 1;
}
