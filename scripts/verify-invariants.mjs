#!/usr/bin/env node
/*
 * PrismSeal invariant verification harness.
 *
 * This script is a repeatable, machine-checkable property harness over the public
 * core APIs. It exhaustively enumerates small share subsets and compares the real
 * v6/v7/v8 decryptors against the declared threshold / OR-of-threshold semantics.
 * It supplements the test suite; it is NOT an independent third-party audit and
 * NOT a machine-checked formal proof of the cryptographic construction.
 */
import { webcrypto } from "node:crypto";
import * as core from "../shared/tri-color-core.js";
import { generatePrismCard } from "../shared/prism-card.js";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const PBKDF2 = { kdf: "pbkdf2", iterations: 600000 };
const COLORS = [
  ["#FF0033", "#00C853", "#2979FF"],
  ["#112233", "#445566", "#778899"],
  ["#AA3355", "#33AA77", "#3366CC"],
  ["#FF8800", "#0088FF", "#8800FF"]
];
const PASSPHRASES = ["pass-one", "pass-two", "", "pass-four"];

function subsetIndices(mask, total) {
  const indices = [];
  for (let index = 0; index < total; index += 1) {
    if (mask & (1 << index)) {
      indices.push(index + 1);
    }
  }
  return indices;
}

function countBits(mask) {
  let count = 0;
  let value = mask;
  while (value > 0) {
    count += value & 1;
    value >>= 1;
  }
  return count;
}

function assertExpectedError(error, label, pattern) {
  if (!(error instanceof Error) || error.name === "TypeError" || error.name === "RangeError") {
    throw new Error(
      "Invariant violated: " + label + " failed with an unexpected programming/range error: " +
        (error && error.message ? error.message : String(error))
    );
  }
  if (pattern && !pattern.test(error.message)) {
    throw new Error(
      "Invariant violated: " + label + " rejected with unexpected message: " + error.message
    );
  }
}

async function expectRejects(promise, label, pattern) {
  try {
    await promise;
  } catch (error) {
    assertExpectedError(error, label, pattern);
    return;
  }
  throw new Error("Invariant violated: expected rejection for " + label);
}

function expectThrowsSync(fn, label, pattern) {
  try {
    fn();
  } catch (error) {
    assertExpectedError(error, label, pattern);
    return;
  }
  throw new Error("Invariant violated: expected synchronous rejection for " + label);
}

function readUint32BigEndian(bytes, offset) {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
}

async function probeTamperedFile(container, parsedHeader, credentials, label, isV6) {
  const { headerLength } = parsedHeader;
  const metaLength = readUint32BigEndian(container, headerLength);
  if (metaLength < 16 || headerLength + 4 + metaLength >= container.length) {
    throw new Error("Invariant harness could not locate metadata record for " + label);
  }
  const parseHeader = isV6 ? core.parseFileHeaderV6 : core.parseFileHeaderV8;
  const headerTampered = new Uint8Array(container);
  headerTampered[headerLength - 1] ^= 0x01;
  expectThrowsSync(
    () => parseHeader(headerTampered),
    label + " header tamper",
    /Invalid tri-color file header JSON\./
  );
  const metaTampered = new Uint8Array(container);
  metaTampered[headerLength + 4 + metaLength - 1] ^= 0x01;
  await expectRejects(
    core.decryptFileBytes(metaTampered, null, { credentials }),
    label + " metadata tamper",
    /File decryption failed\./
  );
  const dataStart = headerLength + 4 + metaLength;
  const firstLength = readUint32BigEndian(container, dataStart);
  if (firstLength < 16 || dataStart + 4 + firstLength >= container.length) {
    throw new Error("Invariant harness expected a multi-chunk container for " + label);
  }
  const dataTampered = new Uint8Array(container);
  dataTampered[dataStart + 4 + firstLength - 1] ^= 0x01;
  await expectRejects(
    core.decryptFileBytes(dataTampered, null, { credentials }),
    label + " non-final data-record tamper",
    /File decryption failed\./
  );
  const finalTampered = new Uint8Array(container);
  finalTampered[finalTampered.length - 1] ^= 0x01;
  await expectRejects(
    core.decryptFileBytes(finalTampered, null, { credentials }),
    label + " final data-record tamper",
    /File decryption failed\./
  );
  const truncated = container.subarray(0, container.length - 5);
  await expectRejects(
    core.decryptFileBytes(truncated, null, { credentials }),
    label + " truncation",
    /Invalid tri-color file|File decryption failed/
  );
  const trailing = new Uint8Array(container.length + 1);
  trailing.set(container);
  trailing[container.length] = 0x00;
  await expectRejects(
    core.decryptFileBytes(trailing, null, { credentials }),
    label + " trailing byte",
    /File decryption failed|Invalid tri-color file/
  );
}

