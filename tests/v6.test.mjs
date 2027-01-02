import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  FILE_MAGIC_V6_TEXT,
  MAX_V6_FILE_HEADER_BYTES,
  PRISM_HUMAN_GATE_SCHEMA_V2,
  TRI_COLOR_FILE_VERSION_V6,
  createFileDecryptorV6,
  createFileEncryptorV6,
  decryptFileBytes,
  decryptPacket,
  encryptFileBytes,
  encryptQuorumFileBytes,
  encryptQuorumPacket,
  encryptQuorumPacketV5,
  parseFileHeaderV5,
  parseFileHeaderV6,
  validateQuorumFileSetup
} from "../shared/tri-color-core.js";
import { generatePrismCard } from "../shared/prism-card.js";
import { COLORS } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const OTHER_COLORS = ["#112233", "#445566", "#778899"];
const THIRD_COLORS = ["#AA3355", "#33AA77", "#3366CC"];
const PBKDF2_FAST = { kdf: "pbkdf2", iterations: 600000 };

function makePasskey(seed = 1, credentialId = "Y3JlZGVudGlhbC12Ni0xMjM0") {
  return {
    credentialId,
    salt: Buffer.alloc(32, 7).toString("base64"),
    rpId: "localhost",
    prf: new Uint8Array(32).map((_, index) => (index + seed) & 0xff)
  };
}

function flipBase64Byte(value, offset = 0) {
  const bytes = Buffer.from(value, "base64");
  bytes[offset] ^= 0x01;
  return bytes.toString("base64");
}

function rebuildContainerWithHeader(containerBytes, headerObject) {
  const parsed = parseFileHeaderV6(containerBytes);
  const rest = containerBytes.subarray(parsed.headerLength);
  const magic = new TextEncoder().encode(FILE_MAGIC_V6_TEXT);
  const headerJson = new TextEncoder().encode(JSON.stringify(headerObject));
  const rebuilt = new Uint8Array(magic.length + 4 + headerJson.length + rest.length);
  rebuilt.set(magic, 0);
  new DataView(rebuilt.buffer).setUint32(magic.length, headerJson.length, false);
  rebuilt.set(headerJson, magic.length + 4);
  rebuilt.set(rest, magic.length + 4 + headerJson.length);
  return rebuilt;
}

async function makeQuorumFixture() {
  const cards = await Promise.all([
    generatePrismCard({ label: "Alice" }),
    generatePrismCard({ label: "Bob" }),
    generatePrismCard({ label: "Carol" })
  ]);
  const passkey = makePasskey(5);
  const participants = [
    { label: "Alice", colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code, passkey },
    { label: "Bob", colors: OTHER_COLORS, passphrase: "bob pass", cardCode: cards[1].code },
    { label: "Carol", colors: THIRD_COLORS, passphrase: "", cardCode: cards[2].code }
  ];
  const bytes = new TextEncoder().encode("v6 quorum streaming secret ".repeat(4200));
  const container = await encryptQuorumFileBytes(
    bytes,
    "quorum-secret.bin",
    "application/octet-stream",
    participants,
    { threshold: 2, chunkSize: 65536, ...PBKDF2_FAST }
  );
  const credentialFor = (index) => ({
    colors: participants[index - 1].colors,
    passphrase: participants[index - 1].passphrase,
    cardCode: participants[index - 1].cardCode,
    shareIndex: index
  });
  const credentials = {
    1: { ...credentialFor(1), passkey: { prf: passkey.prf } },
    2: credentialFor(2),
    3: credentialFor(3)
  };
  return { cards, passkey, participants, bytes, container, credentials };
}

