import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import qrcode from "../vendor/qrcode-generator/qrcode.mjs";
import {
  TRI_COLOR_PACKET_VERSION,
  TRI_COLOR_PACKET_VERSION_V4,
  buildBatchEnvelope,
  buildExportPage,
  decryptCollection,
  decryptPacket,
  encryptPacket,
  encryptQuorumPacket,
  migrateCollection,
  resolvePacketCollection,
  rotateCollection,
  validatePacket
} from "../shared/tri-color-core.js";
import {
  buildPrismCardPage,
  derivePrismCardSwatches,
  formatPrismCardCode,
  generatePrismCard,
  normalizePrismCardCode,
  parsePrismCardCode
} from "../shared/prism-card.js";
import { COLORS, executeExportPage, extractScripts } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const OTHER_COLORS = ["#112233", "#445566", "#778899"];
const THIRD_COLORS = ["#AA3355", "#33AA77", "#3366CC"];

function decodeQrRgba(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const moduleCount = qr.getModuleCount();
  const scale = 4;
  const margin = 16;
  const size = moduleCount * scale + margin * 2;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (!qr.isDark(row, column)) {
        continue;
      }
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const x = margin + column * scale + dx;
          const y = margin + row * scale + dy;
          const offset = (y * size + x) * 4;
          data[offset] = 0;
          data[offset + 1] = 0;
          data[offset + 2] = 0;
          data[offset + 3] = 255;
        }
      }
    }
  }
  const source = fs.readFileSync(new URL("../vendor/jsqr/jsQR.js", import.meta.url), "utf8");
  const sandbox = { module: { exports: {} }, exports: {}, console };
  vm.runInNewContext(source, sandbox);
  const jsQR = sandbox.module.exports;
  const result = jsQR(data, size, size);
  return result ? result.data : null;
}

