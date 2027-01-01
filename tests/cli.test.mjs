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
const baseEnv = { ...process.env };
for (const key of ["PRISMSEAL_PASSPHRASE", "PRISMSEAL_OLD_PASSPHRASE", "PRISMSEAL_NEW_PASSPHRASE"]) {
  delete baseEnv[key];
}

function runCli(args, options = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: rootDir,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: baseEnv,
    ...options
  });
}

test("CLI encrypts and decrypts v3 packets with structured output", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v2-"));
  try {
    const packetPath = path.join(temp, "packet.json");
    const htmlPath = path.join(temp, "page.html");
    const encrypted = runCli([
      "encrypt", ...colorArgs,
      "--title", "CLI v3",
      "--text", "hello v3 cli",
      "--out", packetPath,
      "--html-out", htmlPath
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const packet = JSON.parse(encrypted.stdout);
    assert.equal(packet.version, "tri-color-cipher/v3");
    assert.equal(packet.kdf.name, "argon2id");
    assert.equal(packet.hasPassphrase, false);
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
    assert.equal(result.results[0].content, "hello v3 cli");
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
    assert.equal(migrated.version, "tri-color-cipher/v3");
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
    assert.equal(envelope.version, "tri-color-cipher-batch/v3");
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
    assert.equal(summary.version, "tri-color-file/v3");
    assert.equal(summary.chunks, 1);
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

test("CLI validates format, KDF, and iteration options", () => {
  const badFormat = runCli(["encrypt", ...colorArgs, "--format", "v9", "--text", "x"]);
  assert.notEqual(badFormat.status, 0);
  assert.match(badFormat.stderr, /--format/);

  const badIterations = runCli(["encrypt", ...colorArgs, "--iterations", "1000", "--text", "x"]);
  assert.notEqual(badIterations.status, 0);
  assert.match(badIterations.stderr, /between 2 and 10/);

  const badPbkdf2Iterations = runCli([
    "encrypt", ...colorArgs, "--kdf", "pbkdf2", "--iterations", "1000", "--text", "x"
  ]);
  assert.notEqual(badPbkdf2Iterations.status, 0);
  assert.match(badPbkdf2Iterations.stderr, /between 600000 and 2000000/);

  const v1Iterations = runCli(["encrypt", ...colorArgs, "--format", "v1", "--iterations", "600000", "--text", "x"]);
  assert.notEqual(v1Iterations.status, 0);
  assert.match(v1Iterations.stderr, /only supported for v2\/v3/);

  const v2Kdf = runCli(["encrypt", ...colorArgs, "--format", "v2", "--kdf", "pbkdf2", "--text", "x"]);
  assert.notEqual(v2Kdf.status, 0);
  assert.match(v2Kdf.stderr, /only supported for v3/);

  const v2Passphrase = runCli(["encrypt", ...colorArgs, "--format", "v2", "--passphrase", "pw", "--text", "x"]);
  assert.notEqual(v2Passphrase.status, 0);
  assert.match(v2Passphrase.stderr, /only supported for v3/);

  const badKdf = runCli(["encrypt", ...colorArgs, "--kdf", "scrypt", "--text", "x"]);
  assert.notEqual(badKdf.status, 0);
  assert.match(badKdf.stderr, /--kdf must be argon2id or pbkdf2/);

  const encryptNewPassphrase = runCli([
    "encrypt", ...colorArgs, "--text", "x", "--new-passphrase", "intended secret"
  ]);
  assert.notEqual(encryptNewPassphrase.status, 0);
  assert.match(encryptNewPassphrase.stderr, /--new-passphrase is not supported by encrypt/);

  const encryptOldPassphrase = runCli([
    "encrypt", ...colorArgs, "--text", "x", "--old-passphrase", "old secret"
  ]);
  assert.notEqual(encryptOldPassphrase.status, 0);
  assert.match(encryptOldPassphrase.stderr, /--old-passphrase is not supported by encrypt/);

  const batchNewPassphrase = runCli([
    "batch", ...colorArgs, "--text", "A | one", "--new-passphrase", "intended secret"
  ]);
  assert.notEqual(batchNewPassphrase.status, 0);
  assert.match(batchNewPassphrase.stderr, /--new-passphrase is not supported by batch/);
});

test("CLI migrate --force re-encrypts v3 input, upgrades v2, and --pages-dir protects existing pages", () => {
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
    assert.equal(reusedPacket.kdf.salt, original.kdf.salt);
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
    assert.notEqual(forcedPacket.kdf.salt, original.kdf.salt);
    assert.notEqual(forcedPacket.iv, original.iv);
    assert.notEqual(forcedPacket.cipherText, original.cipherText);
    const forcedDecrypt = runCli(["decrypt", ...colorArgs, "--input-file", forcedPath]);
    assert.equal(forcedDecrypt.status, 0, forcedDecrypt.stderr);
    assert.equal(JSON.parse(forcedDecrypt.stdout).results[0].content, "fresh randomness test");

    const badIterations = runCli([
      "migrate", ...colorArgs,
      "--input-file", v2Path,
      "--kdf", "pbkdf2",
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
  assert.equal(JSON.parse(encrypted.stdout).version, "tri-color-cipher/v3");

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

test("CLI v3 passphrases work via flags, files, and environment; rotate changes keys and passphrases", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-pass-"));
  try {
    const packetPath = path.join(temp, "secret.json");
    const passFile = path.join(temp, "pass.txt");
    fs.writeFileSync(passFile, "cli pass\n", "utf8");
    const encrypted = runCli([
      "encrypt", ...colorArgs,
      "--title", "Passphrase Packet",
      "--text", "protected by fourth secret",
      "--passphrase", "cli pass",
      "--out", packetPath
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const packet = JSON.parse(encrypted.stdout);
    assert.equal(packet.version, "tri-color-cipher/v3");
    assert.equal(packet.kdf.name, "argon2id");
    assert.equal(packet.hasPassphrase, true);
    assert.equal(JSON.stringify(packet).includes("cli pass"), false);

    const missing = runCli(["decrypt", ...colorArgs, "--input-file", packetPath]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /requires a passphrase/);

    const wrong = runCli(["decrypt", ...colorArgs, "--passphrase", "wrong", "--input-file", packetPath]);
    assert.notEqual(wrong.status, 0);
    assert.match(wrong.stderr, /Decryption failed/);

    const viaFile = runCli([
      "decrypt", ...colorArgs,
      "--passphrase-file", passFile,
      "--input-file", packetPath
    ]);
    assert.equal(viaFile.status, 0, viaFile.stderr);
    assert.equal(JSON.parse(viaFile.stdout).results[0].content, "protected by fourth secret");

    const viaEnv = runCli(["decrypt", ...colorArgs, "--input-file", packetPath], {
      env: { ...baseEnv, PRISMSEAL_PASSPHRASE: "cli pass" }
    });
    assert.equal(viaEnv.status, 0, viaEnv.stderr);
    assert.equal(JSON.parse(viaEnv.stdout).results[0].content, "protected by fourth secret");

    const newColors = ["#112233", "#445566", "#778899"];
    const newColorArgs = ["--new-color", newColors[0], "--new-color", newColors[1], "--new-color", newColors[2]];
    const rotatedPath = path.join(temp, "rotated.json");
    const rotatedHtmlPath = path.join(temp, "rotated.html");
    const rotated = runCli([
      "rotate", ...colorArgs, ...newColorArgs,
      "--passphrase", "cli pass",
      "--new-passphrase", "new cli pass",
      "--input-file", packetPath,
      "--out", rotatedPath,
      "--html-out", rotatedHtmlPath
    ]);
    assert.equal(rotated.status, 0, rotated.stderr);
    const rotatedPacket = JSON.parse(rotated.stdout);
    assert.equal(rotatedPacket.version, "tri-color-cipher/v3");
    assert.equal(rotatedPacket.hasPassphrase, true);
    assert.notEqual(rotatedPacket.cipherText, packet.cipherText);
    assert.match(fs.readFileSync(rotatedHtmlPath, "utf8"), /id="passphrase"/);

    const newColorArgs3 = newColors.flatMap((color) => ["--color", color]);
    const rotatedDecrypt = runCli([
      "decrypt", ...newColorArgs3,
      "--passphrase", "new cli pass",
      "--input-file", rotatedPath
    ]);
    assert.equal(rotatedDecrypt.status, 0, rotatedDecrypt.stderr);
    assert.equal(JSON.parse(rotatedDecrypt.stdout).results[0].content, "protected by fourth secret");

    const oldKey = runCli([
      "decrypt", ...colorArgs,
      "--passphrase", "new cli pass",
      "--input-file", rotatedPath
    ]);
    assert.notEqual(oldKey.status, 0);
    assert.match(oldKey.stderr, /Decryption failed/);

    const sameColorsPath = path.join(temp, "same-colors.json");
    const changedPassphrase = runCli([
      "rotate", ...colorArgs,
      "--passphrase", "cli pass",
      "--new-passphrase", "changed only pass",
      "--input-file", packetPath,
      "--out", sameColorsPath
    ]);
    assert.equal(changedPassphrase.status, 0, changedPassphrase.stderr);
    const changedDecrypt = runCli([
      "decrypt", ...colorArgs,
      "--passphrase", "changed only pass",
      "--input-file", sameColorsPath
    ]);
    assert.equal(changedDecrypt.status, 0, changedDecrypt.stderr);
    assert.equal(JSON.parse(changedDecrypt.stdout).results[0].content, "protected by fourth secret");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI migrate upgrades v2 packets to v3 and rejects old passphrase flags", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v2-upgrade-"));
  try {
    const v2Path = path.join(temp, "v2.json");
    const v3Path = path.join(temp, "v3.json");
    const encrypted = runCli([
      "encrypt", ...colorArgs,
      "--format", "v2",
      "--iterations", "600000",
      "--text", "upgrade me",
      "--out", v2Path
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    assert.equal(JSON.parse(encrypted.stdout).version, "tri-color-cipher/v2");

    const migrated = runCli([
      "migrate", ...colorArgs,
      "--passphrase", "migrated pass",
      "--input-file", v2Path,
      "--out", v3Path
    ]);
    assert.equal(migrated.status, 0, migrated.stderr);
    const migratedPacket = JSON.parse(migrated.stdout);
    assert.equal(migratedPacket.version, "tri-color-cipher/v3");
    assert.equal(migratedPacket.hasPassphrase, true);
    const decrypted = runCli([
      "decrypt", ...colorArgs,
      "--passphrase", "migrated pass",
      "--input-file", v3Path
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    assert.equal(JSON.parse(decrypted.stdout).results[0].content, "upgrade me");

    const wrongFlag = runCli([
      "migrate", ...colorArgs,
      "--new-passphrase", "x",
      "--input-file", v2Path
    ]);
    assert.notEqual(wrongFlag.status, 0);
    assert.match(wrongFlag.stderr, /use rotate/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI streaming v3 files support passphrases, rotation, tamper rejection, and overwrite guards", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-stream-"));
  try {
    const inputPath = path.join(temp, "input.bin");
    const containerPath = path.join(temp, "input.bin.pseal");
    const outputPath = path.join(temp, "restored.bin");
    const passFile = path.join(temp, "file-pass.txt");
    fs.writeFileSync(passFile, "file pass\n", "utf8");
    const original = Buffer.alloc(150000);
    for (let index = 0; index < original.length; index += 1) {
      original[index] = (index * 7 + 13) % 251;
    }
    fs.writeFileSync(inputPath, original);

    const encrypted = runCli([
      "encrypt-file", ...colorArgs,
      "--input-file", inputPath,
      "--out", containerPath,
      "--passphrase", "file pass",
      "--chunk-size", "65536",
      "--title", "Streamed File"
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const summary = JSON.parse(encrypted.stdout);
    assert.equal(summary.version, "tri-color-file/v3");
    assert.equal(summary.chunks, 3);
    assert.equal(summary.bytes, original.length);
    assert.ok(summary.encryptedBytes > original.length);
    assert.match(summary.packetId, /^[0-9a-f]{16}$/);
    const containerBytes = fs.readFileSync(containerPath);
    assert.equal(containerBytes.includes(Buffer.from("input.bin")), false);
    assert.equal(containerBytes.includes(Buffer.from("Streamed File")), false);

    const noPass = runCli(["decrypt-file", ...colorArgs, "--input-file", containerPath, "--out", outputPath]);
    assert.notEqual(noPass.status, 0);
    assert.match(noPass.stderr, /requires a passphrase/);
    assert.equal(fs.existsSync(outputPath), false);

    const wrongPass = runCli([
      "decrypt-file", ...colorArgs,
      "--passphrase", "wrong file pass",
      "--input-file", containerPath,
      "--out", outputPath
    ]);
    assert.notEqual(wrongPass.status, 0);
    assert.match(wrongPass.stderr, /File decryption failed/);
    assert.equal(fs.existsSync(outputPath), false);

    const decrypted = runCli([
      "decrypt-file", ...colorArgs,
      "--passphrase-file", passFile,
      "--input-file", containerPath,
      "--out", outputPath
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    assert.deepEqual(fs.readFileSync(outputPath), original);
    const decryptedSummary = JSON.parse(decrypted.stdout);
    assert.equal(decryptedSummary.version, "tri-color-file/v3");
    assert.equal(decryptedSummary.chunks, 3);
    assert.equal(decryptedSummary.title, "Streamed File");

    const tamperedPath = path.join(temp, "tampered.pseal");
    const tamperedBytes = Buffer.from(containerBytes);
    tamperedBytes[tamperedBytes.length - 1] ^= 0x01;
    fs.writeFileSync(tamperedPath, tamperedBytes);
    const tamperedOut = path.join(temp, "tampered-out.bin");
    const tampered = runCli([
      "decrypt-file", ...colorArgs,
      "--passphrase", "file pass",
      "--input-file", tamperedPath,
      "--out", tamperedOut
    ]);
    assert.notEqual(tampered.status, 0);
    assert.match(tampered.stderr, /File decryption failed/);
    assert.equal(fs.existsSync(tamperedOut), false);

    const truncatedPath = path.join(temp, "truncated.pseal");
    fs.writeFileSync(truncatedPath, containerBytes.subarray(0, containerBytes.length - 10));
    const truncated = runCli([
      "decrypt-file", ...colorArgs,
      "--passphrase", "file pass",
      "--input-file", truncatedPath,
      "--out", path.join(temp, "truncated-out.bin")
    ]);
    assert.notEqual(truncated.status, 0);
    assert.equal(fs.existsSync(path.join(temp, "truncated-out.bin")), false);

    const overwriteGuard = runCli([
      "encrypt-file", ...colorArgs,
      "--input-file", inputPath,
      "--out", containerPath,
      "--passphrase", "file pass"
    ]);
    assert.notEqual(overwriteGuard.status, 0);
    assert.match(overwriteGuard.stderr, /already exists/);

    const ignoredOldPassphrase = runCli([
      "encrypt-file", ...colorArgs,
      "--input-file", inputPath,
      "--out", path.join(temp, "never-created.pseal"),
      "--old-passphrase", "must not be ignored"
    ]);
    assert.notEqual(ignoredOldPassphrase.status, 0);
    assert.match(ignoredOldPassphrase.stderr, /--old-passphrase is not supported by encrypt-file/);
    assert.equal(fs.existsSync(path.join(temp, "never-created.pseal")), false);

    const newColors = ["#112233", "#445566", "#778899"];
    const newColorArgs = ["--new-color", newColors[0], "--new-color", newColors[1], "--new-color", newColors[2]];
    const rotatedPath = path.join(temp, "rotated.pseal");
    const rotated = runCli([
      "rotate-file", ...colorArgs, ...newColorArgs,
      "--old-passphrase", "file pass",
      "--new-passphrase", "rotated file pass",
      "--input-file", containerPath,
      "--out", rotatedPath
    ]);
    assert.equal(rotated.status, 0, rotated.stderr);
    const rotatedSummary = JSON.parse(rotated.stdout);
    assert.equal(rotatedSummary.fromVersion, "tri-color-file/v3");
    assert.equal(rotatedSummary.version, "tri-color-file/v3");
    assert.equal(rotatedSummary.chunks, 3);
    assert.notEqual(rotatedSummary.packetId, summary.packetId);

    const newColorArgs3 = newColors.flatMap((color) => ["--color", color]);
    const rotatedOut = path.join(temp, "rotated-out.bin");
    const rotatedDecrypt = runCli([
      "decrypt-file", ...newColorArgs3,
      "--passphrase", "rotated file pass",
      "--input-file", rotatedPath,
      "--out", rotatedOut
    ]);
    assert.equal(rotatedDecrypt.status, 0, rotatedDecrypt.stderr);
    assert.deepEqual(fs.readFileSync(rotatedOut), original);

    const legacyInput = path.join(temp, "legacy.bin");
    const legacyContainer = path.join(temp, "legacy.pseal");
    const legacyOut = path.join(temp, "legacy-out.bin");
    fs.writeFileSync(legacyInput, "legacy v2 file body", "utf8");
    const legacyEncrypt = runCli([
      "encrypt-file", ...colorArgs,
      "--format", "v2",
      "--iterations", "600000",
      "--input-file", legacyInput,
      "--out", legacyContainer
    ]);
    assert.equal(legacyEncrypt.status, 0, legacyEncrypt.stderr);
    assert.equal(JSON.parse(legacyEncrypt.stdout).version, "tri-color-file/v2");
    const legacyDecrypt = runCli([
      "decrypt-file", ...colorArgs,
      "--input-file", legacyContainer,
      "--out", legacyOut
    ]);
    assert.equal(legacyDecrypt.status, 0, legacyDecrypt.stderr);
    assert.equal(fs.readFileSync(legacyOut, "utf8"), "legacy v2 file body");

    const legacyRotated = path.join(temp, "legacy-rotated.pseal");
    const legacyRotation = runCli([
      "rotate-file", ...colorArgs, ...newColorArgs,
      "--new-passphrase", "v2 rotated pass",
      "--input-file", legacyContainer,
      "--out", legacyRotated
    ]);
    assert.equal(legacyRotation.status, 0, legacyRotation.stderr);
    assert.equal(JSON.parse(legacyRotation.stdout).fromVersion, "tri-color-file/v2");
    const legacyRotatedOut = path.join(temp, "legacy-rotated-out.bin");
    const legacyRotatedDecrypt = runCli([
      "decrypt-file", ...newColorArgs3,
      "--passphrase", "v2 rotated pass",
      "--input-file", legacyRotated,
      "--out", legacyRotatedOut
    ]);
    assert.equal(legacyRotatedDecrypt.status, 0, legacyRotatedDecrypt.stderr);
    assert.equal(fs.readFileSync(legacyRotatedOut, "utf8"), "legacy v2 file body");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI accepts arrays of signed batch envelopes for decrypt, migrate, and rotate", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-array-"));
  try {
    const firstPath = path.join(temp, "part1.json");
    const secondPath = path.join(temp, "part2.json");
    const arrayPath = path.join(temp, "parts.json");
    for (const [filePath, prefix, text] of [
      [firstPath, "Array Part 1", "A | alpha"],
      [secondPath, "Array Part 2", "B | beta"]
    ]) {
      const envelope = runCli([
        "batch", ...colorArgs,
        "--kdf", "pbkdf2", "--iterations", "600000",
        "--prefix", prefix,
        "--text", text,
        "--passphrase", "array pass",
        "--out", filePath
      ]);
      assert.equal(envelope.status, 0, envelope.stderr);
    }
    const parts = [JSON.parse(fs.readFileSync(firstPath, "utf8")), JSON.parse(fs.readFileSync(secondPath, "utf8"))];
    fs.writeFileSync(arrayPath, JSON.stringify(parts), "utf8");

    const decrypted = runCli([
      "decrypt", ...colorArgs,
      "--passphrase", "array pass",
      "--input-file", arrayPath
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    const decryptedResult = JSON.parse(decrypted.stdout);
    assert.equal(decryptedResult.kind, "batch");
    assert.equal(decryptedResult.envelopes.length, 2);
    assert.deepEqual(decryptedResult.results.map((item) => item.content), ["alpha", "beta"]);

    const migratedPath = path.join(temp, "migrated.json");
    const migrated = runCli([
      "migrate", ...colorArgs,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--passphrase", "array pass",
      "--input-file", arrayPath,
      "--out", migratedPath
    ]);
    assert.equal(migrated.status, 0, migrated.stderr);
    const migratedArray = JSON.parse(migrated.stdout);
    assert.equal(Array.isArray(migratedArray), true);
    assert.equal(migratedArray.length, 2);
    assert.match(migrated.stderr, /verified and reused/);

    const rotatedPath = path.join(temp, "rotated.json");
    const rotated = runCli([
      "rotate", ...colorArgs,
      "--new-colors", "#112233,#445566,#778899",
      "--passphrase", "array pass",
      "--new-passphrase", "array new pass",
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--input-file", arrayPath,
      "--out", rotatedPath
    ]);
    assert.equal(rotated.status, 0, rotated.stderr);
    const rotatedEnvelope = JSON.parse(rotated.stdout);
    assert.equal(rotatedEnvelope.itemCount, 2);

    const rotatedDecrypt = runCli([
      "decrypt",
      "--color", "#112233", "--color", "#445566", "--color", "#778899",
      "--passphrase", "array new pass",
      "--input-file", rotatedPath
    ]);
    assert.equal(rotatedDecrypt.status, 0, rotatedDecrypt.stderr);
    assert.deepEqual(
      JSON.parse(rotatedDecrypt.stdout).results.map((item) => item.content),
      ["alpha", "beta"]
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI Prism Card, v4 single-card, and quorum human-gate commands work", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v4-"));
  try {
    const card1Html = path.join(temp, "card1.html");
    const card1Json = path.join(temp, "card1.json");
    const card2Html = path.join(temp, "card2.html");
    const card2Json = path.join(temp, "card2.json");
    const gen1 = runCli([
      "card", "generate", "--label", "Alice", "--out", card1Html, "--json-out", card1Json
    ]);
    assert.equal(gen1.status, 0, gen1.stderr);
    const gen1Summary = JSON.parse(gen1.stdout);
    assert.match(gen1Summary.id, /^PC-[0-9A-F]{8}$/);
    assert.equal(gen1Summary.id, gen1Summary.id.toUpperCase());
    assert.equal(gen1.stdout.includes("PSPC1-"), false);
    assert.equal(fs.existsSync(card1Html), true);
    assert.equal(fs.existsSync(card1Json), true);
    assert.match(gen1.stderr, /offline/i);
    const card1 = JSON.parse(fs.readFileSync(card1Json, "utf8"));
    assert.match(card1.code, /^PSPC1(?:-[0-9A-Z]{4}){9}$/);
    assert.equal(card1.swatches.length, 12);
    assert.ok(fs.readFileSync(card1Html, "utf8").includes(card1.code));
    if (process.platform !== "win32") {
      assert.equal(fs.statSync(card1Html).mode & 0o777, 0o600);
      assert.equal(fs.statSync(card1Json).mode & 0o777, 0o600);
    }

    const gen2 = runCli([
      "card", "generate", "--label", "Bob", "--out", card2Html, "--json-out", card2Json
    ]);
    assert.equal(gen2.status, 0, gen2.stderr);
    const card2 = JSON.parse(fs.readFileSync(card2Json, "utf8"));

    const packetPath = path.join(temp, "v4.json");
    const htmlPath = path.join(temp, "v4.html");
    const missingCard = runCli([
      "encrypt", ...colorArgs,
      "--format", "v4",
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--text", "v4 cli secret"
    ]);
    assert.notEqual(missingCard.status, 0);
    assert.match(missingCard.stderr, /requires --card-code or --card-file/);

    const encrypted = runCli([
      "encrypt", ...colorArgs,
      "--format", "v4",
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--passphrase", "v4 cli pass",
      "--card-file", card1Html,
      "--title", "V4 CLI",
      "--text", "v4 cli secret",
      "--out", packetPath,
      "--html-out", htmlPath
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const packet = JSON.parse(encrypted.stdout);
    assert.equal(packet.version, "tri-color-cipher/v4");
    assert.equal(packet.gate.threshold, 1);
    assert.equal(packet.gate.total, 1);
    assert.equal(packet.gate.shares[0].hasPassphrase, true);
    assert.equal(JSON.stringify(packet).includes("v4 cli secret"), false);
    assert.equal(JSON.stringify(packet).includes(card1.code), false);
    assert.ok(fs.readFileSync(htmlPath, "utf8").includes('data-share-index="1"'));

    const decrypted = runCli([
      "decrypt", ...colorArgs,
      "--card-code", card1.code,
      "--passphrase", "v4 cli pass",
      "--input-file", packetPath
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    assert.equal(JSON.parse(decrypted.stdout).results[0].content, "v4 cli secret");

    const noCard = runCli([
      "decrypt", ...colorArgs,
      "--passphrase", "v4 cli pass",
      "--input-file", packetPath
    ]);
    assert.notEqual(noCard.status, 0);
    assert.match(noCard.stderr, /Prism Card is required/);

    const wrongCard = runCli([
      "decrypt", ...colorArgs,
      "--card-code", card2.code,
      "--passphrase", "v4 cli pass",
      "--input-file", packetPath
    ]);
    assert.notEqual(wrongCard.status, 0);
    assert.match(wrongCard.stderr, /Decryption failed/);

    const batchV4 = runCli([
      "batch", ...colorArgs, "--format", "v4", "--text", "A | one"
    ]);
    assert.notEqual(batchV4.status, 0);
    assert.match(batchV4.stderr, /single-packet artifacts/);

    const migrateV4 = runCli(["migrate", ...colorArgs, "--input-file", packetPath]);
    assert.notEqual(migrateV4.status, 0);
    assert.match(migrateV4.stderr, /not supported by migrate\/rotate/);

    const rotateV4 = runCli([
      "rotate", ...colorArgs,
      "--new-colors", "#112233,#445566,#778899",
      "--input-file", packetPath
    ]);
    assert.notEqual(rotateV4.status, 0);
    assert.match(rotateV4.stderr, /not supported by migrate\/rotate/);

    const participant1 = path.join(temp, "participant1.json");
    const participant2 = path.join(temp, "participant2.json");
    fs.writeFileSync(participant1, JSON.stringify({
      label: "Alice",
      colors,
      passphrase: "alice pass",
      cardFile: card1Json
    }), "utf8");
    fs.writeFileSync(participant2, JSON.stringify({
      label: "Bob",
      colors: ["#112233", "#445566", "#778899"],
      passphrase: "",
      cardFile: card2Json
    }), "utf8");
    const quorumPath = path.join(temp, "quorum.json");
    const quorumHtmlPath = path.join(temp, "quorum.html");
    const quorum = runCli([
      "quorum-encrypt",
      "--threshold", "2",
      "--participant-file", participant1,
      "--participant-file", participant2,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--title", "Quorum CLI",
      "--text", "quorum cli secret",
      "--out", quorumPath,
      "--html-out", quorumHtmlPath
    ]);
    assert.equal(quorum.status, 0, quorum.stderr);
    const quorumPacket = JSON.parse(quorum.stdout);
    assert.equal(quorumPacket.version, "tri-color-cipher/v4");
    assert.equal(quorumPacket.gate.threshold, 2);
    assert.equal(quorumPacket.gate.total, 2);
    assert.deepEqual(quorumPacket.gate.shares.map((share) => share.label), ["Alice", "Bob"]);
    assert.ok(fs.readFileSync(quorumHtmlPath, "utf8").includes('data-share-index="2"'));

    const credential1 = path.join(temp, "credential1.json");
    const credential2 = path.join(temp, "credential2.json");
    fs.writeFileSync(credential1, JSON.stringify({
      colors,
      passphrase: "alice pass",
      cardCode: card1.code,
      shareIndex: 1
    }), "utf8");
    fs.writeFileSync(credential2, JSON.stringify({
      colors: ["#112233", "#445566", "#778899"],
      passphrase: "",
      cardCode: card2.code,
      shareIndex: 2
    }), "utf8");

    const quorumDecrypt = runCli([
      "decrypt",
      "--credential-file", credential1,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ]);
    assert.equal(quorumDecrypt.status, 0, quorumDecrypt.stderr);
    assert.equal(JSON.parse(quorumDecrypt.stdout).results[0].content, "quorum cli secret");

    const quorumInsufficient = runCli([
      "decrypt",
      "--credential-file", credential1,
      "--input-file", quorumPath
    ]);
    assert.notEqual(quorumInsufficient.status, 0);
    assert.match(quorumInsufficient.stderr, /Not enough valid human shares/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI v5 passkey packets, quorum, and streaming v5 files work end to end", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v5-"));
  try {
    const card1Json = path.join(temp, "card1.json");
    const card2Json = path.join(temp, "card2.json");
    for (const [name, file] of [["Alice", card1Json], ["Bob", card2Json]]) {
      const generated = runCli([
        "card", "generate", "--label", name,
        "--out", path.join(temp, name + ".html"),
        "--json-out", file
      ]);
      assert.equal(generated.status, 0, generated.stderr);
    }
    const card1 = JSON.parse(fs.readFileSync(card1Json, "utf8"));
    const card2 = JSON.parse(fs.readFileSync(card2Json, "utf8"));
    const passkey = {
      credentialId: Buffer.from("cli-v5-credential-01").toString("base64url"),
      salt: Buffer.alloc(32, 5).toString("base64"),
      rpId: "localhost",
      prf: Buffer.alloc(32, 9).toString("base64")
    };
    const passkeyPath = path.join(temp, "passkey.json");
    fs.writeFileSync(passkeyPath, JSON.stringify(passkey), "utf8");
    const wrongPasskeyPath = path.join(temp, "wrong-passkey.json");
    fs.writeFileSync(wrongPasskeyPath, JSON.stringify({
      ...passkey,
      prf: Buffer.alloc(32, 10).toString("base64")
    }), "utf8");

    const packetPath = path.join(temp, "v5.json");
    const htmlPath = path.join(temp, "v5.html");
    const missingCard = runCli([
      "encrypt", ...colorArgs, "--format", "v5", "--text", "x"
    ]);
    assert.notEqual(missingCard.status, 0);
    assert.match(missingCard.stderr, /requires --card-code or --card-file/);
    const passkeyOnV3 = runCli([
      "encrypt", ...colorArgs, "--format", "v3", "--passkey-file", passkeyPath, "--text", "x"
    ]);
    assert.notEqual(passkeyOnV3.status, 0);
    assert.match(passkeyOnV3.stderr, /--passkey-file is only supported for v5/);

    const single = runCli([
      "encrypt", ...colorArgs,
      "--format", "v5",
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--card-file", card1Json,
      "--passkey-file", passkeyPath,
      "--passphrase", "v5 cli pass",
      "--title", "V5 CLI",
      "--text", "v5 cli secret",
      "--out", packetPath,
      "--html-out", htmlPath
    ]);
    assert.equal(single.status, 0, single.stderr);
    const packet = JSON.parse(single.stdout);
    assert.equal(packet.version, "tri-color-cipher/v5");
    assert.equal(packet.gate.schema, "prism-seal-human-gate/v2");
    assert.equal(packet.gate.shares[0].passkey.credentialId, passkey.credentialId);
    const serialized = JSON.stringify(packet);
    assert.equal(serialized.includes("v5 cli secret"), false);
    assert.equal(serialized.includes(card1.code), false);
    assert.equal(serialized.includes(passkey.prf), false);
    const html = fs.readFileSync(htmlPath, "utf8");
    assert.ok(html.includes('data-passkey="true"'));
    assert.ok(html.includes('class="share-prf"'));
    assert.equal(html.includes(passkey.prf), false);

    const decrypted = runCli([
      "decrypt", ...colorArgs,
      "--input-file", packetPath,
      "--card-file", card1Json,
      "--passkey-file", passkeyPath,
      "--passphrase", "v5 cli pass"
    ]);
    assert.equal(decrypted.status, 0, decrypted.stderr);
    assert.equal(JSON.parse(decrypted.stdout).results[0].content, "v5 cli secret");

    const missingPasskey = runCli([
      "decrypt", ...colorArgs,
      "--input-file", packetPath,
      "--card-file", card1Json,
      "--passphrase", "v5 cli pass"
    ]);
    assert.notEqual(missingPasskey.status, 0);
    assert.match(missingPasskey.stderr, /Passkey verification is required/);
    const wrongPasskey = runCli([
      "decrypt", ...colorArgs,
      "--input-file", packetPath,
      "--card-file", card1Json,
      "--passkey-file", wrongPasskeyPath,
      "--passphrase", "v5 cli pass"
    ]);
    assert.notEqual(wrongPasskey.status, 0);
    assert.match(wrongPasskey.stderr, /Decryption failed/);

    const v3PacketPath = path.join(temp, "v3.json");
    const v3Created = runCli([
      "encrypt", ...colorArgs, "--kdf", "pbkdf2", "--iterations", "600000",
      "--passphrase", "v3 pass", "--text", "v3 cli secret", "--out", v3PacketPath
    ]);
    assert.equal(v3Created.status, 0, v3Created.stderr);
    const v3WithPasskeyFlag = runCli([
      "decrypt", ...colorArgs, "--input-file", v3PacketPath, "--passphrase", "v3 pass",
      "--passkey-file", passkeyPath
    ]);
    assert.notEqual(v3WithPasskeyFlag.status, 0);
    assert.match(v3WithPasskeyFlag.stderr, /no passkey-protected v5 share/);
    const v3WithCardFlag = runCli([
      "decrypt", ...colorArgs, "--input-file", v3PacketPath, "--passphrase", "v3 pass",
      "--card-file", card1Json
    ]);
    assert.notEqual(v3WithCardFlag.status, 0);
    assert.match(v3WithCardFlag.stderr, /only supported for v4\/v5 packets/);

    const v4PacketPath = path.join(temp, "v4.json");
    const v4Created = runCli([
      "encrypt", ...colorArgs, "--format", "v4", "--kdf", "pbkdf2", "--iterations", "600000",
      "--card-file", card1Json, "--passphrase", "v4 pass", "--text", "v4 cli secret",
      "--out", v4PacketPath
    ]);
    assert.equal(v4Created.status, 0, v4Created.stderr);
    const v4WithPasskeyFlag = runCli([
      "decrypt", ...colorArgs, "--input-file", v4PacketPath,
      "--card-file", card1Json, "--passphrase", "v4 pass", "--passkey-file", passkeyPath
    ]);
    assert.notEqual(v4WithPasskeyFlag.status, 0);
    assert.match(v4WithPasskeyFlag.stderr, /no passkey-protected v5 share/);

    const v5CardOnlyPath = path.join(temp, "v5-card-only.json");
    const v5CardOnly = runCli([
      "encrypt", ...colorArgs, "--format", "v5", "--kdf", "pbkdf2", "--iterations", "600000",
      "--card-file", card1Json, "--text", "v5 card only", "--out", v5CardOnlyPath
    ]);
    assert.equal(v5CardOnly.status, 0, v5CardOnly.stderr);
    const v5CardOnlyUnneededPasskey = runCli([
      "decrypt", ...colorArgs, "--input-file", v5CardOnlyPath,
      "--card-file", card1Json, "--passkey-file", passkeyPath
    ]);
    assert.notEqual(v5CardOnlyUnneededPasskey.status, 0);
    assert.match(v5CardOnlyUnneededPasskey.stderr, /no passkey-protected v5 share/);
    const v5CardOnlyDecrypt = runCli([
      "decrypt", ...colorArgs, "--input-file", v5CardOnlyPath, "--card-file", card1Json
    ]);
    assert.equal(v5CardOnlyDecrypt.status, 0, v5CardOnlyDecrypt.stderr);
    assert.equal(JSON.parse(v5CardOnlyDecrypt.stdout).results[0].content, "v5 card only");

    const batchV5 = runCli(["batch", ...colorArgs, "--format", "v5", "--text", "A | one"]);
    assert.notEqual(batchV5.status, 0);
    assert.match(batchV5.stderr, /single-packet artifacts/);

    const participant1 = path.join(temp, "participant1.json");
    const participant2 = path.join(temp, "participant2.json");
    fs.writeFileSync(participant1, JSON.stringify({
      label: "Alice",
      colors,
      passphrase: "alice pass",
      cardFile: card1Json,
      passkeyFile: passkeyPath
    }), "utf8");
    fs.writeFileSync(participant2, JSON.stringify({
      label: "Bob",
      colors: ["#112233", "#445566", "#778899"],
      passphrase: "",
      cardFile: card2Json
    }), "utf8");
    const quorumPath = path.join(temp, "quorum-v5.json");
    const quorum = runCli([
      "quorum-encrypt",
      "--threshold", "2",
      "--participant-file", participant1,
      "--participant-file", participant2,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--title", "Quorum V5 CLI",
      "--text", "v5 quorum cli secret",
      "--out", quorumPath
    ]);
    assert.equal(quorum.status, 0, quorum.stderr);
    const quorumPacket = JSON.parse(quorum.stdout);
    assert.equal(quorumPacket.version, "tri-color-cipher/v5");
    assert.equal(quorumPacket.gate.shares[0].passkey.credentialId, passkey.credentialId);
    assert.equal(quorumPacket.gate.shares[1].passkey, null);

    const credential1 = path.join(temp, "credential1.json");
    const credential2 = path.join(temp, "credential2.json");
    fs.writeFileSync(credential1, JSON.stringify({
      colors,
      passphrase: "alice pass",
      cardFile: card1Json,
      passkeyFile: passkeyPath,
      shareIndex: 1
    }), "utf8");
    fs.writeFileSync(credential2, JSON.stringify({
      colors: ["#112233", "#445566", "#778899"],
      passphrase: "",
      cardFile: card2Json,
      shareIndex: 2
    }), "utf8");
    const quorumDecrypt = runCli([
      "decrypt",
      "--credential-file", credential1,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ]);
    assert.equal(quorumDecrypt.status, 0, quorumDecrypt.stderr);
    assert.equal(JSON.parse(quorumDecrypt.stdout).results[0].content, "v5 quorum cli secret");

    const credentialWithoutPasskey = path.join(temp, "credential-without-passkey.json");
    fs.writeFileSync(credentialWithoutPasskey, JSON.stringify({
      colors,
      passphrase: "alice pass",
      cardFile: card1Json,
      shareIndex: 1
    }), "utf8");
    const quorumMissingPasskey = runCli([
      "decrypt",
      "--credential-file", credentialWithoutPasskey,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ]);
    assert.notEqual(quorumMissingPasskey.status, 0);
    assert.match(quorumMissingPasskey.stderr, /Passkey verification is required/);

    const topLevelPasskeyWithCredentials = runCli([
      "decrypt",
      "--passkey-file", passkeyPath,
      "--credential-file", credential1,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ]);
    assert.notEqual(topLevelPasskeyWithCredentials.status, 0);
    assert.match(topLevelPasskeyWithCredentials.stderr, /single-packet decryption/);
    const topLevelCardWithCredentials = runCli([
      "decrypt",
      "--card-file", card1Json,
      "--credential-file", credential1,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ]);
    assert.notEqual(topLevelCardWithCredentials.status, 0);
    assert.match(topLevelCardWithCredentials.stderr, /Do not combine --credential-file with --card-code or --card-file/);
    const topLevelPassphraseWithCredentials = runCli([
      "decrypt",
      "--passphrase", "must not be silently ignored",
      "--credential-file", credential1,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ]);
    assert.notEqual(topLevelPassphraseWithCredentials.status, 0);
    assert.match(topLevelPassphraseWithCredentials.stderr, /Do not combine --credential-file with --passphrase/);
    const envPassphraseWithCredentials = runCli([
      "decrypt",
      "--credential-file", credential1,
      "--credential-file", credential2,
      "--input-file", quorumPath
    ], { env: { ...baseEnv, PRISMSEAL_PASSPHRASE: "must not be silently ignored" } });
    assert.notEqual(envPassphraseWithCredentials.status, 0);
    assert.match(envPassphraseWithCredentials.stderr, /Do not combine --credential-file with --passphrase/);

    const inputPath = path.join(temp, "input.bin");
    const fileInput = Buffer.alloc(180000, 7);
    fs.writeFileSync(inputPath, fileInput);
    const filePath = path.join(temp, "v5-file.pseal");
    const fileMissingCard = runCli([
      "encrypt-file", ...colorArgs, "--format", "v5",
      "--input-file", inputPath, "--out", filePath
    ]);
    assert.notEqual(fileMissingCard.status, 0);
    assert.match(fileMissingCard.stderr, /requires --card-code or --card-file/);
    const fileEncrypted = runCli([
      "encrypt-file", ...colorArgs,
      "--format", "v5",
      "--input-file", inputPath,
      "--out", filePath,
      "--card-file", card1Json,
      "--passkey-file", passkeyPath,
      "--passphrase", "v5 file pass",
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--chunk-size", "65536"
    ]);
    assert.equal(fileEncrypted.status, 0, fileEncrypted.stderr);
    const fileSummary = JSON.parse(fileEncrypted.stdout);
    assert.equal(fileSummary.version, "tri-color-file/v5");
    assert.equal(fileSummary.chunks, 3);
    assert.equal(fs.readFileSync(filePath).subarray(0, 16).toString("utf8"), "PRISMSEALFILEv5\n");

    const outputPath = path.join(temp, "output.bin");
    const fileDecrypted = runCli([
      "decrypt-file", ...colorArgs,
      "--input-file", filePath,
      "--out", outputPath,
      "--card-file", card1Json,
      "--passkey-file", passkeyPath,
      "--passphrase", "v5 file pass"
    ]);
    assert.equal(fileDecrypted.status, 0, fileDecrypted.stderr);
    assert.equal(JSON.parse(fileDecrypted.stdout).version, "tri-color-file/v5");
    assert.deepEqual(fs.readFileSync(outputPath), fileInput);

    const fileMissingPasskey = runCli([
      "decrypt-file", ...colorArgs,
      "--input-file", filePath,
      "--out", path.join(temp, "missing-passkey.bin"),
      "--card-file", card1Json,
      "--passphrase", "v5 file pass"
    ]);
    assert.notEqual(fileMissingPasskey.status, 0);
    assert.match(fileMissingPasskey.stderr, /Passkey verification is required/);
    assert.equal(fs.existsSync(path.join(temp, "missing-passkey.bin")), false);

    const rotateFileV5 = runCli([
      "rotate-file", ...colorArgs,
      "--new-colors", "#112233,#445566,#778899",
      "--input-file", filePath,
      "--out", path.join(temp, "rotated-v5.pseal"),
      "--old-passphrase", "v5 file pass"
    ]);
    assert.notEqual(rotateFileV5.status, 0);
    assert.match(rotateFileV5.stderr, /does not support v5 human-gate containers/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI v6 quorum streaming files encrypt and decrypt with k-of-n human shares", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v6-"));
  try {
    const cardPaths = [];
    const cardData = [];
    for (const [index, name] of ["Alice", "Bob", "Carol"].entries()) {
      const cardJson = path.join(temp, "card" + (index + 1) + ".json");
      const generated = runCli([
        "card", "generate", "--label", name,
        "--out", path.join(temp, "card" + (index + 1) + ".html"),
        "--json-out", cardJson
      ]);
      assert.equal(generated.status, 0, generated.stderr);
      cardPaths.push(cardJson);
      cardData.push(JSON.parse(fs.readFileSync(cardJson, "utf8")));
    }
    const passkey = {
      credentialId: Buffer.from("cli-v6-credential-01").toString("base64url"),
      salt: Buffer.alloc(32, 5).toString("base64"),
      rpId: "localhost",
      prf: Buffer.alloc(32, 9).toString("base64")
    };
    const passkeyPath = path.join(temp, "passkey.json");
    fs.writeFileSync(passkeyPath, JSON.stringify(passkey), "utf8");
    const participantSpecs = [
      { label: "Alice", colors, passphrase: "alice pass", cardFile: cardPaths[0], passkeyFile: passkeyPath },
      { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "bob pass", cardFile: cardPaths[1] },
      { label: "Carol", colors: ["#AA3355", "#33AA77", "#3366CC"], passphrase: "", cardFile: cardPaths[2] }
    ];
    const participantPaths = participantSpecs.map((participant, index) => {
      const filePath = path.join(temp, "participant" + (index + 1) + ".json");
      fs.writeFileSync(filePath, JSON.stringify(participant), "utf8");
      return filePath;
    });
    const inputPath = path.join(temp, "input.bin");
    const original = Buffer.alloc(180000, 7);
    fs.writeFileSync(inputPath, original);
    const filePath = path.join(temp, "quorum.pseal");

    const missingParticipants = runCli([
      "encrypt-file", "--format", "v6", "--threshold", "1",
      "--input-file", inputPath, "--out", filePath
    ]);
    assert.notEqual(missingParticipants.status, 0);
    assert.match(missingParticipants.stderr, /Provide at least two participant files/);
    const duplicateParticipants = runCli([
      "encrypt-file", "--format", "v6", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[0],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(duplicateParticipants.status, 0);
    assert.match(duplicateParticipants.stderr, /same Prism Card secret/);
    assert.equal(fs.existsSync(filePath), false);
    const missingThreshold = runCli([
      "encrypt-file", "--format", "v6",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(missingThreshold.status, 0);
    assert.match(missingThreshold.stderr, /--threshold/);
    const topLevelColor = runCli([
      "encrypt-file", ...colorArgs, "--format", "v6", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(topLevelColor.status, 0);
    assert.match(topLevelColor.stderr, /reads colors from each participant file/);
    const topLevelCard = runCli([
      "encrypt-file", "--format", "v6", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--card-file", cardPaths[0],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(topLevelCard.status, 0);
    assert.match(topLevelCard.stderr, /reads card and passkey factors from participant files/);
    const envPassphraseV6 = runCli([
      "encrypt-file", "--format", "v6", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ], { env: { ...baseEnv, PRISMSEAL_PASSPHRASE: "must not be silently ignored" } });
    assert.notEqual(envPassphraseV6.status, 0);
    assert.match(envPassphraseV6.stderr, /reads each share's passphrase from its participant file/);

    const encrypted = runCli([
      "encrypt-file", "--format", "v6", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--participant-file", participantPaths[2],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--chunk-size", "65536"
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const summary = JSON.parse(encrypted.stdout);
    assert.equal(summary.version, "tri-color-file/v6");
    assert.equal(summary.threshold, 2);
    assert.equal(summary.total, 3);
    assert.equal(summary.chunks, 3);
    assert.equal(fs.readFileSync(filePath).subarray(0, 16).toString("utf8"), "PRISMSEALFILEv6\n");
    assert.equal(fs.readFileSync(filePath).includes(Buffer.from("input.bin")), false);

    const credentialSpecs = [
      {
        colors, passphrase: "alice pass", cardFile: cardPaths[0],
        passkeyFile: passkeyPath, shareIndex: 1
      },
      {
        colors: ["#112233", "#445566", "#778899"], passphrase: "bob pass",
        cardFile: cardPaths[1], shareIndex: 2
      },
      {
        colors: ["#AA3355", "#33AA77", "#3366CC"], passphrase: "",
        cardFile: cardPaths[2], shareIndex: 3
      }
    ];
    const credentialPaths = credentialSpecs.map((credential, index) => {
      const credentialPath = path.join(temp, "credential" + (index + 1) + ".json");
      fs.writeFileSync(credentialPath, JSON.stringify(credential), "utf8");
      return credentialPath;
    });
    const credentialWithoutPasskey = path.join(temp, "credential1-no-passkey.json");
    fs.writeFileSync(credentialWithoutPasskey, JSON.stringify({
      colors, passphrase: "alice pass", cardFile: cardPaths[0], shareIndex: 1
    }), "utf8");

    const combos = [
      [credentialPaths[0], credentialPaths[1]],
      [credentialPaths[0], credentialPaths[2]],
      [credentialPaths[1], credentialPaths[2]]
    ];
    for (const [index, combo] of combos.entries()) {
      const outputPath = path.join(temp, "out-" + index + ".bin");
      const decrypted = runCli([
        "decrypt-file", "--input-file", filePath, "--out", outputPath,
        "--credential-file", combo[0], "--credential-file", combo[1]
      ]);
      assert.equal(decrypted.status, 0, decrypted.stderr);
      const decryptedSummary = JSON.parse(decrypted.stdout);
      assert.equal(decryptedSummary.version, "tri-color-file/v6");
      assert.equal(decryptedSummary.threshold, 2);
      assert.equal(decryptedSummary.total, 3);
      assert.deepEqual(fs.readFileSync(outputPath), original);
    }

    const insufficient = runCli([
      "decrypt-file", "--input-file", filePath, "--out", path.join(temp, "insufficient.bin"),
      "--credential-file", credentialPaths[1]
    ]);
    assert.notEqual(insufficient.status, 0);
    assert.match(insufficient.stderr, /Not enough valid human shares to decrypt this v6 file \(2 of 3 required\)/);
    assert.equal(fs.existsSync(path.join(temp, "insufficient.bin")), false);

    const missingPasskey = runCli([
      "decrypt-file", "--input-file", filePath, "--out", path.join(temp, "missing-passkey.bin"),
      "--credential-file", credentialWithoutPasskey,
      "--credential-file", credentialPaths[1]
    ]);
    assert.notEqual(missingPasskey.status, 0);
    assert.match(missingPasskey.stderr, /Passkey verification is required for one or more human shares/);
    assert.equal(fs.existsSync(path.join(temp, "missing-passkey.bin")), false);

    const noCredentials = runCli([
      "decrypt-file", "--input-file", filePath, "--out", path.join(temp, "no-credentials.bin"),
      ...colorArgs, "--card-file", cardPaths[0], "--passphrase", "alice pass"
    ]);
    assert.notEqual(noCredentials.status, 0);
    assert.match(noCredentials.stderr, /v6 quorum files require at least one --credential-file/);

    const topLevelFlagsWithCredentials = runCli([
      "decrypt-file", "--input-file", filePath, "--out", path.join(temp, "top-level.bin"),
      ...colorArgs, "--card-file", cardPaths[0], "--passphrase", "alice pass",
      "--credential-file", credentialPaths[0], "--credential-file", credentialPaths[1]
    ]);
    assert.notEqual(topLevelFlagsWithCredentials.status, 0);
    assert.match(topLevelFlagsWithCredentials.stderr, /v6 files decrypt with --credential-file JSON only/);
    assert.equal(fs.existsSync(path.join(temp, "top-level.bin")), false);

    // v6 participant flags are rejected on v5 files; v6 credential files are rejected on v5 containers.
    const v5Path = path.join(temp, "v5.pseal");
    const v5Encrypted = runCli([
      "encrypt-file", ...colorArgs, "--format", "v5",
      "--input-file", inputPath, "--out", v5Path,
      "--card-file", cardPaths[0], "--passkey-file", passkeyPath,
      "--passphrase", "v5 pass", "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.equal(v5Encrypted.status, 0, v5Encrypted.stderr);
    const credentialOnV5 = runCli([
      "decrypt-file", "--input-file", v5Path, "--out", path.join(temp, "v5-cred.bin"),
      "--credential-file", credentialPaths[0], "--credential-file", credentialPaths[1]
    ]);
    assert.notEqual(credentialOnV5.status, 0);
    assert.match(credentialOnV5.stderr, /--credential-file applies to v6 human-gate containers only/);
    const participantOnV5 = runCli([
      "encrypt-file", ...colorArgs, "--format", "v5",
      "--participant-file", participantPaths[0],
      "--input-file", inputPath, "--out", path.join(temp, "v5-bad.pseal")
    ]);
    assert.notEqual(participantOnV5.status, 0);
    assert.match(participantOnV5.stderr, /--participant-file and --threshold are only supported with --format v6/);

    const rotateV6 = runCli([
      "rotate-file", ...colorArgs,
      "--new-colors", "#112233,#445566,#778899",
      "--input-file", filePath,
      "--out", path.join(temp, "rotated-v6.pseal"),
      "--old-passphrase", "alice pass"
    ]);
    assert.notEqual(rotateV6.status, 0);
    assert.match(rotateV6.stderr, /does not support v6 human-gate containers/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI v7 Prism Policy packets encrypt and decrypt when any policy clause is satisfied", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v7-"));
  try {
    const cardPaths = [];
    for (let index = 1; index <= 4; index += 1) {
      const cardJson = path.join(temp, "card" + index + ".json");
      const generated = runCli([
        "card", "generate", "--label", "Policy " + index,
        "--out", path.join(temp, "card" + index + ".html"),
        "--json-out", cardJson
      ]);
      assert.equal(generated.status, 0, generated.stderr);
      cardPaths.push(cardJson);
    }
    const passkey = {
      credentialId: Buffer.from("cli-v7-credential-01").toString("base64url"),
      salt: Buffer.alloc(32, 5).toString("base64"),
      rpId: "localhost",
      prf: Buffer.alloc(32, 9).toString("base64")
    };
    const passkeyPath = path.join(temp, "passkey.json");
    fs.writeFileSync(passkeyPath, JSON.stringify(passkey), "utf8");
    const colorSets = [
      colors,
      ["#112233", "#445566", "#778899"],
      ["#AA3355", "#33AA77", "#3366CC"],
      ["#FF8800", "#0088FF", "#8800FF"]
    ];
    const participantSpecs = [
      { label: "Alice", colors: colorSets[0], passphrase: "alice pass", cardFile: cardPaths[0], passkeyFile: passkeyPath },
      { label: "Bob", colors: colorSets[1], passphrase: "bob pass", cardFile: cardPaths[1] },
      { label: "Carol", colors: colorSets[2], passphrase: "", cardFile: cardPaths[2] },
      { label: "Dave", colors: colorSets[3], passphrase: "dave pass", cardFile: cardPaths[3] }
    ];
    const participantPaths = participantSpecs.map((participant, index) => {
      const filePath = path.join(temp, "participant" + (index + 1) + ".json");
      fs.writeFileSync(filePath, JSON.stringify(participant), "utf8");
      return filePath;
    });
    const policy = {
      schema: "prism-policy/v1",
      clauses: [
        { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] },
        { id: "chair-legal", label: "Chair + Legal", threshold: 2, members: [1, 4] }
      ]
    };
    const policyPath = path.join(temp, "policy.json");
    fs.writeFileSync(policyPath, JSON.stringify(policy), "utf8");
    const packetPath = path.join(temp, "policy.v7.json");
    const htmlPath = path.join(temp, "policy.v7.html");

    const missingPolicy = runCli([
      "encrypt", "--format", "v7",
      "--participant-file", participantPaths[0],
      "--text", "x", "--out", packetPath
    ]);
    assert.notEqual(missingPolicy.status, 0);
    assert.match(missingPolicy.stderr, /requires --policy-file/);
    const missingParticipants = runCli([
      "encrypt", "--format", "v7", "--policy-file", policyPath,
      "--text", "x", "--out", packetPath
    ]);
    assert.notEqual(missingParticipants.status, 0);
    assert.match(missingParticipants.stderr, /requires at least one --participant-file/);
    const topLevelColors = runCli([
      "encrypt", ...colorArgs, "--format", "v7",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--text", "x", "--out", packetPath
    ]);
    assert.notEqual(topLevelColors.status, 0);
    assert.match(topLevelColors.stderr, /reads human factors from participant files/);
    const topLevelCard = runCli([
      "encrypt", "--format", "v7",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--card-file", cardPaths[0],
      "--text", "x", "--out", packetPath
    ]);
    assert.notEqual(topLevelCard.status, 0);
    assert.match(topLevelCard.stderr, /reads human factors from participant files/);
    const invalidPolicyPath = path.join(temp, "invalid-policy.json");
    fs.writeFileSync(invalidPolicyPath, JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "board", threshold: 2, members: [1, 2, 3] }]
    }), "utf8");
    const invalidPolicy = runCli([
      "encrypt", "--format", "v7",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--participant-file", participantPaths[2],
      "--participant-file", participantPaths[3],
      "--policy-file", invalidPolicyPath,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--text", "x", "--out", packetPath
    ]);
    assert.notEqual(invalidPolicy.status, 0);
    assert.match(invalidPolicy.stderr, /must reference every human share/);
    const duplicatePolicyPath = path.join(temp, "duplicate-policy.json");
    fs.writeFileSync(duplicatePolicyPath, JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "pair", threshold: 2, members: [1, 2] }]
    }), "utf8");
    const duplicateParticipant = runCli([
      "encrypt", "--format", "v7",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[0],
      "--policy-file", duplicatePolicyPath,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--text", "x", "--out", packetPath
    ]);
    assert.notEqual(duplicateParticipant.status, 0);
    assert.match(duplicateParticipant.stderr, /same Prism Card secret/);

    const numericPassphrasePath = path.join(temp, "participant-numeric-passphrase.json");
    fs.writeFileSync(numericPassphrasePath, JSON.stringify({
      label: "Alice",
      colors: colorSets[0],
      passphrase: 12345,
      cardFile: cardPaths[0]
    }), "utf8");
    const typoPassphrasePath = path.join(temp, "participant-typo-passphrase.json");
    fs.writeFileSync(typoPassphrasePath, JSON.stringify({
      label: "Bob",
      colors: colorSets[1],
      passPhrase: "typo-secret",
      cardFile: cardPaths[1]
    }), "utf8");
    for (const [badPath, pattern] of [
      [numericPassphrasePath, /field "passphrase" must be a string/],
      [typoPassphrasePath, /unknown field\(s\): "passPhrase"/]
    ]) {
      const rejected = runCli([
        "encrypt", "--format", "v7",
        "--participant-file", badPath,
        "--participant-file", participantPaths[1],
        "--policy-file", duplicatePolicyPath,
        "--kdf", "pbkdf2", "--iterations", "600000",
        "--text", "x", "--out", packetPath
      ]);
      assert.notEqual(rejected.status, 0);
      assert.match(rejected.stderr, pattern);
      assert.equal(fs.existsSync(packetPath), false);
    }

    const encrypted = runCli([
      "encrypt", "--format", "v7",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--participant-file", participantPaths[2],
      "--participant-file", participantPaths[3],
      "--policy-file", policyPath,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--title", "CLI Policy",
      "--text", "v7 cli policy secret",
      "--out", packetPath, "--html-out", htmlPath
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const packet = JSON.parse(encrypted.stdout);
    assert.equal(packet.version, "tri-color-cipher/v7");
    assert.match(packet.policyId, /^[0-9a-f]{16}$/);
    assert.deepEqual(packet.policy.clauses.map((clause) => clause.id), ["board", "chair-legal"]);
    assert.equal(JSON.stringify(packet).includes("v7 cli policy secret"), false);
    assert.equal(JSON.stringify(packet).includes(passkey.prf), false);
    const html = fs.readFileSync(htmlPath, "utf8");
    assert.ok(html.includes("Prism Policy v7"));
    assert.ok(html.includes("Chair + Legal"));
    assert.equal(html.includes("v7 cli policy secret"), false);
    assert.equal(html.includes(passkey.prf), false);

    const credentialSpecs = participantSpecs.map((participant, index) => ({
      colors: participant.colors,
      passphrase: participant.passphrase,
      cardFile: participant.cardFile,
      ...(index === 0 ? { passkeyFile: passkeyPath } : {}),
      shareIndex: index + 1
    }));
    const credentialPaths = credentialSpecs.map((credential, index) => {
      const filePath = path.join(temp, "credential" + (index + 1) + ".json");
      fs.writeFileSync(filePath, JSON.stringify(credential), "utf8");
      return filePath;
    });
    const decryptWith = (indexes) => runCli([
      "decrypt",
      ...indexes.flatMap((index) => ["--credential-file", credentialPaths[index - 1]]),
      "--input-file", packetPath
    ]);
    for (const indexes of [[1, 2], [1, 4], [2, 3]]) {
      const decrypted = decryptWith(indexes);
      assert.equal(decrypted.status, 0, decrypted.stderr);
      assert.equal(JSON.parse(decrypted.stdout).results[0].content, "v7 cli policy secret");
    }
    const insufficient = decryptWith([2]);
    assert.notEqual(insufficient.status, 0);
    assert.match(insufficient.stderr, /Not enough valid human shares to satisfy any policy clause/);
    const noCredentials = runCli([
      "decrypt", ...colorArgs, "--card-file", cardPaths[0],
      "--input-file", packetPath
    ]);
    assert.notEqual(noCredentials.status, 0);
    assert.match(noCredentials.stderr, /v7 policy packets require repeated --credential-file/);
    const topLevelPassphraseWithCredentials = runCli([
      "decrypt",
      "--credential-file", credentialPaths[1],
      "--passphrase", "bob pass",
      "--input-file", packetPath
    ]);
    assert.notEqual(topLevelPassphraseWithCredentials.status, 0);
    assert.match(topLevelPassphraseWithCredentials.stderr, /Do not combine --credential-file with --passphrase/);
    const credentialWithoutPasskeyPath = path.join(temp, "credential1-no-passkey.json");
    fs.writeFileSync(credentialWithoutPasskeyPath, JSON.stringify({
      colors: colorSets[0],
      passphrase: "alice pass",
      cardFile: cardPaths[0],
      shareIndex: 1
    }), "utf8");
    const missingPasskey = runCli([
      "decrypt",
      "--credential-file", credentialWithoutPasskeyPath,
      "--credential-file", credentialPaths[1],
      "--input-file", packetPath
    ]);
    assert.notEqual(missingPasskey.status, 0);
    assert.match(missingPasskey.stderr, /Passkey verification is required/);
    const badCredentialPath = path.join(temp, "credential-bad-passphrase.json");
    fs.writeFileSync(badCredentialPath, JSON.stringify({
      colors: colorSets[0],
      passphrase: 999,
      cardFile: cardPaths[0],
      shareIndex: 1
    }), "utf8");
    const badCredential = runCli([
      "decrypt",
      "--credential-file", badCredentialPath,
      "--credential-file", credentialPaths[1],
      "--input-file", packetPath
    ]);
    assert.notEqual(badCredential.status, 0);
    assert.match(badCredential.stderr, /Credential file field "passphrase" must be a string/);
    const batchV7 = runCli(["batch", ...colorArgs, "--format", "v7", "--text", "A | one"]);
    assert.notEqual(batchV7.status, 0);
    assert.match(batchV7.stderr, /single-packet artifacts/);
    const migrateV7 = runCli(["migrate", ...colorArgs, "--input-file", packetPath]);
    assert.notEqual(migrateV7.status, 0);
    assert.match(migrateV7.stderr, /not supported by migrate\/rotate/);
    const rotateV7 = runCli([
      "rotate", ...colorArgs, "--new-colors", "#112233,#445566,#778899",
      "--input-file", packetPath
    ]);
    assert.notEqual(rotateV7.status, 0);
    assert.match(rotateV7.stderr, /not supported by migrate\/rotate/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("CLI v8 Prism Policy streaming files encrypt and decrypt when any policy clause is satisfied", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-cli-v8-"));
  try {
    const cardPaths = [];
    for (let index = 1; index <= 4; index += 1) {
      const cardJson = path.join(temp, "card" + index + ".json");
      const generated = runCli([
        "card", "generate", "--label", "Policy Stream " + index,
        "--out", path.join(temp, "card" + index + ".html"),
        "--json-out", cardJson
      ]);
      assert.equal(generated.status, 0, generated.stderr);
      cardPaths.push(cardJson);
    }
    const passkey = {
      credentialId: Buffer.from("cli-v8-credential-01").toString("base64url"),
      salt: Buffer.alloc(32, 5).toString("base64"),
      rpId: "localhost",
      prf: Buffer.alloc(32, 9).toString("base64")
    };
    const passkeyPath = path.join(temp, "passkey.json");
    fs.writeFileSync(passkeyPath, JSON.stringify(passkey), "utf8");
    const colorSets = [
      colors,
      ["#112233", "#445566", "#778899"],
      ["#AA3355", "#33AA77", "#3366CC"],
      ["#FF8800", "#0088FF", "#8800FF"]
    ];
    const participantSpecs = [
      { label: "Alice", colors: colorSets[0], passphrase: "alice pass", cardFile: cardPaths[0], passkeyFile: passkeyPath },
      { label: "Bob", colors: colorSets[1], passphrase: "bob pass", cardFile: cardPaths[1] },
      { label: "Carol", colors: colorSets[2], passphrase: "", cardFile: cardPaths[2] },
      { label: "Dave", colors: colorSets[3], passphrase: "dave pass", cardFile: cardPaths[3] }
    ];
    const participantPaths = participantSpecs.map((participant, index) => {
      const filePath = path.join(temp, "participant" + (index + 1) + ".json");
      fs.writeFileSync(filePath, JSON.stringify(participant), "utf8");
      return filePath;
    });
    const policy = {
      schema: "prism-policy/v1",
      clauses: [
        { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] },
        { id: "chair-legal", label: "Chair + Legal", threshold: 2, members: [1, 4] }
      ]
    };
    const policyPath = path.join(temp, "policy.json");
    fs.writeFileSync(policyPath, JSON.stringify(policy), "utf8");
    const inputPath = path.join(temp, "input.bin");
    const original = Buffer.alloc(180000, 7);
    fs.writeFileSync(inputPath, original);
    const filePath = path.join(temp, "policy.v8.pseal");
    const restoredPath = path.join(temp, "restored.bin");

    const missingParticipants = runCli([
      "encrypt-file", "--format", "v8", "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(missingParticipants.status, 0);
    assert.match(missingParticipants.stderr, /Provide at least one participant file/);
    const missingPolicy = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(missingPolicy.status, 0);
    assert.match(missingPolicy.stderr, /--policy-file/);
    const duplicatePolicy = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath, "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(duplicatePolicy.status, 0);
    assert.match(duplicatePolicy.stderr, /exactly one policy definition file/);
    const thresholdV8 = runCli([
      "encrypt-file", "--format", "v8", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(thresholdV8.status, 0);
    assert.match(thresholdV8.stderr, /--threshold is not supported with --format v8/);
    const topLevelColor = runCli([
      "encrypt-file", ...colorArgs, "--format", "v8",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(topLevelColor.status, 0);
    assert.match(topLevelColor.stderr, /reads colors from each participant file/);
    const topLevelCard = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--card-file", cardPaths[0],
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(topLevelCard.status, 0);
    assert.match(topLevelCard.stderr, /reads card and passkey factors from participant files/);
    const topLevelPassphrase = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--passphrase", "must not be silently ignored",
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(topLevelPassphrase.status, 0);
    assert.match(topLevelPassphrase.stderr, /reads each share's passphrase from its participant file/);
    const envPassphrase = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ], { env: { ...baseEnv, PRISMSEAL_PASSPHRASE: "must not be silently ignored" } });
    assert.notEqual(envPassphrase.status, 0);
    assert.match(envPassphrase.stderr, /reads each share's passphrase from its participant file/);

    const invalidPolicyPath = path.join(temp, "invalid-policy.json");
    fs.writeFileSync(invalidPolicyPath, JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "board", threshold: 2, members: [1, 2, 3] }]
    }), "utf8");
    const invalidPolicy = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--participant-file", participantPaths[2],
      "--participant-file", participantPaths[3],
      "--policy-file", invalidPolicyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(invalidPolicy.status, 0);
    assert.match(invalidPolicy.stderr, /must reference every human share/);
    const duplicatePolicyPath = path.join(temp, "duplicate-policy.json");
    fs.writeFileSync(duplicatePolicyPath, JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "pair", threshold: 2, members: [1, 2] }]
    }), "utf8");
    const duplicateParticipant = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[0],
      "--policy-file", duplicatePolicyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(duplicateParticipant.status, 0);
    assert.match(duplicateParticipant.stderr, /same Prism Card secret/);
    assert.equal(fs.existsSync(filePath), false);
    const conflictCardPath = path.join(temp, "participant-conflict-card.json");
    fs.writeFileSync(conflictCardPath, JSON.stringify({
      label: "Alice",
      colors: colorSets[0],
      passphrase: "alice pass",
      cardCode: "PSPC1-0000-0000-0000-0000-0000-0000-0000-0000-0000",
      cardFile: cardPaths[0]
    }), "utf8");
    const conflictColorsPath = path.join(temp, "participant-conflict-colors.json");
    fs.writeFileSync(conflictColorsPath, JSON.stringify({
      label: "Alice",
      color: colorSets[0].join(","),
      colors: colorSets[0],
      cardFile: cardPaths[0]
    }), "utf8");
    for (const [badPath, pattern] of [
      [conflictCardPath, /must use either cardCode or cardFile, not both/],
      [conflictColorsPath, /must use either color or colors, not both/]
    ]) {
      const rejected = runCli([
        "encrypt-file", "--format", "v8",
        "--participant-file", badPath,
        "--policy-file", policyPath,
        "--input-file", inputPath, "--out", filePath,
        "--kdf", "pbkdf2", "--iterations", "600000"
      ]);
      assert.notEqual(rejected.status, 0);
      assert.match(rejected.stderr, pattern);
      assert.equal(fs.existsSync(filePath), false);
    }
    const policyOnV6 = runCli([
      "encrypt-file", "--format", "v6", "--threshold", "2",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000"
    ]);
    assert.notEqual(policyOnV6.status, 0);
    assert.match(policyOnV6.stderr, /--policy-file is only supported with --format v8/);

    const encrypted = runCli([
      "encrypt-file", "--format", "v8",
      "--participant-file", participantPaths[0],
      "--participant-file", participantPaths[1],
      "--participant-file", participantPaths[2],
      "--participant-file", participantPaths[3],
      "--policy-file", policyPath,
      "--input-file", inputPath, "--out", filePath,
      "--kdf", "pbkdf2", "--iterations", "600000",
      "--chunk-size", "65536", "--title", "CLI v8 Policy Stream"
    ]);
    assert.equal(encrypted.status, 0, encrypted.stderr);
    const summary = JSON.parse(encrypted.stdout);
    assert.equal(summary.version, "tri-color-file/v8");
    assert.match(summary.policyId, /^[0-9a-f]{16}$/);
    assert.equal(summary.clauses, 2);
    assert.equal(summary.humans, 4);
    assert.match(summary.packetId, /^[0-9a-f]{16}$/);
    assert.equal(summary.chunks, 3);
    assert.equal(summary.bytes, original.length);
    assert.equal(fs.readFileSync(filePath).subarray(0, 16).toString("utf8"), "PRISMSEALFILEv8\n");
    assert.equal(fs.readFileSync(filePath).includes(Buffer.from("input.bin")), false);
    assert.equal(fs.readFileSync(filePath).includes(Buffer.from(passkey.prf, "base64")), false);

    const credentialSpecs = participantSpecs.map((participant, index) => ({
      colors: participant.colors,
      passphrase: participant.passphrase,
      cardFile: participant.cardFile,
      ...(index === 0 ? { passkeyFile: passkeyPath } : {}),
      shareIndex: index + 1
    }));
    const credentialPaths = credentialSpecs.map((credential, index) => {
      const filePathForCredential = path.join(temp, "credential" + (index + 1) + ".json");
      fs.writeFileSync(filePathForCredential, JSON.stringify(credential), "utf8");
      return filePathForCredential;
    });
    const decryptWith = (indexes) => runCli([
      "decrypt-file",
      ...indexes.flatMap((index) => ["--credential-file", credentialPaths[index - 1]]),
      "--input-file", filePath, "--out", restoredPath
    ]);
    for (const indexes of [[1, 2], [1, 4], [2, 3]]) {
      if (fs.existsSync(restoredPath)) {
        fs.rmSync(restoredPath);
      }
      const decrypted = decryptWith(indexes);
      assert.equal(decrypted.status, 0, decrypted.stderr);
      const output = JSON.parse(decrypted.stdout);
      assert.equal(output.version, "tri-color-file/v8");
      assert.equal(output.packetId, summary.packetId);
      assert.equal(output.policyId, summary.policyId);
      assert.equal(output.clauses, 2);
      assert.equal(output.humans, 4);
      assert.equal(output.title, "CLI v8 Policy Stream");
      assert.equal(output.filename, "input.bin");
      assert.equal(output.bytes, original.length);
      assert.equal(output.chunks, 3);
      assert.deepEqual(fs.readFileSync(restoredPath), original);
    }
    if (fs.existsSync(restoredPath)) {
      fs.rmSync(restoredPath);
    }
    const insufficient = decryptWith([2, 4]);
    assert.notEqual(insufficient.status, 0);
    assert.match(insufficient.stderr, /Not enough valid human shares to satisfy any policy clause for this v8 file/);
    assert.equal(fs.existsSync(restoredPath), false);
    const credentialWithoutPasskeyPath = path.join(temp, "credential1-no-passkey.json");
    fs.writeFileSync(credentialWithoutPasskeyPath, JSON.stringify({
      colors: colorSets[0],
      passphrase: "alice pass",
      cardFile: cardPaths[0],
      shareIndex: 1
    }), "utf8");
    const missingPasskey = runCli([
      "decrypt-file",
      "--credential-file", credentialWithoutPasskeyPath,
      "--credential-file", credentialPaths[1],
      "--input-file", filePath, "--out", restoredPath
    ]);
    assert.notEqual(missingPasskey.status, 0);
    assert.match(missingPasskey.stderr, /Passkey verification is required for one or more human shares of this v8 policy file/);
    const noCredentials = runCli([
      "decrypt-file", ...colorArgs, "--card-file", cardPaths[0],
      "--input-file", filePath, "--out", restoredPath
    ]);
    assert.notEqual(noCredentials.status, 0);
    assert.match(noCredentials.stderr, /v8 policy files require at least one --credential-file JSON/);
    for (const extraArgs of [
      ["--colors", colorSets[0].join(",")],
      ["--card-file", cardPaths[0]],
      ["--passphrase", "bob pass"],
      ["--passkey-file", passkeyPath]
    ]) {
      const rejected = runCli([
        "decrypt-file",
        "--credential-file", credentialPaths[1],
        ...extraArgs,
        "--input-file", filePath, "--out", restoredPath
      ]);
      assert.notEqual(rejected.status, 0);
      assert.match(rejected.stderr, /v8 files decrypt with --credential-file JSON only/);
    }
    const credentialConflictCardPath = path.join(temp, "credential-conflict-card.json");
    fs.writeFileSync(credentialConflictCardPath, JSON.stringify({
      colors: colorSets[1],
      passphrase: "bob pass",
      cardCode: "PSPC1-0000-0000-0000-0000-0000-0000-0000-0000-0000",
      cardFile: cardPaths[1],
      shareIndex: 2
    }), "utf8");
    const credentialConflictColorsPath = path.join(temp, "credential-conflict-colors.json");
    fs.writeFileSync(credentialConflictColorsPath, JSON.stringify({
      color: colorSets[1].join(","),
      colors: colorSets[1],
      passphrase: "bob pass",
      cardFile: cardPaths[1],
      shareIndex: 2
    }), "utf8");
    for (const [badPath, pattern] of [
      [credentialConflictCardPath, /must use either cardCode or cardFile, not both/],
      [credentialConflictColorsPath, /must use either color or colors, not both/]
    ]) {
      const rejected = runCli([
        "decrypt-file",
        "--credential-file", badPath,
        "--credential-file", credentialPaths[2],
        "--input-file", filePath, "--out", restoredPath
      ]);
      assert.notEqual(rejected.status, 0);
      assert.match(rejected.stderr, pattern);
    }
    const rotateV8 = runCli([
      "rotate-file", ...colorArgs, "--new-colors", "#112233,#445566,#778899",
      "--input-file", filePath, "--out", path.join(temp, "rotated.pseal")
    ]);
    assert.notEqual(rotateV8.status, 0);
    assert.match(rotateV8.stderr, /does not support v8 policy containers/);

    // v8 is a file format only: packet encrypt/decrypt formats do not accept v8.
    const packetV8 = runCli([
      "encrypt", ...colorArgs, "--format", "v8", "--text", "x"
    ]);
    assert.notEqual(packetV8.status, 0);
    assert.match(packetV8.stderr, /format|v8|v1\|v2/);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