test("v6 quorum streaming files split a random CEK across k-of-n human shares and decrypt with any k", async () => {
  const { cards, passkey, container, bytes, credentials } = await makeQuorumFixture();

  assert.equal(
    new TextDecoder().decode(container.subarray(0, FILE_MAGIC_V6_TEXT.length)),
    FILE_MAGIC_V6_TEXT
  );
  const { header, headerLength } = parseFileHeaderV6(container);
  assert.equal(header.version, TRI_COLOR_FILE_VERSION_V6);
  assert.equal(header.gate.schema, PRISM_HUMAN_GATE_SCHEMA_V2);
  assert.equal(header.gate.threshold, 2);
  assert.equal(header.gate.total, 3);
  assert.equal(header.gate.shares.length, 3);
  assert.deepEqual(header.gate.shares.map((share) => share.label), ["Alice", "Bob", "Carol"]);
  assert.deepEqual(header.gate.shares.map((share) => share.hasPassphrase), [true, true, false]);
  assert.equal(header.gate.shares[0].passkey.credentialId, passkey.credentialId);
  assert.equal(header.gate.shares[1].passkey, null);
  assert.equal(header.gate.shares[2].passkey, null);
  assert.equal(header.chunkSize, 65536);
  const publicHeaderText = new TextDecoder().decode(container.subarray(0, headerLength));
  assert.equal(publicHeaderText.includes("quorum-secret.bin"), false);
  assert.equal(publicHeaderText.includes(cards[0].code), false);
  assert.equal(publicHeaderText.includes("alice pass"), false);
  assert.equal(publicHeaderText.includes(passkey.prf), false);
  assert.equal(Buffer.from(container).includes(Buffer.from("quorum-secret.bin")), false);

  const decrypted12 = await decryptFileBytes(container, null, {
    credentials: [credentials[1], credentials[2]]
  });
  assert.equal(decrypted12.header.version, TRI_COLOR_FILE_VERSION_V6);
  assert.equal(decrypted12.metadata.filename, "quorum-secret.bin");
  assert.equal(decrypted12.metadata.mimeType, "application/octet-stream");
  assert.deepEqual(Buffer.from(decrypted12.data), Buffer.from(bytes));

  const decrypted13 = await decryptFileBytes(container, null, {
    credentials: [credentials[1], credentials[3]]
  });
  assert.deepEqual(Buffer.from(decrypted13.data), Buffer.from(bytes));

  const decrypted23 = await decryptFileBytes(container, null, {
    credentials: [credentials[2], credentials[3]]
  });
  assert.deepEqual(Buffer.from(decrypted23.data), Buffer.from(bytes));

  const reorderedColors = ["#2979FF", "#FF0033", "#00C853"];
  const decryptedReordered = await decryptFileBytes(container, null, {
    credentials: [
      { ...credentials[1], colors: reorderedColors },
      credentials[3]
    ]
  });
  assert.deepEqual(Buffer.from(decryptedReordered.data), Buffer.from(bytes));

  // Additional malformed credentials must not invalidate an already sufficient share set.
  const decryptedWithExtra = await decryptFileBytes(container, null, {
    credentials: [
      credentials[1],
      credentials[2],
      { shareIndex: 99, colors: COLORS },
      { shareIndex: 3 }
    ]
  });
  assert.deepEqual(Buffer.from(decryptedWithExtra.data), Buffer.from(bytes));

  // Shares 2 and 3 are enough, so the missing passkey on share 1 must not matter.
  const decryptedWithoutShare1Passkey = await decryptFileBytes(container, null, {
    credentials: [
      credentials[2],
      credentials[3],
      { shareIndex: 1, colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code }
    ]
  });
  assert.deepEqual(Buffer.from(decryptedWithoutShare1Passkey.data), Buffer.from(bytes));

  await assert.rejects(
    decryptFileBytes(container, null, {
      credentials: [
        { ...credentials[1], passkey: undefined },
        credentials[2]
      ]
    }),
    /Passkey verification is required for one or more human shares of this v6 file/
  );
  await assert.rejects(
    decryptFileBytes(container, null, {
      credentials: [
        { ...credentials[1], passkey: { prf: makePasskey(8).prf } },
        credentials[2]
      ]
    }),
    /Not enough valid human shares to decrypt this v6 file/
  );
  await assert.rejects(
    decryptFileBytes(container, null, { credentials: [credentials[2]] }),
    /Not enough valid human shares to decrypt this v6 file \(2 of 3 required\)/
  );
  await assert.rejects(
    decryptFileBytes(container, null, {
      credentials: [
        credentials[1],
        { ...credentials[2], cardCode: cards[0].code }
      ]
    }),
    /Not enough valid human shares to decrypt this v6 file/
  );
  await assert.rejects(
    decryptFileBytes(container, null, { credentials: [] }),
    /requires human credentials/
  );
});

