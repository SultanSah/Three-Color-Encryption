import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  FILE_MAGIC_V5_TEXT,
  FILE_MAGIC_V6_TEXT,
  FILE_MAGIC_V8_TEXT,
  MAX_V8_FILE_HEADER_BYTES,
  PRISM_POLICY_SCHEMA,
  TRI_COLOR_FILE_VERSION_V8,
  createFileDecryptorV8,
  createFileEncryptorV8,
  decryptFileBytes,
  encryptFileBytes,
  encryptPolicyFileBytes,
  parseFileHeaderV5,
  parseFileHeaderV6,
  parseFileHeaderV8,
  validatePrismPolicySetup
} from "../shared/tri-color-core.js";
import { generatePrismCard } from "../shared/prism-card.js";
import { COLORS } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const COLORS_B = ["#112233", "#445566", "#778899"];
const COLORS_C = ["#AA3355", "#33AA77", "#3366CC"];
const COLORS_D = ["#FF8800", "#0088FF", "#8800FF"];
const PBKDF2_FAST = { kdf: "pbkdf2", iterations: 600000 };

function makePasskey(seed = 1, credentialId = "djgtcG9saWN5LWNyZWRlbnRpYWwtMDE") {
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

function flipHexChar(value) {
  return (value[0] === "0" ? "1" : "0") + value.slice(1);
}

function rebuildContainerWithHeader(containerBytes, headerObject) {
  const parsed = parseFileHeaderV8(containerBytes);
  const rest = containerBytes.subarray(parsed.headerLength);
  const magic = new TextEncoder().encode(FILE_MAGIC_V8_TEXT);
  const headerJson = new TextEncoder().encode(JSON.stringify(headerObject));
  const rebuilt = new Uint8Array(magic.length + 4 + headerJson.length + rest.length);
  rebuilt.set(magic, 0);
  new DataView(rebuilt.buffer).setUint32(magic.length, headerJson.length, false);
  rebuilt.set(headerJson, magic.length + 4);
  rebuilt.set(rest, magic.length + 4 + headerJson.length);
  return rebuilt;
}

async function makePolicyFixture() {
  const cards = await Promise.all([
    generatePrismCard({ label: "Alice" }),
    generatePrismCard({ label: "Bob" }),
    generatePrismCard({ label: "Carol" }),
    generatePrismCard({ label: "Dave" })
  ]);
  const passkey = makePasskey(3);
  const participants = [
    { label: "Alice", colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code, passkey },
    { label: "Bob", colors: COLORS_B, passphrase: "bob pass", cardCode: cards[1].code },
    { label: "Carol", colors: COLORS_C, passphrase: "", cardCode: cards[2].code },
    { label: "Dave", colors: COLORS_D, passphrase: "dave pass", cardCode: cards[3].code }
  ];
  const policy = {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [
      { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] },
      { id: "chair-legal", label: "Chair + Legal", threshold: 2, members: [1, 4] }
    ]
  };
  const bytes = new TextEncoder().encode("v8 policy streaming secret ".repeat(6000));
  const container = await encryptPolicyFileBytes(
    bytes,
    "policy-secret.bin",
    "application/octet-stream",
    participants,
    policy,
    { chunkSize: 65536, ...PBKDF2_FAST }
  );
  const credentialFor = (index, passkeyValue) => ({
    colors: participants[index - 1].colors,
    passphrase: participants[index - 1].passphrase,
    cardCode: participants[index - 1].cardCode,
    shareIndex: index,
    ...(passkeyValue ? { passkey: passkeyValue } : {})
  });
  const credentials = {
    1: credentialFor(1, { prf: passkey.prf, credentialId: passkey.credentialId }),
    2: credentialFor(2),
    3: credentialFor(3),
    4: credentialFor(4)
  };
  return { cards, passkey, participants, policy, bytes, container, credentials };
}