async function main() {
  const cards = await Promise.all(
    COLORS.map((_, index) => generatePrismCard({ label: "Invariant H" + (index + 1) }))
  );
  const participants = COLORS.map((colors, index) => ({
    label: "H" + (index + 1),
    colors,
    passphrase: PASSPHRASES[index],
    cardCode: cards[index].code
  }));
  const credential = (index) => ({
    colors: COLORS[index - 1],
    passphrase: PASSPHRASES[index - 1],
    cardCode: cards[index - 1].code,
    shareIndex: index
  });

  // --- 1. Policy truth table: v7 packet and v8 file -------------------------
  const policy = {
    schema: core.PRISM_POLICY_SCHEMA,
    clauses: [
      { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] },
      { id: "chair-legal", label: "Chair + Legal", threshold: 2, members: [1, 4] }
    ]
  };
  const expectedPolicyUnlock = (mask) => {
    const selected = new Set(subsetIndices(mask, 4));
    return (
      (["1", "2", "3"].filter((value) => selected.has(Number(value))).length >= 2) ||
      (selected.has(1) && selected.has(4))
    );
  };
  const policySecret = "PrismSeal invariant policy truth-table secret";
  const v7Packet = await core.encryptPolicyPacket(
    policySecret,
    "Invariant Policy Packet",
    participants,
    policy,
    PBKDF2
  );
  const v8Container = await core.encryptPolicyFileBytes(
    new TextEncoder().encode(policySecret),
    "invariant-policy.bin",
    "application/octet-stream",
    participants,
    policy,
    { ...PBKDF2, chunkSize: 65536 }
  );
  let policyChecked = 0;
  for (let mask = 0; mask < 16; mask += 1) {
    const credentials = subsetIndices(mask, 4).map(credential);
    const shouldUnlock = expectedPolicyUnlock(mask);
    const label = "policy subset [" + subsetIndices(mask, 4).join(",") + "]";
    if (shouldUnlock) {
      const plain = await core.decryptPacket(v7Packet, null, { credentials });
      if (plain !== policySecret) {
        throw new Error("Invariant violated: v7 packet did not restore plaintext for " + label);
      }
      const fileResult = await core.decryptFileBytes(v8Container, null, { credentials });
      if (new TextDecoder().decode(fileResult.data) !== policySecret) {
        throw new Error("Invariant violated: v8 file did not restore data for " + label);
      }
    } else {
      const noCredentialPattern = /requires human credentials/;
      const insufficientV7 = /Not enough valid human shares to satisfy any policy clause\./;
      const insufficientV8 = /Not enough valid human shares to satisfy any policy clause for this v8 file\./;
      await expectRejects(
        core.decryptPacket(v7Packet, null, { credentials }),
        "v7 " + label,
        credentials.length === 0 ? noCredentialPattern : insufficientV7
      );
      await expectRejects(
        core.decryptFileBytes(v8Container, null, { credentials }),
        "v8 " + label,
        credentials.length === 0 ? noCredentialPattern : insufficientV8
      );
    }
    policyChecked += 1;
  }

  // --- 2. v6 k-of-n threshold matrix (2-of-3) -------------------------------
  const v6Participants = participants.slice(0, 3);
  const v6Secret = "PrismSeal invariant v6 threshold secret";
  const v6Bytes = new TextEncoder().encode(v6Secret);
  const v6Container = await core.encryptQuorumFileBytes(
    v6Bytes,
    "invariant-quorum.bin",
    "application/octet-stream",
    v6Participants,
    { threshold: 2, chunkSize: 65536, ...PBKDF2 }
  );
  let thresholdChecked = 0;
  for (let mask = 0; mask < 8; mask += 1) {
    const credentials = subsetIndices(mask, 3).map(credential);
    const shouldUnlock = countBits(mask) >= 2;
    const label = "v6 subset [" + subsetIndices(mask, 3).join(",") + "]";
    if (shouldUnlock) {
      const result = await core.decryptFileBytes(v6Container, null, { credentials });
      if (new TextDecoder().decode(result.data) !== v6Secret) {
        throw new Error("Invariant violated: v6 file did not restore data for " + label);
      }
    } else {
      await expectRejects(
        core.decryptFileBytes(v6Container, null, { credentials }),
        label,
        credentials.length === 0
          ? /requires human credentials/
          : /Not enough valid human shares to decrypt this v6 file/
      );
    }
    thresholdChecked += 1;
  }

  // --- 3. Structural and setup-guard invariants -----------------------------
  const normalizedPolicy = core.validatePrismPolicy(policy, 4);
  if (
    normalizedPolicy.clauses.length !== 2 ||
    normalizedPolicy.clauses[0].threshold !== 2 ||
    normalizedPolicy.clauses[1].members.length !== 2
  ) {
    throw new Error("Invariant violated: valid policy was not normalized as expected");
  }
  expectThrowsSync(
    () => core.validatePrismPolicy({
      schema: core.PRISM_POLICY_SCHEMA,
      clauses: [{ id: "board", threshold: 2, members: [1, 2, 3] }]
    }, 4),
    "unreferenced human 4",
    /must reference every human share/
  );
  expectThrowsSync(
    () => core.validatePrismPolicy({
      schema: core.PRISM_POLICY_SCHEMA,
      clauses: [{ id: "dup", threshold: 1, members: [1, 1] }]
    }, 2),
    "duplicate member",
    /contains duplicate member index 1/
  );
  expectThrowsSync(
    () => core.validatePrismPolicy({
      schema: core.PRISM_POLICY_SCHEMA,
      clauses: [
        { id: "dup", threshold: 1, members: [1] },
        { id: "dup", threshold: 1, members: [2] }
      ]
    }, 2),
    "duplicate clause id",
    /clause ids must be unique/
  );
  if (typeof core.validateQuorumFileSetup !== "function") {
    throw new Error("Invariant violated: validateQuorumFileSetup export is missing");
  }
  const setup = core.validateQuorumFileSetup(participants, { threshold: 2, ...PBKDF2 });
  if (setup.threshold !== 2 || setup.total !== 4 || setup.chunkSize !== 1024 * 1024) {
    throw new Error("Invariant violated: validateQuorumFileSetup returned unexpected setup");
  }
  expectThrowsSync(
    () => core.validateQuorumFileSetup(participants, { threshold: 5, ...PBKDF2 }),
    "quorum threshold out of range",
    /Quorum threshold/
  );
  const duplicateParticipants = [
    { label: "One", colors: COLORS[0], passphrase: "same", cardCode: cards[0].code },
    { label: "Two", colors: COLORS[1], passphrase: "same", cardCode: cards[0].code }
  ];
  expectThrowsSync(
    () => core.validateQuorumFileSetup(duplicateParticipants, { threshold: 2, ...PBKDF2 }),
    "duplicate Prism Card in threshold>1 clause",
    /use the same Prism Card secret/
  );
  if (core.validateQuorumFileSetup(duplicateParticipants, { threshold: 1, ...PBKDF2 }).threshold !== 1) {
    throw new Error("Invariant violated: threshold=1 duplicate-card setup should be allowed");
  }
  expectThrowsSync(
    () => core.validateQuorumFileSetup(
      Array.from({ length: 7 }, (_, index) => ({
        label: "H" + (index + 1),
        colors: COLORS[0],
        cardCode: cards[0].code
      })),
      { threshold: 1, kdf: "argon2id", memoryKiB: 262144, iterations: 10 }
    ),
    "aggregate KDF work budget",
    /aggregate KDF work budget/
  );

  // --- 4. Record/header tamper probes ---------------------------------------
  const multiPlain = new Uint8Array(70000).fill(0x5a);
  const multiV6 = await core.encryptQuorumFileBytes(
    multiPlain,
    "invariant-v6-multichunk.bin",
    "application/octet-stream",
    participants.slice(0, 2),
    { threshold: 2, chunkSize: 65536, ...PBKDF2 }
  );
  const multiV8 = await core.encryptPolicyFileBytes(
    multiPlain,
    "invariant-v8-multichunk.bin",
    "application/octet-stream",
    participants.slice(0, 2),
    {
      schema: core.PRISM_POLICY_SCHEMA,
      clauses: [{ id: "pair", threshold: 2, members: [1, 2] }]
    },
    { ...PBKDF2, chunkSize: 65536 }
  );
  const pairCredentials = [credential(1), credential(2)];
  await probeTamperedFile(
    multiV6,
    core.parseFileHeaderV6(multiV6),
    pairCredentials,
    "v6 multi-chunk file",
    true
  );
  await probeTamperedFile(
    multiV8,
    core.parseFileHeaderV8(multiV8),
    pairCredentials,
    "v8 multi-chunk file",
    false
  );
  expectThrowsSync(
    () => core.parseFileHeaderV8(v6Container),
    "v8 parser rejects v6 magic",
    /Invalid tri-color file container magic\./
  );
  expectThrowsSync(
    () => core.parseFileHeaderV6(v8Container),
    "v6 parser rejects v8 magic",
    /Invalid tri-color file container magic\./
  );

  console.log("Invariant verification passed:");
  console.log(
    "  - v7 policy packet + v8 policy file truth table: " + policyChecked +
      "/16 subsets match OR-of-threshold semantics"
  );
  console.log(
    "  - v6 quorum file threshold matrix: " + thresholdChecked +
      "/8 subsets match 2-of-3 semantics"
  );
  console.log(
    "  - policy structure guards, v6 setup duplicate-factor/threshold/KDF-budget guards, and v6/v8 header-magic separation OK"
  );
  console.log(
    "  - v6/v8 multi-chunk header, metadata, non-final data, final data, truncation, and trailing-byte tamper probes OK"
  );
  console.log(
    "  - Note: this is a repeatable invariant harness, not an independent audit or formal proof."
  );
}

await main();