test("v6 file headers bind the gate, passkey descriptors, file ID, and every record", async () => {
  const { cards, passkey, container, credentials } = await makeQuorumFixture();
  const { header, headerLength } = parseFileHeaderV6(container);
  const decryptWith12 = (bytes) =>
    decryptFileBytes(bytes, null, { credentials: [credentials[1], credentials[2]] });

  const mutateHeader = (mutator) => {
    const clone = structuredClone(header);
    mutator(clone);
    return rebuildContainerWithHeader(container, clone);
  };

  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.gate.threshold = 1; })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.gate.shares[0].label = "Changed"; })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.gate.shares[0].passkey.salt = Buffer.alloc(32, 9).toString("base64");
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.gate.shares[0].passkey.rpId = "example.com";
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.gate.shares[0].wrappedShare = flipBase64Byte(value.gate.shares[0].wrappedShare);
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.fileId = (value.fileId[0] === "0" ? "1" : "0") + value.fileId.slice(1);
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.chunkSize = 131072; })),
    /Invalid tri-color file|Not enough valid human shares|File decryption failed/
  );

  const tamperedChunk = new Uint8Array(container);
  tamperedChunk[tamperedChunk.length - 1] ^= 0x01;
  await assert.rejects(decryptWith12(tamperedChunk), /File decryption failed/);

  const truncated = container.subarray(0, container.length - 5);
  await assert.rejects(decryptWith12(truncated), /Invalid tri-color file/);

  const extra = new Uint8Array(container.length + 1);
  extra.set(container);
  await assert.rejects(decryptWith12(extra), /File decryption failed|Invalid tri-color file/);

  const parsed = parseFileHeaderV6(container);
  assert.equal(parsed.headerLength, headerLength);
  assert.equal(parsed.header.gate.shares[0].passkey.credentialId, passkey.credentialId);
  assert.equal(parsed.header.gate.shares[1].passkey, null);
  assert.equal(parsed.header.gate.shares[2].passkey, null);

  // A v5 parser must not accept the v6 magic and vice versa.
  assert.throws(() => parseFileHeaderV5(container), /Invalid tri-color file container magic/);
  await assert.rejects(
    decryptFileBytes(container, COLORS, { cardCode: cards[0].code, passkey: { prf: passkey.prf } }),
    /shareIndex|Passkey|Prism Card|passphrase|Not enough|requires human credentials/
  );
});