test("v8 policy streaming files unlock when any threshold clause is satisfied", async () => {
  const { cards, passkey, bytes, container, credentials } = await makePolicyFixture();

  assert.equal(
    new TextDecoder().decode(container.subarray(0, FILE_MAGIC_V8_TEXT.length)),
    FILE_MAGIC_V8_TEXT
  );
  const { header, headerLength } = parseFileHeaderV8(container);
  assert.equal(header.version, TRI_COLOR_FILE_VERSION_V8);
  assert.equal(header.policy.schema, PRISM_POLICY_SCHEMA);
  assert.match(header.policyId, /^[0-9a-f]{16}$/);
  assert.match(header.fileId, /^[0-9a-f]{16}$/);
  assert.equal(header.humans.length, 4);
  assert.equal(header.policy.clauses.length, 2);
  assert.deepEqual(header.humans.map((human) => human.label), ["Alice", "Bob", "Carol", "Dave"]);
  assert.deepEqual(header.humans.map((human) => human.hasPassphrase), [true, true, false, true]);
  assert.equal(header.humans[0].passkey.credentialId, passkey.credentialId);
  assert.equal(header.humans[1].passkey, null);
  assert.equal(header.chunkSize, 65536);
  assert.deepEqual(header.policy.clauses.map((clause) => clause.id), ["board", "chair-legal"]);
  assert.equal(header.policy.clauses[0].threshold, 2);
  assert.equal(header.policy.clauses[0].members.length, 3);
  assert.equal(header.policy.clauses[1].members.length, 2);
  for (const clause of header.policy.clauses) {
    for (const member of clause.members) {
      assert.equal(Buffer.from(member.wrapIv, "base64").length, 12);
      assert.equal(Buffer.from(member.wrappedShare, "base64").length, 48);
    }
  }
  const publicHeaderText = new TextDecoder().decode(container.subarray(0, headerLength));
  assert.equal(publicHeaderText.includes("policy-secret.bin"), false);
  assert.equal(publicHeaderText.includes(cards[0].code), false);
  assert.equal(publicHeaderText.includes("alice pass"), false);
  assert.equal(publicHeaderText.includes(passkey.prf), false);
  assert.equal(publicHeaderText.includes("v8 policy streaming secret"), false);
  assert.equal(Buffer.from(container).includes(Buffer.from("policy-secret.bin")), false);

  const decryptWith = (items) => decryptFileBytes(container, null, { credentials: items });

  // Board 2-of-3 with passkey share + card-only share.
  const decrypted12 = await decryptWith([credentials[1], credentials[2]]);
  assert.equal(decrypted12.header.version, TRI_COLOR_FILE_VERSION_V8);
  assert.equal(decrypted12.metadata.filename, "policy-secret.bin");
  assert.equal(decrypted12.metadata.mimeType, "application/octet-stream");
  assert.deepEqual(Buffer.from(decrypted12.data), Buffer.from(bytes));

  // Board 2-of-3 using two card-only shares; no PRF needed.
  const decrypted23 = await decryptWith([credentials[2], credentials[3]]);
  assert.deepEqual(Buffer.from(decrypted23.data), Buffer.from(bytes));

  // Alternative clause Chair + Legal reuses Alice's share across clauses.
  const decrypted14 = await decryptWith([credentials[1], credentials[4]]);
  assert.deepEqual(Buffer.from(decrypted14.data), Buffer.from(bytes));

  // All four shares, plus malformed/duplicate extras after a clause is satisfied.
  const decryptedAll = await decryptWith([
    credentials[1],
    credentials[2],
    credentials[3],
    credentials[4],
    { shareIndex: 99, colors: COLORS },
    { shareIndex: 3 }
  ]);
  assert.deepEqual(Buffer.from(decryptedAll.data), Buffer.from(bytes));

  // Shares 2 and 3 are sufficient, so a missing passkey on share 1 must not matter.
  const decryptedIgnoringShare1Passkey = await decryptWith([
    credentials[2],
    credentials[3],
    {
      shareIndex: 1,
      colors: COLORS,
      passphrase: "alice pass",
      cardCode: cards[0].code
    }
  ]);
  assert.deepEqual(Buffer.from(decryptedIgnoringShare1Passkey.data), Buffer.from(bytes));

  // Reordered color triples are canonicalized.
  const decryptedReordered = await decryptWith([
    { ...credentials[1], colors: ["#2979FF", "#FF0033", "#00C853"] },
    credentials[2]
  ]);
  assert.deepEqual(Buffer.from(decryptedReordered.data), Buffer.from(bytes));

  await assert.rejects(
    decryptWith([{ ...credentials[1], passkey: undefined }, credentials[2]]),
    /Passkey verification is required for one or more human shares of this v8 policy file/
  );
  await assert.rejects(
    decryptWith([{ ...credentials[1], passkey: { prf: makePasskey(9).prf } }, credentials[2]]),
    /Not enough valid human shares to satisfy any policy clause for this v8 file/
  );
  await assert.rejects(
    decryptWith([{ ...credentials[2], passphrase: "wrong pass" }, credentials[3]]),
    /Not enough valid human shares to satisfy any policy clause for this v8 file/
  );
  await assert.rejects(
    decryptWith([{ ...credentials[2], cardCode: cards[0].code }, credentials[3]]),
    /Not enough valid human shares to satisfy any policy clause for this v8 file/
  );
  await assert.rejects(
    decryptWith([credentials[2], credentials[4]]),
    /Not enough valid human shares to satisfy any policy clause for this v8 file/
  );
  await assert.rejects(
    decryptWith([credentials[3]]),
    /Not enough valid human shares to satisfy any policy clause for this v8 file/
  );
  await assert.rejects(decryptWith([]), /requires human credentials/);
  await assert.rejects(
    decryptWith([
      { shareIndex: 1, colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code },
      credentials[2]
    ]),
    /Passkey verification is required for one or more human shares/
  );
  await assert.rejects(
    decryptWith([{ shareIndex: 1, colors: COLORS, passkey: { prf: passkey.prf } }]),
    /Prism Card is required for one or more human shares/
  );
  await assert.rejects(
    decryptWith([{ colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code, passkey: { prf: passkey.prf } }]),
    /Provide shareIndex for each credential of a multi-human v8 file/
  );
});

