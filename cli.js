#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { randomBytes, webcrypto } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_FILE_CHUNK_SIZE,
  FILE_MAGIC_V2_TEXT,
  FILE_MAGIC_V3_TEXT,
  FILE_MAGIC_V5_TEXT,
  FILE_MAGIC_V6_TEXT,
  FILE_MAGIC_V8_TEXT,
  MAX_FILE_CHUNKS,
  MAX_FILE_CHUNK_SIZE,
  MAX_FILE_BYTES,
  MAX_FILE_CONTAINER_BYTES,
  MAX_FILE_METADATA_BYTES,
  MAX_V6_FILE_HEADER_BYTES,
  MAX_V8_FILE_HEADER_BYTES,
  MIN_FILE_CHUNK_SIZE,
  MAX_PACKET_BYTES,
  MAX_SOURCE_BYTES,
  MAX_STREAM_FILE_BYTES,
  TRI_COLOR_PACKET_VERSION_V4,
  TRI_COLOR_PACKET_VERSION_V5,
  TRI_COLOR_PACKET_VERSION_V7,
  buildBatchExportEntries,
  buildBatchZipBytes,
  buildExportPage,
  buildFileMetadata,
  createFileDecryptor,
  createFileDecryptorV5,
  createFileDecryptorV6,
  createFileDecryptorV8,
  createFileEncryptor,
  createFileEncryptorV5,
  createFileEncryptorV6,
  createFileEncryptorV8,
  decryptCollection,
  decryptFileBytes,
  encodeFileMetadata,
  encryptBatchText,
  encryptFileBytes,
  encryptPacket,
  encryptQuorumPacket,
  encryptQuorumPacketV5,
  migrateCollection,
  parseDecryptSource,
  parseFileHeaderV3,
  parseFileHeaderV5,
  parseFileHeaderV6,
  parseFileHeaderV8,
  rotateCollection,
  validateFileMetadata
} from "./shared/tri-color-core.js";
import {
  buildPrismCardPage,
  generatePrismCard,
  normalizePrismCardCode
} from "./shared/prism-card.js";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BOOLEAN_OPTIONS = new Set(["help", "stdin", "force"]);
const VALUE_OPTIONS = new Set([
  "color", "colors", "text", "text-file", "title", "format", "iterations",
  "out", "html-out", "input-file", "input", "prefix", "pages-dir", "zip-out", "mime",
  "passphrase", "passphrase-file", "new-passphrase", "new-passphrase-file",
  "old-passphrase", "old-passphrase-file", "kdf", "memory-kib", "parallelism",
  "chunk-size", "new-color", "new-colors", "card-code", "card-file",
  "credential-file", "participant-file", "threshold", "label", "json-out",
  "passkey-file", "policy-file"
]);
const ALLOWED_OPTIONS_BY_COMMAND = {
  help: new Set(["help"]),
  version: new Set(["help"]),
  encrypt: new Set([
    "help", "color", "colors", "text", "text-file", "stdin", "title", "format",
    "iterations", "kdf", "memory-kib", "parallelism", "passphrase", "passphrase-file",
    "card-code", "card-file", "passkey-file", "participant-file", "policy-file",
    "out", "html-out", "force"
  ]),
  batch: new Set([
    "help", "color", "colors", "text", "input-file", "stdin", "prefix", "format",
    "iterations", "kdf", "memory-kib", "parallelism", "passphrase", "passphrase-file",
    "out", "pages-dir", "zip-out", "force"
  ]),
  decrypt: new Set([
    "help", "color", "colors", "input", "input-file", "stdin", "passphrase", "passphrase-file",
    "old-passphrase", "old-passphrase-file", "new-passphrase", "new-passphrase-file",
    "card-code", "card-file", "credential-file", "passkey-file"
  ]),
  migrate: new Set([
    "help", "color", "colors", "input", "input-file", "stdin", "prefix", "title",
    "passphrase", "passphrase-file", "old-passphrase", "old-passphrase-file",
    "new-passphrase", "new-passphrase-file", "kdf", "iterations", "memory-kib",
    "parallelism", "out", "html-out", "pages-dir", "zip-out", "force"
  ]),
  rotate: new Set([
    "help", "color", "colors", "new-color", "new-colors", "input", "input-file", "stdin",
    "prefix", "title", "old-passphrase", "old-passphrase-file", "new-passphrase",
    "new-passphrase-file", "passphrase", "passphrase-file", "kdf", "iterations",
    "memory-kib", "parallelism", "out", "html-out", "pages-dir", "zip-out", "force"
  ]),
  "encrypt-file": new Set([
    "help", "color", "colors", "input-file", "out", "title", "mime", "format",
    "passphrase", "passphrase-file", "kdf", "iterations", "memory-kib", "parallelism",
    "chunk-size", "card-code", "card-file", "passkey-file", "participant-file",
    "threshold", "policy-file", "force"
  ]),
  "decrypt-file": new Set([
    "help", "color", "colors", "input-file", "out", "passphrase", "passphrase-file",
    "card-code", "card-file", "passkey-file", "credential-file", "force"
  ]),
  "rotate-file": new Set([
    "help", "color", "colors", "new-color", "new-colors", "input-file", "out",
    "old-passphrase", "old-passphrase-file", "new-passphrase", "new-passphrase-file",
    "passphrase", "passphrase-file", "kdf", "iterations", "memory-kib", "parallelism",
    "chunk-size", "force"
  ]),
  card: new Set(["help", "out", "json-out", "label", "force"]),
  "quorum-encrypt": new Set([
    "help", "text", "text-file", "stdin", "title", "threshold", "participant-file",
    "kdf", "iterations", "memory-kib", "parallelism", "out", "html-out", "force"
  ])
};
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
  node cli.js encrypt --color <hex> --color <hex> --color <hex> (--text <text> | --text-file <file> | --stdin) [--title <title>] [--format v1|v2|v3|v4|v5|v7] [--passphrase <text> | --passphrase-file <file>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--card-code <PSPC1-...> | --card-file <file>] [--passkey-file <json>] [--participant-file <json> ... --policy-file <json>] [--out <packet.json>] [--html-out <page.html>] [--force]
  node cli.js batch --color <hex> --color <hex> --color <hex> (--text <text> | --input-file <file> | --stdin) [--prefix <title>] [--format v1|v2|v3] [--passphrase <text> | --passphrase-file <file>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--out <batch.json>] [--pages-dir <dir>] [--zip-out <batch.zip>] [--force]
  node cli.js decrypt [--color <hex> --color <hex> --color <hex>] (--input <json> | --input-file <file> | --stdin) [--passphrase <text> | --passphrase-file <file>] [--card-code <PSPC1-...> | --card-file <file>] [--passkey-file <json>] [--credential-file <json> ...]
  node cli.js card generate --out <card.html> [--json-out <card.json>] [--label <name>] [--force]
  node cli.js quorum-encrypt --threshold <k> --participant-file <json> --participant-file <json> ... (--text <text> | --text-file <file> | --stdin) [--title <title>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--out <packet.json>] [--html-out <page.html>] [--force]
  node cli.js migrate --color <hex> --color <hex> --color <hex> (--input <json> | --input-file <file> | --stdin) [--prefix <title>] [--title <title>] [--passphrase <text> | --passphrase-file <file>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--out <packet-or-batch.json>] [--html-out <page.html>] [--pages-dir <dir>] [--zip-out <batch.zip>] [--force]
  node cli.js rotate --color <hex> --color <hex> --color <hex> (--new-color <hex> --new-color <hex> --new-color <hex> | --new-colors <list>) (--input <json> | --input-file <file> | --stdin) [--old-passphrase <text> | --old-passphrase-file <file>] [--passphrase <text> | --passphrase-file <file>] [--new-passphrase <text> | --new-passphrase-file <file>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--prefix <title>] [--title <title>] [--out <packet-or-batch.json>] [--html-out <page.html>] [--pages-dir <dir>] [--zip-out <batch.zip>] [--force]
  node cli.js encrypt-file --input-file <file> --out <file.pseal> [--format v2|v3|v5|v6|v8] (--color <hex> --color <hex> --color <hex> [--passphrase <text> | --passphrase-file <file>] [--card-code <PSPC1-...> | --card-file <file>] [--passkey-file <json>] | --threshold <k> --participant-file <json> ... | --policy-file <json> --participant-file <json> ...) [--title <title>] [--mime <type>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--chunk-size <bytes>] [--force]
  node cli.js decrypt-file --input-file <file.pseal> --out <file> [--color <hex> --color <hex> --color <hex> | --credential-file <json> ...] [--passphrase <text> | --passphrase-file <file>] [--card-code <PSPC1-...> | --card-file <file>] [--passkey-file <json>] [--force]
  node cli.js rotate-file --color <hex> --color <hex> --color <hex> (--new-color <hex> --new-color <hex> --new-color <hex> | --new-colors <list>) --input-file <file.pseal> --out <file.pseal> [--old-passphrase <text> | --old-passphrase-file <file>] [--passphrase <text> | --passphrase-file <file>] [--new-passphrase <text> | --new-passphrase-file <file>] [--kdf argon2id|pbkdf2] [--iterations <n>] [--memory-kib <n>] [--parallelism <n>] [--chunk-size <bytes>] [--force]