test("v6 streaming APIs, single-share convenience, and 1-of-n thresholds enforce human factors", async () => {
  const cards = await Promise.all([
    generatePrismCard({ label: "A" }),
    generatePrismCard({ label: "B" }),
    generatePrismCard({ label: "C" })
  ]);
  const passkey = makePasskey(11);
  const participants = [
    { label: "A", colors: COLORS, passphrase: "pa", cardCode: cards[0].code, passkey },
    { label: "B", colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code },
    { label: "C", colors: THIRD_COLORS, passphrase: "pc", cardCode: cards[2].code }
  ];
  assert.deepEqual(
    validateQuorumFileSetup(participants, { threshold: 1, chunkSize: 65536, ...PBKDF2_FAST }),
    { threshold: 1, total: 3, chunkSize: 65536 }
  );
  assert.throws(
    () => validateQuorumFileSetup(participants, { threshold: 4, ...PBKDF2_FAST }),
    /Quorum threshold/
  );
  const encryptor = await createFileEncryptorV6(participants, {
    threshold: 1,
    chunkSize: 65536,
    ...PBKDF2_FAST
  });
  assert.equal(encryptor.fileId, encryptor.packetId);
  assert.match(encryptor.fileId, /^[0-9a-f]{16}$/);
  assert.equal(encryptor.header.gate.threshold, 1);
  assert.equal(encryptor.header.gate.total, 3);

  const metaRecord = await encryptor.encryptRecord(
    "meta",
    0,
    false,
    new TextEncoder().encode(JSON.stringify({
      title: "stream.bin",
      filename: "stream.bin",
      mimeType: "application/octet-stream",
      createdAt: "2027-01-01T00:00:00.000Z"
    }))
  );
  const firstRecord = await encryptor.encryptRecord("data", 0, false, new Uint8Array([1, 2, 3]));
  const finalRecord = await encryptor.encryptRecord("data", 1, true, new Uint8Array([4, 5, 6]));
  await assert.rejects(
    encryptor.encryptRecord("data", 0, true, new Uint8Array([1, 2, 3])),
    /already been encrypted by this encryptor/
  );
  await assert.rejects(
    encryptor.encryptRecord("meta", 0, false, new Uint8Array([1])),
    /already been encrypted by this encryptor/
  );

  const credential = (index, passkeyValue) => ({
    ...(index === 1
      ? { colors: COLORS, passphrase: "pa", cardCode: cards[0].code }
      : index === 2
        ? { colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code }
        : { colors: THIRD_COLORS, passphrase: "pc", cardCode: cards[2].code }),
    shareIndex: index,
    ...(passkeyValue ? { passkey: passkeyValue } : {})
  });

  const decryptor = await createFileDecryptorV6(encryptor.header, null, {
    credentials: [credential(1, { prf: passkey.prf })]
  });
  assert.equal(decryptor.fileId, encryptor.fileId);
  assert.equal(decryptor.chunkSize, 65536);
  assert.equal(
    new TextDecoder().decode(await decryptor.decryptRecord("meta", 0, false, metaRecord)).includes("stream.bin"),
    true
  );
  assert.deepEqual(Buffer.from(await decryptor.decryptRecord("data", 0, false, firstRecord)), Buffer.from([1, 2, 3]));
  assert.deepEqual(Buffer.from(await decryptor.decryptRecord("data", 1, true, finalRecord)), Buffer.from([4, 5, 6]));
  await assert.rejects(decryptor.decryptRecord("data", 0, true, firstRecord), /File decryption failed/);
  await assert.rejects(decryptor.decryptRecord("data", 1, false, finalRecord), /File decryption failed/);

  // 1-of-3: any single share is sufficient.
  for (const index of [1, 2, 3]) {
    const dec = await createFileDecryptorV6(encryptor.header, null, {
      credentials: [credential(index, index === 1 ? { prf: passkey.prf } : undefined)]
    });
    assert.deepEqual(Buffer.from(await dec.decryptRecord("data", 0, false, firstRecord)), Buffer.from([1, 2, 3]));
  }
  await assert.rejects(
    createFileDecryptorV6(encryptor.header, null, { credentials: [credential(1)] }),
    /Passkey verification is required for one or more human shares of this v6 file/
  );
  await assert.rejects(
    createFileDecryptorV6(encryptor.header, null, {
      credentials: [{ ...credential(2), cardCode: "" }]
    }),
    /Prism Card is required for each human share|Not enough/
  );
  await assert.rejects(
    createFileDecryptorV6(encryptor.header, null, { credentials: [] }),
    /requires human credentials/
  );

  // v6 single-share convenience through encryptFileBytes(colors, options).
  const singlePlain = new TextEncoder().encode("v6 single-share convenience file");
  const singleContainer = await encryptFileBytes(
    singlePlain,
    "single-v6.txt",
    "text/plain",
    COLORS,
    { version: "v6", cardCode: cards[0].code, passphrase: "single pass", passkey, ...PBKDF2_FAST }
  );
  const singleDec = await decryptFileBytes(singleContainer, COLORS, {
    cardCode: cards[0].code,
    passphrase: "single pass",
    passkey: { prf: passkey.prf }
  });
  assert.equal(singleDec.header.gate.total, 1);
  assert.equal(singleDec.header.gate.threshold, 1);
  assert.equal(new TextDecoder().decode(singleDec.data), "v6 single-share convenience file");
  await assert.rejects(
    decryptFileBytes(singleContainer, COLORS, {
      cardCode: cards[0].code,
      passphrase: "single pass"
    }),
    /Passkey verification is required to decrypt this v6 file/
  );
  await assert.rejects(
    decryptFileBytes(singleContainer, COLORS, {
      passphrase: "single pass",
      passkey: { prf: passkey.prf }
    }),
    /Prism Card is required to decrypt this v6 file/
  );
  await assert.rejects(
    decryptFileBytes(singleContainer, COLORS, {
      cardCode: cards[0].code,
      passkey: { prf: passkey.prf }
    }),
    /passphrase is required to decrypt this v6 file/
  );
});

