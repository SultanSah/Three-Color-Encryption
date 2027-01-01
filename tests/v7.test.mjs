import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  PRISM_POLICY_SCHEMA,
  TRI_COLOR_PACKET_VERSION,
  TRI_COLOR_PACKET_VERSION_V7,
  buildBatchEnvelope,
  buildExportPage,
  decryptCollection,
  decryptPacket,
  encryptBatchText,
  encryptPacket,
  encryptPolicyPacket,
  migrateCollection,
  resolvePacketCollection,
  rotateCollection,
  validateBatchEnvelope,
  validatePrismPolicySetup,
  validatePacket
} from "../shared/tri-color-core.js";
import { generatePrismCard } from "../shared/prism-card.js";
import { COLORS, executeExportPage, extractScripts } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const COLORS_B = ["#112233", "#445566", "#778899"];
const COLORS_C = ["#AA3355", "#33AA77", "#3366CC"];
const COLORS_D = ["#FF8800", "#0088FF", "#8800FF"];
const PBKDF2_FAST = { kdf: "pbkdf2", iterations: 600000 };

function makePasskey(seed = 1) {
  return {
    credentialId: Buffer.from("v7-policy-credential-01").toString("base64url"),
    salt: Buffer.alloc(32, 7).toString("base64"),
    rpId: "localhost",
    prf: new Uint8Array(32).map((_, index) => (index + seed) & 0xff)
  };
}

function flipBase64Byte(value) {
  const bytes = Buffer.from(value, "base64");
  bytes[0] ^= 0x01;
  return bytes.toString("base64");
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
  const packet = await encryptPolicyPacket(
    "v7 policy secret",
    "V7 Policy",
    participants,
    policy,
    PBKDF2_FAST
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
  return { cards, passkey, participants, policy, packet, credentials };
}

test("v7 Prism Policy packets unlock when any threshold clause is satisfied", async () => {
  const { cards, passkey, policy, packet, credentials } = await makePolicyFixture();

  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION_V7);
  assert.equal(packet.policy.schema, PRISM_POLICY_SCHEMA);
  assert.match(packet.policyId, /^[0-9a-f]{16}$/);
  assert.equal(packet.humans.length, 4);
  assert.equal(packet.policy.clauses.length, 2);
  assert.deepEqual(packet.policy.clauses.map((clause) => clause.id), ["board", "chair-legal"]);
  assert.equal(packet.policy.clauses[0].threshold, 2);
  assert.equal(packet.policy.clauses[0].members.length, 3);
  assert.equal(packet.policy.clauses[1].members.length, 2);
  for (const clause of packet.policy.clauses) {
    for (const member of clause.members) {
      assert.equal(Buffer.from(member.wrapIv, "base64").length, 12);
      assert.equal(Buffer.from(member.wrappedShare, "base64").length, 48);
    }
  }
  const serialized = JSON.stringify(packet);
  assert.equal(serialized.includes("v7 policy secret"), false);
  assert.equal(serialized.includes(cards[0].code), false);
  assert.equal(serialized.includes("alice pass"), false);
  assert.equal(serialized.includes(passkey.prf), false);
  assert.deepEqual(validatePacket(packet), packet);

  // Board 2-of-3 with passkey share + card-only share.
  assert.equal(
    await decryptPacket(packet, null, { credentials: [credentials[1], credentials[2]] }),
    "v7 policy secret"
  );
  // Board 2-of-3 using two card-only shares; no PRF needed.
  assert.equal(
    await decryptPacket(packet, null, { credentials: [credentials[2], credentials[3]] }),
    "v7 policy secret"
  );
  // Alternative clause Chair + Legal (Alice + Dave) reuses Alice's share across clauses.
  assert.equal(
    await decryptPacket(packet, null, { credentials: [credentials[1], credentials[4]] }),
    "v7 policy secret"
  );
  // All four shares, plus malformed/duplicate extras after a clause is satisfied.
  assert.equal(
    await decryptPacket(packet, null, {
      credentials: [
        credentials[1],
        credentials[2],
        credentials[3],
        credentials[4],
        { shareIndex: 99, colors: COLORS },
        { shareIndex: 2 }
      ]
    }),
    "v7 policy secret"
  );
  const collection = await decryptCollection(packet, null, {
    credentials: [credentials[2], credentials[3]]
  });
  assert.equal(collection.results[0].content, "v7 policy secret");
  assert.equal(collection.version, TRI_COLOR_PACKET_VERSION_V7);
  assert.equal(collection.legacy, false);

  // Reordered colors remain order-independent for each human.
  const reordered = await decryptPacket(packet, null, {
    credentials: [
      { ...credentials[2], colors: ["#778899", "#112233", "#445566"] },
      credentials[3]
    ]
  });
  assert.equal(reordered, "v7 policy secret");

  await assert.rejects(
    decryptPacket(packet, null, { credentials: [credentials[1]] }),
    /Not enough valid human shares to satisfy any policy clause/
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [credentials[2], credentials[4]] }),
    /Not enough valid human shares to satisfy any policy clause/
  );
  await assert.rejects(
    decryptPacket(packet, null, {
      credentials: [{ ...credentials[1], passkey: undefined }, credentials[2]]
    }),
    /Passkey verification is required for one or more human shares of this v7 policy packet/
  );
  await assert.rejects(
    decryptPacket(packet, null, {
      credentials: [{ ...credentials[1], passkey: { prf: makePasskey(9).prf } }, credentials[2]]
    }),
    /Not enough valid human shares to satisfy any policy clause/
  );
  await assert.rejects(
    decryptPacket(packet, null, {
      credentials: [credentials[2], { ...credentials[3], cardCode: cards[0].code }]
    }),
    /Not enough valid human shares to satisfy any policy clause/
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [] }),
    /requires human credentials/
  );

  // Policy ID is deterministic for the same normalized policy and changes with the rules.
  const samePolicyPacket = await encryptPolicyPacket("x", "x", [
    { label: "A", colors: COLORS, cardCode: cards[0].code },
    { label: "B", colors: COLORS_B, cardCode: cards[1].code }
  ], {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [{ id: "pair", threshold: 2, members: [1, 2] }]
  }, PBKDF2_FAST);
  const samePolicyPacket2 = await encryptPolicyPacket("y", "y", [
    { label: "A", colors: COLORS, cardCode: cards[0].code },
    { label: "B", colors: COLORS_B, cardCode: cards[1].code }
  ], {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [{ id: "pair", label: "pair", threshold: 2, members: [1, 2] }]
  }, PBKDF2_FAST);
  assert.equal(samePolicyPacket.policyId, samePolicyPacket2.policyId);
  assert.notEqual(samePolicyPacket.policyId, packet.policyId);
});

