import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  FILE_MAGIC_V5_TEXT,
  PRISM_HUMAN_GATE_SCHEMA_V2,
  TRI_COLOR_FILE_VERSION_V5,
  TRI_COLOR_PACKET_VERSION_V5,
  buildBatchEnvelope,
  buildExportPage,
  createFileDecryptorV5,
  createFileEncryptorV5,
  decryptCollection,
  decryptFileBytes,
  decryptPacket,
  encryptFileBytes,
  encryptPacket,
  encryptQuorumPacketV5,
  migrateCollection,
  parseFileHeaderV5,
  resolvePacketCollection,
  rotateCollection,
  validatePacket
} from "../shared/tri-color-core.js";
import { generatePrismCard } from "../shared/prism-card.js";
import { COLORS, executeExportPage, extractScripts } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const OTHER_COLORS = ["#112233", "#445566", "#778899"];
const THIRD_COLORS = ["#AA3355", "#33AA77", "#3366CC"];
const PBKDF2_FAST = { kdf: "pbkdf2", iterations: 600000 };

function makePasskey(seed = 1, credentialId = "Y3JlZGVudGlhbC1pZC0xMjM0") {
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

test("v5 single human-gate packets bind an optional passkey PRF and decrypt only with it", async () => {
  const card = await generatePrismCard({ label: "V5 Single" });
  const passkey = makePasskey(1);
  const packet = await encryptPacket("v5 passkey secret", "V5 Single", COLORS, {
    version: "v5",
    cardCode: card.code,
    passphrase: "fifth secret",
    ...PBKDF2_FAST,
    passkey
  });

  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION_V5);
  assert.equal(packet.gate.schema, PRISM_HUMAN_GATE_SCHEMA_V2);
  assert.equal(packet.gate.threshold, 1);
  assert.equal(packet.gate.total, 1);
  assert.deepEqual(packet.gate.shares[0].passkey, {
    credentialId: passkey.credentialId,
    salt: passkey.salt,
    rpId: passkey.rpId
  });
  assert.equal(packet.gate.shares[0].label, "Human 1");
  assert.equal(packet.gate.shares[0].hasPassphrase, true);
  assert.equal(packet.gate.shares[0].kdf.name, "pbkdf2-sha256");
  assert.equal(Buffer.from(packet.gate.shares[0].wrappedShare, "base64").length, 48);
  assert.equal(Buffer.from(packet.packetSalt, "base64").length, 32);
  const serialized = JSON.stringify(packet);
  assert.equal(serialized.includes(card.code), false);
  assert.equal(serialized.includes("v5 passkey secret"), false);
  assert.equal(serialized.includes("fifth secret"), false);
  assert.equal(serialized.includes(Buffer.from(passkey.prf).toString("base64")), false);
  assert.deepEqual(validatePacket(packet), packet);

  const credentials = {
    cardCode: card.code,
    passphrase: "fifth secret",
    passkey: { prf: Buffer.from(passkey.prf), credentialId: passkey.credentialId }
  };
  assert.equal(await decryptPacket(packet, COLORS, credentials), "v5 passkey secret");
  assert.equal(
    await decryptPacket(packet, ["#2979FF", "#FF0033", "#00C853"], {
      cardCode: card.code.replace(/-/g, " ").toLowerCase(),
      passphrase: "fifth secret",
      passkey: {
        prf: Buffer.from(passkey.prf).toString("base64"),
        credentialId: passkey.credentialId
      }
    }),
    "v5 passkey secret"
  );
  assert.equal(
    await decryptPacket(packet, COLORS, {
      cardCode: card.code,
      passphrase: "fifth secret",
      passkey: { prf: passkey.prf }
    }),
    "v5 passkey secret"
  );

  await assert.rejects(
    decryptPacket(packet, COLORS, { cardCode: card.code, passphrase: "fifth secret" }),
    /Passkey verification is required for this v5 packet/
  );
  await assert.rejects(
    decryptPacket(packet, COLORS, {
      cardCode: card.code,
      passphrase: "fifth secret",
      passkey: { prf: makePasskey(2).prf }
    }),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(packet, COLORS, {
      cardCode: card.code,
      passphrase: "fifth secret",
      passkey: { prf: new Uint8Array(31) }
    }),
    /exactly 32 bytes/
  );
  await assert.rejects(
    decryptPacket(packet, COLORS, {
      cardCode: card.code,
      passphrase: "fifth secret",
      passkey: { prf: passkey.prf, credentialId: "b3RoZXItY3JlZGVudGlhbA" }
    }),
    /credentialId does not match/
  );
  await assert.rejects(
    decryptPacket(packet, COLORS, {
      passphrase: "fifth secret",
      passkey: { prf: passkey.prf }
    }),
    /Prism Card is required/
  );
  await assert.rejects(
    decryptPacket(packet, COLORS, {
      cardCode: card.code,
      passkey: { prf: passkey.prf }
    }),
    /passphrase is required/
  );

  const withoutPasskey = await encryptPacket("v5 card only", "V5 Card", COLORS, {
    version: "v5",
    cardCode: card.code,
    ...PBKDF2_FAST
  });
  assert.equal(withoutPasskey.gate.shares[0].passkey, null);
  assert.equal(withoutPasskey.gate.shares[0].hasPassphrase, false);
  assert.equal(await decryptPacket(withoutPasskey, COLORS, { cardCode: card.code }), "v5 card only");
  assert.equal(
    await decryptPacket(withoutPasskey, COLORS, { cardCode: card.code, passkey: { prf: passkey.prf } }),
    "v5 card only"
  );
  await assert.rejects(
    encryptPacket("x", "x", COLORS, { version: "v5", ...PBKDF2_FAST }),
    /Prism Card code or card secret is required/
  );
});