test("v8 file headers, clause wraps, policy, humans, and every record are authenticated", async () => {
  const { cards, passkey, container, credentials } = await makePolicyFixture();
  const { header, headerLength } = parseFileHeaderV8(container);
  const decryptWith12 = (bytes) =>
    decryptFileBytes(bytes, null, { credentials: [credentials[1], credentials[2]] });
  const mutateHeader = (mutator) => {
    const clone = structuredClone(header);
    mutator(clone);
    return rebuildContainerWithHeader(container, clone);
  };

  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.policyId = flipHexChar(value.policyId); })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.policy.clauses[0].label = "Changed"; })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.policy.clauses[0].threshold = 1; })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.policy.clauses[0].threshold = 3; })),
    /Not enough valid human shares/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      const [first, second] = value.policy.clauses[0].members;
      value.policy.clauses[0].members = [second, first, value.policy.clauses[0].members[2]];
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      const clause1Member1 = value.policy.clauses[0].members[0];
      const clause2Member1 = value.policy.clauses[1].members[0];
      clause1Member1.wrapIv = clause2Member1.wrapIv;
      clause1Member1.wrappedShare = clause2Member1.wrappedShare;
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.policy.clauses[0].members[1].wrapIv = flipBase64Byte(
        value.policy.clauses[0].members[1].wrapIv
      );
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.policy.clauses[0].members[1].wrappedShare = flipBase64Byte(
        value.policy.clauses[0].members[1].wrappedShare
      );
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.fileId = flipHexChar(value.fileId); })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.humans[1].label = "Changed"; })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.humans[1].kdf.iterations = 600001;
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.humans[0].passkey.salt = Buffer.alloc(32, 9).toString("base64");
    })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.humans[1].hasPassphrase = false; })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.chunkSize = 131072; })),
    /File decryption failed|Invalid tri-color file/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.mixedColor = "#000000"; })),
    /File decryption failed|Not enough valid human shares/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.packetSalt = Buffer.alloc(32, 3).toString("base64"); })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => { value.iv = Buffer.alloc(12, 3).toString("base64"); })),
    /Not enough valid human shares|File decryption failed/
  );
  await assert.rejects(
    decryptWith12(mutateHeader((value) => {
      value.policy.clauses[0].members[1].index = value.policy.clauses[0].members[0].index;
    })),
    /duplicate|Duplicate|member/
  );

  const tamperedChunk = new Uint8Array(container);
  tamperedChunk[tamperedChunk.length - 1] ^= 0x01;
  await assert.rejects(decryptWith12(tamperedChunk), /File decryption failed/);

  const truncated = container.subarray(0, container.length - 5);
  await assert.rejects(decryptWith12(truncated), /Invalid tri-color file/);

  const extra = new Uint8Array(container.length + 1);
  extra.set(container);
  await assert.rejects(decryptWith12(extra), /File decryption failed|Invalid tri-color file/);

  const parsed = parseFileHeaderV8(container.subarray(0, headerLength));
  assert.equal(parsed.headerLength, headerLength);
  assert.equal(parsed.header.fileId, header.fileId);
  assert.equal(parsed.header.policy.clauses[1].members[1].index, 4);

  // A shorter truncation of the header is rejected before any decryption.
  assert.throws(() => parseFileHeaderV8(container.subarray(0, headerLength - 1)), /header length|header JSON/);

  // Older parsers must not accept v8 magic, and v8 must reject older magic.
  assert.throws(() => parseFileHeaderV5(container), /Invalid tri-color file container magic/);
  assert.throws(() => parseFileHeaderV6(container), /Invalid tri-color file container magic/);
  const v6Magic = new TextEncoder().encode(FILE_MAGIC_V6_TEXT);
  const fakeV6 = new Uint8Array(container);
  fakeV6.set(v6Magic, 0);
  assert.throws(() => parseFileHeaderV8(fakeV6), /Invalid tri-color file container magic/);
  assert.throws(
    () => parseFileHeaderV8(new TextEncoder().encode(FILE_MAGIC_V5_TEXT + "\n")),
    /Invalid tri-color file container magic/
  );

  const validHeaderJson = new TextEncoder().encode(JSON.stringify(header));
  const magic = new TextEncoder().encode(FILE_MAGIC_V8_TEXT);
  const badJson = new Uint8Array(magic.length + 4 + 2);
  badJson.set(magic, 0);
  new DataView(badJson.buffer).setUint32(magic.length, 2, false);
  badJson.set(new TextEncoder().encode("{x"), magic.length + 4);
  assert.throws(() => parseFileHeaderV8(badJson), /Invalid tri-color file header JSON/);

  const oversized = new Uint8Array(magic.length + 4 + validHeaderJson.length);
  oversized.set(magic, 0);
  new DataView(oversized.buffer).setUint32(magic.length, MAX_V8_FILE_HEADER_BYTES + 1, false);
  assert.throws(() => parseFileHeaderV8(oversized), /Invalid tri-color file header length/);

  const versionChanged = mutateHeader((value) => { value.version = "tri-color-file/v7"; });
  assert.throws(() => parseFileHeaderV8(versionChanged), /invalid tri-color file container/);
  await assert.rejects(
    decryptFileBytes(container, COLORS, {
      cardCode: cards[0].code,
      passphrase: "alice pass",
      passkey: { prf: passkey.prf }
    }),
    /shareIndex|Policy|Prism Card|passphrase|Not enough|requires human credentials/
  );
});