test("v7 policy validation and clause-level duplicate-factor guards reject unsafe rules", async () => {
  const cards = await Promise.all([
    generatePrismCard({ label: "A" }),
    generatePrismCard({ label: "B" }),
    generatePrismCard({ label: "C" })
  ]);
  const participants = [
    { label: "A", colors: COLORS, cardCode: cards[0].code },
    { label: "B", colors: COLORS_B, cardCode: cards[1].code },
    { label: "C", colors: COLORS_C, cardCode: cards[2].code }
  ];
  const enc = (policy, parts = participants, options = PBKDF2_FAST) =>
    encryptPolicyPacket("x", "x", parts, policy, options);

  assert.deepEqual(
    validatePrismPolicySetup(participants, {
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "quorum", label: "quorum", threshold: 2, members: [1, 2, 3] }]
    }),
    {
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "quorum", label: "quorum", threshold: 2, members: [1, 2, 3] }]
    }
  );
  assert.throws(
    () => validatePrismPolicySetup([
      { label: "A", colors: COLORS, cardCode: cards[0].code },
      { label: "B", colors: COLORS_B, cardCode: cards[0].code }
    ], {
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "pair", threshold: 2, members: [1, 2] }]
    }),
    /use the same Prism Card secret/
  );

  await assert.rejects(enc({ schema: "wrong", clauses: [] }), /Unsupported or invalid prism policy schema/);
  await assert.rejects(enc({ schema: PRISM_POLICY_SCHEMA, clauses: [] }), /between 1 and 8 clauses/);
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: Array.from({ length: 9 }, (_, index) => ({ id: "c" + index, threshold: 1, members: [1] }))
    }),
    /between 1 and 8 clauses/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [
        { id: "same", threshold: 1, members: [1] },
        { id: "same", threshold: 1, members: [2, 3] }
      ]
    }),
    /clause ids must be unique/
  );
  await assert.rejects(
    enc({ schema: PRISM_POLICY_SCHEMA, clauses: [{ id: "bad id!", threshold: 1, members: [1, 2, 3] }] }),
    /Policy clause id must be/
  );
  await assert.rejects(
    enc({ schema: PRISM_POLICY_SCHEMA, clauses: [{ id: "one", threshold: 1, members: [1] }] }),
    /must reference every human share at least once/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "clause", threshold: 2, members: [1, 1, 2] }]
    }),
    /duplicate member index/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "clause", threshold: 4, members: [1, 2, 3] }]
    }),
    /between 1 and 3/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "clause", threshold: 1, members: [1, 2, 4] }]
    }),
    /between 1 and 3/
  );
  const manyCards = await Promise.all(
    Array.from({ length: 16 }, (_, index) => generatePrismCard({ label: "Many " + (index + 1) }))
  );
  const manyParticipants = manyCards.map((card, index) => ({
    label: "H" + (index + 1),
    colors: COLORS,
    cardCode: card.code
  }));
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: Array.from({ length: 5 }, (_, index) => ({
        id: "c" + index,
        threshold: 3,
        members: Array.from({ length: 16 }, (__, memberIndex) => memberIndex + 1)
      }))
    }, manyParticipants),
    /maximum of 64 clause-member slots/
  );

  // Same Prism Card within a threshold > 1 clause is rejected, even in a different clause.
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "pair", threshold: 2, members: [1, 2, 3] }]
    }, [
      { label: "A", colors: COLORS, cardCode: cards[0].code },
      { label: "B", colors: COLORS_B, cardCode: cards[0].code },
      { label: "C", colors: COLORS_C, cardCode: cards[2].code }
    ]),
    /use the same Prism Card secret/
  );
  await assert.rejects(
    enc({
      schema: PRISM_POLICY_SCHEMA,
      clauses: [{ id: "pair", threshold: 2, members: [1, 2] }]
    }, [
      { label: "A", colors: COLORS, cardCode: cards[0].code },
      { label: "B", colors: COLORS_B, cardCode: cards[0].code }
    ]),
    /use the same Prism Card secret/
  );
  // Threshold-1 clauses may reuse a card/factor set (one share already unlocks the clause).
  const singleClauses = await encryptPolicyPacket("single clauses", "Single", [
    { label: "A", colors: COLORS, cardCode: cards[0].code },
    { label: "B", colors: COLORS, cardCode: cards[0].code }
  ], {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [
      { id: "a", threshold: 1, members: [1] },
      { id: "b", threshold: 1, members: [2] }
    ]
  }, PBKDF2_FAST);
  assert.equal(
    await decryptPacket(singleClauses, null, {
      credentials: [{ colors: COLORS, cardCode: cards[0].code, shareIndex: 2 }]
    }),
    "single clauses"
  );
});

