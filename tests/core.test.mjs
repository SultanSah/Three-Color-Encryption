import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  PBKDF2_ITERATIONS,
  PBKDF2_ITERATIONS_V1,
  TRI_COLOR_BATCH_VERSION,
  TRI_COLOR_BATCH_VERSION_V1,
  TRI_COLOR_FILE_VERSION,
  TRI_COLOR_PACKET_VERSION,
  TRI_COLOR_PACKET_VERSION_V1,
  MAX_FILE_BYTES,
  MAX_BATCH_ITEMS,
  MAX_PACKET_BYTES,
  MAX_SOURCE_BYTES,
  buildBatchEnvelope,
  buildExportPage,
  buildTriSkeleton,
  canonicalizeColors,
  decryptCollection,
  decryptFileBytes,
  decryptPacket,
  deriveKey,
  encryptBatchText,
  encryptFileBytes,
  encryptPacket,
  formatTriSkeleton,
  migrateCollection,
  normalizeHex,
  parseDecryptSource,
  parseFileContainer,
  resolvePacketCollection,
  sanitizeFilename,
  validateBatchEnvelope,
  validatePacket
} from "../shared/tri-color-core.js";
import { COLORS, flipHexColor, shuffledColors } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

test("color normalization and canonicalization are order-free", () => {
  assert.equal(normalizeHex("#abc"), "#AABBCC");
  assert.equal(normalizeHex(" ff0033 "), "#FF0033");
  assert.throws(() => normalizeHex("#12"), /#RGB or #RRGGBB/);
  assert.deepEqual(
    canonicalizeColors([COLORS[2], COLORS[0], COLORS[1]]),
    ["#00C853", "#2979FF", "#FF0033"]
  );
  assert.throws(() => canonicalizeColors([COLORS[0], COLORS[0], COLORS[1]]), /all be different/);
  assert.throws(() => canonicalizeColors([COLORS[0], COLORS[1]]), /Exactly three/);
  assert.match(buildTriSkeleton(COLORS), /^[0-2]{16}-[0-2]{16}-[0-2]{16}$/);
  assert.match(formatTriSkeleton(buildTriSkeleton(COLORS)), /^C1: /);
});

test("v2 packets round-trip, are order-free, and change every run", async () => {
  const first = await encryptPacket("secret payload", "V2 note", COLORS);
  const second = await encryptPacket("secret payload", "V2 note", shuffledColors());

  assert.equal(first.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(first.iterations, PBKDF2_ITERATIONS);
  assert.equal("triFingerprint" in first, false);
  assert.match(first.packetId, /^[0-9a-f]{16}$/);
  assert.equal(Buffer.from(first.salt, "base64").length, 32);
  assert.equal(Buffer.from(first.iv, "base64").length, 12);
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.cipherText, second.cipherText);

  assert.equal(await decryptPacket(first, shuffledColors()), "secret payload");
  assert.equal(await decryptPacket(second, COLORS), "secret payload");
  assert.deepEqual(Object.keys(validatePacket(first)).sort(), Object.keys(first).sort());
});

test("v2 rejects wrong colors and tampered authenticated metadata", async () => {
  const packet = await encryptPacket("authenticated", "Original title", COLORS);
  const wrongColor = ["#FF0033", "#00C853", "#2979FE"];

  await assert.rejects(decryptPacket(packet, wrongColor), /Decryption failed/);
  await assert.rejects(decryptPacket({ ...packet, title: "Changed title" }, COLORS), /Decryption failed/);
  await assert.rejects(
    decryptPacket({ ...packet, createdAt: new Date().toISOString() }, COLORS),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, mixedColor: flipHexColor(packet.mixedColor) }, COLORS),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, packetId: packet.packetId === "0000000000000000" ? "1111111111111111" : "0000000000000000" }, COLORS),
    /Decryption failed/
  );
  const last = packet.cipherText.slice(-4, -2);
  const replacement = last === "AA" ? "AB" : "AA";
  await assert.rejects(
    decryptPacket({ ...packet, cipherText: packet.cipherText.slice(0, -4) + replacement + packet.cipherText.slice(-2) }, COLORS),
    /Decryption failed/
  );
});