test("v8 policy validation, duplicate-factor guards, and work limits are enforced", async () => {
  const cards = await Promise.all([
    generatePrismCard({ label: "One" }),
    generatePrismCard({ label: "Two" }),
    generatePrismCard({ label: "Three" })
  ]);
  const participants = [
    { label: "One", colors: COLORS, passphrase: "same", cardCode: cards[0].code },
    { label: "Two", colors: COLORS_B, passphrase: "other", cardCode: cards[1].code },
    { label: "Three", colors: COLORS_C, passphrase: "", cardCode: cards[2].code }
  ];
  const enc = (policy, parts = participants, options = {}) =>
    encryptPolicyFileBytes(
      new TextEncoder().encode("x"),
      "x.bin",
      "application/octet-stream",
      parts,
      policy,
      { ...PBKDF2_FAST, ...options }
    );
  const singleClause = (members, threshold = 1) => ({
    schema: PRISM_POLICY_SCHEMA,
    clauses: [{ id: "one", label: "One", threshold, members }]
  });

  assert.equal(
    validatePrismPolicySetup(participants, singleClause([1, 2, 3], 2), PBKDF2_FAST).clauses[0].threshold,
    2
  );
  await assert.rejects(
    encryptPolicyFileBytes(new Uint8Array([1]), "x.bin", "application/octet-stream", "not-array", singleClause([1]), PBKDF2_FAST),
    /participants must be an array/
  );
  await assert.rejects(enc(singleClause([1]), [], PBKDF2_FAST), /between 1 and 16 human participants/);
  await assert.rejects(
    enc(singleClause([1]), Array.from({ length: 17 }, () => participants[0])),
    /between 1 and 16 human participants/
  );
  await assert.rejects(
    enc({ schema: "wrong-schema", clauses: [{ id: "one", threshold: 1, members: [1] }] }),
    /schema/
  );
  await assert.rejects(
    enc({ schema: PRISM_POLICY_SCHEMA, clauses: [] }),
    /between 1 and 8 clauses/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: Array.from({ length: 9 }, (_, index) => ({
        id: "c" + index,
        threshold: 1,
        members: [1]
      }))
    }),
    /between 1 and 8 clauses/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [
        { id: "dup", threshold: 1, members: [1] },
        { id: "dup", threshold: 1, members: [2] }
      ]
    }),
    /duplicate|unique|id/i
  );
  await assert.rejects(
    enc(singleClause([1, 1], 1)),
    /duplicate|unique|member/i
  );
  await assert.rejects(enc(singleClause([1, 2], 3)), /threshold/i);
  await assert.rejects(enc(singleClause([0, 1], 1)), /between 1 and|range/i);
  await assert.rejects(enc(singleClause([1], 1)), /must reference every human share/);
  // 1-8 clauses x up to 16 members is capped at 64 member slots (65 unique slots rejected).
  const manyParticipants = Array.from({ length: 13 }, (_, index) => ({
    label: "H" + (index + 1),
    colors: COLORS,
    passphrase: "",
    cardCode: cards[0].code
  }));
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: Array.from({ length: 5 }, (_, index) => ({
        id: "wide-" + index,
        threshold: 1,
        members: Array.from({ length: 13 }, (_, member) => member + 1)
      }))
    }, manyParticipants),
    /maximum of 64 clause-member slots/
  );

  const duplicateCardParticipants = [
    { label: "One", colors: COLORS, passphrase: "same", cardCode: cards[0].code },
    { label: "Two", colors: COLORS_B, passphrase: "same", cardCode: cards[0].code }
  ];
  await assert.rejects(
    enc(singleClause([1, 2], 2), duplicateCardParticipants),
    /use the same Prism Card secret/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [
        { id: "single", threshold: 1, members: [1] },
        { id: "pair", threshold: 2, members: [1, 2] }
      ]
    }, duplicateCardParticipants),
    /use the same Prism Card secret/
  );
  // threshold 1 allows duplicate cards; a single share is already sufficient.
  const oneOfDuplicate = await enc({
    schema: PRISM_POLICY_SCHEMA,
    clauses: [{ id: "any", threshold: 1, members: [1, 2] }]
  }, duplicateCardParticipants);
  const decryptedOne = await decryptFileBytes(oneOfDuplicate, null, {
    credentials: [{
      colors: COLORS,
      passphrase: "same",
      cardCode: cards[0].code,
      shareIndex: 1
    }]
  });
  assert.equal(new TextDecoder().decode(decryptedOne.data), "x");

  // Distinct cards with identical colors/passphrase are allowed when threshold > 1.
  const sameColorsDistinctCards = [
    { label: "One", colors: COLORS, passphrase: "same", cardCode: cards[0].code },
    { label: "Two", colors: COLORS, passphrase: "same", cardCode: cards[1].code }
  ];
  const distinctContainer = await enc(singleClause([1, 2], 2), sameColorsDistinctCards);
  const decryptedDistinct = await decryptFileBytes(distinctContainer, null, {
    credentials: [
      { colors: COLORS, passphrase: "same", cardCode: cards[0].code, shareIndex: 1 },
      { colors: COLORS, passphrase: "same", cardCode: cards[1].code, shareIndex: 2 }
    ]
  });
  assert.equal(new TextDecoder().decode(decryptedDistinct.data), "x");

  // Aggregate Argon2id work budget is enforced before any key derivation.
  await assert.rejects(
    enc(singleClause([1]), Array.from({ length: 7 }, (_, index) => ({
      colors: COLORS,
      cardCode: cards[0].code,
      label: "H" + (index + 1)
    })), { kdf: "argon2id", memoryKiB: 262144, iterations: 10 }),
    /aggregate KDF work budget/
  );
  await assert.rejects(
    enc(singleClause([1]), [{ colors: COLORS }]),
    /Prism Card code or card secret is required/
  );
});

