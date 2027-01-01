import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const cliPath = path.join(rootDir, "cli.js");
const colors = ["#FF0033", "#00C853", "#2979FF"];
const colorArgs = ["--color", colors[0], "--color", colors[1], "--color", colors[2]];

function runCli(args, options = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: rootDir,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    ...options
  });
}

test("CLI encrypts and decrypts v2 packets with structured output", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v2-"));
  try {
    const packetPath = path.join(temp, "packet.json");
    const htmlPath = path.join(temp, "page.html");
    const encrypted = runCli([
      "encrypt", ...colorArgs,
      "--title", "CLI v2",
      "--text", "hello v2 cli",
      "--out", packetPath,
      "--html-out", htmlPath
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const packet = JSON.parse(encrypted.stdout);
    assert.equal(packet.version, "tri-color-cipher/v2");
    assert.equal(fs.existsSync(packetPath), true);
    assert.equal(fs.existsSync(htmlPath), true);
    assert.equal(fs.readFileSync(htmlPath, "utf8").includes("Packet ID"), true);

    const decrypted = runCli([
      "decrypt",
      "--color", colors[2],
      "--color", colors[0],
      "--color", colors[1],
      "--input-file", packetPath
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    const result = JSON.parse(decrypted.stdout);
    assert.equal(result.kind, "single");
    assert.equal(result.legacy, false);
    assert.equal(result.results[0].content, "hello v2 cli");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI legacy v1 encrypt/decrypt and migrate commands work", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-migrate-"));
  try {
    const legacyPath = path.join(temp, "legacy.json");
    const migratedPath = path.join(temp, "migrated.json");
    const legacy = runCli([
      "encrypt", ...colorArgs,
      "--format", "v1",
      "--title", "Old Packet",
      "--text", "legacy cli secret",
      "--out", legacyPath
    ]);
    assert.equal(legacy.status, 0, legacy.stderr);
    assert.match(legacy.stderr, /legacy/i);
    const legacyPacket = JSON.parse(legacy.stdout);
    assert.equal(legacyPacket.version, "tri-color-cipher/v1");

    const decryptLegacy = runCli(["decrypt", ...colorArgs, "--input-file", legacyPath]);
    assert.equal(decryptLegacy.status, 0, decryptLegacy.stderr);
    assert.match(decryptLegacy.stderr, /migrate/);
    assert.equal(JSON.parse(decryptLegacy.stdout).results[0].content, "legacy cli secret");

    const migrate = runCli([
      "migrate", ...colorArgs,
      "--input-file", legacyPath,
      "--out", migratedPath
    ]);
    assert.equal(migrate.status, 0, migrate.stderr);
    assert.match(migrate.stderr, /Migrated/);
    const migrated = JSON.parse(migrate.stdout);
    assert.equal(migrated.version, "tri-color-cipher/v2");
    assert.equal(migrated.title, "Old Packet");

    const migratedDecrypt = runCli(["decrypt", ...colorArgs, "--input-file", migratedPath]);
    assert.equal(migratedDecrypt.status, 0, migratedDecrypt.stderr);
    assert.equal(JSON.parse(migratedDecrypt.stdout).results[0].content, "legacy cli secret");

    const overwriteWithoutForce = runCli([
      "migrate", ...colorArgs,
      "--input-file", legacyPath,
      "--out", migratedPath
    ]);
    assert.notEqual(overwriteWithoutForce.status, 0);
    assert.match(overwriteWithoutForce.stderr, /already exists/);
    const overwriteWithForce = runCli([
      "migrate", ...colorArgs,
      "--input-file", legacyPath,
      "--out", migratedPath,
      "--force"
    ]);
    assert.equal(overwriteWithForce.status, 0, overwriteWithForce.stderr);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI batch ZIP and pages stay inside the requested directory even with hostile prefix", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-batch-"));
  try {
    const pagesDir = path.join(temp, "pages");
    const zipPath = path.join(temp, "batch.zip");
    const result = runCli([
      "batch", ...colorArgs,
      "--prefix", "..",
      "--text", "One | alpha\nTwo | beta",
      "--out", path.join(temp, "batch.json"),
      "--pages-dir", pagesDir,
      "--zip-out", zipPath
    ]);
    assert.equal(result.status, 0, result.stderr);
    const envelope = JSON.parse(result.stdout);
    assert.equal(envelope.version, "tri-color-cipher-batch/v2");
    assert.equal(fs.existsSync(path.join(temp, "batch-envelope.json")), false);
    assert.equal(fs.existsSync(pagesDir), true);
    const entries = fs.readdirSync(pagesDir);
    assert.ok(entries.some((name) => name.startsWith("prismseal-batch")));
    assert.equal(fs.existsSync(zipPath), true);
    assert.equal(fs.readFileSync(zipPath)[0], 0x50);

    const decrypted = runCli([
      "decrypt", ...colorArgs,
      "--input-file", path.join(temp, "batch.json")
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    assert.deepEqual(
      JSON.parse(decrypted.stdout).results.map((item) => item.content),
      ["alpha", "beta"]
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI encrypt-file and decrypt-file round-trip binary data with overwrite guards", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-file-"));
  try {
    const inputPath = path.join(temp, "secret-报告.bin");
    const containerPath = path.join(temp, "secret-报告.bin.pseal");
    const outputPath = path.join(temp, "restored.bin");
    const original = crypto.getRandomValues(new Uint8Array(2048));
    fs.writeFileSync(inputPath, original);

    const encrypted = runCli([
      "encrypt-file", ...colorArgs,
      "--input-file", inputPath,
      "--out", containerPath,
      "--title", "File Title"
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const summary = JSON.parse(encrypted.stdout);
    assert.equal(summary.version, "tri-color-file/v2");
    assert.equal(summary.bytes, 2048);
    assert.equal(fs.existsSync(containerPath), true);
    assert.equal(Buffer.from(fs.readFileSync(containerPath)).includes(Buffer.from("secret-报告")), false);

    const decrypted = runCli([
      "decrypt-file", ...colorArgs,
      "--input-file", containerPath,
      "--out", outputPath
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    assert.deepEqual(fs.readFileSync(outputPath), Buffer.from(original));
    const decryptedSummary = JSON.parse(decrypted.stdout);
    assert.equal(decryptedSummary.title, "File Title");
    assert.equal(decryptedSummary.mimeType, "application/octet-stream");

    const guard = runCli([
      "decrypt-file", ...colorArgs,
      "--input-file", containerPath,
      "--out", outputPath
    ]);
    assert.notEqual(guard.status, 0);
    assert.match(guard.stderr, /already exists/);
    const forced = runCli([
      "decrypt-file", ...colorArgs,
      "--input-file", containerPath,
      "--out", outputPath,
      "--force"
    ]);
    assert.equal(forced.status, 0, forced.stderr);

    const wrongKey = runCli([
      "decrypt-file",
      "--color", "#FF0033",
      "--color", "#00C853",
      "--color", "#2979FE",
      "--input-file", containerPath,
      "--out", path.join(temp, "wrong.bin")
    ]);
    assert.notEqual(wrongKey.status, 0);
    assert.match(wrongKey.stderr, /File decryption failed/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI validates format and iteration options", () => {
  const badFormat = runCli(["encrypt", ...colorArgs, "--format", "v3", "--text", "x"]);
  assert.notEqual(badFormat.status, 0);
  assert.match(badFormat.stderr, /--format/);

  const badIterations = runCli(["encrypt", ...colorArgs, "--iterations", "1000", "--text", "x"]);
  assert.notEqual(badIterations.status, 0);
  assert.match(badIterations.stderr, /between 600000 and 2000000/);

  const v1Iterations = runCli(["encrypt", ...colorArgs, "--format", "v1", "--iterations", "600000", "--text", "x"]);
  assert.notEqual(v1Iterations.status, 0);
  assert.match(v1Iterations.stderr, /only supported for v2/);
});

test("CLI migrate --force re-encrypts v2 input and --pages-dir protects existing pages", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-migrate-force-"));
  try {
    const v2Path = path.join(temp, "v2.json");
    const encrypt = runCli([
      "encrypt", ...colorArgs,
      "--title", "Force Reencrypt",
      "--text", "fresh randomness test",
      "--out", v2Path
    ]);
    assert.equal(encrypt.status, 0, encrypt.stderr);
    const original = JSON.parse(encrypt.stdout);

    const reusedPath = path.join(temp, "reused.json");
    const reused = runCli([
      "migrate", ...colorArgs,
      "--input-file", v2Path,
      "--out", reusedPath
    ]);
    assert.equal(reused.status, 0, reused.stderr);
    assert.match(reused.stderr, /reused without re-encryption/);
    const reusedPacket = JSON.parse(reused.stdout);
    assert.equal(reusedPacket.salt, original.salt);
    assert.equal(reusedPacket.cipherText, original.cipherText);

    const forcedPath = path.join(temp, "forced.json");
    const forced = runCli([
      "migrate", ...colorArgs,
      "--input-file", v2Path,
      "--out", forcedPath,
      "--force"
    ]);
    assert.equal(forced.status, 0, forced.stderr);
    assert.match(forced.stderr, /Re-encrypted .*\(--force\)/);
    const forcedPacket = JSON.parse(forced.stdout);
    assert.notEqual(forcedPacket.salt, original.salt);
    assert.notEqual(forcedPacket.iv, original.iv);
    assert.notEqual(forcedPacket.cipherText, original.cipherText);
    const forcedDecrypt = runCli(["decrypt", ...colorArgs, "--input-file", forcedPath]);
    assert.equal(forcedDecrypt.status, 0, forcedDecrypt.stderr);
    assert.equal(JSON.parse(forcedDecrypt.stdout).results[0].content, "fresh randomness test");

    const badIterations = runCli([
      "migrate", ...colorArgs,
      "--input-file", v2Path,
      "--iterations", "10"
    ]);
    assert.notEqual(badIterations.status, 0);
    assert.match(badIterations.stderr, /between 600000 and 2000000/);

    const legacyBatchPath = path.join(temp, "legacy-batch.json");
    const legacyBatch = runCli([
      "batch", ...colorArgs,
      "--format", "v1",
      "--prefix", "Migrate Pages",
      "--text", "One | alpha\nTwo | beta",
      "--out", legacyBatchPath
    ]);
    assert.equal(legacyBatch.status, 0, legacyBatch.stderr);

    const pagesDir = path.join(temp, "pages");
    const migratePages = runCli([
      "migrate", ...colorArgs,
      "--input-file", legacyBatchPath,
      "--pages-dir", pagesDir
    ]);
    assert.equal(migratePages.status, 0, migratePages.stderr);
    const htmlFiles = [];
    function collect(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) collect(full);
        else if (entry.name.endsWith(".html")) htmlFiles.push(full);
      }
    }
    collect(pagesDir);
    assert.equal(htmlFiles.length, 2);
    const targetPage = htmlFiles[0];
    fs.writeFileSync(targetPage, "OLD-MARKER", "utf8");

    const blocked = runCli([
      "migrate", ...colorArgs,
      "--input-file", legacyBatchPath,
      "--pages-dir", pagesDir
    ]);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /already exists/);
    assert.equal(fs.readFileSync(targetPage, "utf8"), "OLD-MARKER");

    const forcedPages = runCli([
      "migrate", ...colorArgs,
      "--input-file", legacyBatchPath,
      "--pages-dir", pagesDir,
      "--force"
    ]);
    assert.equal(forcedPages.status, 0, forcedPages.stderr);
    const restored = fs.readFileSync(targetPage, "utf8");
    assert.notEqual(restored, "OLD-MARKER");
    assert.match(restored, /PrismSeal Export Page/);
    assert.equal(restored.includes("Legacy v1 packet"), false);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI rejects unknown options and options missing values", () => {
  const missingValue = runCli(["encrypt", ...colorArgs, "--text", "x", "--out"]);
  assert.notEqual(missingValue.status, 0);
  assert.match(missingValue.stderr, /requires a value/);

  const unknown = runCli(["encrypt", ...colorArgs, "--text", "x", "--bogus", "value"]);
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /Unknown option: --bogus/);

  const booleanValue = runCli(["encrypt", ...colorArgs, "--text", "x", "--force=maybe"]);
  assert.notEqual(booleanValue.status, 0);
  assert.match(booleanValue.stderr, /does not take a value/);
});

test("CLI stdin preserves UTF-8 characters crossing pipe chunk boundaries", () => {
  const plaintext = "a".repeat(65535) + "你END";
  const encrypted = runCli([
    "encrypt", ...colorArgs,
    "--title", "Stdin UTF8",
    "--stdin"
  ], { input: plaintext });
  assert.equal(encrypted.status, 0, encrypted.stderr);
  assert.equal(JSON.parse(encrypted.stdout).version, "tri-color-cipher/v2");

  const decrypted = runCli([
    "decrypt", ...colorArgs,
    "--stdin"
  ], { input: encrypted.stdout });
  assert.equal(decrypted.status, 0, decrypted.stderr);
  assert.equal(JSON.parse(decrypted.stdout).results[0].content, plaintext);
});

test("CLI batch refuses to overwrite existing outputs without --force", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-batch-force-"));
  try {
    const batchPath = path.join(temp, "batch.json");
    const pagesDir = path.join(temp, "pages");
    const zipPath = path.join(temp, "batch.zip");
    const first = runCli([
      "batch", ...colorArgs,
      "--prefix", "Overwrite Guard",
      "--text", "One | alpha\nTwo | beta",
      "--out", batchPath,
      "--pages-dir", pagesDir,
      "--zip-out", zipPath
    ]);
    assert.equal(first.status, 0, first.stderr);
    const firstBatch = fs.readFileSync(batchPath, "utf8");

    const existingOut = runCli([
      "batch", ...colorArgs,
      "--text", "One | changed",
      "--out", batchPath
    ]);
    assert.notEqual(existingOut.status, 0);
    assert.match(existingOut.stderr, /already exists/);
    assert.equal(fs.readFileSync(batchPath, "utf8"), firstBatch);

    const pageFile = path.join(pagesDir, "Overwrite-Guard", "01-One.html");
    assert.equal(fs.existsSync(pageFile), true);
    fs.writeFileSync(pageFile, "OLD-MARKER", "utf8");
    const existingPages = runCli([
      "batch", ...colorArgs,
      "--prefix", "Overwrite Guard",
      "--text", "One | alpha",
      "--pages-dir", pagesDir
    ]);
    assert.notEqual(existingPages.status, 0);
    assert.match(existingPages.stderr, /already exists/);
    assert.equal(fs.readFileSync(pageFile, "utf8"), "OLD-MARKER");

    const forced = runCli([
      "batch", ...colorArgs,
      "--prefix", "Overwrite Guard",
      "--text", "One | alpha\nTwo | beta",
      "--out", batchPath,
      "--pages-dir", pagesDir,
      "--zip-out", zipPath,
      "--force"
    ]);
    assert.equal(forced.status, 0, forced.stderr);
    assert.notEqual(fs.readFileSync(pageFile, "utf8"), "OLD-MARKER");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