test("v2 supports a raised iteration count and binds it in AAD", async () => {
  const custom = await encryptPacket("custom KDF", "Custom KDF", COLORS, { iterations: 600001 });
  assert.equal(custom.iterations, 600001);
  assert.equal(await decryptPacket(custom, COLORS), "custom KDF");
  await assert.rejects(
    decryptPacket({ ...custom, iterations: 600000 }, COLORS),
    /Decryption failed/
  );
  await assert.rejects(
    encryptPacket("too weak", "Weak", COLORS, { iterations: 599999 }),
    /between 600000 and 2000000/
  );
});

test("strict validation rejects malformed packets and KDF downgrades", async () => {
  const packet = await encryptPacket("validation", "Title", COLORS);

  for (const bad of [
    { ...packet, iterations: 1 },
    { ...packet, iterations: 599999 },
    { ...packet, iterations: 2000001 },
    { ...packet, salt: "AAAA" },
    { ...packet, salt: "not base64!!" },
    { ...packet, iv: Buffer.alloc(11).toString("base64") },
    { ...packet, mixedColor: "#000000;}</style><script>" },
    { ...packet, packetId: "XYZ" },
    { ...packet, version: "tri-color-cipher/v9" },
    { ...packet, title: "" }
  ]) {
    assert.throws(() => validatePacket(bad), Error, JSON.stringify(bad).slice(0, 80));
  }
  assert.throws(() => validatePacket(null), /JSON object/);
  assert.throws(() => validatePacket([]), /JSON object/);
  await assert.rejects(decryptPacket({ ...packet, iterations: 1 }, COLORS), /iterations/);
});

test("legacy v1 packets remain decryptable and are flagged by decryptCollection", async () => {
  const packet = await encryptPacket("legacy payload", "Legacy title", COLORS, { version: "v1" });
  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION_V1);
  assert.equal(packet.iterations, PBKDF2_ITERATIONS_V1);
  assert.match(packet.triFingerprint, /^[0-2]{12}\.\.\.[0-2]{12}$/);
  assert.equal(await decryptPacket(packet, shuffledColors()), "legacy payload");

  const result = await decryptCollection(packet, shuffledColors());
  assert.equal(result.kind, "single");
  assert.equal(result.legacy, true);
  assert.equal(result.version, TRI_COLOR_PACKET_VERSION_V1);

  assert.throws(() => validatePacket({ ...packet, iterations: 1 }), /iterations/);
  assert.throws(() => validatePacket({ ...packet, mixedColor: "#fff" }), /mixedColor/);
});

test("batch v2 envelopes round-trip and reject structure tampering", async () => {
  const envelope = await encryptBatchText(
    "Alpha | first payload\nBeta :: second payload\nThird content only",
    "V2 Batch",
    COLORS
  );

  assert.equal(envelope.version, TRI_COLOR_BATCH_VERSION);
  assert.equal(envelope.itemCount, 3);
  assert.match(envelope.batchId, /^[0-9a-f]{16}$/);
  assert.equal(Buffer.from(envelope.batchSalt, "base64").length, 32);
  assert.equal(Buffer.from(envelope.batchMac, "base64").length, 32);
  assert.equal("triFingerprint" in envelope, false);
  assert.equal("mixedColor" in envelope, false);
  assert.equal(envelope.packets[0].version, TRI_COLOR_PACKET_VERSION);

  const decrypted = await decryptCollection(envelope, shuffledColors());
  assert.equal(decrypted.kind, "batch");
  assert.equal(decrypted.legacy, false);
  assert.deepEqual(
    decrypted.results.map((item) => item.content),
    ["first payload", "second payload", "Third content only"]
  );
  assert.throws(() => validateBatchEnvelope({ ...envelope, itemCount: 2 }), /itemCount/);
  assert.throws(() => validateBatchEnvelope({ ...envelope, packets: [] }), /non-empty/);
  assert.throws(
    () => validateBatchEnvelope({ ...envelope, packets: [envelope.packets[0], { ...envelope.packets[1], title: "tampered" }] }),
    Error
  );
  assert.throws(
    () => resolvePacketCollection([{ ...envelope.packets[0], title: "tampered" }]),
    /v2 packet arrays are not accepted/
  );
  await assert.rejects(
    decryptCollection({ ...envelope, batchTitle: "Tampered title" }, COLORS),
    /Batch decryption failed/
  );
  await assert.rejects(
    decryptCollection({ ...envelope, createdAt: new Date(0).toISOString() }, COLORS),
    /Batch decryption failed/
  );
  await assert.rejects(
    decryptCollection({ ...envelope, batchId: "0000000000000000" }, COLORS),
    /Batch decryption failed/
  );
  await assert.rejects(
    decryptCollection({ ...envelope, packets: [...envelope.packets].reverse() }, COLORS),
    /Batch decryption failed/
  );
  await assert.rejects(
    decryptCollection({ ...envelope, itemCount: 2, packets: envelope.packets.slice(0, 2) }, COLORS),
    /Batch decryption failed/
  );
  await assert.rejects(
    decryptCollection(envelope, ["#FF0033", "#00C853", "#2979FE"]),
    /Batch decryption failed/
  );
});