test("v5 rejects tampered gate, passkey descriptor, and ciphertext fields", async () => {
  const card = await generatePrismCard({ label: "V5 Tamper" });
  const passkey = makePasskey(3);
  const packet = await encryptPacket("v5 tamper proof", "V5 Tamper", COLORS, {
    version: "v5",
    cardCode: card.code,
    passphrase: "pw",
    ...PBKDF2_FAST,
    passkey
  });
  const credentials = { cardCode: card.code, passphrase: "pw", passkey: { prf: passkey.prf } };
  const mutateShare = (mutate) => ({
    ...packet,
    gate: { ...packet.gate, shares: [mutate({ ...packet.gate.shares[0] })] }
  });

  await assert.rejects(
    decryptPacket(mutateShare((share) => ({ ...share, label: "Changed" })), COLORS, credentials),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      mutateShare((share) => ({
        ...share,
        passkey: { ...share.passkey, salt: Buffer.alloc(32, 9).toString("base64") }
      })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      mutateShare((share) => ({
        ...share,
        passkey: { ...share.passkey, rpId: "example.com" }
      })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      mutateShare((share) => ({ ...share, passkey: null })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      mutateShare((share) => ({ ...share, wrappedShare: flipBase64Byte(share.wrappedShare) })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      { ...packet, packetId: (packet.packetId[0] === "0" ? "1" : "0") + packet.packetId.slice(1) },
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, cipherText: flipBase64Byte(packet.cipherText) }, COLORS, credentials),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      { ...packet, gate: { ...packet.gate, schema: "prism-seal-human-gate/v1" } },
      COLORS,
      credentials
    ),
    /gate schema/
  );
  await assert.throws(
    () =>
      validatePacket(
        mutateShare((share) => ({
          ...share,
          passkey: { ...share.passkey, credentialId: "bad id with spaces" }
        }))
      ),
    /credentialId/
  );
  await assert.throws(
    () =>
      validatePacket(
        mutateShare((share) => ({
          ...share,
          passkey: { ...share.passkey, salt: Buffer.alloc(16).toString("base64") }
        }))
      ),
    /Passkey salt/
  );
});

test("v5 quorum binds a passkey to one share and still requires any k valid shares", async () => {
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
  const packet = await encryptQuorumPacketV5("v5 quorum secret", "V5 Quorum", participants, {
    threshold: 2,
    ...PBKDF2_FAST
  });
  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION_V5);
  assert.equal(packet.gate.schema, PRISM_HUMAN_GATE_SCHEMA_V2);
  assert.equal(packet.gate.threshold, 2);
  assert.equal(packet.gate.total, 3);
  assert.deepEqual(packet.gate.shares.map((share) => share.label), ["Alice", "Bob", "Carol"]);
  assert.equal(packet.gate.shares[0].passkey.credentialId, passkey.credentialId);
  assert.equal(packet.gate.shares[1].passkey, null);
  assert.equal(packet.gate.shares[2].passkey, null);

  const credentialFor = (index) => ({
    colors: participants[index - 1].colors,
    passphrase: participants[index - 1].passphrase,
    cardCode: participants[index - 1].cardCode,
    shareIndex: index
  });
  const credentials12 = [credentialFor(1), credentialFor(2)];
  const credentials13 = [credentialFor(1), credentialFor(3)];
  const credentials23 = [credentialFor(2), credentialFor(3)];

  await assert.rejects(decryptPacket(packet, null, { credentials: credentials12 }), /Passkey verification is required/);
  await assert.rejects(decryptPacket(packet, null, { credentials: credentials13 }), /Passkey verification is required/);
  assert.equal(await decryptPacket(packet, null, { credentials: credentials23 }), "v5 quorum secret");
  assert.equal(
    await decryptPacket(packet, null, {
      credentials: [
        { ...credentialFor(1), passkey: { prf: passkey.prf } },
        credentialFor(2)
      ]
    }),
    "v5 quorum secret"
  );
  assert.equal(
    await decryptPacket(packet, null, {
      credentials: [
        { ...credentialFor(1), passkey: { prf: passkey.prf } },
        credentialFor(3)
      ]
    }),
    "v5 quorum secret"
  );
  assert.equal(
    await decryptPacket(packet, null, {
      credentials: [
        { ...credentialFor(1), passkey: { prf: passkey.prf } },
        credentialFor(2),
        credentialFor(3)
      ]
    }),
    "v5 quorum secret"
  );
  assert.equal(
    await decryptPacket(packet, null, {
      credentials: [
        { ...credentialFor(1), passkey: { prf: passkey.prf } },
        credentialFor(2),
        { shareIndex: 99, colors: COLORS }
      ]
    }),
    "v5 quorum secret"
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [credentialFor(1)] }),
    /Passkey verification is required|Not enough valid human shares/
  );
  await assert.rejects(
    decryptPacket(packet, null, {
      credentials: [
        { ...credentialFor(1), passkey: { prf: makePasskey(9).prf } },
        credentialFor(2)
      ]
    }),
    /Not enough valid human shares/
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [credentialFor(1)] }),
    /Passkey verification is required|Not enough valid human shares/
  );

  const collection = await decryptCollection(packet, null, { credentials: credentials23 });
  assert.equal(collection.results[0].content, "v5 quorum secret");
  assert.equal(collection.version, TRI_COLOR_PACKET_VERSION_V5);
  assert.equal(collection.legacy, false);

  const noPasskey = await encryptQuorumPacketV5("v5 plain quorum", "V5 Plain Quorum", [
    { label: "A", colors: COLORS, passphrase: "", cardCode: cards[0].code },
    { label: "B", colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code }
  ], { threshold: 2, ...PBKDF2_FAST });
  assert.equal(
    await decryptPacket(noPasskey, null, {
      credentials: [
        { colors: COLORS, cardCode: cards[0].code, shareIndex: 1 },
        { colors: OTHER_COLORS, cardCode: cards[1].code, shareIndex: 2 }
      ]
    }),
    "v5 plain quorum"
  );
});

