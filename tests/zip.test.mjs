import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  buildBatchEnvelope,
  buildBatchExportEntries,
  buildBatchZipBytes,
  createZipBytes,
  encryptBatchText,
  encryptPacket,
  sanitizeFilename
} from "../shared/tri-color-core.js";
import { COLORS } from "./helpers.mjs";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

function parseZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = bytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  const entryCount = view.getUint16(eocdOffset + 10, true);
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  const entries = [];
  let cursor = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    assert.equal(view.getUint32(cursor, true), 0x02014b50);
    const centralFlags = view.getUint16(cursor + 8, true);
    const crc = view.getUint32(cursor + 16, true);
    const size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    assert.equal(view.getUint32(localOffset, true), 0x04034b50);
    const localFlags = view.getUint16(localOffset + 6, true);
    const localMethod = view.getUint16(localOffset + 8, true);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    entries.push({
      name,
      size,
      crc,
      centralFlags,
      localFlags,
      localMethod,
      content: bytes.subarray(dataStart, dataStart + size)
    });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  assert.equal(cursor, centralOffset + centralSize);
  return entries;
}

test("sanitizeFilename neutralizes traversal, Windows device names, and empty input", () => {
  assert.equal(sanitizeFilename(".."), "prismseal-secret");
  assert.equal(sanitizeFilename("..."), "prismseal-secret");
  assert.equal(sanitizeFilename("../evil"), "evil");
  assert.equal(sanitizeFilename("/etc/passwd"), "etc-passwd");
  assert.equal(sanitizeFilename("a/b\\c"), "a-b-c");
  assert.equal(sanitizeFilename("CON"), "_CON");
  assert.equal(sanitizeFilename("nul.txt"), "_nul.txt");
  assert.equal(sanitizeFilename("  report.  "), "report");
  assert.equal(sanitizeFilename("机密 报告", "fallback"), "机密-报告");
  assert.equal(sanitizeFilename("", "fallback"), "fallback");
});

test("batch entries never escape the batch directory even with hostile titles", async () => {
  const packets = [
    await encryptPacket("one", "../../outside", COLORS),
    await encryptPacket("two", "CON", COLORS)
  ];
  const envelope = await buildBatchEnvelope(packets, "..", COLORS);
  const entries = buildBatchExportEntries(envelope);

  assert.ok(entries.length === 3);
  for (const entry of entries) {
    assert.equal(entry.name.startsWith("/"), false);
    assert.equal(entry.name.split("/").includes(".."), false);
    assert.equal(entry.name.split("/").includes("."), false);
    assert.equal(entry.name.includes("\\"), false);
  }
  assert.equal(entries[0].name, "prismseal-batch/batch-envelope.json");
  assert.match(entries[1].name, /^prismseal-batch\/01-/);
  assert.match(entries[2].name, /^prismseal-batch\/02-/);
});

test("ZIP output is valid, UTF-8 flagged, and preserves file contents", async () => {
  const envelope = await encryptBatchText("第一项 | 内容一\nSecond | content two", "批次 导出", COLORS);
  const entries = buildBatchExportEntries(envelope);
  const zip = buildBatchZipBytes(envelope);
  const parsed = parseZip(zip);

  assert.equal(parsed.length, entries.length);
  for (const entry of parsed) {
    assert.equal(entry.localFlags & 0x0800, 0x0800);
    assert.equal(entry.centralFlags & 0x0800, 0x0800);
    assert.equal(entry.localMethod, 0);
  }
  assert.equal(parsed[0].name, "批次-导出/batch-envelope.json");
  assert.ok(parsed.some((entry) => entry.name.endsWith("01-第一项.html")));
  assert.ok(parsed.some((entry) => entry.name.endsWith("02-Second.html")));
  assert.equal(Buffer.from(parsed[0].content).toString("utf8"), JSON.stringify(envelope, null, 2));
  assert.ok(Buffer.from(parsed[1].content).toString("utf8").includes("PrismSeal Export Page"));
});

test("createZipBytes rejects traversal entries and absolute paths", () => {
  for (const name of ["../evil.txt", "/absolute.txt", "a/../b.txt", "a//b.txt", "a/./b.txt", ""]) {
    assert.throws(() => createZipBytes([{ name, content: "x" }]), /Unsafe ZIP entry path/);
  }
});
