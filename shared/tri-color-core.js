const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

export const TRI_COLOR_PACKET_VERSION = "tri-color-cipher/v1";
export const TRI_COLOR_BATCH_VERSION = "tri-color-cipher-batch/v1";
export const PBKDF2_ITERATIONS = 210000;
export const DEFAULT_SINGLE_TITLE = "PrismSeal Secret";
export const DEFAULT_BATCH_TITLE = "PrismSeal Batch";
export const DEFAULT_FILENAME_FALLBACK = "prismseal-secret";
export const DEFAULT_BATCH_DIRECTORY = "prismseal-batch";

function getCryptoOrThrow() {
  if (
    globalThis.crypto &&
    globalThis.crypto.subtle &&
    typeof globalThis.crypto.getRandomValues === "function"
  ) {
    return globalThis.crypto;
  }

  throw new Error("Current environment does not support the Web Crypto API.");
}

function toUint8Array(value) {
  if (value instanceof Uint8Array) {
    return value;
  }

  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }

  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }

  throw new TypeError("Expected a Uint8Array, ArrayBuffer, or typed array view.");
}

function buildPassword(canonicalColors, triSkeleton) {
  return "TriColorCipher:v1|" + canonicalColors.join("|") + "|" + triSkeleton;
}

function buildAdditionalAuthenticatedData(mixedColor, title) {
  return TEXT_ENCODER.encode("TriColorCipherAAD|" + mixedColor + "|" + title);
}

function createTriFingerprint(triSkeleton) {
  return triSkeleton.slice(0, 12) + "..." + triSkeleton.slice(-12);
}

function assertPacketShape(packet) {
  if (!packet || packet.version !== TRI_COLOR_PACKET_VERSION) {
    throw new Error("Unsupported or invalid tri-color packet.");
  }
}

export function ensureCryptoSupport() {
  return getCryptoOrThrow();
}

export function normalizeHex(value) {
  const trimmed = String(value || "").trim().replace(/^#/, "");

  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    return "#" + trimmed.split("").map((char) => char + char).join("").toUpperCase();
  }

  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return "#" + trimmed.toUpperCase();
  }

  throw new Error("Color codes must use #RGB or #RRGGBB format.");
}

export function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  const value = parseInt(normalized.slice(1), 16);

  return {
    hex: normalized,
    value,
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255
  };
}

export function rgbToHex(r, g, b) {
  return "#" + [r, g, b]
    .map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export function mixWithWhite(hex, ratio) {
  const { r, g, b } = hexToRgb(hex);

  return rgbToHex(
    Math.round(r + (255 - r) * ratio),
    Math.round(g + (255 - g) * ratio),
    Math.round(b + (255 - b) * ratio)
  );
}

export function mixWithBlack(hex, ratio) {
  const { r, g, b } = hexToRgb(hex);

  return rgbToHex(
    Math.round(r * (1 - ratio)),
    Math.round(g * (1 - ratio)),
    Math.round(b * (1 - ratio))
  );
}

export function mixThreeColors(colors) {
  const parsed = colors.map(hexToRgb);
  const sums = parsed.reduce((accumulator, color) => {
    accumulator.r += color.r;
    accumulator.g += color.g;
    accumulator.b += color.b;
    return accumulator;
  }, { r: 0, g: 0, b: 0 });

  return rgbToHex(
    Math.round(sums.r / parsed.length),
    Math.round(sums.g / parsed.length),
    Math.round(sums.b / parsed.length)
  );
}

export function canonicalizeColors(colors) {
  if (!Array.isArray(colors) || colors.length !== 3) {
    throw new Error("Exactly three original colors are required.");
  }

  const normalized = colors.map(normalizeHex);
  if (new Set(normalized).size !== 3) {
    throw new Error("The three original colors must all be different.");
  }

  return normalized
    .slice()
    .sort((left, right) => parseInt(left.slice(1), 16) - parseInt(right.slice(1), 16));
}

export function colorToTrits(hex) {
  return parseInt(normalizeHex(hex).slice(1), 16).toString(3).padStart(16, "0");
}

export function buildTriSkeleton(colors) {
  return canonicalizeColors(colors).map(colorToTrits).join("-");
}

export function formatTriSkeleton(triSkeleton) {
  return String(triSkeleton)
    .split("-")
    .map((segment, index) => "C" + (index + 1) + ": " + segment.match(/.{1,4}/g).join(" "))
    .join("\n");
}

export function resolveTheme(colors) {
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const mixedColor = mixThreeColors(canonical);
  const lightTone = mixWithWhite(mixedColor, 0.28);
  const darkTone = mixWithBlack(mixedColor, 0.5);

  return {
    canonical,
    triSkeleton,
    triFingerprint: createTriFingerprint(triSkeleton),
    mixedColor,
    lightTone,
    darkTone
  };
}

export function bytesToBase64(value) {
  const bytes = toUint8Array(value);

  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }

  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

export function base64ToBytes(base64) {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(String(base64 || ""), "base64"));
  }

  const binary = atob(String(base64 || ""));
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