test("v5 export pages process passkey shares locally and never embed secret material", async () => {
  const card = await generatePrismCard({ label: "V5 Export" });
  const passkey = makePasskey(11);
  const packet = await encryptPacket("v5 export secret", "V5 Export", COLORS, {
    version: "v5",
    cardCode: card.code,
    passphrase: "export pass",
    ...PBKDF2_FAST,
    passkey
  });
  const html = buildExportPage(packet);
  assert.equal(extractScripts(html).length, 2);
  assert.ok(html.includes("data-share-index=\"1\""));
  assert.ok(html.includes("data-passkey=\"true\""));
  assert.ok(html.includes("data-passkey-id=\"" + passkey.credentialId + "\""));
  assert.ok(html.includes("class=\"share-prf\""));
  assert.ok(html.includes("PrismSeal Export Page · Human Wall v5"));
  assert.equal(html.includes(card.code), false);
  assert.equal(html.includes("v5 export secret"), false);
  assert.equal(html.includes("export pass"), false);
  assert.equal(html.includes(Buffer.from(passkey.prf).toString("base64")), false);

  const row = {
    index: 1,
    colors: COLORS,
    passphrase: "export pass",
    cardCode: card.code,
    passkey: true,
    passkeyId: passkey.credentialId
  };
  const ok = await executeExportPage(html, COLORS, {
    shares: [{ ...row, prf: Buffer.from(passkey.prf).toString("base64") }]
  });
  assert.equal(ok.output, "v5 export secret");
  assert.match(ok.status, /Human gate cleared/);

  const missingPrf = await executeExportPage(html, COLORS, { shares: [row] });
  assert.equal(missingPrf.output, "");
  assert.match(missingPrf.status, /Passkey verification is required/);

  const wrongPrf = await executeExportPage(html, COLORS, {
    shares: [{ ...row, prf: Buffer.from(makePasskey(12).prf).toString("base64") }]
  });
  assert.equal(wrongPrf.output, "");
  assert.match(wrongPrf.status, /Decryption failed/);

  const cards = await Promise.all([
    generatePrismCard({ label: "H1" }),
    generatePrismCard({ label: "H2" }),
    generatePrismCard({ label: "H3" })
  ]);
  const quorum = await encryptQuorumPacketV5("v5 quorum export", "V5 Quorum Export", [
    { label: "One", colors: COLORS, passphrase: "p1", cardCode: cards[0].code, passkey },
    { label: "Two", colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code },
    { label: "Three", colors: THIRD_COLORS, passphrase: "p3", cardCode: cards[2].code }
  ], { threshold: 2, ...PBKDF2_FAST });
  const quorumHtml = buildExportPage(quorum);
  assert.ok(quorumHtml.includes("2 of 3 humans"));
  const quorumOk = await executeExportPage(quorumHtml, null, {
    shares: [
      {
        index: 1,
        colors: COLORS,
        passphrase: "p1",
        cardCode: cards[0].code,
        passkey: true,
        passkeyId: passkey.credentialId,
        prf: Buffer.from(passkey.prf).toString("base64")
      },
      { index: 2, colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code }
    ]
  });
  assert.equal(quorumOk.output, "v5 quorum export");

  const quorumWithoutPasskeys = await executeExportPage(quorumHtml, null, {
    shares: [
      { index: 2, colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code },
      { index: 3, colors: THIRD_COLORS, passphrase: "p3", cardCode: cards[2].code }
    ]
  });
  assert.equal(quorumWithoutPasskeys.output, "v5 quorum export");

  const hostile = await encryptPacket("hostile export", "</title><script>alert(1)</script>", COLORS, {
    version: "v5",
    cardCode: card.code,
    label: '"><img src=x onerror=alert(1)>',
    ...PBKDF2_FAST
  });
  const hostileHtml = buildExportPage(hostile);
  assert.equal(hostileHtml.includes("<script>alert(1)</script>"), false);
  assert.equal(hostileHtml.includes("<img src=x onerror=alert(1)>"), false);
  assert.ok(hostileHtml.includes("&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;"));
});

