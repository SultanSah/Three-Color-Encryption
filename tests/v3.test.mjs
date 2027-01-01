import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  ARGON2_ITERATIONS,
  ARGON2_MEMORY_KIB,
  ARGON2_PARALLELISM,
  FILE_MAGIC_V3_TEXT,
  MAX_FILE_METADATA_BYTES,
  MAX_V3_BATCH_ITEMS,
  TRI_COLOR_BATCH_VERSION,
  TRI_COLOR_PACKET_VERSION,
  buildBatchEnvelope,
  createFileDecryptor,
  createFileEncryptor,
  decryptCollection,
  decryptFileBytes,
  decryptPacket,
  encryptBatchText,
  encryptFileBytes,
  encryptPacket,
  migrateCollection,
  parseFileHeaderV3,
  resolvePacketCollection,
  rotateCollection,
  validateBatchEnvelope,
  validatePacket
} from "../shared/tri-color-core.js";
import { argon2idAsync } from "../vendor/noble-hashes/argon2.js";
import { ARGON2_RUNTIME_SOURCE } from "../shared/argon2-runtime.js";
import { COLORS, shuffledColors } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const ARGON2_VECTOR = "0c4c0b6db219194b6006e078818a24eabea136f7af619a31930310e7f2d749a5";
const OTHER_COLORS = ["#112233", "#445566", "#778899"];

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  return merged;
}

function makeBytes(length, seed) {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = (index * 37 + seed) % 251;
  }
  return bytes;
}

function splitV3Records(container) {
  const { header, headerLength } = parseFileHeaderV3(container);
  const records = [];
  let offset = headerLength;
  while (offset < container.length) {
    const length = new DataView(container.buffer, container.byteOffset + offset, 4).getUint32(0, false);
    records.push(container.subarray(offset, offset + 4 + length));
    offset += 4 + length;
  }
  return {
    header,
    headerBytes: container.subarray(0, headerLength),
    records
  };
}

function buildContainerWithHeader(header, records) {
  const magic = new TextEncoder().encode(FILE_MAGIC_V3_TEXT);
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const lengthBytes = new Uint8Array(4);
  new DataView(lengthBytes.buffer).setUint32(0, headerBytes.length, false);
  return concatBytes([magic, lengthBytes, headerBytes, ...records]);
}

test("vendored Argon2id matches the cross-checked RFC 9106 vector", async () => {
  const password = new TextEncoder().encode("password");
  const salt = new TextEncoder().encode("somesalt12345678");
  const options = { m: 19456, t: 2, p: 1, dkLen: 32 };
  const direct = await argon2idAsync(password, salt, options);
  assert.equal(Buffer.from(direct).toString("hex"), ARGON2_VECTOR);

  const { argon2idAsync: inlineAsync } = new Function(
    ARGON2_RUNTIME_SOURCE + "\nreturn { argon2id, argon2idAsync };"
  )();
  const inline = await inlineAsync(password, salt, options);
  assert.equal(Buffer.from(inline).toString("hex"), ARGON2_VECTOR);
});

test("v3 packets default to Argon2id and support an optional passphrase", async () => {
  const packet = await encryptPacket("v3 secret", "V3 Note", COLORS, { passphrase: "fourth secret" });
  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(packet.kdf.name, "argon2id");
  assert.equal(packet.kdf.memoryKiB, ARGON2_MEMORY_KIB);
  assert.equal(packet.kdf.iterations, ARGON2_ITERATIONS);
  assert.equal(packet.kdf.parallelism, ARGON2_PARALLELISM);
  assert.equal(packet.hasPassphrase, true);
  assert.equal("salt" in packet, false);
  assert.equal("iterations" in packet, false);
  assert.equal(Buffer.from(packet.kdf.salt, "base64").length, 32);
  assert.equal(Buffer.from(packet.iv, "base64").length, 12);
  assert.match(packet.packetId, /^[0-9a-f]{16}$/);

  assert.equal(await decryptPacket(packet, shuffledColors(), { passphrase: "fourth secret" }), "v3 secret");
  assert.equal(await decryptPacket(packet, COLORS, "fourth secret"), "v3 secret");
  assert.deepEqual(Object.keys(validatePacket(packet)).sort(), Object.keys(packet).sort());

  await assert.rejects(decryptPacket(packet, COLORS), /requires a passphrase/);
  await assert.rejects(decryptPacket(packet, COLORS, { passphrase: "wrong" }), /Decryption failed/);
  await assert.rejects(
    decryptPacket(packet, ["#FF0033", "#00C853", "#2979FE"], { passphrase: "fourth secret" }),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, title: "Tampered" }, COLORS, { passphrase: "fourth secret" }),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, hasPassphrase: false }, COLORS, { passphrase: "fourth secret" }),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      { ...packet, kdf: { ...packet.kdf, iterations: ARGON2_ITERATIONS + 1 } },
      COLORS,
      { passphrase: "fourth secret" }
    ),
    /Decryption failed/
  );
});