test("v6 headers allow large multi-human descriptors and enforce structural and work limits", async () => {
  const card = await generatePrismCard({ label: "Limits" });
  const shares = [];
  for (let index = 1; index <= 16; index += 1) {
    shares.push({
      index,
      label: "Human " + index,
      kdf: {
        name: "pbkdf2-sha256",
        salt: Buffer.alloc(32, index).toString("base64"),
        iterations: 600000
      },
      hasPassphrase: false,
      wrapIv: Buffer.alloc(12, index).toString("base64"),
      wrappedShare: Buffer.alloc(48, index).toString("base64"),
      passkey: {
        credentialId: Buffer.alloc(760, index).toString("base64url"),
        salt: Buffer.alloc(32, index).toString("base64"),
        rpId: "a".repeat(240) + ".example"
      }
    });
  }
  const largeHeader = {
    version: TRI_COLOR_FILE_VERSION_V6,
    gate: { schema: PRISM_HUMAN_GATE_SCHEMA_V2, threshold: 9, total: 16, shares },
    packetSalt: Buffer.alloc(32, 1).toString("base64"),
    iv: Buffer.alloc(12, 2).toString("base64"),
    mixedColor: "#123456",
    lightTone: "#234567",
    darkTone: "#012345",
    fileId: "0123456789abcdef",
    chunkSize: 65536
  };
  const headerJson = new TextEncoder().encode(JSON.stringify(largeHeader));
  assert.equal(headerJson.length > 16 * 1024, true);
  assert.equal(headerJson.length <= MAX_V6_FILE_HEADER_BYTES, true);
  const magic = new TextEncoder().encode(FILE_MAGIC_V6_TEXT);
  const synthetic = new Uint8Array(magic.length + 4 + headerJson.length);
  synthetic.set(magic, 0);
  new DataView(synthetic.buffer).setUint32(magic.length, headerJson.length, false);
  synthetic.set(headerJson, magic.length + 4);
  const parsed = parseFileHeaderV6(synthetic);
  assert.equal(parsed.header.gate.total, 16);
  assert.equal(parsed.header.gate.threshold, 9);
  assert.equal(parsed.header.gate.shares[15].passkey.credentialId.length, 1014);

  const oversized = new Uint8Array(MAX_V6_FILE_HEADER_BYTES + 1);
  oversized.set(magic, 0);
  new DataView(oversized.buffer).setUint32(magic.length, MAX_V6_FILE_HEADER_BYTES, false);
  assert.throws(() => parseFileHeaderV6(oversized), /Invalid tri-color file header length/);

  const invalidHeader = (mutator) => {
    const clone = structuredClone(largeHeader);
    mutator(clone);
    const json = new TextEncoder().encode(JSON.stringify(clone));
    const bytes = new Uint8Array(magic.length + 4 + json.length);
    bytes.set(magic, 0);
    new DataView(bytes.buffer).setUint32(magic.length, json.length, false);
    bytes.set(json, magic.length + 4);
    return parseFileHeaderV6(bytes);
  };
  assert.throws(() => invalidHeader((value) => { value.gate.total = 17; }), /Human gate total/);
  assert.throws(() => invalidHeader((value) => { value.gate.threshold = 17; }), /between 1 and 16/);
  assert.throws(
    () => invalidHeader((value) => { value.gate.shares[0].passkey.credentialId = "bad id"; }),
    /credentialId/
  );
  assert.throws(
    () => invalidHeader((value) => { value.version = "tri-color-file/v5"; }),
    /invalid tri-color file container/
  );

  // Aggregate Argon2id work budget is enforced before any key derivation.
  await assert.rejects(
    encryptFileBytes(new Uint8Array([1]), "budget.bin", "application/octet-stream", COLORS, {
      version: "v6",
      participants: Array.from({ length: 7 }, (_, index) => ({
        colors: COLORS,
        cardCode: card.code,
        label: "H" + (index + 1)
      })),
      threshold: 2,
      kdf: "argon2id",
      memoryKiB: 262144,
      iterations: 10
    }),
    /aggregate KDF work budget/
  );
  await assert.rejects(
    encryptQuorumFileBytes(new Uint8Array([1]), "x.bin", "application/octet-stream", [], {
      threshold: 1,
      ...PBKDF2_FAST
    }),
    /between 1 and 16 participants/
  );
  await assert.rejects(
    encryptQuorumFileBytes(new Uint8Array([1]), "x.bin", "application/octet-stream", [
      { colors: COLORS, ...PBKDF2_FAST }
    ], {
      threshold: 1,
      ...PBKDF2_FAST
    }),
    /Prism Card code or card secret is required/
  );
});