test("v7 policy packets bind policy, human descriptors, wrapped clause shares, and ciphertext", async () => {
  const { packet, credentials } = await makePolicyFixture();
  const decryptWith12 = (mutated) =>
    decryptPacket(mutated, null, { credentials: [credentials[1], credentials[2]] });
  const clone = () => structuredClone(packet);

  const label = clone();
  label.policy.clauses[0].label = "Changed";
  await assert.rejects(decryptWith12(label), Error);

  const clauseId = clone();
  clauseId.policy.clauses[0].id = "changed";
  await assert.rejects(decryptWith12(clauseId), Error);

  const threshold = clone();
  threshold.policy.clauses[0].threshold = 1;
  await assert.rejects(decryptWith12(threshold), Error);

  const memberOrder = clone();
  memberOrder.policy.clauses[0].members = [
    memberOrder.policy.clauses[0].members[1],
    memberOrder.policy.clauses[0].members[0],
    memberOrder.policy.clauses[0].members[2]
  ];
  await assert.rejects(decryptWith12(memberOrder), Error);

  const wrap = clone();
  wrap.policy.clauses[0].members[0].wrappedShare = flipBase64Byte(
    wrap.policy.clauses[0].members[0].wrappedShare
  );
  await assert.rejects(decryptWith12(wrap), Error);

  const wrapIv = clone();
  wrapIv.policy.clauses[0].members[0].wrapIv = Buffer.alloc(12, 3).toString("base64");
  await assert.rejects(decryptWith12(wrapIv), Error);

  const humanLabel = clone();
  humanLabel.humans[1].label = "Changed";
  await assert.rejects(decryptWith12(humanLabel), Error);

  const kdf = clone();
  kdf.humans[1].kdf.iterations += 1;
  await assert.rejects(decryptWith12(kdf), Error);

  const passkeySalt = clone();
  passkeySalt.humans[0].passkey.salt = Buffer.alloc(32, 8).toString("base64");
  await assert.rejects(decryptWith12(passkeySalt), Error);

  const policyId = clone();
  policyId.policyId = (policyId.policyId[0] === "0" ? "1" : "0") + policyId.policyId.slice(1);
  await assert.rejects(decryptWith12(policyId), Error);

  const packetId = clone();
  packetId.packetId = (packetId.packetId[0] === "0" ? "1" : "0") + packetId.packetId.slice(1);
  await assert.rejects(decryptWith12(packetId), Error);

  const surface = clone();
  surface.mixedColor = "#000000";
  await assert.rejects(decryptWith12(surface), Error);

  const cipherText = clone();
  cipherText.cipherText = flipBase64Byte(cipherText.cipherText);
  await assert.rejects(decryptWith12(cipherText), Error);

  const removedPolicyClause = clone();
  removedPolicyClause.policy.clauses.pop();
  await assert.rejects(decryptWith12(removedPolicyClause), Error);
  await assert.throws(() => validatePacket(removedPolicyClause), /must reference every human share/);
});