test("v3 packets can omit the passphrase and bind the PBKDF2 fallback policy", async () => {
  const open = await encryptPacket("open v3", "Open", COLORS);
  assert.equal(open.hasPassphrase, false);
  assert.equal(await decryptPacket(open, shuffledColors()), "open v3");
  assert.equal(await decryptPacket(open, COLORS, { passphrase: "ignored when not requested" }), "open v3");

  const pbkdf2 = await encryptPacket("fallback", "PBKDF2", COLORS, {
    kdf: "pbkdf2",
    iterations: 600000,
    passphrase: "p"
  });
  assert.equal(pbkdf2.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(pbkdf2.kdf.name, "pbkdf2-sha256");
  assert.equal(pbkdf2.kdf.iterations, 600000);
  assert.equal("memoryKiB" in pbkdf2.kdf, false);
  assert.equal("parallelism" in pbkdf2.kdf, false);
  assert.equal(await decryptPacket(pbkdf2, shuffledColors(), { passphrase: "p" }), "fallback");
  await assert.rejects(
    decryptPacket({ ...pbkdf2, kdf: { ...pbkdf2.kdf, iterations: 600001 } }, COLORS, { passphrase: "p" }),
    /Decryption failed/
  );
});

test("v3 passphrases are NFC-normalized and KDF bounds are enforced", async () => {
  const composed = "\u00e9-password";
  const decomposed = "e\u0301-password";
  const packet = await encryptPacket("unicode pass", "NFC", COLORS, {
    passphrase: decomposed,
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(await decryptPacket(packet, COLORS, { passphrase: composed }), "unicode pass");

  await assert.rejects(encryptPacket("x", "x", COLORS, { memoryKiB: 19455 }), /between 19456 and 262144/);
  await assert.rejects(encryptPacket("x", "x", COLORS, { memoryKiB: 262145 }), /between 19456 and 262144/);
  await assert.rejects(encryptPacket("x", "x", COLORS, { iterations: 1 }), /between 2 and 10/);
  await assert.rejects(encryptPacket("x", "x", COLORS, { iterations: 11 }), /between 2 and 10/);
  await assert.rejects(encryptPacket("x", "x", COLORS, { parallelism: 5 }), /between 1 and 4/);
  await assert.rejects(
    encryptPacket("x", "x", COLORS, { kdf: "pbkdf2", iterations: 599999 }),
    /between 600000 and 2000000/
  );
  await assert.rejects(
    encryptPacket("x", "x", COLORS, { kdf: "pbkdf2", iterations: 2000001 }),
    /between 600000 and 2000000/
  );
  await assert.rejects(encryptPacket("x", "x", COLORS, { kdf: "scrypt" }), /Unsupported KDF/);
  await assert.rejects(encryptPacket("x", "x", COLORS, { passphrase: 123 }), /must be a string/);
  await assert.rejects(encryptPacket("x", "x", COLORS, { passphrase: "a".repeat(1025) }), /too long/);
});

test("v3 batch envelopes authenticate membership, passphrase mode, and KDF policy", async () => {
  const envelope = await encryptBatchText("Alpha | one\nBeta | two", "V3 Batch", COLORS, {
    passphrase: "batch pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(envelope.version, TRI_COLOR_BATCH_VERSION);
  assert.equal(envelope.itemCount, 2);
  assert.match(envelope.batchId, /^[0-9a-f]{16}$/);
  assert.equal(Buffer.from(envelope.batchSalt, "base64").length, 32);
  assert.equal(Buffer.from(envelope.batchMac, "base64").length, 32);
  assert.equal(envelope.packets[0].version, TRI_COLOR_PACKET_VERSION);

  const decrypted = await decryptCollection(envelope, shuffledColors(), { passphrase: "batch pass" });
  assert.equal(decrypted.kind, "batch");
  assert.equal(decrypted.legacy, false);
  assert.deepEqual(decrypted.results.map((item) => item.content), ["one", "two"]);

  await assert.rejects(decryptCollection(envelope, COLORS), /Batch decryption failed/);
  await assert.rejects(
    decryptCollection(envelope, COLORS, { passphrase: "wrong" }),
    /Batch decryption failed/
  );

  for (const mutated of [
    { ...envelope, batchTitle: "Tampered" },
    { ...envelope, createdAt: new Date(0).toISOString() },
    { ...envelope, batchId: "0000000000000000" },
    { ...envelope, packets: [...envelope.packets].reverse() },
    { ...envelope, itemCount: 1, packets: envelope.packets.slice(0, 1) },
    { ...envelope, packets: [envelope.packets[0], { ...envelope.packets[1], title: "Tampered" }] },
    {
      ...envelope,
      packets: envelope.packets.map((packet) => ({
        ...packet,
        kdf: { ...packet.kdf, iterations: 600001 }
      }))
    },
    {
      ...envelope,
      packets: envelope.packets.map((packet) => ({ ...packet, hasPassphrase: false }))
    }
  ]) {
  await assert.rejects(
    decryptCollection(mutated, COLORS, { passphrase: "batch pass" }),
    /Batch decryption failed|Decryption failed|Batch itemCount/
  );
  }

  assert.throws(
    () => resolvePacketCollection([envelope.packets[0]]),
    /Only legacy v1 packet arrays are accepted/
  );
  assert.throws(
    () => resolvePacketCollection([...envelope.packets]),
    /Only legacy v1 packet arrays are accepted/
  );
});

test("v3 batch bounds reject mixed policies, work budget overruns, and missing passphrases", async () => {
  const base = await encryptPacket("unit", "Unit", COLORS, {
    passphrase: "p",
    kdf: "pbkdf2",
    iterations: 600000
  });
  const openBase = await encryptPacket("unit", "Unit", COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  const envelope = await buildBatchEnvelope([base, { ...base }], "Unit", COLORS, { passphrase: "p" });

  assert.throws(
    () => validateBatchEnvelope({ ...envelope, packets: [{ ...base, hasPassphrase: false }, base] }),
    /passphrase mode/
  );
  assert.throws(
    () => validateBatchEnvelope({
      ...envelope,
      packets: [{ ...base, kdf: { ...base.kdf, iterations: 600001 } }, base]
    }),
    /KDF parameters/
  );
  const heavy = Array.from({ length: 8 }, () => ({
    ...base,
    kdf: {
      name: "argon2id",
      salt: base.kdf.salt,
      memoryKiB: 65536,
      iterations: 2,
      parallelism: 1
    }
  }));
  assert.throws(
    () => validateBatchEnvelope({ ...envelope, itemCount: 8, packets: heavy }),
    /Argon2id work budget/
  );
  await assert.rejects(
    buildBatchEnvelope(Array.from({ length: MAX_V3_BATCH_ITEMS + 1 }, () => base), "Too many", COLORS, {
      passphrase: "p"
    }),
    /item limit of 20/
  );
  await assert.rejects(
    buildBatchEnvelope([base, base], "No pass", COLORS),
    /Passphrase is required/
  );

  const openEnvelope = await buildBatchEnvelope([openBase], "Open", COLORS);
  assert.equal(openEnvelope.packets[0].hasPassphrase, false);
  const openDecrypted = await decryptCollection(openEnvelope, COLORS);
  assert.equal(openDecrypted.results[0].content, "unit");

  const v2 = await encryptPacket("old", "Old", COLORS, { version: "v2" });
  await assert.rejects(
    buildBatchEnvelope([base, v2], "Mixed", COLORS, { passphrase: "p" }),
    /same packet version/
  );
});

test("rotateCollection re-encrypts single and batch artifacts with new colors and passphrases", async () => {
  const packet = await encryptPacket("rotate single", "Rotate Single", COLORS, {
    passphrase: "old pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  const rotated = await rotateCollection(packet, COLORS, OTHER_COLORS, {
    oldPassphrase: "old pass",
    newPassphrase: "new pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(rotated.kind, "single");
  assert.equal(rotated.rotated, true);
  assert.equal(rotated.reencrypted, true);
  assert.equal(rotated.fromVersion, TRI_COLOR_PACKET_VERSION);
  assert.equal(rotated.packet.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(rotated.packet.hasPassphrase, true);
  assert.notEqual(rotated.packet.kdf.salt, packet.kdf.salt);
  assert.equal(await decryptPacket(rotated.packet, OTHER_COLORS, { passphrase: "new pass" }), "rotate single");
  await assert.rejects(
    decryptPacket(rotated.packet, COLORS, { passphrase: "new pass" }),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(rotated.packet, OTHER_COLORS, { passphrase: "old pass" }),
    /Decryption failed/
  );
  await assert.rejects(
    rotateCollection(packet, COLORS, OTHER_COLORS, { oldPassphrase: "wrong", newPassphrase: "x" }),
    /Decryption failed/
  );

  const passphraseOnly = await rotateCollection(packet, COLORS, COLORS, {
    oldPassphrase: "old pass",
    newPassphrase: "changed only pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(
    await decryptPacket(passphraseOnly.packet, COLORS, { passphrase: "changed only pass" }),
    "rotate single"
  );
  await assert.rejects(
    decryptPacket(passphraseOnly.packet, COLORS, { passphrase: "old pass" }),
    /Decryption failed/
  );

  const v2Batch = await encryptBatchText("A | one\nB | two", "V2 To Rotate", COLORS, { version: "v2" });
  const rotatedBatch = await rotateCollection(v2Batch, COLORS, OTHER_COLORS, {
    newPassphrase: "batch new pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(rotatedBatch.kind, "batch");
  assert.equal(rotatedBatch.parts, 1);
  assert.equal(rotatedBatch.fromVersion, "tri-color-cipher-batch/v2");
  assert.equal(rotatedBatch.envelope.version, TRI_COLOR_BATCH_VERSION);
  const batchDecrypted = await decryptCollection(rotatedBatch.envelope, OTHER_COLORS, {
    passphrase: "batch new pass"
  });
  assert.deepEqual(batchDecrypted.results.map((item) => item.content), ["one", "two"]);
  await assert.rejects(
    decryptCollection(rotatedBatch.envelope, OTHER_COLORS, { passphrase: "wrong" }),
    /Batch decryption failed/
  );

  const namedBatch = await rotateCollection(rotatedBatch.envelope, OTHER_COLORS, COLORS, {
    oldPassphrase: "batch new pass",
    newPassphrase: "",
    prefix: "Rotated Batch",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(namedBatch.envelope.batchTitle, "Rotated Batch");
  assert.equal(namedBatch.envelope.packets[0].hasPassphrase, false);
  const renamedDecrypted = await decryptCollection(namedBatch.envelope, shuffledColors());
  assert.deepEqual(renamedDecrypted.results.map((item) => item.content), ["one", "two"]);
});

test("migrateCollection rebuilds v3 envelopes on prefix override, upgrades v2 batches, and honors title overrides", async () => {
  const batch = await encryptBatchText("A | one\nB | two", "Original Batch", COLORS, {
    passphrase: "bp",
    kdf: "pbkdf2",
    iterations: 600000
  });
  const reused = await migrateCollection(batch, COLORS, {
    passphrase: "bp",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(reused.migrated, false);
  assert.equal(reused.envelopeRebuilt, false);
  assert.deepEqual(reused.envelope, batch);

  const renamed = await migrateCollection(batch, COLORS, {
    passphrase: "bp",
    prefix: "Renamed Batch",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(renamed.migrated, false);
  assert.equal(renamed.reencrypted, false);
  assert.equal(renamed.envelopeRebuilt, true);
  assert.equal(renamed.envelope.batchTitle, "Renamed Batch");
  assert.notEqual(renamed.envelope.batchMac, batch.batchMac);
  assert.equal(renamed.envelope.packets[0].cipherText, batch.packets[0].cipherText);
  const renamedDecrypted = await decryptCollection(renamed.envelope, COLORS, { passphrase: "bp" });
  assert.deepEqual(renamedDecrypted.results.map((item) => item.content), ["one", "two"]);

  const v2Batch = await encryptBatchText("C | three\nD | four", "V2 Batch", COLORS, { version: "v2" });
  const upgraded = await migrateCollection(v2Batch, COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(upgraded.migrated, true);
  assert.equal(upgraded.reencrypted, true);
  assert.equal(upgraded.fromVersion, "tri-color-cipher-batch/v2");
  assert.equal(upgraded.envelope.version, TRI_COLOR_BATCH_VERSION);
  const upgradedDecrypted = await decryptCollection(upgraded.envelope, shuffledColors());
  assert.deepEqual(upgradedDecrypted.results.map((item) => item.content), ["three", "four"]);

  const single = await encryptPacket("single pass", "Single Pass", COLORS, {
    passphrase: "sp",
    kdf: "pbkdf2",
    iterations: 600000
  });
  await assert.rejects(migrateCollection(single, COLORS), /requires a passphrase/);
  const reuseSingle = await migrateCollection(single, COLORS, { passphrase: "sp" });
  assert.equal(reuseSingle.migrated, false);
  assert.deepEqual(reuseSingle.packet, single);
  const retitled = await migrateCollection(single, COLORS, {
    passphrase: "sp",
    title: "Retitled",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(retitled.migrated, true);
  assert.equal(retitled.packet.title, "Retitled");
  assert.equal(
    await decryptPacket(retitled.packet, COLORS, { passphrase: "sp" }),
    "single pass"
  );
});

test("migrateCollection verifies every v3 batch packet before reusing an envelope", async () => {
  const envelope = await encryptBatchText("A | one\nB | two", "Verified Batch", COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  const reused = await migrateCollection(envelope, COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(reused.migrated, false);
  assert.equal(reused.parts, 1);

  const badTitle = {
    ...envelope,
    packets: [{ ...envelope.packets[0], title: "Tampered title" }, envelope.packets[1]]
  };
  await assert.rejects(migrateCollection(badTitle, COLORS), /Decryption failed/);

  const badCipher = {
    ...envelope,
    packets: [
      {
        ...envelope.packets[0],
        cipherText: envelope.packets[0].cipherText.slice(0, -4) +
          (envelope.packets[0].cipherText.slice(-4, -2) === "AA" ? "AB" : "AA") +
          envelope.packets[0].cipherText.slice(-2)
      },
      envelope.packets[1]
    ]
  };
  await assert.rejects(migrateCollection(badCipher, COLORS), /Decryption failed/);
});

test("arrays of signed batch envelopes can be decrypted, verified, and rotated", async () => {
  const first = await encryptBatchText("A | alpha", "Part One", COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  const second = await encryptBatchText("B | beta", "Part Two", COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  const collection = [first, second];

  const decrypted = await decryptCollection(collection, shuffledColors());
  assert.equal(decrypted.kind, "batch");
  assert.equal(decrypted.envelopes.length, 2);
  assert.deepEqual(decrypted.results.map((item) => item.content), ["alpha", "beta"]);

  const reused = await migrateCollection(collection, COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(reused.migrated, false);
  assert.equal(reused.parts, 2);
  assert.deepEqual(reused.envelopes, collection);

  const tampered = [first, { ...second, batchTitle: "Tampered Part" }];
  await assert.rejects(decryptCollection(tampered, COLORS), /Batch decryption failed/);
  assert.throws(
    () => resolvePacketCollection([second.packets[0]]),
    /Only legacy v1 packet arrays are accepted/
  );

  const rotated = await rotateCollection(collection, COLORS, OTHER_COLORS, {
    newPassphrase: "array pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(rotated.kind, "batch");
  assert.equal(rotated.parts, 1);
  assert.equal(rotated.envelope.itemCount, 2);
  const rotatedDecrypted = await decryptCollection(rotated.envelope, OTHER_COLORS, {
    passphrase: "array pass"
  });
  assert.deepEqual(rotatedDecrypted.results.map((item) => item.content), ["alpha", "beta"]);
});

test("batch envelope arrays reject duplicate packets and aggregate KDF work overruns", async () => {
  const packet = await encryptPacket("heavy", "Heavy", COLORS, {
    version: "v2",
    iterations: 2000000
  });
  const baseEnvelope = await buildBatchEnvelope([packet], "Heavy", COLORS);
  assert.equal(baseEnvelope.version, "tri-color-cipher-batch/v2");
  assert.throws(() => resolvePacketCollection([baseEnvelope, baseEnvelope]), /duplicate packets/);

  const envelopes = Array.from({ length: 200 }, (_, index) => ({
    ...baseEnvelope,
    batchId: (index + 1).toString(16).padStart(16, "0"),
    packets: [
      {
        ...packet,
        salt: Buffer.alloc(32, (index + 1) % 251).toString("base64"),
        iv: Buffer.alloc(12, (index + 7) % 251).toString("base64"),
        packetId: index.toString(16).padStart(16, "0")
      }
    ]
  }));
  assert.throws(() => resolvePacketCollection(envelopes), /aggregate KDF work budget/);
});

test("v3 streaming file containers round-trip multiple chunks, empty files, and metadata protection", async () => {
  const data = makeBytes(150000, 11);
  const container = await encryptFileBytes(
    data,
    "dispatch/机密-stream.bin",
    "application/octet-stream",
    COLORS,
    {
      passphrase: "stream pass",
      chunkSize: 65536,
      title: "Stream Title",
      kdf: "pbkdf2",
      iterations: 600000
    }
  );
  assert.equal(new TextDecoder().decode(container.subarray(0, 16)), "PRISMSEALFILEv3\n");
  assert.equal(Buffer.from(container).includes(Buffer.from("stream.bin")), false);
  assert.equal(Buffer.from(container).includes(Buffer.from("Stream Title")), false);

  const { header, records } = splitV3Records(container);
  assert.equal(header.version, "tri-color-file/v3");
  assert.equal(header.kdf.name, "pbkdf2-sha256");
  assert.equal(header.hasPassphrase, true);
  assert.equal(header.chunkSize, 65536);
  assert.equal(records.length, 1 + 3);

  const restored = await decryptFileBytes(container, shuffledColors(), { passphrase: "stream pass" });
  assert.deepEqual(Buffer.from(restored.data), Buffer.from(data));
  assert.equal(restored.metadata.filename, "dispatch-机密-stream.bin");
  assert.equal(restored.metadata.title, "Stream Title");
  assert.equal(restored.metadata.mimeType, "application/octet-stream");
  assert.equal(restored.header.packetId, header.packetId);

  const empty = await encryptFileBytes(new Uint8Array(0), "empty.bin", "text/plain", COLORS, {
    chunkSize: 65536,
    kdf: "pbkdf2",
    iterations: 600000
  });
  const emptyRecords = splitV3Records(empty).records;
  assert.equal(emptyRecords.length, 2);
  const emptyRestored = await decryptFileBytes(empty, COLORS);
  assert.equal(emptyRestored.data.length, 0);
  assert.equal(emptyRestored.metadata.filename, "empty.bin");

  await assert.rejects(decryptFileBytes(container, COLORS), /requires a passphrase/);
  await assert.rejects(
    decryptFileBytes(container, COLORS, { passphrase: "wrong" }),
    /File decryption failed/
  );

  await assert.rejects(
    createFileEncryptor(COLORS, { chunkSize: 1024 }),
    /between 65536 and 4194304/
  );
  const encryptor = await createFileEncryptor(COLORS, {
    chunkSize: 65536,
    kdf: "pbkdf2",
    iterations: 600000
  });
  await assert.rejects(
    encryptor.encryptRecord("data", 0, true, new Uint8Array(65537)),
    /exceeds the maximum size/
  );
  await assert.rejects(
    encryptor.encryptRecord("meta", 0, false, new Uint8Array(MAX_FILE_METADATA_BYTES + 1)),
    /exceeds the maximum size/
  );
  await assert.rejects(encryptor.encryptRecord("meta", 0, true, new Uint8Array(2)), /isFinal false/);
  await assert.rejects(encryptor.encryptRecord("bogus", 0, false, new Uint8Array(2)), /Unsupported file record kind/);
});

test("v3 streaming file containers reject reordering, truncation, trailing data, and header tampering", async () => {
  const data = makeBytes(140000, 29);
  const container = await encryptFileBytes(data, "stream.bin", "application/octet-stream", COLORS, {
    passphrase: "stream pass",
    chunkSize: 65536,
    kdf: "pbkdf2",
    iterations: 600000
  });
  const { header, headerBytes, records } = splitV3Records(container);
  assert.equal(records.length, 4);
  const options = { passphrase: "stream pass" };

  const decryptor = await createFileDecryptor(header, COLORS, options);
  const metaPlain = await decryptor.decryptRecord("meta", 0, false, records[0]);
  assert.equal(JSON.parse(new TextDecoder().decode(metaPlain)).filename, "stream.bin");
  await assert.rejects(decryptor.decryptRecord("data", 1, false, records[1]), /File decryption failed/);
  await assert.rejects(decryptor.decryptRecord("data", 0, true, records[1]), /File decryption failed/);

  const reordered = concatBytes([headerBytes, records[0], records[2], records[1], records[3]]);
  await assert.rejects(decryptFileBytes(reordered, COLORS, options), /File decryption failed/);

  const duplicated = concatBytes([headerBytes, records[0], records[1], records[2], records[3], records[3]]);
  await assert.rejects(decryptFileBytes(duplicated, COLORS, options), /File decryption failed/);

  const missingFinal = concatBytes([headerBytes, records[0], records[1], records[2]]);
  await assert.rejects(decryptFileBytes(missingFinal, COLORS, options), /File decryption failed/);

  const trailingByte = concatBytes([container, new Uint8Array([0])]);
  await assert.rejects(decryptFileBytes(trailingByte, COLORS, options), /File decryption failed/);

  const metaOnly = concatBytes([headerBytes, records[0]]);
  await assert.rejects(decryptFileBytes(metaOnly, COLORS, options), /missing data record/);

  const metaRemoved = concatBytes([headerBytes, records[1], records[2], records[3]]);
  await assert.rejects(decryptFileBytes(metaRemoved, COLORS, options), Error);

  const tamperedRecords = records.map((record) => new Uint8Array(record));
  const lastRecord = tamperedRecords[tamperedRecords.length - 1];
  lastRecord[lastRecord.length - 1] ^= 0x01;
  const badTag = concatBytes([headerBytes, ...tamperedRecords]);
  await assert.rejects(decryptFileBytes(badTag, COLORS, options), /File decryption failed/);

  const tamperedHeader = buildContainerWithHeader(
    { ...header, kdf: { ...header.kdf, iterations: 600001 } },
    records
  );
  await assert.rejects(decryptFileBytes(tamperedHeader, COLORS, options), /File decryption failed/);

  const tamperedChunkHeader = buildContainerWithHeader(
    { ...header, chunkSize: 131072 },
    records
  );
  await assert.rejects(decryptFileBytes(tamperedChunkHeader, COLORS, options), /File decryption failed/);

  const truncatedBody = new Uint8Array(container.subarray(0, container.length - 10));
  await assert.rejects(decryptFileBytes(truncatedBody, COLORS, options), Error);
});