test("quorum creators reject duplicate Prism Cards and identical factor material when threshold > 1", async () => {
  const cardA = await generatePrismCard({ label: "Shared Card A" });
  const cardB = await generatePrismCard({ label: "Shared Card B" });
  const duplicateCardParticipants = [
    { label: "One", colors: COLORS, passphrase: "same", cardCode: cardA.code },
    { label: "Two", colors: OTHER_COLORS, passphrase: "same", cardCode: cardA.code }
  ];
  await assert.rejects(
    encryptQuorumPacket("x", "x", duplicateCardParticipants, {
      threshold: 2,
      ...PBKDF2_FAST
    }),
    /Quorum participants 1 and 2 use the same Prism Card secret/
  );
  await assert.rejects(
    encryptQuorumPacketV5("x", "x", duplicateCardParticipants, {
      threshold: 2,
      ...PBKDF2_FAST
    }),
    /Quorum participants 1 and 2 use the same Prism Card secret/
  );
  await assert.rejects(
    encryptQuorumFileBytes(new Uint8Array([1]), "dup.bin", "application/octet-stream", duplicateCardParticipants, {
      threshold: 2,
      ...PBKDF2_FAST
    }),
    /Quorum participants 1 and 2 use the same Prism Card secret/
  );
  await assert.rejects(
    encryptFileBytes(new Uint8Array([1]), "dup.bin", "application/octet-stream", null, {
      version: "v6",
      participants: duplicateCardParticipants,
      threshold: 2,
      ...PBKDF2_FAST
    }),
    /Quorum participants 1 and 2 use the same Prism Card secret/
  );

  // threshold 1 still allows repeated cards (a single share is already sufficient).
  const oneOfTwo = await encryptQuorumPacketV5("one of two", "x", duplicateCardParticipants, {
    threshold: 1,
    ...PBKDF2_FAST
  });
  assert.equal(oneOfTwo.gate.threshold, 1);
  assert.equal(
    await decryptPacket(oneOfTwo, null, {
      credentials: [{
        colors: COLORS,
        passphrase: "same",
        cardCode: cardA.code,
        shareIndex: 1
      }]
    }),
    "one of two"
  );

  // Distinct cards with the same colors/passphrase are allowed when threshold > 1.
  const distinctCards = await encryptQuorumPacketV5("distinct cards", "x", [
    { label: "One", colors: COLORS, passphrase: "same", cardCode: cardA.code },
    { label: "Two", colors: COLORS, passphrase: "same", cardCode: cardB.code }
  ], {
    threshold: 2,
    ...PBKDF2_FAST
  });
  assert.equal(distinctCards.gate.threshold, 2);
});