test("v7 Prism Policy export pages decrypt locally and escape untrusted metadata", async () => {
  const { cards, passkey, packet, credentials } = await makePolicyFixture();
  const html = buildExportPage(packet);
  assert.equal(extractScripts(html).length, 2);
  assert.ok(html.includes("Prism Policy v7"));
  assert.ok(html.includes("Board"));
  assert.ok(html.includes("Chair + Legal"));
  assert.ok(html.includes(packet.policyId));
  assert.ok(html.includes('data-share-index="4"'));
  assert.equal(html.includes(cards[0].code), false);
  assert.equal(html.includes("v7 policy secret"), false);
  assert.equal(html.includes(passkey.prf), false);

  const shares = (indexes) => indexes.map((index) => {
    const human = packet.humans[index - 1];
    const credential = credentials[index];
    return {
      index,
      colors: credential.colors,
      passphrase: credential.passphrase,
      cardCode: credential.cardCode,
      ...(credential.passkey
        ? {
          prf: Buffer.from(passkey.prf).toString("base64"),
          passkeyId: passkey.credentialId
        }
        : {})
    };
  });

  const okBoard = await executeExportPage(html, null, { shares: shares([1, 2]) });
  assert.equal(okBoard.output, "v7 policy secret");
  assert.match(okBoard.status, /Policy clause satisfied/);
  const okChair = await executeExportPage(html, null, { shares: shares([1, 4]) });
  assert.equal(okChair.output, "v7 policy secret");
  const okCardOnly = await executeExportPage(html, null, { shares: shares([2, 3]) });
  assert.equal(okCardOnly.output, "v7 policy secret");

  const missingPrf = await executeExportPage(html, null, {
    shares: shares([1, 2]).map((share) => {
      const copy = { ...share };
      delete copy.prf;
      return copy;
    })
  });
  assert.equal(missingPrf.output, "");
  assert.match(missingPrf.status, /Passkey verification is required/);

  const insufficient = await executeExportPage(html, null, { shares: shares([2]) });
  assert.equal(insufficient.output, "");
  assert.match(insufficient.status, /Not enough valid human shares to satisfy any policy clause/);

  const hostilePolicy = {
    schema: PRISM_POLICY_SCHEMA,
    clauses: [
      {
        id: "clause",
        label: "</title><script>alert(1)</script>",
        threshold: 1,
        members: [1]
      }
    ]
  };
  const hostile = await encryptPacket(
    "hostile",
    "</title><script>alert(2)</script>",
    null,
    {
      version: "v7",
      participants: [{
        label: '"><img src=x onerror=alert(3)>',
        colors: COLORS,
        cardCode: cards[0].code
      }],
      policy: hostilePolicy,
      ...PBKDF2_FAST
    }
  );
  const hostileHtml = buildExportPage(hostile);
  assert.equal(hostileHtml.includes("<script>alert(2)</script>"), false);
  assert.equal(hostileHtml.includes("<img src=x onerror=alert(3)>"), false);
  assert.equal(hostileHtml.includes("<script>alert(1)</script>"), false);
  assert.ok(hostileHtml.includes("&lt;/title&gt;&lt;script&gt;alert(2)&lt;/script&gt;"));
});

test("v7 packets are rejected by batch, migrate, rotate, and bare array paths", async () => {
  const { packet } = await makePolicyFixture();
  assert.throws(() => resolvePacketCollection([packet]), /Only legacy v1 packet arrays are accepted/);
  await assert.rejects(buildBatchEnvelope([packet], "Batch", COLORS), /single-packet artifacts/);
  await assert.rejects(
    encryptBatchText("A | one", "Batch", COLORS, { version: "v7" }),
    /single-packet artifacts/
  );
  assert.throws(
    () => validateBatchEnvelope({
      version: "tri-color-cipher-batch/v3",
      packets: [packet]
    }),
    /v4\/v5\/v7 human-gate packets cannot be placed in batch envelopes/
  );
  await assert.rejects(
    migrateCollection(packet, COLORS, PBKDF2_FAST),
    /not supported by migrate\/rotate/
  );
  await assert.rejects(
    rotateCollection(packet, COLORS, COLORS_B, PBKDF2_FAST),
    /not supported by migrate\/rotate/
  );
  const v3 = await encryptPacket("v3 default", "V3", COLORS, PBKDF2_FAST);
  assert.equal(v3.version, TRI_COLOR_PACKET_VERSION);
});