Notes:
  - Repeat --color three times, or use --colors "#FF0033,#00C853,#2979FF".
  - encrypt-file/decrypt-file color, card, passkey, and passphrase flags shown above are for v2/v3/v5 single-factor files. v6 quorum files use --threshold + --participant-file JSON on encrypt and --credential-file JSON on decrypt; v8 policy files use --policy-file + --participant-file JSON on encrypt and --credential-file JSON on decrypt. Top-level color/card/passkey/passphrase flags are rejected for v6/v8.
  - v3 is the default and recommended format: Argon2id (19456 KiB, t=2, p=1) plus an optional fourth-secret passphrase. v1/v2 remain decrypt-compatible legacy formats; use --format v1|v2 only for deliberate compatibility tests.
  - v4 is the Human Wall format: a single human-gate packet wrapped by a random content key that is split into k-of-n human shares. Each share requires its own three colors, optional passphrase, and an offline Prism Card (card code from \`card generate\`). Use \`encrypt --format v4 --card-code ...\` for single-card packets, or \`quorum-encrypt\` with participant JSON files for k-of-n packets (participant fields: label, colors, passphrase, cardCode or cardFile).
  - v4 human-gate packets are single-packet artifacts: batch/file/rotate/migrate commands do not apply. Decrypt v4 single packets with --card-code/--card-file, or quorum packets with repeated --credential-file JSON files ({colors, passphrase, shareIndex, cardCode or cardFile}).
  - v5 is Human Wall 2.0: v5 packets and streaming v5 .pseal files add an optional passkey PRF factor per human share (gate schema prism-seal-human-gate/v2). Supply --passkey-file <json> for single packets/files; the JSON contains credentialId, salt, rpId, and prf (32-byte base64). Quorum v5 is selected automatically when any participant JSON has a passkey object or passkeyFile (participant/credential fields: passkey or passkeyFile). v5 quorum uses --credential-file with passkey inside each file. v5 .pseal files are single-share and support --card-code/--card-file, optional passphrase, and optional passkey. rotate-file still accepts only v2/v3 containers.
  - v6 adds k-of-n quorum streaming files: use \`encrypt-file --format v6 --threshold <k> --participant-file <json> ...\` (at least 2 participants; each participant JSON has label, colors, passphrase, cardCode/cardFile, and optional passkey/passkeyFile). Decrypt v6 files with repeated \`--credential-file <json>\` (fields: colors, passphrase, shareIndex, cardCode/cardFile, optional passkey/passkeyFile). v6 files use gate schema prism-seal-human-gate/v2 and per-share optional passkey; top-level color/card/passkey/passphrase flags are rejected for v6 (put factors in participant/credential JSON). v5 single-share files remain unchanged. rotate-file rejects v5/v6.
  - v7 adds Prism Policy (prism-policy/v1): \`encrypt --format v7 --participant-file <json> ... --policy-file <json>\` (no top-level --color needed; 1-16 participant JSON files, each with label, colors, passphrase, cardCode/cardFile, optional passkey/passkeyFile). The policy file is a JSON definition \`{schema:"prism-policy/v1", clauses:[{id,label?,threshold,members:[1,2,3]}, ...]}\` (1-8 clauses, <=64 member slots, every human referenced); any one clause whose threshold of member shares is supplied unlocks the packet. Decrypt v7 with repeated \`--credential-file <json>\` (fields: colors, passphrase, shareIndex, cardCode/cardFile, optional passkey/passkeyFile). For v7 encrypt, top-level color/card/passkey/passphrase flags (and PRISMSEAL_PASSPHRASE) are rejected; for v7 decrypt with --credential-file, top-level --color/--colors are accepted but ignored, while card/passkey/global passphrase flags are rejected. batch/migrate/rotate reject v7 packets; v7 export pages work locally. v7 is a packet format only (not a file format).
  - --kdf argon2id is the default; --kdf pbkdf2 selects PBKDF2-HMAC-SHA256 (600000-2000000 iterations). For Argon2id, --iterations sets t (2-10), --memory-kib sets m (19456-262144 KiB), and --parallelism sets p (1-4).
  - Passphrases: --passphrase / --passphrase-file, or the PRISMSEAL_PASSPHRASE environment variable. rotate/rotate-file use --old-passphrase or --passphrase for the source and --new-passphrase for the output; when --new-passphrase is omitted, the old passphrase is kept.
  - encrypt and batch write packet/batch JSON to stdout; decrypt writes structured JSON to stdout.
  - v3 batches are limited to 20 items and a KDF work budget (Argon2id: sum memoryKiB*iterations <= 1,000,000; PBKDF2: iterations plus the 600,000-iteration MAC <= 32,000,000). Legacy v2: 50 items / 32,000,000 PBKDF2 iterations; legacy v1: 200 items / 50,000,000 iterations.
  - migrate re-encrypts v1/v2 packets, batches, or exported pages as v3; v3 input is verified and reused unless --force/--title/--prefix requires a rebuild. Batches too large for one v3 envelope are split into multiple v3 envelope parts (file outputs use .part-N suffixes). Use rotate to change the three colors or the passphrase.
  - v8 adds Prism Policy streaming files: \`encrypt-file --format v8 --participant-file <json> ... --policy-file <json>\` (1-16 participant JSON files; policy definition \`{schema:"prism-policy/v1", clauses:[{id,label?,threshold,members:[...]}, ...]}\`) writes a policy-controlled .pseal file; any one satisfied clause unlocks it. Decrypt v8 files with repeated \`--credential-file <json>\` (fields: colors, passphrase, shareIndex, cardCode/cardFile, optional passkey/passkeyFile). v8 reads colors/card/passkey/passphrase only from participant or credential JSON; --threshold is not supported for v8. --policy-file is v8-only for encrypt-file; v6 files still use --threshold. rotate-file rejects v5/v6/v8.
  - encrypt-file streams v3, v5, v6, and v8 files up to 16 GiB in 1 MiB chunks (--chunk-size 65536-4194304; at most 16384 chunks); decrypt-file handles v2, v3, v5, v6, and v8 .pseal containers. Use --format v2 to write a legacy in-memory v2 container (64 MiB limit). File metadata is encrypted inside the .pseal payload. v5 files require --format v5 plus --card-code/--card-file and accept --passkey-file; v6 files require at least two participant files and --threshold; v8 files require at least one participant file and --policy-file (no --threshold).
  - Participant and credential JSON files are strict: unknown fields (e.g. a misspelled "passPhrase"), non-string passphrase/label/cardCode/cardFile values, non-array/non-string colors entries, and conflicting aliases (color + colors, cardCode + cardFile, passkey + passkeyFile) are rejected rather than silently ignored.
  - All commands refuse to overwrite existing outputs unless --force is supplied.
  - Use --stdin to stream text input directly from a pipeline. Passphrases, card codes, and card files are offline secrets; avoid placing them in shell history, logs, or cloud-synced folders when possible.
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

function assertSupportedOptions(command, options) {
  const allowed = ALLOWED_OPTIONS_BY_COMMAND[command];
  if (!allowed) {
    return;
  }
  for (const key of Object.keys(options)) {
    if (!allowed.has(key)) {
      throw new Error("Option --" + key + " is not supported by " + command + ".");
    }
  }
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
  if (format === undefined || format === "v3") {
    return "v3";
  }
  if (format === "v1" || format === "v2" || format === "v4" || format === "v5" || format === "v7") {
    return format;
  }
  throw new Error("--format must be v1, v2, v3, v4, v5, or v7.");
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

function parseIntegerOption(options, key) {
  const raw = getOption(options, key);
  if (raw === undefined) {
    return undefined;
  }
  if (raw === true) {
    throw new Error("--" + key + " requires a numeric value.");
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new Error("--" + key + " must be an integer.");
  }
  return value;
}

function hasOptionInput(options, name) {
  return options[name] !== undefined || options[name + "-file"] !== undefined;
}

function hasAnyPassphraseOption(options) {
  return (
    hasOptionInput(options, "passphrase") ||
    hasOptionInput(options, "new-passphrase") ||
    hasOptionInput(options, "old-passphrase")
  );
}

function resolvePassphraseOption(options, name = "passphrase", envName = "PRISMSEAL_PASSPHRASE") {
  const inline = options[name];
  const file = options[name + "-file"];
  if (inline !== undefined && file !== undefined) {
    throw new Error("Use --" + name + " or --" + name + "-file, not both.");
  }
  if (inline !== undefined) {
    if (inline === true) {
      throw new Error("--" + name + " requires a value.");
    }
    return String(inline);
  }
  if (file !== undefined) {
    if (file === true) {
      throw new Error("--" + name + "-file requires a path.");
    }
    const resolvedPath = resolvePathFromCwd(String(file));
    const raw = fs.readFileSync(resolvedPath, "utf8");
    return raw.replace(/\r?\n$/, "");
  }
  const envValue = process.env[envName];
  return typeof envValue === "string" && envValue.length > 0 ? envValue : "";
}

function resolveKdfOptions(options) {
  const rawKdf = getStringOption(options, "kdf");
  const kdf = rawKdf === undefined ? "argon2id" : rawKdf.trim().toLowerCase();
  const iterations = parseIterationsOption(options);
  const memoryKiB = parseIntegerOption(options, "memory-kib");
  const parallelism = parseIntegerOption(options, "parallelism");
  if (kdf === "argon2id" || kdf === "argon2") {
    const result = { kdf: "argon2id" };
    if (iterations !== undefined) {
      result.iterations = iterations;
    }
    if (memoryKiB !== undefined) {
      result.memoryKiB = memoryKiB;
    }
    if (parallelism !== undefined) {
      result.parallelism = parallelism;
    }
    return result;
  }
  if (kdf === "pbkdf2" || kdf === "pbkdf2-sha256") {
    if (memoryKiB !== undefined || parallelism !== undefined) {
      throw new Error("--memory-kib and --parallelism apply to Argon2id only.");
    }
    const result = { kdf: "pbkdf2" };
    if (iterations !== undefined) {
      result.iterations = iterations;
    }
    return result;
  }
  throw new Error("--kdf must be argon2id or pbkdf2.");
}

function resolveEncryptOptions(options, format) {
  const iterations = parseIterationsOption(options);
  const hasKdfFlags =
    getOption(options, "kdf") !== undefined ||
    getOption(options, "memory-kib") !== undefined ||
    getOption(options, "parallelism") !== undefined;
  const hasPassphraseFlags = hasAnyPassphraseOption(options);
  const hasPasskeyFlag = getOption(options, "passkey-file") !== undefined;
  const hasCardFlag =
    getOption(options, "card-code") !== undefined ||
    getOption(options, "card-file") !== undefined;
  const hasPolicyOrParticipants =
    getOption(options, "participant-file") !== undefined ||
    getOption(options, "policy-file") !== undefined;
  if (format !== "v7" && hasPolicyOrParticipants) {
    throw new Error("--participant-file and --policy-file are only supported with --format v7.");
  }

  if (format === "v1") {
    if (iterations !== undefined) {
      throw new Error("--iterations is only supported for v2/v3/v4/v5 packets.");
    }
    if (hasKdfFlags) {
      throw new Error("--kdf, --memory-kib, and --parallelism are only supported for v3/v4/v5 packets.");
    }
    if (hasPassphraseFlags) {
      throw new Error("Passphrase options are only supported for v3/v4/v5 packets.");
    }
    if (hasPasskeyFlag) {
      throw new Error("--passkey-file is only supported for v5 packets.");
    }
    if (hasCardFlag) {
      throw new Error("--card-code and --card-file are only supported for v4/v5 packets.");
    }
    process.stderr.write(
      "Warning: v1 is legacy and its public metadata weakens the color key. Use v3 for new secrets.\n"
    );
    return { version: "v1" };
  }

  if (format === "v2") {
    if (hasKdfFlags) {
      throw new Error("--kdf, --memory-kib, and --parallelism are only supported for v3/v4/v5 packets.");
    }
    if (hasPassphraseFlags) {
      throw new Error("Passphrase options are only supported for v3/v4/v5 packets.");
    }
    if (hasPasskeyFlag) {
      throw new Error("--passkey-file is only supported for v5 packets.");
    }
    if (hasCardFlag) {
      throw new Error("--card-code and --card-file are only supported for v4/v5 packets.");
    }
    return { version: "v2", iterations };
  }

  if (format === "v4") {
    if (hasPasskeyFlag) {
      throw new Error("--passkey-file is only supported for v5 packets; v4 human-gate packets do not support passkey PRF.");
    }
    const cardCode = resolveCardCodeFromOptions(options);
    if (!cardCode) {
      throw new Error(
        "--format v4 requires --card-code or --card-file (an offline Prism Card generated with `node cli.js card generate`)."
      );
    }
    return {
      version: "v4",
      passphrase: resolvePassphraseOption(options),
      cardCode,
      ...resolveKdfOptions(options)
    };
  }

  if (format === "v5") {
    const cardCode = resolveCardCodeFromOptions(options);
    if (!cardCode) {
      throw new Error(
        "--format v5 requires --card-code or --card-file (an offline Prism Card generated with `node cli.js card generate`)."
      );
    }
    const result = {
      version: "v5",
      passphrase: resolvePassphraseOption(options),
      cardCode,
      ...resolveKdfOptions(options)
    };
    const passkey = resolvePasskeyFromOption(options);
    if (passkey !== undefined) {
      result.passkey = passkey;
    }
    return result;
  }

  if (format === "v7") {
    const hasTopLevelColorInput =
      getOption(options, "color") !== undefined ||
      getOption(options, "colors") !== undefined;
    const hasGlobalPassphrase =
      hasPassphraseFlags ||
      (typeof process.env.PRISMSEAL_PASSPHRASE === "string" &&
        process.env.PRISMSEAL_PASSPHRASE.length > 0);
    if (hasTopLevelColorInput || hasCardFlag || hasPasskeyFlag || hasGlobalPassphrase) {
      throw new Error(
        "--format v7 reads human factors from participant files; do not pass top-level colors, card flags, --passkey-file, or passphrase flags/PRISMSEAL_PASSPHRASE."
      );
    }
    const participantFiles = getOptionList(options, "participant-file");
    if (participantFiles.length < 1) {
      throw new Error(
        "--format v7 requires at least one --participant-file <json> (one per human share, up to 16)."
      );
    }
    const participants = participantFiles.map((filePath) => {
      if (typeof filePath !== "string") {
        throw new Error("--participant-file requires a path.");
      }
      return resolveParticipantFile(filePath);
    });
    const policyFile = getOption(options, "policy-file");
    if (!policyFile || policyFile === true) {
      throw new Error(
        "--format v7 requires --policy-file <json> containing a prism-policy/v1 definition."
      );
    }
    const { parsed: policy } = readJsonObjectFile(policyFile, "Policy file");
    return {
      version: "v7",
      participants,
      policy,
      ...resolveKdfOptions(options)
    };
  }

  if (hasPasskeyFlag) {
    throw new Error("--passkey-file is only supported for v5 packets.");
  }
  if (hasCardFlag) {
    throw new Error("--card-code and --card-file are only supported for v4/v5 packets.");
  }
  return {
    version: "v3",
    passphrase: resolvePassphraseOption(options),
    ...resolveKdfOptions(options)
  };
}

function readPrismCardCodeFromFile(filePath) {
  const resolvedPath = resolvePathFromCwd(filePath);
  const raw = fs.readFileSync(resolvedPath, "utf8");
  let candidate = "";
  const match = raw.match(/PSPC1(?:[- ]?[0-9A-Za-z]{4}){9}/);
  if (match) {
    candidate = match[0];
  }
  if (!candidate) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.code === "string") {
        candidate = parsed.code;
      }
    } catch (_) {}
  }
  if (!candidate) {
    throw new Error("No Prism Card code found in " + resolvedPath + ".");
  }
  return normalizePrismCardCode(candidate);
}

function resolveCardCodeFromOptions(options, names = { code: "card-code", file: "card-file" }) {
  const codeValue = getOption(options, names.code);
  const fileValue = getOption(options, names.file);
  if (codeValue !== undefined && fileValue !== undefined) {
    throw new Error("Use --" + names.code + " or --" + names.file + ", not both.");
  }
  if (codeValue !== undefined) {
    if (codeValue === true) {
      throw new Error("--" + names.code + " requires a value.");
    }
    return normalizePrismCardCode(String(codeValue));
  }
  if (fileValue !== undefined) {
    if (fileValue === true) {
      throw new Error("--" + names.file + " requires a path.");
    }
    return readPrismCardCodeFromFile(String(fileValue));
  }
  return undefined;
}

function readPasskeyFile(filePath) {
  const { parsed, resolvedPath } = readJsonObjectFile(filePath, "Passkey file");
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Passkey file must contain a JSON object: " + resolvedPath);
  }
  return parsed;
}

function resolvePasskeyFromOption(options) {
  const fileValue = getOption(options, "passkey-file");
  if (fileValue === undefined) {
    return undefined;
  }
  if (fileValue === true) {
    throw new Error("--passkey-file requires a path.");
  }
  return readPasskeyFile(String(fileValue));
}

function readPasskeyFromObject(parsed, resolvedPath, label) {
  let passkey;
  if (parsed.passkey !== undefined) {
    if (!parsed.passkey || typeof parsed.passkey !== "object" || Array.isArray(parsed.passkey)) {
      throw new Error(label + " passkey must be a JSON object: " + resolvedPath);
    }
    passkey = parsed.passkey;
  }
  if (parsed.passkeyFile !== undefined) {
    if (typeof parsed.passkeyFile !== "string" || !parsed.passkeyFile.trim()) {
      throw new Error(label + " passkeyFile must be a path string: " + resolvedPath);
    }
    if (passkey !== undefined) {
      throw new Error(label + " must use either passkey or passkeyFile, not both: " + resolvedPath);
    }
    passkey = readPasskeyFile(parsed.passkeyFile);
  }
  return passkey;
}

function readJsonObjectFile(filePath, label) {
  const resolvedPath = resolvePathFromCwd(filePath);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
  } catch (_) {
    throw new Error(label + " is not valid JSON: " + resolvedPath);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(label + " must contain a JSON object: " + resolvedPath);
  }
  return { parsed, resolvedPath };
}

function rejectUnknownJsonFields(parsed, allowedKeys, label, resolvedPath) {
  const unknownKeys = Object.keys(parsed).filter((key) => !allowedKeys.has(key));
  if (unknownKeys.length > 0) {
    throw new Error(
      label + " contains unknown field(s): " + unknownKeys.map((key) => JSON.stringify(key)).join(", ") +
        " in " + resolvedPath + ". Check field spelling; passkey must be an object or passkeyFile a path."
    );
  }
}

function requireOptionalStringField(parsed, key, label, resolvedPath) {
  if (parsed[key] !== undefined && typeof parsed[key] !== "string") {
    throw new Error(
      label + " field \"" + key + "\" must be a string: " + resolvedPath
    );
  }
}

function rejectConflictingAliases(parsed, firstKey, secondKey, label, resolvedPath) {
  if (parsed[firstKey] !== undefined && parsed[secondKey] !== undefined) {
    throw new Error(
      label + " must use either " + firstKey + " or " + secondKey + ", not both: " + resolvedPath
    );
  }
}

function resolveParticipantFile(filePath) {
  const { parsed, resolvedPath } = readJsonObjectFile(filePath, "Participant file");
  rejectUnknownJsonFields(parsed, new Set([
    "label", "color", "colors", "passphrase", "cardCode", "cardFile",
    "passkey", "passkeyFile", "kdf", "iterations", "memoryKiB", "parallelism"
  ]), "Participant file", resolvedPath);
  for (const key of ["label", "color", "passphrase", "cardCode", "cardFile"]) {
    requireOptionalStringField(parsed, key, "Participant file", resolvedPath);
  }
  rejectConflictingAliases(parsed, "color", "colors", "Participant file", resolvedPath);
  rejectConflictingAliases(parsed, "cardCode", "cardFile", "Participant file", resolvedPath);
  if (parsed.colors !== undefined) {
    if (!Array.isArray(parsed.colors) || !parsed.colors.every((value) => typeof value === "string")) {
      throw new Error(
        "Participant file field \"colors\" must be an array of three hex strings: " + resolvedPath
      );
    }
  }
  const colors = Array.isArray(parsed.colors)
    ? parsed.colors
    : (typeof parsed.color === "string" ? parsed.color.split(",").map((item) => item.trim()).filter(Boolean) : null);
  if (!colors || colors.length !== 3) {
    throw new Error("Participant file " + resolvedPath + " must provide colors as an array of three hex strings.");
  }
  let cardCode = typeof parsed.cardCode === "string" && parsed.cardCode.trim()
    ? parsed.cardCode
    : "";
  if (!cardCode && typeof parsed.cardFile === "string" && parsed.cardFile.trim()) {
    cardCode = readPrismCardCodeFromFile(parsed.cardFile);
  }
  if (!cardCode) {
    throw new Error("Participant file " + resolvedPath + " requires cardCode or cardFile.");
  }
  const participant = {
    label: parsed.label === undefined ? "" : parsed.label,
    colors,
    passphrase: parsed.passphrase === undefined ? "" : parsed.passphrase,
    cardCode: normalizePrismCardCode(cardCode)
  };
  for (const key of ["kdf", "iterations", "memoryKiB", "parallelism"]) {
    if (parsed[key] !== undefined) {
      participant[key] = parsed[key];
    }
  }
  const passkey = readPasskeyFromObject(parsed, resolvedPath, "Participant file");
  if (passkey !== undefined) {
    participant.passkey = passkey;
  }
  return participant;
}

function resolveCredentialFile(filePath) {
  const { parsed, resolvedPath } = readJsonObjectFile(filePath, "Credential file");
  rejectUnknownJsonFields(parsed, new Set([
    "color", "colors", "passphrase", "cardCode", "cardFile",
    "passkey", "passkeyFile", "shareIndex"
  ]), "Credential file", resolvedPath);
  for (const key of ["color", "passphrase", "cardCode", "cardFile"]) {
    requireOptionalStringField(parsed, key, "Credential file", resolvedPath);
  }
  rejectConflictingAliases(parsed, "color", "colors", "Credential file", resolvedPath);
  rejectConflictingAliases(parsed, "cardCode", "cardFile", "Credential file", resolvedPath);
  if (parsed.colors !== undefined) {
    if (!Array.isArray(parsed.colors) || !parsed.colors.every((value) => typeof value === "string")) {
      throw new Error(
        "Credential file field \"colors\" must be an array of three hex strings: " + resolvedPath
      );
    }
  }
  const colors = Array.isArray(parsed.colors)
    ? parsed.colors
    : (typeof parsed.color === "string" ? parsed.color.split(",").map((item) => item.trim()).filter(Boolean) : null);
  if (!colors || colors.length !== 3) {
    throw new Error("Credential file " + resolvedPath + " must provide colors as an array of three hex strings.");
  }
  let cardCode = typeof parsed.cardCode === "string" && parsed.cardCode.trim()
    ? parsed.cardCode
    : "";
  if (!cardCode && typeof parsed.cardFile === "string" && parsed.cardFile.trim()) {
    cardCode = readPrismCardCodeFromFile(parsed.cardFile);
  }
  if (!cardCode) {
    throw new Error("Credential file " + resolvedPath + " requires cardCode or cardFile.");
  }
  const credential = {
    colors,
    passphrase: parsed.passphrase === undefined ? "" : parsed.passphrase,
    cardCode: normalizePrismCardCode(cardCode),
    ...(parsed.shareIndex !== undefined ? { shareIndex: parsed.shareIndex } : {})
  };
  const passkey = readPasskeyFromObject(parsed, resolvedPath, "Credential file");
  if (passkey !== undefined) {
    credential.passkey = passkey;
  }
  return credential;
}

function resolveNewColors(options) {
  const repeated = getOptionList(options, "new-color").map(String);
  const combined = getOption(options, "new-colors");
  if (combined && combined !== true) {
    repeated.push(...String(combined).split(",").map((item) => item.trim()).filter(Boolean));
  }
  if (repeated.length === 0) {
    return null;
  }
  if (repeated.length !== 3) {
    throw new Error("Provide exactly three new colors with --new-color or --new-colors.");
  }
  return repeated;
}

function resolveRotatePassphrases(options) {
  const oldPassphrase = hasOptionInput(options, "old-passphrase")
    ? resolvePassphraseOption(options, "old-passphrase", "PRISMSEAL_OLD_PASSPHRASE")
    : resolvePassphraseOption(options, "passphrase", "PRISMSEAL_PASSPHRASE");
  let newPassphrase;
  if (hasOptionInput(options, "new-passphrase")) {
    newPassphrase = resolvePassphraseOption(options, "new-passphrase", "PRISMSEAL_NEW_PASSPHRASE");
  } else if (typeof process.env.PRISMSEAL_NEW_PASSPHRASE === "string" && process.env.PRISMSEAL_NEW_PASSPHRASE.length > 0) {
    newPassphrase = process.env.PRISMSEAL_NEW_PASSPHRASE;
  } else {
    newPassphrase = oldPassphrase;
  }
  return { oldPassphrase, newPassphrase };
}

function resolvePathFromCwd(targetPath) {
  return path.resolve(process.cwd(), String(targetPath));
}

function ensureParentDirectory(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function writeTextFile(targetPath, content, { force = true, mode } = {}) {
  const resolvedPath = resolvePathFromCwd(targetPath);
  ensureParentDirectory(resolvedPath);
  try {
    const writeOptions = { encoding: "utf8", flag: force ? "w" : "wx" };
    if (mode !== undefined) {
      writeOptions.mode = mode;
    }
    fs.writeFileSync(resolvedPath, content, writeOptions);
    if (mode !== undefined) {
      try {
        fs.chmodSync(resolvedPath, mode);
      } catch (_) {}
    }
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
  const format = resolveFormat(options);
  const colors = format === "v7" ? null : resolveColors(options);
  const force = getBooleanOption(options, "force");
  const packetOptions = resolveEncryptOptions(options, format);
  const plainText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "text-file",
    errorMessage: "Provide plaintext with --text, --text-file, or --stdin."
  }, MAX_PACKET_BYTES);
  const title = getStringOption(options, "title") || "";
  const packet = await encryptPacket(plainText, title, colors, packetOptions);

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
  if (format === "v4" || format === "v5" || format === "v7") {
    throw new Error("v4/v5/v7 human-gate packets are single-packet artifacts; batch mode supports v1/v2/v3 only.");
  }
  const force = getBooleanOption(options, "force");
  const batchOptions = resolveEncryptOptions(options, format);
  const rawBatchText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "input-file",
    errorMessage: "Provide batch input with --text, --input-file, or --stdin."
  }, MAX_PACKET_BYTES);
  const prefix = getStringOption(options, "prefix") || "";
  const envelope = await encryptBatchText(rawBatchText, prefix, colors, batchOptions);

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

function collectDecryptSourcePackets(source) {
  const packets = [];
  const visit = (item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return;
    }
    if (Array.isArray(item.packets)) {
      for (const packet of item.packets) {
        visit(packet);
      }
      return;
    }
    if (typeof item.version === "string") {
      packets.push(item);
    }
  };
  if (Array.isArray(source)) {
    for (const item of source) {
      visit(item);
    }
  } else {
    visit(source);
  }
  return packets;
}

async function runDecrypt(options) {
  if (hasOptionInput(options, "new-passphrase") || hasOptionInput(options, "old-passphrase")) {
    throw new Error("decrypt uses --passphrase only.");
  }
  const credentialFiles = getOptionList(options, "credential-file");
  const hasColorsOption =
    getOption(options, "color") !== undefined ||
    getOption(options, "colors") !== undefined;
  const passphrase = resolvePassphraseOption(options);
  const cardCode = resolveCardCodeFromOptions(options);
  const passkey = resolvePasskeyFromOption(options);
  const credentials = credentialFiles.map((filePath) => {
    if (typeof filePath !== "string") {
      throw new Error("--credential-file requires a path.");
    }
    return resolveCredentialFile(filePath);
  });
  if (credentials.length > 0 && passkey !== undefined) {
    throw new Error(
      "Use --passkey-file only for single-packet decryption; put passkey or passkeyFile inside each --credential-file for quorum packets."
    );
  }
  const rawInput = await readTextSource(options, {
    inlineKey: "input",
    fileKey: "input-file",
    errorMessage: "Provide decrypt input with --input, --input-file, or --stdin."
  }, MAX_SOURCE_BYTES);
  const source = parseDecryptSource(rawInput);
  const sourcePackets = collectDecryptSourcePackets(source);
  const hasV7Packet = sourcePackets.some(
    (packet) => packet.version === TRI_COLOR_PACKET_VERSION_V7
  );
  if (hasV7Packet && credentials.length === 0) {
    throw new Error(
      "v7 policy packets require repeated --credential-file JSON files (one per supplied human share)."
    );
  }
  const colors = credentialFiles.length === 0 || hasColorsOption
    ? resolveColors(options)
    : null;
  const hasHumanGatePacket = sourcePackets.some(
    (packet) =>
      packet.version === TRI_COLOR_PACKET_VERSION_V4 ||
      packet.version === TRI_COLOR_PACKET_VERSION_V5 ||
      packet.version === TRI_COLOR_PACKET_VERSION_V7
  );
  const hasPasskeyShare = sourcePackets.some(
    (packet) =>
      packet.version === TRI_COLOR_PACKET_VERSION_V5 &&
      packet.gate &&
      Array.isArray(packet.gate.shares) &&
      packet.gate.shares.some((share) => share && share.passkey)
  );
  if (credentials.length > 0) {
    if (cardCode !== undefined) {
      throw new Error(
        "Do not combine --credential-file with --card-code or --card-file; each credential file carries its own card."
      );
    }
    if (hasOptionInput(options, "passphrase") || passphrase) {
      throw new Error(
        "Do not combine --credential-file with --passphrase/--passphrase-file or PRISMSEAL_PASSPHRASE; put each share's passphrase inside its credential file."
      );
    }
  } else if (sourcePackets.length > 0) {
    if (passkey !== undefined && !hasPasskeyShare) {
      throw new Error(
        "--passkey-file was supplied, but this input contains no passkey-protected v5 share. Remove --passkey-file (v3/v4 and card-only v5 packets do not use it)."
      );
    }
    if (cardCode !== undefined && !hasHumanGatePacket) {
      throw new Error("--card-code and --card-file are only supported for v4/v5 packets.");
    }
  }
  const decryptOptions = { passphrase };
  if (cardCode !== undefined) {
    decryptOptions.cardCode = cardCode;
  }
  if (passkey !== undefined) {
    decryptOptions.passkey = passkey;
  }
  if (credentials.length > 0) {
    decryptOptions.credentials = credentials;
  }
  const decryptResult = await decryptCollection(source, colors, decryptOptions);
  const sourceVersion = String(decryptResult.version || "");
  const legacyInput = decryptResult.legacy ||
    sourceVersion.endsWith("/v1") ||
    sourceVersion.endsWith("/v2");
  if (legacyInput) {
    process.stderr.write("Warning: legacy v1/v2 input decrypted. Use `migrate` to re-encrypt it as v3.\n");
    if (passphrase && (sourceVersion.endsWith("/v1") || sourceVersion.endsWith("/v2"))) {
      process.stderr.write("Note: legacy v1/v2 input does not use a passphrase; the supplied passphrase was ignored.\n");
    }
  }

  process.stdout.write(JSON.stringify(decryptResult, null, 2) + "\n");
}

async function runCardCommand(positionals, options) {
  const action = positionals[0];
  if (action !== "generate") {
    throw new Error(
      "Usage: node cli.js card generate --out <card.html> [--json-out <card.json>] [--label <name>] [--force]"
    );
  }
  const force = getBooleanOption(options, "force");
  const outPath = getOption(options, "out");
  if (!outPath || outPath === true) {
    throw new Error("Provide the printable card output path with --out.");
  }
  const label = getStringOption(options, "label") || "Personal Prism Card";
  const card = await generatePrismCard({ label });
  const cardPage = await buildPrismCardPage(card);
  const writtenPath = writeTextFile(outPath, cardPage, { force, mode: 0o600 });
  process.stderr.write(
    "Warning: the printable Prism Card HTML and any --json-out file contain the secret Prism Card code. Keep them offline and never upload or share them with your colors/passphrase.\n"
  );
  const jsonOutPath = getOption(options, "json-out");
  let writtenJsonPath = null;
  if (typeof jsonOutPath === "string") {
    writtenJsonPath = writeTextFile(jsonOutPath, JSON.stringify(card, null, 2) + "\n", { force, mode: 0o600 });
  }
  process.stdout.write(JSON.stringify({
    schema: card.schema,
    id: card.id,
    label: card.label,
    out: writtenPath,
    ...(writtenJsonPath ? { jsonOut: writtenJsonPath } : {}),
    warning: "The printed card and card JSON contain the secret card code; treat them as offline credentials."
  }, null, 2) + "\n");
}

async function runQuorumEncrypt(options) {
  const force = getBooleanOption(options, "force");
  const threshold = parseIntegerOption(options, "threshold");
  if (threshold === undefined) {
    throw new Error("Provide the required human share count with --threshold <k>.");
  }
  const participantFiles = getOptionList(options, "participant-file");
  if (participantFiles.length < 2) {
    throw new Error("Provide at least two participant files with --participant-file <json>.");
  }
  const participants = participantFiles.map((filePath) => {
    if (typeof filePath !== "string") {
      throw new Error("--participant-file requires a path.");
    }
    return resolveParticipantFile(filePath);
  });
  if (threshold > participants.length) {
    throw new Error("--threshold cannot exceed the number of participants (" + participants.length + ").");
  }
  const rawBatchText = await readTextSource(options, {
    inlineKey: "text",
    fileKey: "text-file",
    errorMessage: "Provide plaintext with --text, --text-file, or --stdin."
  }, MAX_PACKET_BYTES);
  const title = getStringOption(options, "title") || "";
  const kdfOptions = resolveKdfOptions(options);
  const usesV5 = participants.some((participant) => participant.passkey !== undefined);
  const packet = await (usesV5 ? encryptQuorumPacketV5 : encryptQuorumPacket)(rawBatchText, title, participants, {
    threshold,
    ...kdfOptions
  });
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

async function runMigrate(options) {
  const colors = resolveColors(options);
  if (hasOptionInput(options, "new-passphrase") || hasOptionInput(options, "old-passphrase")) {
    throw new Error("migrate uses --passphrase only; use rotate to change colors or passphrases.");
  }
  const passphrase = resolvePassphraseOption(options);
  const kdfOptions = resolveKdfOptions(options);
  const force = getBooleanOption(options, "force");
  const rawInput = await readTextSource(options, {
    inlineKey: "input",
    fileKey: "input-file",
    errorMessage: "Provide v1 packet, batch, or exported HTML with --input, --input-file, or --stdin."
  }, MAX_SOURCE_BYTES);
  const source = parseDecryptSource(rawInput);
  const migration = await migrateCollection(source, colors, {
    prefix: getStringOption(options, "prefix"),
    title: getStringOption(options, "title"),
    passphrase,
    force,
    ...kdfOptions
  });
  const payload = emitCollectionOutputs(migration, options, { force });

  if (migration.reencrypted && String(migration.fromVersion).endsWith("/v1")) {
    process.stderr.write("Migrated " + migration.fromVersion + " to v3 with fresh randomness.\n");
  } else if (migration.reencrypted) {
    process.stderr.write("Re-encrypted " + migration.fromVersion + " with fresh randomness (--force).\n");
  } else if (migration.envelopeRebuilt) {
    process.stderr.write("v3 input verified; batch envelope rebuilt.\n");
  } else {
    process.stderr.write("Input already uses v3; verified and reused without re-encryption.\n");
  }
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
}

function emitCollectionOutputs(result, options, { force = false } = {}) {
  const envelopes = result.kind === "batch"
    ? (Array.isArray(result.envelopes) && result.envelopes.length > 0
      ? result.envelopes
      : [result.envelope])
    : [];
  const payload = result.kind === "single"
    ? result.packet
    : (envelopes.length === 1 ? envelopes[0] : envelopes);

  const outPath = getOption(options, "out");
  if (typeof outPath === "string") {
    if (result.kind === "single" || envelopes.length === 1) {
      writeTextFile(outPath, JSON.stringify(payload, null, 2) + "\n", { force });
    } else {
      envelopes.forEach((envelope, index) => {
        writeTextFile(
          partOutputPath(outPath, index, envelopes.length),
          JSON.stringify(envelope, null, 2) + "\n",
          { force }
        );
      });
      process.stderr.write("Split into " + envelopes.length + " v3 envelope parts.\n");
    }
  }

  if (result.kind === "single") {
    const htmlOutPath = getOption(options, "html-out");
    if (typeof htmlOutPath === "string") {
      writeTextFile(htmlOutPath, buildExportPage(result.packet), { force });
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

  return payload;
}

async function runRotate(options) {
  const oldColors = resolveColors(options);
  const newColors = resolveNewColors(options);
  const { oldPassphrase, newPassphrase } = resolveRotatePassphrases(options);
  const kdfOptions = resolveKdfOptions(options);
  const force = getBooleanOption(options, "force");
  const rawInput = await readTextSource(options, {
    inlineKey: "input",
    fileKey: "input-file",
    errorMessage: "Provide packet, batch, or exported HTML with --input, --input-file, or --stdin."
  }, MAX_SOURCE_BYTES);
  const source = parseDecryptSource(rawInput);
  const rotation = await rotateCollection(
    source,
    oldColors,
    newColors || oldColors,
    {
      oldPassphrase,
      newPassphrase,
      prefix: getStringOption(options, "prefix"),
      title: getStringOption(options, "title"),
      ...kdfOptions
    }
  );
  const payload = emitCollectionOutputs(rotation, options, { force });
  process.stderr.write("Rotated " + rotation.fromVersion + " to v3 with fresh randomness.\n");
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
}

function readExact(fd, buffer, position) {
  let read = 0;
  while (read < buffer.length) {
    const count = fs.readSync(fd, buffer, read, buffer.length - read, position + read);
    if (count === 0) {
      throw new Error("Unexpected end of file while reading .pseal container.");
    }
    read += count;
  }
}

function writeAll(fd, buffer) {
  let written = 0;
  while (written < buffer.length) {
    written += fs.writeSync(fd, buffer, written, buffer.length - written);
  }
}

function createTempOutput(outPath, force) {
  const resolved = resolvePathFromCwd(outPath);
  ensureParentDirectory(resolved);
  if (!force && pathExists(resolved)) {
    throw new Error("Output already exists: " + resolved + " (use --force to overwrite).");
  }
  const tempPath = resolved + ".tmp-" + randomBytes(6).toString("hex");
  const fd = fs.openSync(tempPath, "wx");
  return { resolved, tempPath, fd };
}

function commitTempOutput(temp, force) {
  fs.closeSync(temp.fd);
  if (!force && pathExists(temp.resolved)) {
    try {
      fs.rmSync(temp.tempPath, { force: true });
    } catch (_) {}
    throw new Error("Output already exists: " + temp.resolved + " (use --force to overwrite).");
  }
  if (force && pathExists(temp.resolved)) {
    fs.rmSync(temp.resolved, { force: true });
  }
  fs.renameSync(temp.tempPath, temp.resolved);
  return temp.resolved;
}

function abortTempOutput(temp) {
  try {
    fs.closeSync(temp.fd);
  } catch (_) {}
  try {
    fs.rmSync(temp.tempPath, { force: true });
  } catch (_) {}
}

function readContainerMagic(fd, fileSize) {
  if (fileSize < 16) {
    throw new Error("Invalid tri-color file container magic.");
  }
  const magicBytes = Buffer.alloc(16);
  readExact(fd, magicBytes, 0);
  const magic = magicBytes.toString("utf8");
  if (magic === FILE_MAGIC_V2_TEXT) {
    return "v2";
  }
  if (magic === FILE_MAGIC_V3_TEXT) {
    return "v3";
  }
  if (magic === FILE_MAGIC_V5_TEXT) {
    return "v5";
  }
  if (magic === FILE_MAGIC_V6_TEXT) {
    return "v6";
  }
  if (magic === FILE_MAGIC_V8_TEXT) {
    return "v8";
  }
  throw new Error("Invalid tri-color file container magic.");
}

function readStreamHeader(fd, fileSize, fileVersion = "v3") {
  if (fileSize < 16 + 4 + 2) {
    throw new Error("Invalid tri-color file container.");
  }
  const maxHeaderBytes = fileVersion === "v6"
    ? MAX_V6_FILE_HEADER_BYTES
    : (fileVersion === "v8" ? MAX_V8_FILE_HEADER_BYTES : MAX_FILE_METADATA_BYTES);
  const readSize = Math.min(fileSize, 16 + 4 + maxHeaderBytes);
  const headerBuffer = Buffer.alloc(readSize);
  readExact(fd, headerBuffer, 0);
  const parsed = fileVersion === "v6"
    ? parseFileHeaderV6(headerBuffer)
    : (fileVersion === "v8"
      ? parseFileHeaderV8(headerBuffer)
      : (fileVersion === "v5"
        ? parseFileHeaderV5(headerBuffer)
        : parseFileHeaderV3(headerBuffer)));
  if (parsed.headerLength > fileSize) {
    throw new Error("Invalid tri-color file header length.");
  }
  return parsed;
}

function readFramedFileRecord(fd, offset, maxCipherLength, fileSize) {
  if (offset + 4 > fileSize) {
    throw new Error("Invalid tri-color file container: missing record.");
  }
  const lengthBytes = Buffer.alloc(4);
  readExact(fd, lengthBytes, offset);
  const cipherLength = lengthBytes.readUInt32BE(0);
  if (
    cipherLength < 16 ||
    cipherLength > maxCipherLength ||
    offset + 4 + cipherLength > fileSize
  ) {
    throw new Error("Invalid tri-color file record length.");
  }
  const cipherBytes = Buffer.alloc(cipherLength);
  readExact(fd, cipherBytes, offset + 4);
  return {
    framed: Buffer.concat([lengthBytes, cipherBytes]),
    nextOffset: offset + 4 + cipherLength
  };
}

async function runEncryptFile(options) {
  const format = getStringOption(options, "format") || "v3";
  const force = getBooleanOption(options, "force");
  const inputPath = getOption(options, "input-file");
  const outPath = getOption(options, "out");
  if (!inputPath || inputPath === true) {
    throw new Error("Provide the input file with --input-file.");
  }
  if (!outPath || outPath === true) {
    throw new Error("Provide the output container path with --out.");
  }
  if (format !== "v2" && format !== "v3" && format !== "v5" && format !== "v6" && format !== "v8") {
    throw new Error("--format for encrypt-file must be v2, v3, v5, v6, or v8.");
  }
  const hasCardInput =
    getOption(options, "card-code") !== undefined ||
    getOption(options, "card-file") !== undefined;
  const hasPasskeyInput = getOption(options, "passkey-file") !== undefined;
  const hasParticipantFiles = getOption(options, "participant-file") !== undefined;
  const hasThresholdInput = getOption(options, "threshold") !== undefined;
  const hasPolicyInput = getOption(options, "policy-file") !== undefined;
  const hasTopLevelColorInput =
    getOption(options, "color") !== undefined ||
    getOption(options, "colors") !== undefined;
  if (
    format !== "v6" && format !== "v8" &&
    (hasParticipantFiles || hasThresholdInput || hasPolicyInput)
  ) {
    throw new Error(
      "--participant-file and --threshold are only supported with --format v6; --participant-file and --policy-file are required for --format v8."
    );
  }
  if (format === "v6" && hasPolicyInput) {
    throw new Error("--policy-file is only supported with --format v8; v6 quorum files use --threshold.");
  }
  if (format === "v8" && hasThresholdInput) {
    throw new Error("--threshold is not supported with --format v8; define each clause's threshold in --policy-file.");
  }
  const isHumanFactorFile = format === "v6" || format === "v8";
  if (isHumanFactorFile && hasTopLevelColorInput) {
    throw new Error("--format " + format + " reads colors from each participant file; do not pass --color or --colors.");
  }
  const hasGlobalPassphraseForHumanFile =
    hasAnyPassphraseOption(options) ||
    (typeof process.env.PRISMSEAL_PASSPHRASE === "string" &&
      process.env.PRISMSEAL_PASSPHRASE.length > 0);
  if (isHumanFactorFile && hasGlobalPassphraseForHumanFile) {
    throw new Error("--format " + format + " reads each share's passphrase from its participant file; do not pass --passphrase/--passphrase-file or set PRISMSEAL_PASSPHRASE.");
  }
  if (isHumanFactorFile && (hasCardInput || hasPasskeyInput)) {
    throw new Error("--format " + format + " reads card and passkey factors from participant files; do not pass --card-code, --card-file, or --passkey-file.");
  }
  if (format !== "v5" && !isHumanFactorFile && (hasCardInput || hasPasskeyInput)) {
    throw new Error("--card-code, --card-file, and --passkey-file are only supported for v5 files.");
  }

  const resolvedInput = resolvePathFromCwd(inputPath);
  const stat = fs.statSync(resolvedInput);
  if (!stat.isFile()) {
    throw new Error("Input path is not a regular file: " + resolvedInput);
  }
  const filename = path.basename(String(inputPath));
  const mimeType = getStringOption(options, "mime") || inferMimeType(filename);
  const title = getStringOption(options, "title");

  if (format === "v2") {
    if (
      hasAnyPassphraseOption(options) ||
      getOption(options, "kdf") !== undefined ||
      getOption(options, "memory-kib") !== undefined ||
      getOption(options, "parallelism") !== undefined ||
      getOption(options, "chunk-size") !== undefined ||
      hasCardInput ||
      hasPasskeyInput
    ) {
      throw new Error("Passphrase, KDF, chunk, card, and passkey options are only supported for v3/v5/v6/v8 files.");
    }
    const colors = resolveColors(options);
    const iterations = parseIterationsOption(options);
    const rawBytes = readBinaryFile(inputPath, "an input file", MAX_FILE_BYTES);
    const container = await encryptFileBytes(rawBytes, filename, mimeType, colors, {
      version: "v2",
      title,
      iterations
    });
    const writtenPath = writeBinaryFile(outPath, container, { force });
    process.stdout.write(JSON.stringify({
      version: "tri-color-file/v2",
      filename,
      mimeType,
      bytes: rawBytes.length,
      encryptedBytes: container.length,
      out: writtenPath
    }, null, 2) + "\n");
    return;
  }

  if (stat.size > MAX_STREAM_FILE_BYTES) {
    throw new Error("File exceeds the supported streaming file size limit of " + MAX_STREAM_FILE_BYTES + " bytes.");
  }
  const kdfOptions = resolveKdfOptions(options);
  const chunkSize = parseIntegerOption(options, "chunk-size");
  const resolvedChunkSize = chunkSize === undefined ? DEFAULT_FILE_CHUNK_SIZE : chunkSize;
  if (
    !Number.isInteger(resolvedChunkSize) ||
    resolvedChunkSize < MIN_FILE_CHUNK_SIZE ||
    resolvedChunkSize > MAX_FILE_CHUNK_SIZE
  ) {
    throw new Error(
      "--chunk-size must be an integer between " + MIN_FILE_CHUNK_SIZE + " and " + MAX_FILE_CHUNK_SIZE + "."
    );
  }
  const chunkCount = Math.max(1, Math.ceil(stat.size / resolvedChunkSize));
  if (chunkCount > MAX_FILE_CHUNKS) {
    throw new Error(
      "File requires " + chunkCount + " chunks, exceeding the maximum of " + MAX_FILE_CHUNKS + "."
    );
  }
  let encryptor;
  if (format === "v6") {
    const participantFiles = getOptionList(options, "participant-file");
    if (participantFiles.length < 2) {
      throw new Error(
        "Provide at least two participant files with --participant-file for a v6 quorum file."
      );
    }
    const participants = participantFiles.map((filePath) => {
      if (typeof filePath !== "string") {
        throw new Error("--participant-file requires a path.");
      }
      return resolveParticipantFile(filePath);
    });
    const threshold = parseIntegerOption(options, "threshold");
    if (threshold === undefined) {
      throw new Error("Provide the required human share count with --threshold <k> for --format v6.");
    }
    if (threshold < 1 || threshold > participants.length) {
      throw new Error(
        "Threshold must be an integer between 1 and the number of participants (" +
          participants.length + ")."
      );
    }
    encryptor = await createFileEncryptorV6(participants, {
      ...kdfOptions,
      threshold,
      chunkSize: resolvedChunkSize
    });
  } else if (format === "v8") {
    const participantFiles = getOptionList(options, "participant-file");
    if (participantFiles.length < 1) {
      throw new Error(
        "Provide at least one participant file with --participant-file for a v8 policy file."
      );
    }
    if (participantFiles.length > 16) {
      throw new Error("A v8 policy file supports at most 16 participant files.");
    }
    const policyFiles = getOptionList(options, "policy-file");
    if (policyFiles.length !== 1) {
      throw new Error(
        "Provide exactly one policy definition file with --policy-file for a v8 policy file."
      );
    }
    if (typeof policyFiles[0] !== "string") {
      throw new Error("--policy-file requires a path.");
    }
    const participants = participantFiles.map((filePath) => {
      if (typeof filePath !== "string") {
        throw new Error("--participant-file requires a path.");
      }
      return resolveParticipantFile(filePath);
    });
    const { parsed: policy } = readJsonObjectFile(policyFiles[0], "Policy file");
    encryptor = await createFileEncryptorV8(participants, policy, {
      ...kdfOptions,
      chunkSize: resolvedChunkSize
    });
  } else {
    const colors = resolveColors(options);
    const passphrase = resolvePassphraseOption(options);
    const encryptorOptions = {
      ...kdfOptions,
      passphrase,
      chunkSize: resolvedChunkSize
    };
    if (format === "v5") {
      const cardCode = resolveCardCodeFromOptions(options);
      if (!cardCode) {
        throw new Error(
          "--format v5 for encrypt-file requires --card-code or --card-file (an offline Prism Card generated with `node cli.js card generate`)."
        );
      }
      encryptorOptions.cardCode = cardCode;
      const passkey = resolvePasskeyFromOption(options);
      if (passkey !== undefined) {
        encryptorOptions.passkey = passkey;
      }
    }
    encryptor = format === "v5"
      ? await createFileEncryptorV5(colors, encryptorOptions)
      : await createFileEncryptor(colors, encryptorOptions);
  }
  const metadata = buildFileMetadata(filename, mimeType, title);
  const metadataBytes = encodeFileMetadata(metadata);
  const inputFd = fs.openSync(resolvedInput, "r");
  const temp = createTempOutput(outPath, force);
  let committed = false;
  let output;
  try {
    let totalWritten = 0;
    writeAll(temp.fd, encryptor.headerBytes);
    totalWritten += encryptor.headerBytes.length;
    const metaFrame = await encryptor.encryptRecord("meta", 0, false, metadataBytes);
    writeAll(temp.fd, metaFrame);
    totalWritten += metaFrame.length;
    for (let index = 0; index < chunkCount; index += 1) {
      const offset = index * resolvedChunkSize;
      const length = index === chunkCount - 1 ? stat.size - offset : resolvedChunkSize;
      const buffer = Buffer.allocUnsafe(Math.max(0, length));
      if (length > 0) {
        readExact(inputFd, buffer, offset);
      }
      const frame = await encryptor.encryptRecord("data", index, index === chunkCount - 1, buffer);
      writeAll(temp.fd, frame);
      totalWritten += frame.length;
      if (chunkCount > 16 && (index + 1) % 64 === 0 && index + 1 < chunkCount) {
        process.stderr.write("Encrypting: " + (index + 1) + "/" + chunkCount + " chunks\n");
      }
    }
    const writtenPath = commitTempOutput(temp, force);
    committed = true;
    output = {
      version: encryptor.header.version,
      filename: metadata.filename,
      mimeType: metadata.mimeType,
      bytes: stat.size,
      encryptedBytes: totalWritten,
      chunks: chunkCount,
      packetId: encryptor.packetId,
      ...(format === "v6"
        ? {
          threshold: encryptor.header.gate.threshold,
          total: encryptor.header.gate.total
        }
        : {}),
      ...(format === "v8"
        ? {
          policyId: encryptor.policyId,
          clauses: encryptor.header.policy.clauses.length,
          humans: encryptor.header.humans.length
        }
        : {}),
      out: writtenPath
    };
  } catch (error) {
    if (!committed) {
      abortTempOutput(temp);
    }
    throw error;
  } finally {
    try {
      fs.closeSync(inputFd);
    } catch (_) {}
  }
  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}

async function runDecryptFile(options) {
  const force = getBooleanOption(options, "force");
  const inputPath = getOption(options, "input-file");
  const outPath = getOption(options, "out");
  if (!inputPath || inputPath === true) {
    throw new Error("Provide the .pseal container with --input-file.");
  }
  if (!outPath || outPath === true) {
    throw new Error("Provide the output file path with --out.");
  }
  if (
    getOption(options, "kdf") !== undefined ||
    getOption(options, "memory-kib") !== undefined ||
    getOption(options, "parallelism") !== undefined ||
    getOption(options, "iterations") !== undefined ||
    getOption(options, "chunk-size") !== undefined ||
    hasOptionInput(options, "new-passphrase") ||
    hasOptionInput(options, "old-passphrase")
  ) {
    throw new Error(
      "decrypt-file accepts only --passphrase/--passphrase-file, card/passkey/credential options, and file options."
    );
  }
  const credentialFiles = getOptionList(options, "credential-file");

  const resolvedInput = resolvePathFromCwd(inputPath);
  const stat = fs.statSync(resolvedInput);
  if (!stat.isFile()) {
    throw new Error("Input path is not a regular file: " + resolvedInput);
  }
  const inputFd = fs.openSync(resolvedInput, "r");
  try {
    const fileVersion = readContainerMagic(inputFd, stat.size);
    if (fileVersion === "v2") {
      if (
        getOption(options, "card-code") !== undefined ||
        getOption(options, "card-file") !== undefined ||
        getOption(options, "passkey-file") !== undefined ||
        credentialFiles.length > 0
      ) {
        throw new Error("--card-code, --card-file, and --passkey-file apply to v5 containers only; --credential-file applies to v6 human-gate containers only, or v8 policy containers.");
      }
      if (stat.size > MAX_FILE_CONTAINER_BYTES) {
        throw new Error("a .pseal input file exceeds the size limit of " + MAX_FILE_CONTAINER_BYTES + " bytes.");
      }
      if (hasAnyPassphraseOption(options)) {
        process.stderr.write("Warning: v2 file containers do not support passphrases; option ignored.\n");
      }
      const colors = resolveColors(options);
      const container = fs.readFileSync(resolvedInput);
      const result = await decryptFileBytes(container, colors);
      const writtenPath = writeBinaryFile(outPath, result.data, { force });
      process.stdout.write(JSON.stringify({
        version: result.header.version,
        packetId: result.header.packetId,
        title: result.metadata.title,
        filename: result.metadata.filename,
        mimeType: result.metadata.mimeType,
        bytes: result.data.length,
        out: writtenPath
      }, null, 2) + "\n");
      return;
    }

    let header;
    let headerLength;
    let decryptor;
    if (fileVersion === "v6" || fileVersion === "v8") {
      if (credentialFiles.length === 0) {
        if (fileVersion === "v6") {
          throw new Error(
            "v6 quorum files require at least one --credential-file JSON (repeat it for each supplied human share)."
          );
        }
        throw new Error(
          "v8 policy files require at least one --credential-file JSON (repeat it for each supplied human share)."
        );
      }
      const hasTopLevelColorInput =
        getOption(options, "color") !== undefined ||
        getOption(options, "colors") !== undefined;
      const hasGlobalPassphrase =
        hasOptionInput(options, "passphrase") ||
        (typeof process.env.PRISMSEAL_PASSPHRASE === "string" &&
          process.env.PRISMSEAL_PASSPHRASE.length > 0);
      if (
        hasTopLevelColorInput ||
        hasGlobalPassphrase ||
        getOption(options, "card-code") !== undefined ||
        getOption(options, "card-file") !== undefined ||
        getOption(options, "passkey-file") !== undefined
      ) {
        if (fileVersion === "v6") {
          throw new Error(
            "v6 files decrypt with --credential-file JSON only; put each share's colors, passphrase, Prism Card, and passkey inside its credential file."
          );
        }
        throw new Error(
          "v8 files decrypt with --credential-file JSON only; put each share's colors, passphrase, Prism Card, and passkey inside its credential file."
        );
      }
      const credentials = credentialFiles.map((filePath) => {
        if (typeof filePath !== "string") {
          throw new Error("--credential-file requires a path.");
        }
        return resolveCredentialFile(filePath);
      });
      ({ header, headerLength } = readStreamHeader(inputFd, stat.size, fileVersion));
      decryptor = fileVersion === "v6"
        ? await createFileDecryptorV6(header, null, { credentials })
        : await createFileDecryptorV8(header, null, { credentials });
    } else {
      if (credentialFiles.length > 0) {
        throw new Error("--credential-file applies to v6 human-gate containers only or v8 policy containers.");
      }
      const colors = resolveColors(options);
      const passphrase = resolvePassphraseOption(options);
      const cardCode = resolveCardCodeFromOptions(options);
      const passkey = resolvePasskeyFromOption(options);
      if (fileVersion !== "v5" && (cardCode !== undefined || passkey !== undefined)) {
        throw new Error("--card-code, --card-file, and --passkey-file apply to v5 containers only.");
      }
      ({ header, headerLength } = readStreamHeader(inputFd, stat.size, fileVersion));
      const decryptorOptions = { passphrase };
      if (cardCode !== undefined) {
        decryptorOptions.cardCode = cardCode;
      }
      if (passkey !== undefined) {
        decryptorOptions.passkey = passkey;
      }
      decryptor = fileVersion === "v5"
        ? await createFileDecryptorV5(header, colors, decryptorOptions)
        : await createFileDecryptor(header, colors, decryptorOptions);
    }
    const temp = createTempOutput(outPath, force);
    let committed = false;
    let output;
    try {
      let offset = headerLength;
      const metaRecord = readFramedFileRecord(inputFd, offset, MAX_FILE_METADATA_BYTES + 16, stat.size);
      if (metaRecord.nextOffset === stat.size) {
        throw new Error("Invalid tri-color file container: missing data record.");
      }
      const metaPlain = await decryptor.decryptRecord("meta", 0, false, metaRecord.framed);
      let parsedMetadata;
      try {
        parsedMetadata = JSON.parse(Buffer.from(metaPlain).toString("utf8"));
      } catch (_) {
        throw new Error("Invalid decrypted file metadata JSON.");
      }
      const metadata = validateFileMetadata(parsedMetadata);
      offset = metaRecord.nextOffset;
      let chunks = 0;
      let totalBytes = 0;
      let sawFinal = false;
      while (offset < stat.size) {
        if (chunks >= MAX_FILE_CHUNKS) {
          throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
        }
        const record = readFramedFileRecord(inputFd, offset, header.chunkSize + 16, stat.size);
        const isFinal = record.nextOffset === stat.size;
        const plain = await decryptor.decryptRecord("data", chunks, isFinal, record.framed);
        totalBytes += plain.length;
        if (totalBytes > MAX_STREAM_FILE_BYTES) {
          throw new Error("Decrypted file exceeds the supported size limit.");
        }
        writeAll(temp.fd, Buffer.from(plain));
        chunks += 1;
        offset = record.nextOffset;
        if (isFinal) {
          sawFinal = true;
          break;
        }
      }
      if (!sawFinal || offset !== stat.size || chunks < 1) {
        throw new Error("Invalid tri-color file container: missing final data record.");
      }
      const writtenPath = commitTempOutput(temp, force);
      committed = true;
      output = {
        version: header.version,
        packetId: header.packetId || header.fileId,
        title: metadata.title,
        filename: metadata.filename,
        mimeType: metadata.mimeType,
        bytes: totalBytes,
        chunks,
        ...(fileVersion === "v6"
          ? {
            threshold: header.gate.threshold,
            total: header.gate.total
          }
          : {}),
        ...(fileVersion === "v8"
          ? {
            policyId: header.policyId,
            clauses: header.policy.clauses.length,
            humans: header.humans.length
          }
          : {}),
        out: writtenPath
      };
    } catch (error) {
      if (!committed) {
        abortTempOutput(temp);
      }
      throw error;
    }
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
  } finally {
    try {
      fs.closeSync(inputFd);
    } catch (_) {}
  }
}

async function runRotateFile(options) {
  const oldColors = resolveColors(options);
  const newColors = resolveNewColors(options) || oldColors;
  const { oldPassphrase, newPassphrase } = resolveRotatePassphrases(options);
  const kdfOptions = resolveKdfOptions(options);
  const force = getBooleanOption(options, "force");
  const inputPath = getOption(options, "input-file");
  const outPath = getOption(options, "out");
  if (!inputPath || inputPath === true) {
    throw new Error("Provide the .pseal container with --input-file.");
  }
  if (!outPath || outPath === true) {
    throw new Error("Provide the output container path with --out.");
  }
  if (getOption(options, "format") !== undefined) {
    throw new Error("rotate-file always writes v3 containers; --format is not supported.");
  }
  const chunkSizeOption = parseIntegerOption(options, "chunk-size");
  if (
    chunkSizeOption !== undefined &&
    (chunkSizeOption < MIN_FILE_CHUNK_SIZE || chunkSizeOption > MAX_FILE_CHUNK_SIZE)
  ) {
    throw new Error(
      "--chunk-size must be an integer between " + MIN_FILE_CHUNK_SIZE + " and " + MAX_FILE_CHUNK_SIZE + "."
    );
  }

  const resolvedInput = resolvePathFromCwd(inputPath);
  const stat = fs.statSync(resolvedInput);
  if (!stat.isFile()) {
    throw new Error("Input path is not a regular file: " + resolvedInput);
  }
  const inputFd = fs.openSync(resolvedInput, "r");
  try {
    const fileVersion = readContainerMagic(inputFd, stat.size);
    if (fileVersion === "v2") {
      if (stat.size > MAX_FILE_CONTAINER_BYTES) {
        throw new Error("a .pseal input file exceeds the size limit of " + MAX_FILE_CONTAINER_BYTES + " bytes.");
      }
      const container = fs.readFileSync(resolvedInput);
      const result = await decryptFileBytes(container, oldColors);
      const chunkSize = chunkSizeOption === undefined ? DEFAULT_FILE_CHUNK_SIZE : chunkSizeOption;
      const outputContainer = await encryptFileBytes(
        result.data,
        result.metadata.filename,
        result.metadata.mimeType,
        newColors,
        {
          version: "v3",
          title: result.metadata.title,
          passphrase: newPassphrase,
          chunkSize,
          ...kdfOptions
        }
      );
      const writtenPath = writeBinaryFile(outPath, outputContainer, { force });
      const { header } = parseFileHeaderV3(outputContainer);
      process.stdout.write(JSON.stringify({
        fromVersion: result.header.version,
        version: header.version,
        oldPacketId: result.header.packetId,
        packetId: header.packetId,
        filename: result.metadata.filename,
        mimeType: result.metadata.mimeType,
        bytes: result.data.length,
        chunks: Math.max(1, Math.ceil(result.data.length / chunkSize)),
        out: writtenPath
      }, null, 2) + "\n");
      return;
    }
    if (fileVersion === "v5" || fileVersion === "v6") {
      throw new Error(
        "rotate-file does not support " + fileVersion +
          " human-gate containers yet. Decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format " +
          fileVersion + "`."
      );
    }
    if (fileVersion === "v8") {
      throw new Error(
        "rotate-file does not support v8 policy containers yet. Decrypt with `decrypt-file` and re-encrypt with `encrypt-file --format v8` using the desired participants and policy (keep the original only when rotating colors or passphrases)."
      );
    }

    const { header, headerLength } = readStreamHeader(inputFd, stat.size);
    if (chunkSizeOption !== undefined && chunkSizeOption !== header.chunkSize) {
      throw new Error(
        "rotate-file preserves the input chunk size; omit --chunk-size or use " + header.chunkSize + "."
      );
    }
    const oldDecryptor = await createFileDecryptor(header, oldColors, { passphrase: oldPassphrase });
    const newEncryptor = await createFileEncryptor(newColors, {
      ...kdfOptions,
      passphrase: newPassphrase,
      chunkSize: header.chunkSize
    });
    const temp = createTempOutput(outPath, force);
    let committed = false;
    let output;
    try {
      writeAll(temp.fd, newEncryptor.headerBytes);
      let offset = headerLength;
      const metaRecord = readFramedFileRecord(inputFd, offset, MAX_FILE_METADATA_BYTES + 16, stat.size);
      if (metaRecord.nextOffset === stat.size) {
        throw new Error("Invalid tri-color file container: missing data record.");
      }
      const metaPlain = await oldDecryptor.decryptRecord("meta", 0, false, metaRecord.framed);
      let parsedMetadata;
      try {
        parsedMetadata = JSON.parse(Buffer.from(metaPlain).toString("utf8"));
      } catch (_) {
        throw new Error("Invalid decrypted file metadata JSON.");
      }
      const metadata = validateFileMetadata(parsedMetadata);
      const newMetaFrame = await newEncryptor.encryptRecord("meta", 0, false, encodeFileMetadata(metadata));
      writeAll(temp.fd, newMetaFrame);
      offset = metaRecord.nextOffset;
      let chunks = 0;
      let totalBytes = 0;
      let sawFinal = false;
      while (offset < stat.size) {
        if (chunks >= MAX_FILE_CHUNKS) {
          throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
        }
        const record = readFramedFileRecord(inputFd, offset, header.chunkSize + 16, stat.size);
        const isFinal = record.nextOffset === stat.size;
        const plain = await oldDecryptor.decryptRecord("data", chunks, isFinal, record.framed);
        totalBytes += plain.length;
        if (totalBytes > MAX_STREAM_FILE_BYTES) {
          throw new Error("Decrypted file exceeds the supported size limit.");
        }
        const frame = await newEncryptor.encryptRecord("data", chunks, isFinal, plain);
        writeAll(temp.fd, frame);
        chunks += 1;
        offset = record.nextOffset;
        if (isFinal) {
          sawFinal = true;
          break;
        }
      }
      if (!sawFinal || offset !== stat.size || chunks < 1) {
        throw new Error("Invalid tri-color file container: missing final data record.");
      }
      const writtenPath = commitTempOutput(temp, force);
      committed = true;
      output = {
        fromVersion: header.version,
        version: newEncryptor.header.version,
        oldPacketId: header.packetId,
        packetId: newEncryptor.packetId,
        filename: metadata.filename,
        mimeType: metadata.mimeType,
        bytes: totalBytes,
        chunks,
        out: writtenPath
      };
    } catch (error) {
      if (!committed) {
        abortTempOutput(temp);
      }
      throw error;
    }
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
  } finally {
    try {
      fs.closeSync(inputFd);
    } catch (_) {}
  }
}

async function main() {
  const { command, options, positionals } = parseArgv(process.argv);

  if (!command || command === "help" || getOption(options, "help")) {
    printUsage();
    return;
  }

  assertSupportedOptions(command, options);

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

  if (command === "rotate") {
    await runRotate(options);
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

  if (command === "rotate-file") {
    await runRotateFile(options);
    return;
  }

  if (command === "card") {
    await runCardCommand(positionals, options);
    return;
  }

  if (command === "quorum-encrypt") {
    await runQuorumEncrypt(options);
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