test("Prism Card codes round-trip case-insensitively, detect typos, and survive QR round-trips", async () => {
  const card = await generatePrismCard({ label: "Alice Offline Card" });
  assert.equal(card.schema, "prism-card/v1");
  assert.match(card.id, /^PC-[0-9A-F]{8}$/);
  assert.match(card.code, /^PSPC1(?:-[0-9A-Z]{4}){9}$/);
  assert.equal(card.swatches.length, 12);
  for (const swatch of card.swatches) {
    assert.match(swatch.hex, /^#[0-9A-F]{6}$/);
    assert.equal(typeof swatch.glyph, "string");
  }

  const parsed = parsePrismCardCode(card.code.toLowerCase().replace(/-/g, " "));
  assert.equal(parsed.code, card.code);
  assert.equal(parsed.secret.length, 20);
  assert.equal(formatPrismCardCode(parsed.secret), card.code);
  assert.equal(normalizePrismCardCode(card.code.replace(/-/g, "")), card.code);

  const lastChar = card.code.slice(-1);
  const wrongLastChar = lastChar === "0" ? "1" : "0";
  assert.throws(
    () => parsePrismCardCode(card.code.slice(0, -1) + wrongLastChar),
    /checksum mismatch/
  );
  assert.throws(() => parsePrismCardCode("PSPC1-0000"), /invalid length|must start/);
  assert.throws(() => parsePrismCardCode("NOTACARD"), /must start with PSPC1/);

  assert.equal(decodeQrRgba(card.code), card.code);

  const swatchesAgain = await derivePrismCardSwatches(card.code);
  assert.deepEqual(swatchesAgain, card.swatches);

  const page = await buildPrismCardPage(card);
  assert.equal(extractScripts(page).length, 0);
  assert.ok(page.includes("<svg"));
  assert.ok(page.includes(card.code));
  assert.ok(page.includes(card.id));
  assert.ok(page.includes("Prism Card"));

  const hostile = await buildPrismCardPage({
    ...card,
    label: "</title><script>alert(1)</script>",
    code: card.code
  });
  assert.equal(hostile.includes("<script>alert(1)</script>"), false);
  assert.ok(hostile.includes("&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;"));
});

test("v4 single-card packets encrypt and decrypt with the Prism Card code, passphrase, and colors", async () => {
  const card = await generatePrismCard({ label: "Single" });
  const packet = await encryptPacket("v4 human wall secret", "V4 Single", COLORS, {
    version: "v4",
    cardCode: card.code,
    passphrase: "fourth secret"
  });

  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION_V4);
  assert.equal(packet.gate.schema, "prism-seal-human-gate/v1");
  assert.equal(packet.gate.threshold, 1);
  assert.equal(packet.gate.total, 1);
  assert.equal(packet.gate.shares.length, 1);
  assert.equal(packet.gate.shares[0].index, 1);
  assert.equal(packet.gate.shares[0].label, "Human 1");
  assert.equal(packet.gate.shares[0].hasPassphrase, true);
  assert.equal(packet.gate.shares[0].kdf.name, "argon2id");
  assert.equal(Buffer.from(packet.gate.shares[0].wrappedShare, "base64").length, 48);
  assert.equal(Buffer.from(packet.packetSalt, "base64").length, 32);
  assert.equal("kdf" in packet, false);
  assert.equal("hasPassphrase" in packet, false);
  const serialized = JSON.stringify(packet);
  assert.equal(serialized.includes(card.code), false);
  assert.equal(serialized.includes(card.code.replace(/-/g, "")), false);
  assert.equal(serialized.includes("v4 human wall secret"), false);
  assert.equal(serialized.includes("fourth secret"), false);
  assert.deepEqual(Object.keys(validatePacket(packet)).sort(), Object.keys(packet).sort());

  assert.equal(
    await decryptPacket(packet, COLORS, { cardCode: card.code, passphrase: "fourth secret" }),
    "v4 human wall secret"
  );
  assert.equal(
    await decryptPacket(packet, ["#2979FF", "#FF0033", "#00C853"], {
      cardCode: card.code.replace(/-/g, " ").toLowerCase(),
      passphrase: "fourth secret"
    }),
    "v4 human wall secret"
  );

  await assert.rejects(decryptPacket(packet, COLORS, { passphrase: "fourth secret" }), /Prism Card is required/);
  await assert.rejects(decryptPacket(packet, COLORS, { cardCode: card.code }), /passphrase is required/);
  const lastCardChar = card.code.slice(-1);
  await assert.rejects(
    decryptPacket(packet, COLORS, {
      cardCode: card.code.slice(0, -1) + (lastCardChar === "0" ? "1" : "0"),
      passphrase: "fourth secret"
    }),
    /checksum mismatch/
  );
  await assert.rejects(
    decryptPacket(packet, COLORS, { cardCode: card.code, passphrase: "wrong" }),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(packet, OTHER_COLORS, { cardCode: card.code, passphrase: "fourth secret" }),
    /Decryption failed/
  );

  const otherCard = await generatePrismCard({ label: "Other" });
  const wrongCardError = await decryptPacket(packet, COLORS, {
    cardCode: otherCard.code,
    passphrase: "fourth secret"
  }).then(() => null, (error) => error);
  assert.match(wrongCardError.message, /Decryption failed/);

  // Without a passphrase, the card remains mandatory.
  const openPacket = await encryptPacket("open card secret", "Open Card", COLORS, {
    version: "v4",
    cardCode: card.code,
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(openPacket.gate.shares[0].hasPassphrase, false);
  assert.equal(await decryptPacket(openPacket, COLORS, { cardCode: card.code }), "open card secret");
  assert.equal(
    await decryptPacket(openPacket, COLORS, { cardCode: card.code, passphrase: "ignored" }),
    "open card secret"
  );
  await assert.rejects(decryptPacket(openPacket, COLORS, {}), /Prism Card is required/);
});

test("v4 rejects missing cards and tampered gate fields or ciphertext", async () => {
  const card = await generatePrismCard({ label: "Tamper" });
  await assert.rejects(
    encryptPacket("x", "x", COLORS, { version: "v4", kdf: "pbkdf2", iterations: 600000 }),
    /Prism Card code or card secret is required/
  );

  const packet = await encryptPacket("tamper proof", "Tamper Proof", COLORS, {
    version: "v4",
    cardCode: card.code,
    passphrase: "pw",
    kdf: "pbkdf2",
    iterations: 600000
  });
  const credentials = { cardCode: card.code, passphrase: "pw" };

  const tamperShares = (mutate) => ({
    ...packet,
    gate: { ...packet.gate, shares: [mutate({ ...packet.gate.shares[0] })] }
  });

  await assert.rejects(
    decryptPacket(tamperShares((share) => ({ ...share, label: "Changed" })), COLORS, credentials),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      tamperShares((share) => ({ ...share, hasPassphrase: false })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      tamperShares((share) => ({ ...share, kdf: { ...share.kdf, iterations: 600001 } })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      tamperShares((share) => ({
        ...share,
        wrappedShare: (share.wrappedShare.slice(0, -4) +
          (share.wrappedShare.slice(-4, -2) === "AA" ? "AB" : "AA") +
          share.wrappedShare.slice(-2))
      })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      { ...packet, gate: { ...packet.gate, threshold: 2 } },
      COLORS,
      credentials
    ),
    /between 1 and 1|threshold/
  );
  await assert.rejects(
    decryptPacket(
      tamperShares((share) => ({ ...share, wrapIv: Buffer.alloc(12).toString("base64") })),
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket(
      { ...packet, mixedColor: packet.mixedColor === "#000000" ? "#111111" : "#000000" },
      COLORS,
      credentials
    ),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, packetSalt: Buffer.alloc(32).toString("base64") }, COLORS, credentials),
    /Decryption failed/
  );
  await assert.rejects(
    decryptPacket({ ...packet, cipherText: Buffer.alloc(32).toString("base64") }, COLORS, credentials),
    /Decryption failed/
  );
  await assert.throws(
    () => validatePacket({ ...packet, gate: { ...packet.gate, total: 2 } }),
    /match the declared total/
  );
  await assert.throws(
    () => validatePacket({ ...packet, gate: { ...packet.gate, shares: [] } }),
    /match the declared total/
  );
  await assert.throws(
    () => validatePacket({ ...packet, gate: { ...packet.gate, shares: [{ ...packet.gate.shares[0], index: 2 }] } }),
    /between 1 and 1|ordered by index/
  );
  await assert.throws(
    () => validatePacket({ ...packet, gate: { ...packet.gate, shares: [{ ...packet.gate.shares[0], wrappedShare: "AAAA" }] } }),
    /wrappedShare/
  );
});

test("v4 quorum splits a random content key across k-of-n humans and decrypts with any k shares", async () => {
  const cards = await Promise.all([
    generatePrismCard({ label: "Alice" }),
    generatePrismCard({ label: "Bob" }),
    generatePrismCard({ label: "Carol" })
  ]);
  const participants = [
    { label: "Alice", colors: COLORS, passphrase: "alice pass", cardCode: cards[0].code },
    { label: "Bob", colors: OTHER_COLORS, passphrase: "bob pass", cardCode: cards[1].code },
    { label: "Carol", colors: THIRD_COLORS, passphrase: "", cardCode: cards[2].code }
  ];
  const packet = await encryptQuorumPacket("quorum secret", "Quorum 2 of 3", participants, {
    threshold: 2,
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(packet.version, TRI_COLOR_PACKET_VERSION_V4);
  assert.equal(packet.gate.threshold, 2);
  assert.equal(packet.gate.total, 3);
  assert.deepEqual(packet.gate.shares.map((share) => share.label), ["Alice", "Bob", "Carol"]);
  assert.deepEqual(packet.gate.shares.map((share) => share.hasPassphrase), [true, true, false]);
  assert.equal(JSON.stringify(packet).includes("quorum secret"), false);

  const credentialFor = (index) => ({
    colors: participants[index - 1].colors,
    passphrase: participants[index - 1].passphrase,
    cardCode: participants[index - 1].cardCode,
    shareIndex: index
  });
  const credentials13 = [credentialFor(1), credentialFor(3)];
  const credentials12 = [credentialFor(1), credentialFor(2)];

  assert.equal(await decryptPacket(packet, null, { credentials: credentials13 }), "quorum secret");
  assert.equal(await decryptPacket(packet, null, { credentials: credentials12 }), "quorum secret");
  const lastChar = cards[0].code.slice(-1);
  const malformedExtra = {
    colors: COLORS,
    passphrase: "irrelevant",
    shareIndex: 3,
    cardCode: cards[0].code.slice(0, -1) + (lastChar === "0" ? "1" : "0")
  };
  assert.equal(
    await decryptPacket(packet, null, { credentials: [...credentials12, malformedExtra] }),
    "quorum secret"
  );
  assert.equal(
    await decryptPacket(packet, null, { credentials: [...credentials12, { shareIndex: 99 }] }),
    "quorum secret"
  );
  assert.equal(
    await decryptPacket(packet, null, {
      credentials: [...credentials12, { colors: COLORS, cardCode: cards[0].code }]
    }),
    "quorum secret"
  );
  const collection = await decryptCollection(packet, null, { credentials: credentials13 });
  assert.equal(collection.results[0].content, "quorum secret");
  assert.equal(collection.version, TRI_COLOR_PACKET_VERSION_V4);
  assert.equal(collection.legacy, false);

  await assert.rejects(decryptPacket(packet, null, { credentials: [credentialFor(1)] }), /Not enough valid human shares/);
  await assert.rejects(
    decryptPacket(packet, null, {
      credentials: [
        credentialFor(1),
        { ...credentialFor(2), passphrase: "wrong" }
      ]
    }),
    /Not enough valid human shares/
  );
  await assert.rejects(
    decryptPacket(packet, null, {
      credentials: [
        credentialFor(1),
        { ...credentialFor(2), shareIndex: 1 }
      ]
    }),
    /Not enough valid human shares/
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [{ ...credentialFor(1), shareIndex: 4 }] }),
    /out of range/
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [{ ...credentialFor(1), shareIndex: undefined }] }),
    /Provide shareIndex/
  );
  await assert.rejects(
    decryptPacket(packet, null, { credentials: [credentialFor(1), { ...credentialFor(2), cardCode: "" }] }),
    /Prism Card is required/
  );

  // Tampering the threshold invalidates both the share wrap AAD and the payload AAD.
  const loweredThreshold = { ...packet, gate: { ...packet.gate, threshold: 1 } };
  await assert.rejects(
    decryptPacket(loweredThreshold, null, {
      credentials: [credentialFor(1)]
    }),
    /Not enough valid human shares/
  );
  await assert.rejects(decryptPacket(loweredThreshold, null, { credentials: credentials13 }), Error);

  // threshold 1-of-2: either single share is sufficient.
  const oneOfTwo = await encryptQuorumPacket("one of two", "One Of Two", participants.slice(0, 2), {
    threshold: 1,
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(await decryptPacket(oneOfTwo, null, { credentials: [credentialFor(1)] }), "one of two");
  assert.equal(await decryptPacket(oneOfTwo, null, { credentials: [credentialFor(2)] }), "one of two");

  await assert.rejects(
    encryptQuorumPacket("x", "x", participants, { threshold: 4, kdf: "pbkdf2", iterations: 600000 }),
    /between 1 and 3/
  );
  await assert.rejects(
    encryptQuorumPacket("x", "x", [{ label: "No Card", colors: COLORS }], {
      threshold: 1,
      kdf: "pbkdf2",
      iterations: 600000
    }),
    /Prism Card code or card secret is required/
  );
});

test("v4 single and quorum export pages decrypt in a simulated browser", async () => {
  const card = await generatePrismCard({ label: "Export" });
  const packet = await encryptPacket("v4 export secret", "V4 Export", COLORS, {
    version: "v4",
    cardCode: card.code,
    passphrase: "export pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  const html = buildExportPage(packet);
  assert.equal(extractScripts(html).length, 2);
  assert.ok(html.includes(`data-share-index="1"`));
  assert.ok(html.includes("PrismSeal Export Page · Human Wall v4"));
  assert.equal(html.includes(card.code), false);
  assert.equal(html.includes("v4 export secret"), false);

  const ok = await executeExportPage(html, COLORS, {
    shares: [{ index: 1, colors: COLORS, passphrase: "export pass", cardCode: card.code }]
  });
  assert.equal(ok.output, "v4 export secret");
  assert.match(ok.status, /Human gate cleared/);

  const missingCard = await executeExportPage(html, COLORS, {
    shares: [{ index: 1, colors: COLORS, passphrase: "export pass", cardCode: "" }]
  });
  assert.equal(missingCard.output, "");
  assert.match(missingCard.status, /Prism Card is required/);

  const cards = await Promise.all([
    generatePrismCard({ label: "H1" }),
    generatePrismCard({ label: "H2" }),
    generatePrismCard({ label: "H3" })
  ]);
  const quorum = await encryptQuorumPacket("v4 quorum export", "Quorum Export", [
    { label: "One", colors: COLORS, passphrase: "p1", cardCode: cards[0].code },
    { label: "Two", colors: OTHER_COLORS, passphrase: "", cardCode: cards[1].code },
    { label: "Three", colors: THIRD_COLORS, passphrase: "p3", cardCode: cards[2].code }
  ], { threshold: 2, kdf: "pbkdf2", iterations: 600000 });
  const quorumHtml = buildExportPage(quorum);
  assert.ok(quorumHtml.includes(`data-share-index="3"`));
  assert.equal(quorumHtml.includes("2 of 3 humans required"), true);

  const quorumOk = await executeExportPage(quorumHtml, null, {
    shares: [
      { index: 1, colors: COLORS, passphrase: "p1", cardCode: cards[0].code },
      { index: 3, colors: THIRD_COLORS, passphrase: "p3", cardCode: cards[2].code }
    ]
  });
  assert.equal(quorumOk.output, "v4 quorum export");

  const quorumInsufficient = await executeExportPage(quorumHtml, null, {
    shares: [
      { index: 1, colors: COLORS, passphrase: "p1", cardCode: cards[0].code }
    ]
  });
  assert.equal(quorumInsufficient.output, "");
  assert.match(quorumInsufficient.status, /Not enough valid human shares/);
});

test("v4 packets are rejected by batch, migrate, rotate, and bare packet-array paths", async () => {
  const card = await generatePrismCard({ label: "Scope" });
  const packet = await encryptPacket("scope", "Scope", COLORS, {
    version: "v4",
    cardCode: card.code,
    kdf: "pbkdf2",
    iterations: 600000
  });

  assert.throws(() => resolvePacketCollection([packet]), /Only legacy v1 packet arrays are accepted/);
  await assert.rejects(buildBatchEnvelope([packet], "Batch", COLORS), /single-packet artifacts/);
  await assert.rejects(
    migrateCollection(packet, COLORS, { kdf: "pbkdf2", iterations: 600000 }),
    /not supported by migrate\/rotate/
  );
  await assert.rejects(
    rotateCollection(packet, COLORS, OTHER_COLORS, {
      cardCode: card.code,
      newPassphrase: "new",
      kdf: "pbkdf2",
      iterations: 600000
    }),
    /not supported by migrate\/rotate/
  );

  const v3Packet = await encryptPacket("v3 default", "V3 Default", COLORS, {
    kdf: "pbkdf2",
    iterations: 600000
  });
  assert.equal(v3Packet.version, TRI_COLOR_PACKET_VERSION);
  assert.equal(await decryptPacket(v3Packet, COLORS), "v3 default");
});