export function safeJson(value) {
  return JSON.stringify(value, null, 2)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function sanitizeFilename(value, fallback = DEFAULT_FILENAME_FALLBACK) {
  const cleaned = String(value || "")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return cleaned.slice(0, 64) || fallback;
}

export function parseBatchLines(rawText) {
  return String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const delimiter = line.includes("|") ? "|" : (line.includes("::") ? "::" : null);

      if (!delimiter) {
        return {
          title: "",
          content: line,
          index
        };
      }

      const parts = line.split(delimiter);
      const title = parts.shift().trim();
      const content = parts.join(delimiter).trim();

      return {
        title,
        content,
        index
      };
    });
}

export async function deriveKey(colors, saltBytes, iterations, usages = ["encrypt", "decrypt"]) {
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const password = buildPassword(canonical, triSkeleton);
  const baseKey = await cryptoApi.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return cryptoApi.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toUint8Array(saltBytes),
      iterations,
      hash: "SHA-256"
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    usages
  );
}

export async function encryptPacket(plainText, title, colors) {
  const resolvedPlainText = String(plainText || "");
  if (!resolvedPlainText.trim()) {
    throw new Error("The plaintext content cannot be empty.");
  }

  const cryptoApi = getCryptoOrThrow();
  const theme = resolveTheme(colors);
  const resolvedTitle = String(title || "").trim() || DEFAULT_SINGLE_TITLE;
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(theme.canonical, salt, PBKDF2_ITERATIONS);
  const aad = buildAdditionalAuthenticatedData(theme.mixedColor, resolvedTitle);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    TEXT_ENCODER.encode(resolvedPlainText)
  );

  return {
    version: TRI_COLOR_PACKET_VERSION,
    title: resolvedTitle,
    createdAt: new Date().toISOString(),
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    mixedColor: theme.mixedColor,
    lightTone: theme.lightTone,
    darkTone: theme.darkTone,
    triFingerprint: theme.triFingerprint,
    cipherText: bytesToBase64(new Uint8Array(cipherBuffer))
  };
}

export async function decryptPacket(packet, colors) {
  assertPacketShape(packet);

  const cryptoApi = getCryptoOrThrow();
  const key = await deriveKey(colors, base64ToBytes(packet.salt), packet.iterations, ["decrypt"]);
  const aad = buildAdditionalAuthenticatedData(packet.mixedColor, packet.title);
  const plainBuffer = await cryptoApi.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: base64ToBytes(packet.iv),
      additionalData: aad
    },
    key,
    base64ToBytes(packet.cipherText)
  );

  return TEXT_DECODER.decode(plainBuffer);
}

export function buildBatchEnvelope(packets, prefix, triSkeleton, mixedColor) {
  return {
    version: TRI_COLOR_BATCH_VERSION,
    batchTitle: String(prefix || "").trim() || DEFAULT_BATCH_TITLE,
    createdAt: new Date().toISOString(),
    itemCount: packets.length,
    triFingerprint: createTriFingerprint(triSkeleton),
    mixedColor,
    packets
  };
}