test("v8 headers accept large multi-human descriptors and enforce the 64 KiB header limit", async () => {
  const card = await generatePrismCard({ label: "Large" });
  const humans = [];
  for (let index = 1; index <= 16; index += 1) {
    humans.push({
      index,
      label: "Human " + index,
      kdf: {
        name: "pbkdf2-sha256",
        salt: Buffer.alloc(32, index).toString("base64"),
        iterations: 600000
      },
      hasPassphrase: false,
      passkey: {
        credentialId: Buffer.alloc(760, index).toString("base64url"),
        salt: Buffer.alloc(32, index).toString("base64"),
        rpId: "a".repeat(240) + ".example"
      }
    });
  }
  const largePolicy = {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [{
      id: "board",
      label: "Board",
      threshold: 9,
      members: Array.from({ length: 16 }, (_, index) => ({
        index: index + 1,
        wrapIv: Buffer.alloc(12, index + 1).toString("base64"),
        wrappedShare: Buffer.alloc(48, index + 1).toString("base64")
      }))
    }]
  };
  const largeHeader = {
    version: TRI_COLOR_FILE_VERSION_V8,
    policyId: "0123456789abcdef",
    humans,
    policy: largePolicy,
    packetSalt: Buffer.alloc(32, 1).toString("base64"),
    iv: Buffer.alloc(12, 2).toString("base64"),
    mixedColor: "#123456",
    lightTone: "#234567",
    darkTone: "#012345",
    fileId: "fedcba9876543210",
    chunkSize: 65536
  };
  const headerJson = new TextEncoder().encode(JSON.stringify(largeHeader));
  assert.equal(headerJson.length > 16 * 1024, true);
  assert.equal(headerJson.length <= MAX_V8_FILE_HEADER_BYTES, true);
  const magic = new TextEncoder().encode(FILE_MAGIC_V8_TEXT);
  const synthetic = new Uint8Array(magic.length + 4 + headerJson.length);
  synthetic.set(magic, 0);
  new DataView(synthetic.buffer).setUint32(magic.length, headerJson.length, false);
  synthetic.set(headerJson, magic.length + 4);
  const parsed = parseFileHeaderV8(synthetic);
  assert.equal(parsed.header.humans.length, 16);
  assert.equal(parsed.header.policy.clauses[0].threshold, 9);
  assert.equal(parsed.header.humans[15].passkey.credentialId.length, 1014);
  assert.equal(parsed.headerLength, magic.length + 4 + headerJson.length);

  const invalidHeader = (mutator) => {
    const clone = structuredClone(largeHeader);
    mutator(clone);
    const json = new TextEncoder().encode(JSON.stringify(clone));
    const bytes = new Uint8Array(magic.length + 4 + json.length);
    bytes.set(magic, 0);
    new DataView(bytes.buffer).setUint32(magic.length, json.length, false);
    bytes.set(json, magic.length + 4);
    return parseFileHeaderV8(bytes);
  };
  assert.throws(() => invalidHeader((value) => { value.policyId = "not-hex"; }), /policyId/);
  assert.throws(() => invalidHeader((value) => { value.fileId = "not-hex"; }), /fileId/);
  assert.throws(() => invalidHeader((value) => { value.chunkSize = 1024; }), /chunkSize/);
  assert.throws(() => invalidHeader((value) => { value.humans.pop(); }), /Policy clause member index|between 1 and 16|reference every human/);
  assert.throws(
    () => invalidHeader((value) => { value.policy.clauses[0].members[0].index = 17; }),
    /Policy clause member index must be an integer/
  );
  assert.throws(
    () => invalidHeader((value) => { value.humans[0].passkey.credentialId = "bad id"; }),
    /credentialId/
  );
  assert.throws(
    () => invalidHeader((value) => { value.policy.clauses[0].members[0].wrapIv = "short"; }),
    /wrapIv|base64/
  );
  assert.throws(
    () => invalidHeader((value) => { value.version = "tri-color-file/v6"; }),
    /invalid tri-color file container/
  );
  assert.throws(
    () => invalidHeader((value) => {
      value.policy.clauses[0].members[0].wrapIv = [value.policy.clauses[0].members[0].wrapIv];
    }),
    /wrapIv must be valid base64/
  );
  // 16 maximum-size passkey descriptors still fit inside the 64 KiB header limit.
  const oversizedParticipants = Array.from({ length: 16 }, (_, index) => ({
    label: "Human " + (index + 1),
    colors: [COLORS[0], COLORS[1], COLORS[2]],
    cardCode: card.code,
    passkey: {
      credentialId: Buffer.alloc(1024, index + 1).toString("base64url"),
      salt: Buffer.alloc(32, index + 1).toString("base64"),
      rpId: "a".repeat(249) + ".com",
      prf: new Uint8Array(32).map((_, byteIndex) => (byteIndex + index) & 0xff)
    }
  }));
  const maxDescriptorContainer = await encryptPolicyFileBytes(
    new Uint8Array([1]),
    "max-descriptors.bin",
    "application/octet-stream",
    oversizedParticipants,
    {
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{
        id: "board",
        threshold: 1,
        members: Array.from({ length: 16 }, (_, index) => index + 1)
      }]
    },
    PBKDF2_FAST
  );
  const maxParsed = parseFileHeaderV8(maxDescriptorContainer);
  assert.equal(maxParsed.header.humans.length, 16);
  assert.equal(maxParsed.header.humans[0].passkey.credentialId.length, 1366);
  assert.equal(maxParsed.header.humans[0].passkey.rpId.length, 253);
  assert.equal(maxParsed.header.policy.clauses[0].members.length, 16);
});