test("legacy batch envelopes can be validated, decrypted, and migrated", async () => {
  const legacy = await encryptBatchText("One | alpha\nTwo | beta", "Legacy Batch", COLORS, { version: "v1" });
  assert.equal(legacy.version, TRI_COLOR_BATCH_VERSION_V1);
  assert.equal((await decryptCollection(legacy, COLORS)).results.length, 2);

  const migrated = await migrateCollection(legacy, COLORS);
  assert.equal(migrated.kind, "batch");
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.fromVersion, TRI_COLOR_BATCH_VERSION_V1);
  assert.equal(migrated.envelope.version, TRI_COLOR_BATCH_VERSION);
  assert.equal(migrated.envelope.itemCount, 2);
  const decrypted = await decryptCollection(migrated.envelope, shuffledColors());
  assert.deepEqual(decrypted.results.map((item) => item.content), ["alpha", "beta"]);
});

test("legacy v1 batches keep 200-item compatibility and split when migrating", async () => {
  const v1 = await encryptPacket("repeat legacy", "Repeat", COLORS, { version: "v1" });
  const legacyEnvelope = await buildBatchEnvelope(
    Array.from({ length: 51 }, () => ({ ...v1 })),
    "Legacy 51",
    COLORS
  );
  assert.equal(legacyEnvelope.version, TRI_COLOR_BATCH_VERSION_V1);
  assert.equal(legacyEnvelope.itemCount, 51);
  assert.equal(validateBatchEnvelope(legacyEnvelope).itemCount, 51);

  const migrated = await migrateCollection(legacyEnvelope, COLORS);
  assert.equal(migrated.kind, "batch");
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.reencrypted, true);
  assert.equal(migrated.parts, 2);
  assert.equal(migrated.envelopes.length, 2);
  assert.equal(migrated.envelopes[0].itemCount, 50);
  assert.equal(migrated.envelopes[1].itemCount, 1);
  assert.equal(migrated.envelopes[0].packets[0].version, TRI_COLOR_PACKET_VERSION);
  assert.equal(migrated.envelopes[1].packets[0].version, TRI_COLOR_PACKET_VERSION);
  assert.match(migrated.envelopes[0].batchTitle, /Part 1/);
  assert.match(migrated.envelopes[1].batchTitle, /Part 2/);

  assert.equal(await decryptPacket(migrated.envelopes[0].packets[0], COLORS), "repeat legacy");
  const second = await decryptCollection(migrated.envelopes[1], shuffledColors());
  assert.equal(second.results[0].content, "repeat legacy");
});

test("split legacy migration keeps sanitized part directory names unique for long prefixes", async () => {
  const v1 = await encryptPacket("long prefix payload", "Long Prefix", COLORS, { version: "v1" });
  const legacy = await buildBatchEnvelope(
    Array.from({ length: 16 }, () => ({ ...v1 })),
    "L".repeat(70),
    COLORS
  );
  const migrated = await migrateCollection(legacy, COLORS, { iterations: 2000000 });
  assert.equal(migrated.parts, 2);
  assert.equal(migrated.envelopes[0].itemCount, 15);
  assert.equal(migrated.envelopes[1].itemCount, 1);

  const directories = migrated.envelopes.map((envelope) => sanitizeFilename(envelope.batchTitle));
  assert.equal(new Set(directories).size, 2);
  for (const directory of directories) {
    assert.ok(directory.length <= 64);
  }
  assert.match(directories[0], /-Part-1$/);
  assert.match(directories[1], /-Part-2$/);
});