test("v5 streaming files bind the human gate, passkey PRF, and every record", async () => {
  const card = await generatePrismCard({ label: "V5 File" });
  const passkey = makePasskey(21);
  const plaintext = new TextEncoder().encode("hello v5 streaming file ".repeat(9000));
  const container = await encryptFileBytes(plaintext, "secret-name.txt", "text/plain", COLORS, {
    version: "v5",
    cardCode: card.code,
    passphrase: "file pass",
    passkey,
    chunkSize: 65536,
    ...PBKDF2_FAST
  });

  assert.equal(
    new TextDecoder().decode(container.subarray(0, FILE_MAGIC_V5_TEXT.length)),
    FILE_MAGIC_V5_TEXT
  );
  assert.equal(Buffer.from(container).includes(Buffer.from("secret-name.txt")), false);
  const { header, headerLength } = parseFileHeaderV5(container);
  assert.equal(header.version, TRI_COLOR_FILE_VERSION_V5);
  assert.equal(header.gate.schema, PRISM_HUMAN_GATE_SCHEMA_V2);
  assert.equal(header.gate.threshold, 1);
  assert.equal(header.gate.total, 1);
  assert.equal(header.gate.shares[0].passkey.credentialId, passkey.credentialId);
  assert.equal(header.chunkSize, 65536);
  assert.equal("name" in header, false);
  assert.equal(JSON.stringify(header).includes(card.code), false);
  assert.equal(JSON.stringify(header).includes(Buffer.from(passkey.prf).toString("base64")), false);
  assert.equal(headerLength < 2048, true);

  const credentials = {
    cardCode: card.code,
    passphrase: "file pass",
    passkey: { prf: passkey.prf, credentialId: passkey.credentialId }
  };
  const decrypted = await decryptFileBytes(container, COLORS, credentials);
  assert.equal(decrypted.header.version, TRI_COLOR_FILE_VERSION_V5);
  assert.equal(decrypted.metadata.filename, "secret-name.txt");
  assert.equal(decrypted.metadata.mimeType, "text/plain");
  assert.deepEqual(Buffer.from(decrypted.data), Buffer.from(plaintext));

  const rotated = ["#2979FF", "#FF0033", "#00C853"];
  const reordered = await decryptFileBytes(container, rotated, credentials);
  assert.deepEqual(Buffer.from(reordered.data), Buffer.from(plaintext));

  await assert.rejects(decryptFileBytes(container, COLORS, { cardCode: card.code, passphrase: "file pass" }), /Passkey verification is required/);
  await assert.rejects(
    decryptFileBytes(container, COLORS, {
      cardCode: card.code,
      passphrase: "file pass",
      passkey: { prf: makePasskey(22).prf }
    }),
    /File decryption failed/
  );
  await assert.rejects(
    decryptFileBytes(container, COLORS, { passphrase: "file pass", passkey: { prf: passkey.prf } }),
    /Prism Card is required/
  );
  await assert.rejects(
    decryptFileBytes(container, COLORS, { cardCode: card.code, passkey: { prf: passkey.prf } }),
    /passphrase is required/
  );
  await assert.rejects(
    decryptFileBytes(container, COLORS, {
      cardCode: card.code,
      passphrase: "file pass",
      passkey: { prf: passkey.prf, credentialId: "b3RoZXItY3JlZGVudGlhbA" }
    }),
    /credentialId does not match/
  );

  // Any header or record modification must be rejected.
  const tamperedHeaderObject = structuredClone(header);
  tamperedHeaderObject.gate.shares[0].passkey.salt = Buffer.alloc(32, 8).toString("base64");
  const oldHeaderBytesLength = headerLength;
  const newHeaderJson = new TextEncoder().encode(JSON.stringify(tamperedHeaderObject));
  const newHeaderLength = FILE_MAGIC_V5_TEXT.length + 4 + newHeaderJson.length;
  const rebuilt = new Uint8Array(
    newHeaderLength + (container.length - oldHeaderBytesLength)
  );
  rebuilt.set(new TextEncoder().encode(FILE_MAGIC_V5_TEXT), 0);
  new DataView(rebuilt.buffer).setUint32(FILE_MAGIC_V5_TEXT.length, newHeaderJson.length, false);
  rebuilt.set(newHeaderJson, FILE_MAGIC_V5_TEXT.length + 4);
  rebuilt.set(container.subarray(oldHeaderBytesLength), newHeaderLength);
  await assert.rejects(decryptFileBytes(rebuilt, COLORS, credentials), /File decryption failed/);

  const tamperedChunk = new Uint8Array(container);
  tamperedChunk[tamperedChunk.length - 1] ^= 0x01;
  await assert.rejects(decryptFileBytes(tamperedChunk, COLORS, credentials), /File decryption failed/);

  const truncated = container.subarray(0, container.length - 5);
  await assert.rejects(decryptFileBytes(truncated, COLORS, credentials), /Invalid tri-color file/);

  const extra = new Uint8Array(container.length + 1);
  extra.set(container);
  await assert.rejects(decryptFileBytes(extra, COLORS, credentials), /File decryption failed|Invalid tri-color file/);

  // Empty files still produce one final data record.
  const empty = await encryptFileBytes(new Uint8Array(0), "empty.bin", "application/octet-stream", COLORS, {
    version: "v5",
    cardCode: card.code,
    ...PBKDF2_FAST
  });
  const emptyDecrypted = await decryptFileBytes(empty, COLORS, { cardCode: card.code });
  assert.equal(emptyDecrypted.metadata.filename, "empty.bin");
  assert.equal(emptyDecrypted.data.length, 0);

  // A file header cannot claim a multi-human gate.
  const multiShareHeader = {
    ...header,
    gate: { ...header.gate, total: 2, shares: [header.gate.shares[0], { ...header.gate.shares[0], index: 2 }] }
  };
  await assert.rejects(createFileDecryptorV5(multiShareHeader, COLORS, credentials), /single human share only/);
});