export async function encryptBatchItems(items, prefix, colors) {
  const normalizedItems = Array.isArray(items) ? items : [];
  if (!normalizedItems.length) {
    throw new Error("Batch input cannot be empty.");
  }

  const theme = resolveTheme(colors);
  const resolvedPrefix = String(prefix || "").trim() || DEFAULT_BATCH_TITLE;
  const packets = [];

  for (const item of normalizedItems) {
    const resolvedContent = String(item.content || "");
    if (!resolvedContent.trim()) {
      throw new Error("Batch items cannot contain empty content.");
    }

    const fallbackTitle = resolvedPrefix + " " + String(item.index + 1).padStart(2, "0");
    const resolvedTitle = String(item.title || "").trim() || fallbackTitle;
    packets.push(await encryptPacket(resolvedContent, resolvedTitle, theme.canonical));
  }

  return buildBatchEnvelope(packets, resolvedPrefix, theme.triSkeleton, theme.mixedColor);
}

export async function encryptBatchText(rawText, prefix, colors) {
  return encryptBatchItems(parseBatchLines(rawText), prefix, colors);
}

export function extractPacketJsonFromHtml(htmlText) {
  const match = String(htmlText || "")
    .match(/<script id="tri-color-packet" type="application\/json">([\s\S]*?)<\/script>/i);

  return match ? match[1].trim() : "";
}

export function parseDecryptSource(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) {
    throw new Error("Provide packet JSON, batch JSON, or an exported HTML page.");
  }

  const embeddedJson = extractPacketJsonFromHtml(trimmed);
  return JSON.parse(embeddedJson || trimmed);
}

export function resolvePacketCollection(source) {
  if (Array.isArray(source)) {
    return {
      kind: "batch",
      packets: source
    };
  }

  if (source && source.version === TRI_COLOR_PACKET_VERSION) {
    return {
      kind: "single",
      packets: [source]
    };
  }

  if (
    source &&
    source.version === TRI_COLOR_BATCH_VERSION &&
    Array.isArray(source.packets)
  ) {
    return {
      kind: "batch",
      packets: source.packets,
      envelope: source
    };
  }

  throw new Error("Unsupported decrypt input. Expect a packet, batch envelope, or exported HTML page.");
}

export async function decryptCollection(source, colors) {
  const collection = resolvePacketCollection(source);
  const results = [];

  for (const packet of collection.packets) {
    results.push({
      title: packet.title,
      content: await decryptPacket(packet, colors)
    });
  }

  return {
    kind: collection.kind,
    envelope: collection.envelope || null,
    results,
    formatted: formatDecryptedResults(results, collection.kind)
  };
}

export function formatDecryptedResults(results, kind) {
  if (kind === "single" && results.length === 1) {
    return results[0].content;
  }

  return results
    .map((result, index) => {
      return [
        "[" + (index + 1) + "] " + result.title,
        result.content
      ].join("\n");
    })
    .join("\n\n----------------------------------------\n\n");
}

const crc32Table = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) ? (0xEDB88320 ^ (value >>> 1)) : (value >>> 1);
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let value = 0xFFFFFFFF;
  for (const byte of bytes) {
    value = crc32Table[(value ^ byte) & 0xFF] ^ (value >>> 8);
  }
  return (value ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;

  return { dosTime, dosDate };
}

function concatUint8Arrays(chunks) {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;

  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  return merged;
}

function encodeFileName(name) {
  return TEXT_ENCODER.encode(String(name || "").replace(/\\/g, "/"));
}