test("migrate converts single v1 packets and reuses v2 without force", async () => {
  const v1 = await encryptPacket("legacy single", "Legacy Single", COLORS, { version: "v1" });
  const migrated = await migrateCollection(v1, COLORS);
  assert.equal(migrated.kind, "single");
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.packet.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(await decryptPacket(migrated.packet, COLORS), "legacy single");

  const again = await migrateCollection(migrated.packet, COLORS);
  assert.equal(again.migrated, false);
  assert.equal(again.reencrypted, false);
  assert.deepEqual(again.packet, migrated.packet);

  const forced = await migrateCollection(migrated.packet, COLORS, { force: true });
  assert.equal(forced.migrated, true);
  assert.equal(forced.reencrypted, true);
  assert.notEqual(forced.packet.salt, migrated.packet.salt);
  assert.equal(await decryptPacket(forced.packet, COLORS), "legacy single");
});

test("decrypt source parsing handles JSON, arrays, and HTML embedding", async () => {
  const packet = await encryptPacket("embedded", "Embedded", COLORS);
  const html = `<!doctype html><script id="tri-color-packet" type="application/json">${JSON.stringify(packet)}</script>`;
  assert.deepEqual(parseDecryptSource(html), packet);
  assert.equal(resolvePacketCollection(packet).kind, "single");
  assert.throws(() => resolvePacketCollection([packet]), /v2 packet arrays are not accepted/);
  const legacy = await encryptPacket("legacy array", "Legacy Array", COLORS, { version: "v1" });
  assert.equal(resolvePacketCollection([legacy]).kind, "batch");
  assert.throws(() => parseDecryptSource("not json"), /Invalid packet JSON/);
  assert.throws(() => resolvePacketCollection({ version: "bad" }), /Unsupported decrypt input/);
  assert.throws(() => parseDecryptSource(" ".repeat(10)), /Provide packet JSON/);
});

test("legacy exported HTML pages can be parsed and migrated to v2", async () => {
  const legacy = await encryptPacket("legacy html secret", "Legacy HTML", COLORS, { version: "v1" });
  const html = buildExportPage(legacy);
  const parsed = parseDecryptSource(html);
  assert.equal(parsed.version, TRI_COLOR_PACKET_VERSION_V1);
  const migrated = await migrateCollection(parsed, COLORS);
  assert.equal(migrated.kind, "single");
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.packet.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(await decryptPacket(migrated.packet, COLORS), "legacy html secret");
});

test("file containers encrypt metadata and bytes, and reject wrong keys or tampering", async () => {
  const data = crypto.getRandomValues(new Uint8Array(4096));
  const container = await encryptFileBytes(
    data,
    "机密报告 2027.pdf",
    "application/pdf",
    COLORS,
    { title: "Board Report" }
  );

  assert.ok(container.length > data.length);
  assert.equal(Buffer.from(container).includes(Buffer.from("机密报告")), false);
  assert.equal(Buffer.from(container).includes(Buffer.from("Board Report")), false);
  assert.equal(TRI_COLOR_FILE_VERSION, "tri-color-file/v2");

  const parsed = parseFileContainer(container);
  assert.equal(parsed.header.version, TRI_COLOR_FILE_VERSION);
  assert.equal("filename" in parsed.header, false);
  assert.equal("title" in parsed.header, false);

  const restored = await decryptFileBytes(container, shuffledColors());
  assert.deepEqual(Buffer.from(restored.data), Buffer.from(data));
  assert.equal(restored.metadata.filename, "机密报告-2027.pdf");
  assert.equal(restored.metadata.mimeType, "application/pdf");
  assert.equal(restored.metadata.title, "Board Report");
  assert.equal(restored.header.packetId, parsed.header.packetId);

  await assert.rejects(decryptFileBytes(container, ["#FF0033", "#00C853", "#2979FE"]), /File decryption failed/);

  const tampered = new Uint8Array(container);
  tampered[tampered.length - 1] ^= 0x01;
  await assert.rejects(decryptFileBytes(tampered, COLORS), /File decryption failed/);

  const badMagic = new Uint8Array(container);
  badMagic[0] ^= 0x01;
  await assert.rejects(decryptFileBytes(badMagic, COLORS), /magic/);

  const headerText = new TextDecoder().decode(container);
  assert.ok(headerText.includes('"version":"tri-color-file/v2"'));
});