test("v5 streaming APIs support incremental records and enforce single-share file scope", async () => {
  const card = await generatePrismCard({ label: "V5 Stream" });
  const passkey = makePasskey(31);
  const encryptor = await createFileEncryptorV5(COLORS, {
    cardCode: card.code,
    passphrase: "stream pass",
    passkey,
    chunkSize: 65536,
    ...PBKDF2_FAST
  });
  assert.equal(encryptor.chunkSize, 65536);
  assert.equal(encryptor.fileId, encryptor.packetId);
  assert.match(encryptor.fileId, /^[0-9a-f]{16}$/);
  const metaRecord = await encryptor.encryptRecord(
    "meta",
    0,
    false,
    new TextEncoder().encode(JSON.stringify({
      schema: "prism-seal-file-meta/v1",
      name: "stream.bin",
      mime: "application/octet-stream",
      size: 3,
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

  const decryptor = await createFileDecryptorV5(encryptor.header, COLORS, {
    cardCode: card.code,
    passphrase: "stream pass",
    passkey: { prf: passkey.prf }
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

  const missingCard = await createFileDecryptorV5(encryptor.header, COLORS, {
    passphrase: "stream pass",
    passkey: { prf: passkey.prf }
  }).then(() => null, (error) => error);
  assert.match(missingCard.message, /Prism Card is required/);
});

test("v5 packets are rejected by batch, migrate, rotate, and bare packet-array paths", async () => {
  const card = await generatePrismCard({ label: "V5 Scope" });
  const packet = await encryptPacket("scope", "Scope", COLORS, {
    version: "v5",
    cardCode: card.code,
    ...PBKDF2_FAST
  });
  assert.throws(() => resolvePacketCollection([packet]), /Only legacy v1 packet arrays are accepted/);
  await assert.rejects(buildBatchEnvelope([packet], "Batch", COLORS), /single-packet artifacts/);
  await assert.rejects(
    migrateCollection(packet, COLORS, { ...PBKDF2_FAST }),
    /not supported by migrate\/rotate/
  );
  await assert.rejects(
    rotateCollection(packet, COLORS, OTHER_COLORS, {
      cardCode: card.code,
      newPassphrase: "new",
      ...PBKDF2_FAST
    }),
    /not supported by migrate\/rotate/
  );
});