function makeLocalHeader(fileNameBytes, crcValue, size, dosTime, dosDate) {
  const header = new Uint8Array(30 + fileNameBytes.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x04034B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, dosTime, true);
  view.setUint16(12, dosDate, true);
  view.setUint32(14, crcValue, true);
  view.setUint32(18, size, true);
  view.setUint32(22, size, true);
  view.setUint16(26, fileNameBytes.length, true);
  view.setUint16(28, 0, true);
  header.set(fileNameBytes, 30);

  return header;
}

function makeCentralDirectoryHeader(fileNameBytes, crcValue, size, dosTime, dosDate, localOffset) {
  const header = new Uint8Array(46 + fileNameBytes.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x02014B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, dosTime, true);
  view.setUint16(14, dosDate, true);
  view.setUint32(16, crcValue, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, fileNameBytes.length, true);
  view.setUint16(30, 0, true);
  view.setUint16(32, 0, true);
  view.setUint16(34, 0, true);
  view.setUint16(36, 0, true);
  view.setUint32(38, 0, true);
  view.setUint32(42, localOffset, true);
  header.set(fileNameBytes, 46);

  return header;
}

function makeEndOfCentralDirectory(entryCount, centralDirectorySize, centralDirectoryOffset) {
  const footer = new Uint8Array(22);
  const view = new DataView(footer.buffer);

  view.setUint32(0, 0x06054B50, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, entryCount, true);
  view.setUint16(10, entryCount, true);
  view.setUint32(12, centralDirectorySize, true);
  view.setUint32(16, centralDirectoryOffset, true);
  view.setUint16(20, 0, true);

  return footer;
}

export function createZipBytes(entries) {
  const localChunks = [];
  const centralChunks = [];
  let localOffset = 0;

  for (const entry of entries) {
    const fileNameBytes = encodeFileName(entry.name);
    const contentBytes = typeof entry.content === "string"
      ? TEXT_ENCODER.encode(entry.content)
      : toUint8Array(entry.content);
    const checksum = crc32(contentBytes);
    const { dosTime, dosDate } = dosDateTime(entry.date || new Date());
    const localHeader = makeLocalHeader(fileNameBytes, checksum, contentBytes.length, dosTime, dosDate);
    const centralHeader = makeCentralDirectoryHeader(
      fileNameBytes,
      checksum,
      contentBytes.length,
      dosTime,
      dosDate,
      localOffset
    );

    localChunks.push(localHeader, contentBytes);
    centralChunks.push(centralHeader);
    localOffset += localHeader.length + contentBytes.length;
  }

  const centralDirectory = concatUint8Arrays(centralChunks);
  const localData = concatUint8Arrays(localChunks);
  const endRecord = makeEndOfCentralDirectory(entries.length, centralDirectory.length, localData.length);

  return concatUint8Arrays([localData, centralDirectory, endRecord]);
}

function buildStandaloneDecryptRuntimeSource() {
  return [
    "const packet = JSON.parse(document.getElementById(\"tri-color-packet\").textContent);",
    "const TEXT_ENCODER = new TextEncoder();",
    "const TEXT_DECODER = new TextDecoder();",
    "const TRI_COLOR_PACKET_VERSION = " + JSON.stringify(TRI_COLOR_PACKET_VERSION) + ";",
    getCryptoOrThrow.toString(),
    buildPassword.toString(),
    buildAdditionalAuthenticatedData.toString(),
    assertPacketShape.toString(),
    normalizeHex.toString(),
    canonicalizeColors.toString(),
    colorToTrits.toString(),
    buildTriSkeleton.toString(),
    toUint8Array.toString(),
    base64ToBytes.toString(),
    deriveKey.toString(),
    decryptPacket.toString(),
    [
      "document.getElementById(\"decryptButton\").addEventListener(\"click\", async () => {",
      "  const statusBox = document.getElementById(\"statusBox\");",
      "  const outputBox = document.getElementById(\"outputBox\");",
      "  outputBox.style.display = \"none\";",
      "  outputBox.textContent = \"\";",
      "  statusBox.className = \"status\";",
      "  try {",
      "    const colors = [",
      "      document.getElementById(\"colorOne\").value,",
      "      document.getElementById(\"colorTwo\").value,",
      "      document.getElementById(\"colorThree\").value",
      "    ];",
      "    const plainText = await decryptPacket(packet, colors);",
      "    statusBox.textContent = \"Decryption succeeded. The tri-color key set matches this page.\";",
      "    statusBox.classList.add(\"success\");",
      "    outputBox.style.display = \"block\";",
      "    outputBox.textContent = plainText;",
      "  } catch (error) {",
      "    statusBox.textContent = \"Decryption failed: \" + error.message;",
      "    statusBox.classList.add(\"error\");",
      "  }",
      "});"
    ].join("\n")
  ].join("\n\n");
}