test("file container handles empty files, size limit, and filename sanitization", async () => {
  const empty = await encryptFileBytes(new Uint8Array(0), "../../escape..", "text/plain", COLORS);
  const restored = await decryptFileBytes(empty, COLORS);
  assert.equal(restored.data.length, 0);
  assert.equal(restored.metadata.filename, "escape");
  assert.equal(sanitizeFilename(".."), "prismseal-secret");
  assert.equal(sanitizeFilename("CON"), "_CON");

  const oversized = new Uint8Array(MAX_FILE_BYTES + 1);
  await assert.rejects(
    encryptFileBytes(oversized, "big.bin", "application/octet-stream", COLORS),
    /size limit/
  );
});

test("deriveKey can derive both legacy and v2 AES keys", async () => {
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const v2Key = await deriveKey(COLORS, salt, PBKDF2_ITERATIONS, ["encrypt"], TRI_COLOR_PACKET_VERSION);
  assert.equal(v2Key.type, "secret");
  assert.equal(v2Key.algorithm.name, "AES-GCM");
  const v1Key = await deriveKey(COLORS, salt.slice(0, 16), PBKDF2_ITERATIONS_V1, ["decrypt"], TRI_COLOR_PACKET_VERSION_V1);
  assert.equal(v1Key.algorithm.name, "AES-GCM");
  await assert.rejects(deriveKey(COLORS, salt, PBKDF2_ITERATIONS, ["encrypt"], "bad-version"), /Unsupported/);
});

test("buildBatchEnvelope refuses mixed versions and enforces batch limits", async () => {
  const v1 = await encryptPacket("one", "One", COLORS, { version: "v1" });
  const v2 = await encryptPacket("two", "Two", COLORS);
  await assert.rejects(buildBatchEnvelope([v1, v2], "Mixed", COLORS), /same packet version/);
  await assert.rejects(buildBatchEnvelope([], "Empty", COLORS), /cannot be empty/);
  await assert.rejects(buildBatchEnvelope([v2], "Missing colors"), /Colors are required/);
});

test("source import limit can hold the base64 form of a maximum-size packet", () => {
  const maxBase64Packet = Math.ceil(MAX_PACKET_BYTES / 3) * 4 + 4096;
  assert.ok(MAX_SOURCE_BYTES >= maxBase64Packet, `${MAX_SOURCE_BYTES} < ${maxBase64Packet}`);
});

test("batch item count and combined KDF work are bounded before decryption", async () => {
  const packet = await encryptPacket("budget", "Budget", COLORS);
  const tooMany = Array.from({ length: MAX_BATCH_ITEMS + 1 }, () => ({ ...packet }));
  await assert.rejects(buildBatchEnvelope(tooMany, "Too many", COLORS), /item limit of 50/);
  assert.throws(
    () => resolvePacketCollection(Array.from({ length: 201 }, () => packet)),
    /Legacy batch arrays must contain between 1 and 200/
  );

  const envelope = await encryptBatchText("x | y", "Budget Batch", COLORS);
  const heavyEnvelope = {
    ...envelope,
    itemCount: 16,
    packets: Array.from({ length: 16 }, () => ({ ...packet, iterations: 2000000 }))
  };
  assert.throws(() => validateBatchEnvelope(heavyEnvelope), /combined PBKDF2 work budget/);
  await assert.rejects(
    migrateCollection(packet, COLORS, { iterations: 10 }),
    /between 600000 and 2000000/
  );
});
