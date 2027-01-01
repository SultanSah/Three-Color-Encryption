import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  buildExportPage,
  encryptPacket,
  extractPacketJsonFromHtml
} from "../shared/tri-color-core.js";
import { COLORS, executeExportPage, extractScripts, shuffledColors } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

test("v2 export pages are self-contained and decrypt in a simulated browser", async () => {
  const packet = await encryptPacket("export page secret", "Export Title", COLORS);
  const html = buildExportPage(packet);

  assert.equal(extractScripts(html).length, 2);
  assert.ok(html.includes("Packet ID"));
  assert.ok(html.includes("tri-color-packet"));
  assert.equal(extractPacketJsonFromHtml(html), JSON.stringify(packet, null, 2).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026"));

  const result = await executeExportPage(html, shuffledColors());
  assert.equal(result.output, "export page secret");
  assert.match(result.status, /Decryption succeeded/);

  const wrong = await executeExportPage(html, ["#FF0033", "#00C853", "#2979FE"]);
  assert.equal(wrong.output, "");
  assert.match(wrong.status, /Decryption failed/);
});

test("legacy v1 export pages still decrypt and carry an explicit warning", async () => {
  const packet = await encryptPacket("legacy export", "Legacy Export", COLORS, { version: "v1" });
  const html = buildExportPage(packet);

  assert.ok(html.includes("Legacy v1 packet"));
  assert.ok(html.includes("Tri Fingerprint"));
  const result = await executeExportPage(html, shuffledColors());
  assert.equal(result.output, "legacy export");
  assert.match(result.status, /Decryption succeeded/);
});

test("export page escapes titles and never turns packet metadata into markup", async () => {
  const hostileTitle = "</script><script>globalThis.__xss=1</script><img src=x onerror=alert(1)>";
  const packet = await encryptPacket("safe body", hostileTitle, COLORS);
  const html = buildExportPage(packet);

  assert.equal((html.match(/<script\b/g) || []).length, 2);
  assert.equal(html.includes("<img src=x"), false);
  assert.equal(html.includes("globalThis.__xss=1</script>"), false);
  assert.ok(html.includes("&lt;/script&gt;"));

  const result = await executeExportPage(html, COLORS);
  assert.equal(result.output, "safe body");
  assert.equal(result.status.includes("Decryption succeeded"), true);
});

test("buildExportPage rejects unvalidated metadata instead of injecting CSS or HTML", async () => {
  const v2 = await encryptPacket("body", "Title", COLORS);
  assert.throws(
    () => buildExportPage({ ...v2, mixedColor: "#000000;}</style><script>globalThis.__xss=1</script><style>" }),
    /mixedColor/
  );
  assert.throws(
    () => buildExportPage({ ...v2, createdAt: "<img src=x onerror=alert(1)>" }),
    /createdAt/
  );
  assert.throws(
    () => buildExportPage({ ...v2, lightTone: "red" }),
    /lightTone/
  );
  assert.throws(
    () => buildExportPage({ ...v2, packetId: "<script>" }),
    /packetId/
  );
  assert.throws(() => buildExportPage(null), /JSON object/);

  const v1 = await encryptPacket("body", "Title", COLORS, { version: "v1" });
  assert.throws(
    () => buildExportPage({ ...v1, triFingerprint: "</span><script>alert(1)</script>" }),
    /triFingerprint/
  );
  assert.throws(
    () => buildExportPage({ ...v1, mixedColor: "red" }),
    /mixedColor/
  );
});