test("v8 streaming APIs and single-human convenience enforce record, factor, and policy rules", async () => {
  const cards = await Promise.all([
    generatePrismCard({ label: "Alice" }),
    generatePrismCard({ label: "Bob" }),
    generatePrismCard({ label: "Carol" })
  ]);
  const passkey = makePasskey(11);
  const participants = [
    { label: "Alice", colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code, passkey },
    { label: "Bob", colors: COLORS_B, passphrase: "bob pass", cardCode: cards[1].code },
    { label: "Carol", colors: COLORS_C, passphrase: "", cardCode: cards[2].code }
  ];
  // Alice alone OR (Bob + Carol) OR (Alice + Carol): exercises 1-of-2 clauses and 2-of-2 clauses.
  const policy = {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [
      { id: "alice", threshold: 1, members: [1, 2] },
      { id: "pair", threshold: 2, members: [1, 3] },
      { id: "rest", threshold: 2, members: [1, 2, 3] }
    ]
  };
  const encryptor = await createFileEncryptorV8(participants, policy, {
    chunkSize: 65536,
    ...PBKDF2_FAST
  });
  assert.equal(encryptor.fileId, encryptor.packetId);
  assert.match(encryptor.fileId, /^[0-9a-f]{16}$/);
  assert.match(encryptor.policyId, /^[0-9a-f]{16}$/);
  assert.equal(encryptor.header.policy.clauses.length, 3);
  assert.equal(encryptor.header.policy.clauses[0].threshold, 1);

  const metaRecord = await encryptor.encryptRecord(
    "meta",
    0,
    false,
    new TextEncoder().encode(JSON.stringify({
      title: "stream-v8.bin",
      filename: "stream-v8.bin",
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
    colors: participants[index - 1].colors,
    passphrase: participants[index - 1].passphrase,
    cardCode: participants[index - 1].cardCode,
    shareIndex: index,
    ...(passkeyValue ? { passkey: passkeyValue } : {})
  });

  // Alice alone satisfies the 1-of-2 clause, but only with her PRF.
  const decryptor = await createFileDecryptorV8(encryptor.header, null, {
    credentials: [credential(1, { prf: passkey.prf })]
  });
  assert.equal(decryptor.fileId, encryptor.fileId);
  assert.equal(decryptor.policyId, encryptor.policyId);
  assert.equal(decryptor.chunkSize, 65536);
  assert.equal(
    new TextDecoder().decode(await decryptor.decryptRecord("meta", 0, false, metaRecord)).includes("stream-v8.bin"),
    true
  );
  assert.deepEqual(Buffer.from(await decryptor.decryptRecord("data", 0, false, firstRecord)), Buffer.from([1, 2, 3]));
  assert.deepEqual(Buffer.from(await decryptor.decryptRecord("data", 1, true, finalRecord)), Buffer.from([4, 5, 6]));
  await assert.rejects(decryptor.decryptRecord("data", 0, true, firstRecord), /File decryption failed/);
  await assert.rejects(decryptor.decryptRecord("data", 1, false, finalRecord), /File decryption failed/);
  await assert.rejects(decryptor.decryptRecord("meta", 1, false, metaRecord), /File record index|File decryption failed|Invalid tri-color file record/);

  // Bob alone also satisfies the 1-of-2 clause without any PRF.
  const bobOnly = await createFileDecryptorV8(encryptor.header, null, {
    credentials: [credential(2)]
  });
  assert.deepEqual(Buffer.from(await bobOnly.decryptRecord("data", 0, false, firstRecord)), Buffer.from([1, 2, 3]));

  // Alice + Carol satisfies the 2-of-2 clause.
  const pair = await createFileDecryptorV8(encryptor.header, null, {
    credentials: [credential(1, { prf: passkey.prf }), credential(3)]
  });
  assert.deepEqual(Buffer.from(await pair.decryptRecord("data", 1, true, finalRecord)), Buffer.from([4, 5, 6]));

  await assert.rejects(
    createFileDecryptorV8(encryptor.header, null, { credentials: [credential(1)] }),
    /Passkey verification is required for one or more human shares of this v8 policy file/
  );
  await assert.rejects(
    createFileDecryptorV8(encryptor.header, null, {
      credentials: [{ ...credential(2), cardCode: "" }, credential(3)]
    }),
    /Prism Card is required for one or more human shares|Not enough/
  );
  await assert.rejects(
    createFileDecryptorV8(encryptor.header, null, { credentials: [] }),
    /requires human credentials/
  );
  await assert.rejects(
    createFileDecryptorV8(encryptor.header, null, {
      credentials: [credential(3)]
    }),
    /Not enough valid human shares to satisfy any policy clause/
  );

  // v8 single-human convenience through encryptFileBytes(colors, options) with the default 1-of-1 policy.
  const singlePlain = new TextEncoder().encode("v8 single-share convenience file");
  const singleContainer = await encryptFileBytes(
    singlePlain,
    "single-v8.txt",
    "text/plain",
    COLORS,
    { version: "v8", cardCode: cards[0].code, passphrase: "single pass", passkey, ...PBKDF2_FAST }
  );
  const singleParsed = parseFileHeaderV8(singleContainer);
  assert.equal(singleParsed.header.humans.length, 1);
  assert.equal(singleParsed.header.policy.clauses.length, 1);
  assert.equal(singleParsed.header.policy.clauses[0].threshold, 1);
  assert.equal(singleParsed.header.policy.clauses[0].members[0].index, 1);
  const singleDec = await decryptFileBytes(singleContainer, COLORS, {
    cardCode: cards[0].code,
    passphrase: "single pass",
    passkey: { prf: passkey.prf }
  });
  assert.equal(new TextDecoder().decode(singleDec.data), "v8 single-share convenience file");
  await assert.rejects(
    decryptFileBytes(singleContainer, COLORS, {
      cardCode: cards[0].code,
      passphrase: "single pass"
    }),
    /Passkey verification is required to decrypt this v8 policy file/
  );
  await assert.rejects(
    decryptFileBytes(singleContainer, COLORS, {
      passphrase: "single pass",
      passkey: { prf: passkey.prf }
    }),
    /A Prism Card is required to decrypt this v8 policy file/
  );
  await assert.rejects(
    decryptFileBytes(singleContainer, COLORS, {
      cardCode: cards[0].code,
      passkey: { prf: passkey.prf }
    }),
    /A passphrase is required to decrypt this v8 policy file/
  );
});