const STANDALONE_DECRYPT_RUNTIME_SOURCE = buildStandaloneDecryptRuntimeSource();

export function buildExportPage(packet) {
  assertPacketShape(packet);

  const escapedTitle = escapeHtml(packet.title);
  const packetJson = safeJson(packet);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <style>
    :root {
      --mix: ${packet.mixedColor};
      --light: ${packet.lightTone};
      --dark: ${packet.darkTone};
      --text: #faf7f1;
      --muted: rgba(250, 247, 241, 0.78);
      --font-ui: "Aptos", "Segoe UI Variable", "Microsoft YaHei UI", "PingFang SC", sans-serif;
      --font-display: "Palatino Linotype", "Book Antiqua", "Songti SC", serif;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100%;
      font-family: var(--font-ui);
      color: var(--text);
      background:
        radial-gradient(circle at 12% 16%, rgba(255,255,255,0.16), transparent 22%),
        radial-gradient(circle at 82% 18%, rgba(255,255,255,0.1), transparent 26%),
        linear-gradient(135deg, var(--dark), var(--mix) 54%, var(--light));
    }
    body {
      display: grid;
      place-items: center;
      padding: 24px;
    }
    .sheet {
      width: min(980px, 100%);
      overflow: hidden;
      border-radius: 32px;
      border: 1px solid rgba(255,255,255,0.12);
      background: rgba(8, 14, 24, 0.34);
      backdrop-filter: blur(18px);
      box-shadow: 0 28px 90px rgba(0,0,0,0.28);
    }
    .wrap {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(320px, 380px);
      gap: 24px;
      padding: 28px;
    }
    .eyebrow,
    .brand-note {
      display: inline-flex;
      padding: 8px 12px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.05);
      color: var(--muted);
      font-size: 0.82rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    h1, h2 {
      margin: 0;
      line-height: 1.08;
    }
    h1 {
      margin-top: 16px;
      font-family: var(--font-display);
      font-size: clamp(2.2rem, 5vw, 4.4rem);
      max-width: 11ch;
    }
    p {
      margin: 0;
      color: var(--muted);
      line-height: 1.74;
    }
    .hero p {
      margin-top: 14px;
      max-width: 34ch;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      margin-top: 22px;
    }
    .fact,
    .panel,
    .status,
    .output {
      border-radius: 18px;
      border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.05);
    }
    .fact,
    .panel,
    .status,
    .output {
      padding: 14px 16px;
    }
    .fact strong {
      display: block;
      margin-bottom: 8px;
      font-size: 0.96rem;
    }
    .fact span {
      color: var(--muted);
      font-size: 0.9rem;
      word-break: break-word;
    }
    .panel {
      background: rgba(7, 12, 20, 0.42);
    }
    .panel h2 {
      font-size: 1.18rem;
    }
    .panel p {
      margin-top: 8px;
      margin-bottom: 16px;
    }
    .field {
      display: grid;
      gap: 8px;
      margin-bottom: 12px;
    }
    label {
      font-size: 0.92rem;
    }
    input {
      width: 100%;
      min-height: 48px;
      padding: 0 14px;
      border-radius: 16px;
      border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.06);
      color: var(--text);
      font: inherit;
      outline: none;
    }
    button {
      appearance: none;
      border: none;
      width: 100%;
      min-height: 48px;
      border-radius: 16px;
      font: inherit;
      font-weight: 700;
      color: #1b1207;
      cursor: pointer;
      background: linear-gradient(135deg, #ffe4bd, #efba70 55%, #cb8627);
      box-shadow: 0 12px 26px rgba(239, 186, 112, 0.24);
    }
    .status,
    .output {
      margin-top: 14px;
      line-height: 1.68;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .status.success {
      color: #a7ebc4;
      border-color: rgba(154,230,191,0.3);
      background: rgba(154,230,191,0.08);
    }
    .status.error {
      color: #ffb0ab;
      border-color: rgba(255,158,147,0.3);
      background: rgba(255,158,147,0.08);
    }
    .output {
      display: none;
      color: var(--text);
    }
    .meta {
      margin-top: 14px;
      color: rgba(250,247,241,0.58);
      font-size: 0.86rem;
      line-height: 1.68;
    }
    @media (max-width: 880px) {
      .wrap, .facts {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="wrap">
      <section class="hero">
        <div class="eyebrow">PrismSeal Export Page</div>
        <h1>${escapedTitle}</h1>
        <p>This page only reveals the mixed-color surface. To recover the original plaintext, enter the exact three original color codes used during encryption.</p>
        <div class="facts">
          <article class="fact">
            <strong>Mixed Color</strong>
            <span>${packet.mixedColor}</span>
          </article>
          <article class="fact">
            <strong>Created At</strong>
            <span>${packet.createdAt}</span>
          </article>
          <article class="fact">
            <strong>Tri Fingerprint</strong>
            <span>${packet.triFingerprint}</span>
          </article>
        </div>
      </section>

      <aside class="panel">
        <div class="brand-note">Order-Free Key</div>
        <h2>Enter the original three colors</h2>
        <p>The input order does not matter, but the color set must exactly match the one used during encryption.</p>
        <div class="field">
          <label for="colorOne">Color 1</label>
          <input id="colorOne" type="text" placeholder="#RRGGBB">
        </div>
        <div class="field">
          <label for="colorTwo">Color 2</label>
          <input id="colorTwo" type="text" placeholder="#RRGGBB">
        </div>
        <div class="field">
          <label for="colorThree">Color 3</label>
          <input id="colorThree" type="text" placeholder="#RRGGBB">
        </div>
        <button id="decryptButton" type="button">Decrypt page content</button>
        <div class="status" id="statusBox">Waiting for the original tri-color key set. This page stores ciphertext and the public mixed-color surface, not the original colors.</div>
        <div class="output" id="outputBox"></div>
        <div class="meta">If decryption fails, the most common cause is that one or more of the three color codes does not exactly match the original set.</div>
      </aside>
    </div>
  </div>

  <script id="tri-color-packet" type="application/json">${packetJson}</script>
  <script>
${STANDALONE_DECRYPT_RUNTIME_SOURCE}
  </script>
</body>
</html>`;
}

export function buildBatchExportEntries(envelope) {
  if (
    !envelope ||
    envelope.version !== TRI_COLOR_BATCH_VERSION ||
    !Array.isArray(envelope.packets)
  ) {
    throw new Error("Expected a valid tri-color batch envelope.");
  }

  const rootDirectory = sanitizeFilename(envelope.batchTitle, DEFAULT_BATCH_DIRECTORY);
  const entries = [
    {
      name: rootDirectory + "/batch-envelope.json",
      content: JSON.stringify(envelope, null, 2)
    }
  ];

  envelope.packets.forEach((packet, index) => {
    entries.push({
      name: rootDirectory + "/" +
        sanitizeFilename(
          String(index + 1).padStart(2, "0") + "-" + packet.title,
          "packet-" + (index + 1)
        ) +
        ".html",
      content: buildExportPage(packet)
    });
  });

  return entries;
}

export function buildBatchZipBytes(envelope) {
  return createZipBytes(buildBatchExportEntries(envelope));
}
