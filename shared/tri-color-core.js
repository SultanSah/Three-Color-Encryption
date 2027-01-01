import { argon2idAsync } from "../vendor/noble-hashes/argon2.js";
import { ARGON2_RUNTIME_SOURCE } from "./argon2-runtime.js";

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

export const TRI_COLOR_PACKET_VERSION_V1 = "tri-color-cipher/v1";
export const TRI_COLOR_PACKET_VERSION_V2 = "tri-color-cipher/v2";
export const TRI_COLOR_PACKET_VERSION = "tri-color-cipher/v3";
export const TRI_COLOR_BATCH_VERSION_V1 = "tri-color-cipher-batch/v1";
export const TRI_COLOR_BATCH_VERSION_V2 = "tri-color-cipher-batch/v2";
export const TRI_COLOR_BATCH_VERSION = "tri-color-cipher-batch/v3";
export const TRI_COLOR_FILE_VERSION_V2 = "tri-color-file/v2";
export const TRI_COLOR_FILE_VERSION = "tri-color-file/v3";
export const PBKDF2_ITERATIONS_V1 = 210000;
export const PBKDF2_ITERATIONS_V2 = 600000;
export const PBKDF2_ITERATIONS = PBKDF2_ITERATIONS_V2;
export const MIN_PBKDF2_ITERATIONS_V1 = 100000;
export const MAX_PBKDF2_ITERATIONS = 2000000;
export const MAX_PACKET_TITLE_LENGTH = 512;
export const MAX_LEGACY_TITLE_LENGTH = 4096;
export const MAX_PACKET_BYTES = 64 * 1024 * 1024;
export const MAX_SOURCE_BYTES = 100 * 1024 * 1024;
export const MAX_BATCH_ITEMS = 50;
export const MAX_BATCH_TOTAL_ITERATIONS = 32000000;
export const BATCH_MAC_ITERATIONS = PBKDF2_ITERATIONS_V2;
export const MAX_LEGACY_BATCH_ITEMS = 200;
export const MAX_LEGACY_BATCH_TOTAL_ITERATIONS = 50000000;
export const MAX_ENVELOPE_ARRAY_PACKETS = MAX_LEGACY_BATCH_ITEMS;
export const MAX_ENVELOPE_ARRAY_ARGON2_WORK = 200000000;
export const MAX_ENVELOPE_ARRAY_PBKDF2_WORK = 450000000;
export const MAX_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_FILE_CONTAINER_BYTES = MAX_FILE_BYTES + 64 * 1024;
export const MAX_FILE_METADATA_BYTES = 16 * 1024;
export const ARGON2_MEMORY_KIB = 19456;
export const ARGON2_ITERATIONS = 2;
export const ARGON2_PARALLELISM = 1;
export const ARGON2_MIN_MEMORY_KIB = 19456;
export const ARGON2_MAX_MEMORY_KIB = 262144;
export const ARGON2_MIN_ITERATIONS = 2;
export const ARGON2_MAX_ITERATIONS = 10;
export const ARGON2_MAX_PARALLELISM = 4;
export const MAX_V3_BATCH_ITEMS = 20;
export const MAX_V3_BATCH_ARGON2_WORK = 1000000;
export const DEFAULT_FILE_CHUNK_SIZE = 1024 * 1024;
export const MIN_FILE_CHUNK_SIZE = 64 * 1024;
export const MAX_FILE_CHUNK_SIZE = 4 * 1024 * 1024;
export const MAX_STREAM_FILE_BYTES = 16 * 1024 * 1024 * 1024;
export const MAX_FILE_CHUNKS = 16384;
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

function buildPassword(canonicalColors, triSkeleton, version = TRI_COLOR_PACKET_VERSION_V2) {
  if (version === TRI_COLOR_PACKET_VERSION_V1) {
    return "TriColorCipher:v1|" + canonicalColors.join("|") + "|" + triSkeleton;
  }

  if (version === TRI_COLOR_PACKET_VERSION_V2) {
    return "PrismSeal:v2|" + canonicalColors.join("|") + "|" + triSkeleton;
  }

  throw new Error("Unsupported tri-color packet version.");
}

function buildAdditionalAuthenticatedData(mixedColor, title) {
  return TEXT_ENCODER.encode("TriColorCipherAAD|" + mixedColor + "|" + title);
}

function buildV2AuthenticatedData(fields) {
  return TEXT_ENCODER.encode(JSON.stringify(["PrismSealAAD", "v2", ...fields]));
}

function buildV3AuthenticatedData(context, fields) {
  return TEXT_ENCODER.encode(JSON.stringify(["PrismSealAAD", "v3", context, ...fields]));
}

export function normalizePassphrase(value) {
  if (value === undefined || value === null) {
    return "";
  }
  if (typeof value !== "string") {
    throw new Error("Passphrase must be a string.");
  }
  const normalized = value.normalize("NFC");
  if (normalized.length > 1024) {
    throw new Error("Passphrase is too long (maximum 1024 characters).");
  }
  return normalized;
}

function buildV3KeyMaterial(canonicalColors, triSkeleton, passphrase) {
  return JSON.stringify([
    "PrismSeal:key-material",
    "v3",
    ...canonicalColors,
    triSkeleton,
    normalizePassphrase(passphrase)
  ]);
}

function resolveV3KdfConfig(options = {}) {
  const requested = String(options.kdf || "argon2id").trim().toLowerCase();
  if (requested === "argon2id" || requested === "argon2") {
    const memoryKiB = options.memoryKiB === undefined ? ARGON2_MEMORY_KIB : options.memoryKiB;
    const iterations = options.iterations === undefined ? ARGON2_ITERATIONS : options.iterations;
    const parallelism = options.parallelism === undefined ? ARGON2_PARALLELISM : options.parallelism;
    requireIntegerInRange(memoryKiB, "Argon2 memoryKiB", ARGON2_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB);
    requireIntegerInRange(iterations, "Argon2 iterations", ARGON2_MIN_ITERATIONS, ARGON2_MAX_ITERATIONS);
    requireIntegerInRange(parallelism, "Argon2 parallelism", 1, ARGON2_MAX_PARALLELISM);
    if (memoryKiB < 8 * parallelism) {
      throw new Error("Argon2 memoryKiB must be at least 8 * parallelism.");
    }
    return { name: "argon2id", memoryKiB, iterations, parallelism };
  }
  if (requested === "pbkdf2" || requested === "pbkdf2-sha256") {
    const iterations = options.iterations === undefined ? PBKDF2_ITERATIONS_V2 : options.iterations;
    requireIntegerInRange(iterations, "PBKDF2 iterations", PBKDF2_ITERATIONS_V2, MAX_PBKDF2_ITERATIONS);
    return { name: "pbkdf2-sha256", iterations };
  }
  throw new Error("Unsupported KDF: " + options.kdf);
}

function validateV3Kdf(kdf) {
  requirePlainObject(kdf, "Packet kdf");
  const salt = requireBase64Field(kdf.salt, "KDF salt", 32, 32);

  if (kdf.name === "argon2id") {
    const memoryKiB = requireIntegerInRange(
      kdf.memoryKiB,
      "KDF memoryKiB",
      ARGON2_MIN_MEMORY_KIB,
      ARGON2_MAX_MEMORY_KIB
    );
    const iterations = requireIntegerInRange(
      kdf.iterations,
      "KDF iterations",
      ARGON2_MIN_ITERATIONS,
      ARGON2_MAX_ITERATIONS
    );
    const parallelism = requireIntegerInRange(
      kdf.parallelism,
      "KDF parallelism",
      1,
      ARGON2_MAX_PARALLELISM
    );
    if (memoryKiB < 8 * parallelism) {
      throw new Error("KDF memoryKiB must be at least 8 * parallelism.");
    }
    return { name: "argon2id", salt, memoryKiB, iterations, parallelism };
  }

  if (kdf.name === "pbkdf2-sha256") {
    const iterations = requireIntegerInRange(
      kdf.iterations,
      "KDF iterations",
      PBKDF2_ITERATIONS_V2,
      MAX_PBKDF2_ITERATIONS
    );
    return { name: "pbkdf2-sha256", salt, iterations };
  }

  throw new Error("Unsupported KDF: " + String(kdf.name));
}

function v3KdfPolicyKey(kdf) {
  return kdf.name === "argon2id"
    ? "argon2id|" + kdf.memoryKiB + "|" + kdf.iterations + "|" + kdf.parallelism
    : "pbkdf2-sha256|" + kdf.iterations;
}

function v3KdfAadFields(kdf) {
  return kdf.name === "argon2id"
    ? [kdf.name, kdf.salt, kdf.memoryKiB, kdf.iterations, kdf.parallelism, null]
    : [kdf.name, kdf.salt, null, kdf.iterations, null, null];
}

function v3PacketAadFields(packet) {
  return [
    TRI_COLOR_PACKET_VERSION,
    ...v3KdfAadFields(packet.kdf),
    packet.hasPassphrase,
    packet.title,
    packet.createdAt,
    packet.mixedColor,
    packet.packetId,
    packet.iv
  ];
}

function createTriFingerprint(triSkeleton) {
  return triSkeleton.slice(0, 12) + "..." + triSkeleton.slice(-12);
}

function bytesToHex(bytes) {
  return Array.from(toUint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function requirePlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(label + " must be a JSON object.");
  }
}

function requireString(value, label, maxLength) {
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength) {
    throw new Error(label + " must be a non-empty string of at most " + maxLength + " characters.");
  }
  return value;
}

function requireIsoDate(value, label) {
  if (typeof value !== "string" || value.length > 64 || Number.isNaN(Date.parse(value))) {
    throw new Error(label + " must be an ISO-8601 date string.");
  }
  return value;
}

function requireHexColor(value, label) {
  if (typeof value !== "string" || !/^#[0-9A-F]{6}$/.test(value)) {
    throw new Error(label + " must be an uppercase #RRGGBB color.");
  }
  return value;
}

function requireIntegerInRange(value, label, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(label + " must be an integer between " + minimum + " and " + maximum + ".");
  }
  return value;
}

function requireBase64Field(value, label, minBytes, maxBytes) {
  let decoded;
  try {
    decoded = base64ToBytes(value);
  } catch (_) {
    throw new Error(label + " must be valid base64.");
  }

  if (decoded.length < minBytes || decoded.length > maxBytes) {
    throw new Error(label + " has an invalid byte length.");
  }

  return String(value);
}

export function validatePacket(packet) {
  requirePlainObject(packet, "Packet");

  if (packet.version === TRI_COLOR_PACKET_VERSION_V1) {
    return {
      version: packet.version,
      title: requireString(packet.title, "Packet title", MAX_LEGACY_TITLE_LENGTH),
      createdAt: requireIsoDate(packet.createdAt, "Packet createdAt"),
      iterations: requireIntegerInRange(
        packet.iterations,
        "Packet iterations",
        MIN_PBKDF2_ITERATIONS_V1,
        MAX_PBKDF2_ITERATIONS
      ),
      salt: requireBase64Field(packet.salt, "Packet salt", 16, 16),
      iv: requireBase64Field(packet.iv, "Packet iv", 12, 12),
      mixedColor: requireHexColor(packet.mixedColor, "Packet mixedColor"),
      lightTone: requireHexColor(packet.lightTone, "Packet lightTone"),
      darkTone: requireHexColor(packet.darkTone, "Packet darkTone"),
      triFingerprint: (() => {
        if (typeof packet.triFingerprint !== "string" || !/^[0-2]{12}\.\.\.[0-2]{12}$/.test(packet.triFingerprint)) {
          throw new Error("Packet triFingerprint has an invalid format.");
        }
        return packet.triFingerprint;
      })(),
      cipherText: requireBase64Field(packet.cipherText, "Packet cipherText", 16, MAX_PACKET_BYTES)
    };
  }

  if (packet.version === TRI_COLOR_PACKET_VERSION_V2) {
    return {
      version: packet.version,
      title: requireString(packet.title, "Packet title", MAX_PACKET_TITLE_LENGTH),
      createdAt: requireIsoDate(packet.createdAt, "Packet createdAt"),
      iterations: requireIntegerInRange(
        packet.iterations,
        "Packet iterations",
        PBKDF2_ITERATIONS_V2,
        MAX_PBKDF2_ITERATIONS
      ),
      salt: requireBase64Field(packet.salt, "Packet salt", 32, 32),
      iv: requireBase64Field(packet.iv, "Packet iv", 12, 12),
      mixedColor: requireHexColor(packet.mixedColor, "Packet mixedColor"),
      lightTone: requireHexColor(packet.lightTone, "Packet lightTone"),
      darkTone: requireHexColor(packet.darkTone, "Packet darkTone"),
      packetId: (() => {
        if (typeof packet.packetId !== "string" || !/^[0-9a-f]{16}$/.test(packet.packetId)) {
          throw new Error("Packet packetId has an invalid format.");
        }
        return packet.packetId;
      })(),
      cipherText: requireBase64Field(packet.cipherText, "Packet cipherText", 16, MAX_PACKET_BYTES)
    };
  }

  if (packet.version === TRI_COLOR_PACKET_VERSION) {
    return {
      version: packet.version,
      title: requireString(packet.title, "Packet title", MAX_PACKET_TITLE_LENGTH),
      createdAt: requireIsoDate(packet.createdAt, "Packet createdAt"),
      kdf: validateV3Kdf(packet.kdf),
      hasPassphrase: (() => {
        if (typeof packet.hasPassphrase !== "boolean") {
          throw new Error("Packet hasPassphrase must be a boolean.");
        }
        return packet.hasPassphrase;
      })(),
      iv: requireBase64Field(packet.iv, "Packet iv", 12, 12),
      mixedColor: requireHexColor(packet.mixedColor, "Packet mixedColor"),
      lightTone: requireHexColor(packet.lightTone, "Packet lightTone"),
      darkTone: requireHexColor(packet.darkTone, "Packet darkTone"),
      packetId: (() => {
        if (typeof packet.packetId !== "string" || !/^[0-9a-f]{16}$/.test(packet.packetId)) {
          throw new Error("Packet packetId has an invalid format.");
        }
        return packet.packetId;
      })(),
      cipherText: requireBase64Field(packet.cipherText, "Packet cipherText", 16, MAX_PACKET_BYTES)
    };
  }

  throw new Error("Unsupported or invalid tri-color packet.");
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
  const text = String(base64 ?? "");
  if (!text || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) {
    throw new Error("Invalid base64 data.");
  }

  if (typeof atob === "function") {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);

    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }

    return bytes;
  }

  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(text, "base64"));
  }

  throw new Error("Current environment cannot decode base64.");
}

export function safeJson(value) {
  return JSON.stringify(value, null, 2)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeFilename(value, fallback = DEFAULT_FILENAME_FALLBACK) {
  let cleaned = String(value ?? "")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
    .replace(/\.{2,}/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "")
    .replace(/\.+$/, "")
    .replace(/^-+|-+$/g, "");

  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(cleaned)) {
    cleaned = "_" + cleaned;
  }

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

async function deriveLegacyKey(colors, saltBytes, iterations, usages) {
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const password = buildPassword(canonical, triSkeleton, TRI_COLOR_PACKET_VERSION_V1);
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

async function deriveRawKeyV2(colors, saltBytes, iterations) {
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const password = buildPassword(canonical, triSkeleton, TRI_COLOR_PACKET_VERSION_V2);
  const baseKey = await cryptoApi.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toUint8Array(saltBytes),
      iterations,
      hash: "SHA-256"
    },
    baseKey,
    256
  );

  return new Uint8Array(bits);
}

async function importRawAesKeyV2(rawKeyBytes, usages) {
  return getCryptoOrThrow().subtle.importKey(
    "raw",
    toUint8Array(rawKeyBytes),
    { name: "AES-GCM" },
    false,
    usages
  );
}

export async function deriveKey(
  colors,
  saltBytes,
  iterations,
  usages = ["encrypt", "decrypt"],
  version = TRI_COLOR_PACKET_VERSION_V2
) {
  if (version === TRI_COLOR_PACKET_VERSION_V1) {
    return deriveLegacyKey(colors, saltBytes, iterations, usages);
  }

  if (version === TRI_COLOR_PACKET_VERSION_V2) {
    const rawKey = await deriveRawKeyV2(colors, saltBytes, iterations);
    return importRawAesKeyV2(rawKey, usages);
  }

  throw new Error("Unsupported tri-color packet version.");
}

async function deriveV2Surface(rawKeyBytes, saltBytes, ivBytes) {
  const cryptoApi = getCryptoOrThrow();
  const material = new Uint8Array([
    ...TEXT_ENCODER.encode("PrismSeal:v2:surface|"),
    ...toUint8Array(rawKeyBytes),
    ...TEXT_ENCODER.encode("|"),
    ...toUint8Array(saltBytes),
    ...TEXT_ENCODER.encode("|"),
    ...toUint8Array(ivBytes)
  ]);
  const digest = new Uint8Array(await cryptoApi.subtle.digest("SHA-256", material));
  const mixedColor = rgbToHex(
    48 + (digest[0] % 112),
    48 + (digest[1] % 112),
    48 + (digest[2] % 112)
  );

  return {
    mixedColor,
    lightTone: mixWithWhite(mixedColor, 0.28),
    darkTone: mixWithBlack(mixedColor, 0.5)
  };
}

async function deriveV2PacketId(saltBytes, ivBytes) {
  const digest = new Uint8Array(
    await getCryptoOrThrow().subtle.digest(
      "SHA-256",
      TEXT_ENCODER.encode(
        "PrismSeal:v2:packet-id|" + bytesToBase64(saltBytes) + "|" + bytesToBase64(ivBytes)
      )
    )
  );
  return bytesToHex(digest).slice(0, 16);
}

async function deriveV3RawKey(colors, kdf, passphrase) {
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const material = buildV3KeyMaterial(canonical, triSkeleton, passphrase);
  const salt = base64ToBytes(kdf.salt);

  if (kdf.name === "argon2id") {
    const result = await argon2idAsync(TEXT_ENCODER.encode(material), salt, {
      m: kdf.memoryKiB,
      t: kdf.iterations,
      p: kdf.parallelism,
      dkLen: 32
    });
    return new Uint8Array(result);
  }

  const cryptoApi = getCryptoOrThrow();
  const baseKey = await cryptoApi.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(material),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: kdf.iterations,
      hash: "SHA-256"
    },
    baseKey,
    256
  );
  return new Uint8Array(bits);
}

async function deriveV3Surface(rawKeyBytes, saltBytes, ivBytes) {
  const cryptoApi = getCryptoOrThrow();
  const material = new Uint8Array([
    ...TEXT_ENCODER.encode("PrismSeal:v3:surface|"),
    ...toUint8Array(rawKeyBytes),
    ...TEXT_ENCODER.encode("|"),
    ...toUint8Array(saltBytes),
    ...TEXT_ENCODER.encode("|"),
    ...toUint8Array(ivBytes)
  ]);
  const digest = new Uint8Array(await cryptoApi.subtle.digest("SHA-256", material));
  const mixedColor = rgbToHex(
    48 + (digest[0] % 112),
    48 + (digest[1] % 112),
    48 + (digest[2] % 112)
  );
  return {
    mixedColor,
    lightTone: mixWithWhite(mixedColor, 0.28),
    darkTone: mixWithBlack(mixedColor, 0.5)
  };
}

async function deriveV3PacketId(saltBytes, ivBytes) {
  const digest = new Uint8Array(
    await getCryptoOrThrow().subtle.digest(
      "SHA-256",
      TEXT_ENCODER.encode(
        "PrismSeal:v3:packet-id|" + bytesToBase64(saltBytes) + "|" + bytesToBase64(ivBytes)
      )
    )
  );
  return bytesToHex(digest).slice(0, 16);
}

function assertBatchWorkBudget(packets, extraIterations = 0, maxTotal = MAX_BATCH_TOTAL_ITERATIONS) {
  const total = packets.reduce((sum, packet) => sum + packet.iterations, 0) + extraIterations;
  if (!Number.isFinite(total) || total > maxTotal) {
    throw new Error(
      "Batch exceeds the combined PBKDF2 work budget of " + maxTotal + " iterations."
    );
  }
}

function assertV3BatchWorkBudget(packets) {
  if (!packets.length) {
    return;
  }
  const kdf = packets[0].kdf;
  if (kdf.name === "argon2id") {
    const total = packets.reduce(
      (sum, packet) => sum + packet.kdf.memoryKiB * packet.kdf.iterations,
      0
    );
    if (!Number.isFinite(total) || total > MAX_V3_BATCH_ARGON2_WORK) {
      throw new Error(
        "Batch exceeds the v3 Argon2id work budget of " + MAX_V3_BATCH_ARGON2_WORK + " KiB-iterations."
      );
    }
    return;
  }
  const total = packets.reduce((sum, packet) => sum + packet.kdf.iterations, 0) + BATCH_MAC_ITERATIONS;
  if (!Number.isFinite(total) || total > MAX_BATCH_TOTAL_ITERATIONS) {
    throw new Error(
      "Batch exceeds the combined PBKDF2 work budget of " + MAX_BATCH_TOTAL_ITERATIONS + " iterations."
    );
  }
}

async function deriveBatchMacKeyV2(colors, saltBytes) {
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const password = "PrismSeal:v2:batch-mac|" + canonical.join("|") + "|" + triSkeleton;
  const baseKey = await cryptoApi.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toUint8Array(saltBytes),
      iterations: BATCH_MAC_ITERATIONS,
      hash: "SHA-256"
    },
    baseKey,
    256
  );
  return cryptoApi.subtle.importKey(
    "raw",
    bits,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function buildBatchMacPayloadV2(envelope) {
  return TEXT_ENCODER.encode(JSON.stringify([
    "PrismSealBatchMAC",
    "v2",
    envelope.batchTitle,
    envelope.createdAt,
    envelope.itemCount,
    envelope.batchId,
    envelope.packets.map((packet) => packet.packetId)
  ]));
}

async function deriveBatchMacKeyV3(colors, saltBytes, passphrase) {
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const triSkeleton = buildTriSkeleton(canonical);
  const password = JSON.stringify([
    "PrismSeal:v3:batch-mac",
    ...canonical,
    triSkeleton,
    normalizePassphrase(passphrase)
  ]);
  const baseKey = await cryptoApi.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toUint8Array(saltBytes),
      iterations: BATCH_MAC_ITERATIONS,
      hash: "SHA-256"
    },
    baseKey,
    256
  );
  return cryptoApi.subtle.importKey(
    "raw",
    bits,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function buildBatchMacPayloadV3(envelope) {
  const firstPacket = envelope.packets[0];
  return TEXT_ENCODER.encode(JSON.stringify([
    "PrismSealBatchMAC",
    "v3",
    envelope.batchTitle,
    envelope.createdAt,
    envelope.itemCount,
    envelope.batchId,
    v3KdfPolicyKey(firstPacket.kdf),
    firstPacket.hasPassphrase,
    envelope.packets.map((packet) => packet.packetId)
  ]));
}

async function signBatchEnvelope(envelope, colors, passphrase = "") {
  const cryptoApi = getCryptoOrThrow();
  const batchSalt = cryptoApi.getRandomValues(new Uint8Array(32));
  const isV3 = envelope.version === TRI_COLOR_BATCH_VERSION;
  const key = isV3
    ? await deriveBatchMacKeyV3(colors, batchSalt, passphrase)
    : await deriveBatchMacKeyV2(colors, batchSalt);
  const payload = isV3 ? buildBatchMacPayloadV3(envelope) : buildBatchMacPayloadV2(envelope);
  const signature = await cryptoApi.subtle.sign("HMAC", key, payload);
  return {
    batchSalt: bytesToBase64(batchSalt),
    batchMac: bytesToBase64(new Uint8Array(signature))
  };
}

async function verifyBatchEnvelopeMac(envelope, colors, passphrase = "") {
  try {
    const isV3 = envelope.version === TRI_COLOR_BATCH_VERSION;
    const effectivePassphrase = isV3 && envelope.packets[0] && envelope.packets[0].hasPassphrase
      ? passphrase
      : "";
    const key = isV3
      ? await deriveBatchMacKeyV3(colors, base64ToBytes(envelope.batchSalt), effectivePassphrase)
      : await deriveBatchMacKeyV2(colors, base64ToBytes(envelope.batchSalt));
    return await getCryptoOrThrow().subtle.verify(
      "HMAC",
      key,
      base64ToBytes(envelope.batchMac),
      isV3 ? buildBatchMacPayloadV3(envelope) : buildBatchMacPayloadV2(envelope)
    );
  } catch (_) {
    return false;
  }
}

async function encryptPacketV1(plainText, title, colors) {
  const resolvedPlainText = String(plainText || "");
  if (!resolvedPlainText.trim()) {
    throw new Error("The plaintext content cannot be empty.");
  }
  if (TEXT_ENCODER.encode(resolvedPlainText).length > MAX_PACKET_BYTES - 16) {
    throw new Error("The plaintext exceeds the packet size limit.");
  }

  const cryptoApi = getCryptoOrThrow();
  const theme = resolveTheme(colors);
  const resolvedTitle = String(title || "").trim() || DEFAULT_SINGLE_TITLE;
  requireString(resolvedTitle, "Packet title", MAX_LEGACY_TITLE_LENGTH);
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(theme.canonical, salt, PBKDF2_ITERATIONS_V1, ["encrypt", "decrypt"], TRI_COLOR_PACKET_VERSION_V1);
  const aad = buildAdditionalAuthenticatedData(theme.mixedColor, resolvedTitle);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    TEXT_ENCODER.encode(resolvedPlainText)
  );

  return {
    version: TRI_COLOR_PACKET_VERSION_V1,
    title: resolvedTitle,
    createdAt: new Date().toISOString(),
    iterations: PBKDF2_ITERATIONS_V1,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    mixedColor: theme.mixedColor,
    lightTone: theme.lightTone,
    darkTone: theme.darkTone,
    triFingerprint: theme.triFingerprint,
    cipherText: bytesToBase64(new Uint8Array(cipherBuffer))
  };
}

async function encryptPacketV2(plainText, title, colors, iterations = PBKDF2_ITERATIONS_V2) {
  const resolvedPlainText = String(plainText ?? "");
  if (!resolvedPlainText.trim()) {
    throw new Error("The plaintext content cannot be empty.");
  }
  if (TEXT_ENCODER.encode(resolvedPlainText).length > MAX_PACKET_BYTES - 16) {
    throw new Error("The plaintext exceeds the packet size limit.");
  }

  const resolvedTitle = String(title ?? "").trim() || DEFAULT_SINGLE_TITLE;
  requireString(resolvedTitle, "Packet title", MAX_PACKET_TITLE_LENGTH);
  requireIntegerInRange(iterations, "PBKDF2 iterations", PBKDF2_ITERATIONS_V2, MAX_PBKDF2_ITERATIONS);

  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const salt = cryptoApi.getRandomValues(new Uint8Array(32));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const rawKey = await deriveRawKeyV2(canonical, salt, iterations);
  const surface = await deriveV2Surface(rawKey, salt, iv);
  const packetId = await deriveV2PacketId(salt, iv);
  const createdAt = new Date().toISOString();
  const aad = buildV2AuthenticatedData([
    "packet",
    resolvedTitle,
    createdAt,
    surface.mixedColor,
    packetId,
    iterations
  ]);
  const key = await importRawAesKeyV2(rawKey, ["encrypt"]);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    TEXT_ENCODER.encode(resolvedPlainText)
  );

  return {
    version: TRI_COLOR_PACKET_VERSION_V2,
    title: resolvedTitle,
    createdAt,
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    mixedColor: surface.mixedColor,
    lightTone: surface.lightTone,
    darkTone: surface.darkTone,
    packetId,
    cipherText: bytesToBase64(new Uint8Array(cipherBuffer))
  };
}

async function encryptPacketV3(plainText, title, colors, options = {}) {
  const resolvedPlainText = String(plainText ?? "");
  if (!resolvedPlainText.trim()) {
    throw new Error("The plaintext content cannot be empty.");
  }
  if (TEXT_ENCODER.encode(resolvedPlainText).length > MAX_PACKET_BYTES - 16) {
    throw new Error("The plaintext exceeds the packet size limit.");
  }
  const resolvedTitle = String(title ?? "").trim() || DEFAULT_SINGLE_TITLE;
  requireString(resolvedTitle, "Packet title", MAX_PACKET_TITLE_LENGTH);
  const passphrase = normalizePassphrase(options.passphrase);
  const hasPassphrase = passphrase.length > 0;
  const kdfConfig = resolveV3KdfConfig(options);
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const salt = cryptoApi.getRandomValues(new Uint8Array(32));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const kdf = kdfConfig.name === "argon2id"
    ? {
      name: kdfConfig.name,
      salt: bytesToBase64(salt),
      memoryKiB: kdfConfig.memoryKiB,
      iterations: kdfConfig.iterations,
      parallelism: kdfConfig.parallelism
    }
    : {
      name: kdfConfig.name,
      salt: bytesToBase64(salt),
      iterations: kdfConfig.iterations
    };
  const rawKey = await deriveV3RawKey(canonical, kdf, passphrase);
  const surface = await deriveV3Surface(rawKey, salt, iv);
  const packetId = await deriveV3PacketId(salt, iv);
  const createdAt = new Date().toISOString();
  const ivBase64 = bytesToBase64(iv);
  const aad = buildV3AuthenticatedData("packet", v3PacketAadFields({
    kdf,
    hasPassphrase,
    title: resolvedTitle,
    createdAt,
    mixedColor: surface.mixedColor,
    packetId,
    iv: ivBase64
  }));
  const key = await importRawAesKeyV2(rawKey, ["encrypt"]);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    TEXT_ENCODER.encode(resolvedPlainText)
  );

  return {
    version: TRI_COLOR_PACKET_VERSION,
    title: resolvedTitle,
    createdAt,
    kdf,
    hasPassphrase,
    iv: ivBase64,
    mixedColor: surface.mixedColor,
    lightTone: surface.lightTone,
    darkTone: surface.darkTone,
    packetId,
    cipherText: bytesToBase64(new Uint8Array(cipherBuffer))
  };
}

export async function encryptPacket(plainText, title, colors, options = {}) {
  const requested = options.version === undefined ? "v3" : options.version;
  if (requested !== "v1" && requested !== "v2" && requested !== "v3") {
    throw new Error("Unsupported encrypt format: " + options.version);
  }
  if (requested === "v1") {
    return encryptPacketV1(plainText, title, colors);
  }
  if (requested === "v2") {
    return encryptPacketV2(
      plainText,
      title,
      colors,
      options.iterations === undefined ? PBKDF2_ITERATIONS_V2 : options.iterations
    );
  }
  return encryptPacketV3(plainText, title, colors, options);
}

export async function decryptPacket(packet, colors, options = {}) {
  const safePacket = validatePacket(packet);
  const cryptoApi = getCryptoOrThrow();
  const iv = base64ToBytes(safePacket.iv);
  const cipherBytes = base64ToBytes(safePacket.cipherText);
  const passphraseInput = typeof options === "string" ? options : (options && options.passphrase);
  let key;
  let aad;

  if (safePacket.version === TRI_COLOR_PACKET_VERSION) {
    const passphrase = normalizePassphrase(passphraseInput);
    if (safePacket.hasPassphrase && !passphrase) {
      throw new Error("This v3 packet requires a passphrase.");
    }
    const effectivePassphrase = safePacket.hasPassphrase ? passphrase : "";
    const rawKey = await deriveV3RawKey(colors, safePacket.kdf, effectivePassphrase);
    key = await importRawAesKeyV2(rawKey, ["decrypt"]);
    aad = buildV3AuthenticatedData("packet", v3PacketAadFields(safePacket));
  } else {
    const saltBytes = base64ToBytes(safePacket.salt);
    key = await deriveKey(
      colors,
      saltBytes,
      safePacket.iterations,
      ["decrypt"],
      safePacket.version
    );
    aad = safePacket.version === TRI_COLOR_PACKET_VERSION_V1
      ? buildAdditionalAuthenticatedData(safePacket.mixedColor, safePacket.title)
      : buildV2AuthenticatedData([
      "packet",
      safePacket.title,
      safePacket.createdAt,
      safePacket.mixedColor,
      safePacket.packetId,
      safePacket.iterations
    ]);
  }

  try {
    const plainBuffer = await cryptoApi.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: aad
      },
      key,
      cipherBytes
    );
    return TEXT_DECODER.decode(plainBuffer);
  } catch (_) {
    throw new Error("Decryption failed. Check that the three colors match and the packet has not been modified.");
  }
}

export function validateBatchEnvelope(envelope) {
  requirePlainObject(envelope, "Batch envelope");

  if (envelope.version === TRI_COLOR_BATCH_VERSION_V1) {
    if (!Array.isArray(envelope.packets) || envelope.packets.length === 0 || envelope.packets.length > MAX_LEGACY_BATCH_ITEMS) {
      throw new Error("Legacy batch envelope packets must be a non-empty array of at most " + MAX_LEGACY_BATCH_ITEMS + " items.");
    }
    const packets = envelope.packets.map(validatePacket);
    if (!packets.every((packet) => packet.version === TRI_COLOR_PACKET_VERSION_V1)) {
      throw new Error("Legacy batch envelopes may only contain legacy v1 packets.");
    }
    const itemCount = requireIntegerInRange(envelope.itemCount, "Batch itemCount", 1, MAX_LEGACY_BATCH_ITEMS);
    if (itemCount !== packets.length) {
      throw new Error("Batch itemCount does not match the packet count.");
    }
    assertBatchWorkBudget(packets, 0, MAX_LEGACY_BATCH_TOTAL_ITERATIONS);
    return {
      version: envelope.version,
      batchTitle: requireString(envelope.batchTitle, "Batch batchTitle", MAX_LEGACY_TITLE_LENGTH),
      createdAt: requireIsoDate(envelope.createdAt, "Batch createdAt"),
      itemCount,
      triFingerprint: (() => {
        if (typeof envelope.triFingerprint !== "string" || !/^[0-2]{12}\.\.\.[0-2]{12}$/.test(envelope.triFingerprint)) {
          throw new Error("Batch triFingerprint has an invalid format.");
        }
        return envelope.triFingerprint;
      })(),
      mixedColor: requireHexColor(envelope.mixedColor, "Batch mixedColor"),
      packets
    };
  }

  if (envelope.version === TRI_COLOR_BATCH_VERSION_V2) {
    if (!Array.isArray(envelope.packets) || envelope.packets.length === 0 || envelope.packets.length > MAX_BATCH_ITEMS) {
      throw new Error("Batch envelope packets must be a non-empty array within the item limit.");
    }
    const packets = envelope.packets.map(validatePacket);
    if (!packets.every((packet) => packet.version === TRI_COLOR_PACKET_VERSION_V2)) {
      throw new Error("v2 batch envelopes may only contain v2 packets.");
    }
    const itemCount = requireIntegerInRange(envelope.itemCount, "Batch itemCount", 1, MAX_BATCH_ITEMS);
    if (itemCount !== packets.length) {
      throw new Error("Batch itemCount does not match the packet count.");
    }
    assertBatchWorkBudget(packets, BATCH_MAC_ITERATIONS);
    const batchSalt = requireBase64Field(envelope.batchSalt, "Batch batchSalt", 32, 32);
    const batchMac = requireBase64Field(envelope.batchMac, "Batch batchMac", 32, 32);
    return {
      version: envelope.version,
      batchTitle: requireString(envelope.batchTitle, "Batch batchTitle", MAX_PACKET_TITLE_LENGTH),
      createdAt: requireIsoDate(envelope.createdAt, "Batch createdAt"),
      itemCount,
      batchId: (() => {
        if (typeof envelope.batchId !== "string" || !/^[0-9a-f]{16}$/.test(envelope.batchId)) {
          throw new Error("Batch batchId has an invalid format.");
        }
        return envelope.batchId;
      })(),
      batchSalt,
      batchMac,
      packets
    };
  }

  if (envelope.version === TRI_COLOR_BATCH_VERSION) {
    if (!Array.isArray(envelope.packets) || envelope.packets.length === 0 || envelope.packets.length > MAX_V3_BATCH_ITEMS) {
      throw new Error("v3 batch envelope packets must be a non-empty array of at most " + MAX_V3_BATCH_ITEMS + " items.");
    }
    const packets = envelope.packets.map(validatePacket);
    if (!packets.every((packet) => packet.version === TRI_COLOR_PACKET_VERSION)) {
      throw new Error("v3 batch envelopes may only contain v3 packets.");
    }
    const itemCount = requireIntegerInRange(envelope.itemCount, "Batch itemCount", 1, MAX_V3_BATCH_ITEMS);
    if (itemCount !== packets.length) {
      throw new Error("Batch itemCount does not match the packet count.");
    }
    if (!packets.every((packet) => packet.hasPassphrase === packets[0].hasPassphrase)) {
      throw new Error("v3 batch packets must share the same passphrase mode.");
    }
    if (!packets.every((packet) => v3KdfPolicyKey(packet.kdf) === v3KdfPolicyKey(packets[0].kdf))) {
      throw new Error("v3 batch packets must share the same KDF parameters.");
    }
    assertV3BatchWorkBudget(packets);
    const batchSalt = requireBase64Field(envelope.batchSalt, "Batch batchSalt", 32, 32);
    const batchMac = requireBase64Field(envelope.batchMac, "Batch batchMac", 32, 32);
    return {
      version: envelope.version,
      batchTitle: requireString(envelope.batchTitle, "Batch batchTitle", MAX_PACKET_TITLE_LENGTH),
      createdAt: requireIsoDate(envelope.createdAt, "Batch createdAt"),
      itemCount,
      batchId: (() => {
        if (typeof envelope.batchId !== "string" || !/^[0-9a-f]{16}$/.test(envelope.batchId)) {
          throw new Error("Batch batchId has an invalid format.");
        }
        return envelope.batchId;
      })(),
      batchSalt,
      batchMac,
      packets
    };
  }

  throw new Error("Unsupported or invalid tri-color batch envelope.");
}

export async function buildBatchEnvelope(packets, prefix, colors, options = {}) {
  const list = Array.isArray(packets) ? packets : [];
  if (!list.length) {
    throw new Error("Batch input cannot be empty.");
  }

  const normalized = list.map(validatePacket);
  const batchTitle = String(prefix ?? "").trim() || DEFAULT_BATCH_TITLE;
  requireString(batchTitle, "Batch title", MAX_PACKET_TITLE_LENGTH);
  const createdAt = new Date().toISOString();

  if (normalized.every((packet) => packet.version === TRI_COLOR_PACKET_VERSION_V1)) {
    if (normalized.length > MAX_LEGACY_BATCH_ITEMS) {
      throw new Error("Legacy batch exceeds the item limit of " + MAX_LEGACY_BATCH_ITEMS + ".");
    }
    assertBatchWorkBudget(normalized, 0, MAX_LEGACY_BATCH_TOTAL_ITERATIONS);
    return {
      version: TRI_COLOR_BATCH_VERSION_V1,
      batchTitle,
      createdAt,
      itemCount: normalized.length,
      triFingerprint: normalized[0].triFingerprint,
      mixedColor: normalized[0].mixedColor,
      packets: normalized
    };
  }

  if (normalized.every((packet) => packet.version === TRI_COLOR_PACKET_VERSION_V2)) {
    if (normalized.length > MAX_BATCH_ITEMS) {
      throw new Error("Batch input exceeds the item limit of " + MAX_BATCH_ITEMS + ".");
    }
    if (!colors) {
      throw new Error("Colors are required to build a v2 batch envelope.");
    }
    assertBatchWorkBudget(normalized, BATCH_MAC_ITERATIONS);
    const digest = new Uint8Array(
      await getCryptoOrThrow().subtle.digest(
        "SHA-256",
        TEXT_ENCODER.encode(
          "PrismSeal:v2:batch-id|" + normalized.map((packet) => packet.packetId).join("|")
        )
      )
    );
    const baseEnvelope = {
      version: TRI_COLOR_BATCH_VERSION_V2,
      batchTitle,
      createdAt,
      itemCount: normalized.length,
      batchId: bytesToHex(digest).slice(0, 16),
      packets: normalized
    };
    const signature = await signBatchEnvelope(baseEnvelope, colors);
    return {
      version: TRI_COLOR_BATCH_VERSION_V2,
      batchTitle,
      createdAt,
      itemCount: normalized.length,
      batchId: baseEnvelope.batchId,
      batchSalt: signature.batchSalt,
      batchMac: signature.batchMac,
      packets: normalized
    };
  }

  if (normalized.every((packet) => packet.version === TRI_COLOR_PACKET_VERSION)) {
    if (normalized.length > MAX_V3_BATCH_ITEMS) {
      throw new Error("v3 batch input exceeds the item limit of " + MAX_V3_BATCH_ITEMS + ".");
    }
    if (!colors) {
      throw new Error("Colors are required to build a v3 batch envelope.");
    }
    if (!normalized.every((packet) => packet.hasPassphrase === normalized[0].hasPassphrase)) {
      throw new Error("v3 batch packets must share the same passphrase mode.");
    }
    if (!normalized.every((packet) => v3KdfPolicyKey(packet.kdf) === v3KdfPolicyKey(normalized[0].kdf))) {
      throw new Error("v3 batch packets must share the same KDF parameters.");
    }
    const passphrase = normalizePassphrase(options.passphrase);
    if (normalized[0].hasPassphrase && !passphrase) {
      throw new Error("Passphrase is required to sign this v3 batch envelope.");
    }
    const effectivePassphrase = normalized[0].hasPassphrase ? passphrase : "";
    assertV3BatchWorkBudget(normalized);
    const digest = new Uint8Array(
      await getCryptoOrThrow().subtle.digest(
        "SHA-256",
        TEXT_ENCODER.encode(
          "PrismSeal:v3:batch-id|" + normalized.map((packet) => packet.packetId).join("|")
        )
      )
    );
    const baseEnvelope = {
      version: TRI_COLOR_BATCH_VERSION,
      batchTitle,
      createdAt,
      itemCount: normalized.length,
      batchId: bytesToHex(digest).slice(0, 16),
      packets: normalized
    };
    const signature = await signBatchEnvelope(baseEnvelope, colors, effectivePassphrase);
    return {
      version: TRI_COLOR_BATCH_VERSION,
      batchTitle,
      createdAt,
      itemCount: normalized.length,
      batchId: baseEnvelope.batchId,
      batchSalt: signature.batchSalt,
      batchMac: signature.batchMac,
      packets: normalized
    };
  }

  throw new Error("Batch packets must all use the same packet version.");
}

export async function encryptBatchItems(items, prefix, colors, options = {}) {
  const normalizedItems = Array.isArray(items) ? items : [];
  if (!normalizedItems.length) {
    throw new Error("Batch input cannot be empty.");
  }
  const requested = options.version === undefined ? "v3" : options.version;
  if (requested !== "v1" && requested !== "v2" && requested !== "v3") {
    throw new Error("Unsupported encrypt format: " + options.version);
  }
  const itemLimit = requested === "v1"
    ? MAX_LEGACY_BATCH_ITEMS
    : (requested === "v2" ? MAX_BATCH_ITEMS : MAX_V3_BATCH_ITEMS);
  if (normalizedItems.length > itemLimit) {
    throw new Error("Batch input exceeds the item limit of " + itemLimit + ".");
  }
  let passphrase = "";
  let kdfConfig = null;

  if (requested === "v3") {
    passphrase = normalizePassphrase(options.passphrase);
    kdfConfig = resolveV3KdfConfig(options);
    if (kdfConfig.name === "argon2id") {
      const work = normalizedItems.length * kdfConfig.memoryKiB * kdfConfig.iterations;
      if (work > MAX_V3_BATCH_ARGON2_WORK) {
        throw new Error(
          "Batch exceeds the v3 Argon2id work budget of " + MAX_V3_BATCH_ARGON2_WORK + " KiB-iterations."
        );
      }
    } else {
      const work = normalizedItems.length * kdfConfig.iterations + BATCH_MAC_ITERATIONS;
      if (work > MAX_BATCH_TOTAL_ITERATIONS) {
        throw new Error(
          "Batch exceeds the combined PBKDF2 work budget of " + MAX_BATCH_TOTAL_ITERATIONS + " iterations."
        );
      }
    }
  } else {
    const packetIterations = requested === "v1"
      ? PBKDF2_ITERATIONS_V1
      : (options.iterations === undefined ? PBKDF2_ITERATIONS_V2 : options.iterations);
    if (requested === "v1") {
      requireIntegerInRange(packetIterations, "PBKDF2 iterations", MIN_PBKDF2_ITERATIONS_V1, MAX_PBKDF2_ITERATIONS);
    } else {
      requireIntegerInRange(packetIterations, "PBKDF2 iterations", PBKDF2_ITERATIONS_V2, MAX_PBKDF2_ITERATIONS);
    }
    const batchWork = normalizedItems.length * packetIterations + (requested === "v2" ? BATCH_MAC_ITERATIONS : 0);
    const batchBudget = requested === "v1" ? MAX_LEGACY_BATCH_TOTAL_ITERATIONS : MAX_BATCH_TOTAL_ITERATIONS;
    if (batchWork > batchBudget) {
      throw new Error(
        "Batch exceeds the combined PBKDF2 work budget of " + batchBudget + " iterations."
      );
    }
  }

  const resolvedPrefix = String(prefix || "").trim() || DEFAULT_BATCH_TITLE;
  requireString(resolvedPrefix, "Batch title", MAX_PACKET_TITLE_LENGTH);
  const packets = [];

  for (const [itemIndex, item] of normalizedItems.entries()) {
    const resolvedContent = String(item.content || "");
    if (!resolvedContent.trim()) {
      throw new Error("Batch items cannot contain empty content.");
    }

    const logicalIndex = Number.isInteger(item.index) ? item.index : itemIndex;
    const fallbackTitle = resolvedPrefix + " " + String(logicalIndex + 1).padStart(2, "0");
    const resolvedTitle = String(item.title || "").trim() || fallbackTitle;
    const packetOptions = requested === "v3"
      ? {
        version: "v3",
        passphrase,
        kdf: kdfConfig.name,
        iterations: kdfConfig.iterations,
        memoryKiB: kdfConfig.memoryKiB,
        parallelism: kdfConfig.parallelism
      }
      : { version: requested, iterations: options.iterations };
    packets.push(await encryptPacket(resolvedContent, resolvedTitle, colors, packetOptions));
  }

  return buildBatchEnvelope(packets, resolvedPrefix, colors, { passphrase });
}

export async function encryptBatchText(rawText, prefix, colors, options = {}) {
  return encryptBatchItems(parseBatchLines(rawText), prefix, colors, options);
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
  if (trimmed.length > MAX_SOURCE_BYTES) {
    throw new Error("Decrypt input exceeds the source size limit.");
  }

  const embeddedJson = extractPacketJsonFromHtml(trimmed);
  try {
    return JSON.parse(embeddedJson || trimmed);
  } catch (_) {
    throw new Error("Invalid packet JSON. Provide a packet, batch envelope, or exported HTML page.");
  }
}

export function resolvePacketCollection(source) {
  if (Array.isArray(source)) {
    const batchVersions = new Set([
      TRI_COLOR_BATCH_VERSION_V1,
      TRI_COLOR_BATCH_VERSION_V2,
      TRI_COLOR_BATCH_VERSION
    ]);
    if (
      source.length > 0 &&
      source.every((item) => item && typeof item === "object" && batchVersions.has(item.version))
    ) {
      const envelopes = source.map(validateBatchEnvelope);
      const packets = envelopes.flatMap((envelope) => envelope.packets);
      if (packets.length > MAX_ENVELOPE_ARRAY_PACKETS) {
        throw new Error(
          "Batch envelope arrays may contain at most " + MAX_ENVELOPE_ARRAY_PACKETS + " packets in total."
        );
      }
      const seenPacketKeys = new Set();
      for (const packet of packets) {
        const key = packet.packetId
          ? "id:" + packet.packetId
          : "v1:" + [packet.triFingerprint, packet.salt, packet.iv, packet.cipherText].join("|");
        if (seenPacketKeys.has(key)) {
          throw new Error("Batch envelope arrays must not contain duplicate packets.");
        }
        seenPacketKeys.add(key);
      }
      let argon2Work = 0;
      let pbkdf2Work = 0;
      for (const envelope of envelopes) {
        if (envelope.version === TRI_COLOR_BATCH_VERSION_V1) {
          for (const packet of envelope.packets) {
            pbkdf2Work += packet.iterations;
          }
        } else if (envelope.version === TRI_COLOR_BATCH_VERSION_V2) {
          pbkdf2Work += BATCH_MAC_ITERATIONS;
          for (const packet of envelope.packets) {
            pbkdf2Work += packet.iterations;
          }
        } else {
          const kdf = envelope.packets[0].kdf;
          pbkdf2Work += BATCH_MAC_ITERATIONS;
          for (const packet of envelope.packets) {
            if (kdf.name === "argon2id") {
              argon2Work += packet.kdf.memoryKiB * packet.kdf.iterations;
            } else {
              pbkdf2Work += packet.kdf.iterations;
            }
          }
        }
        if (
          argon2Work > MAX_ENVELOPE_ARRAY_ARGON2_WORK ||
          pbkdf2Work > MAX_ENVELOPE_ARRAY_PBKDF2_WORK
        ) {
          throw new Error("Batch envelope array exceeds the aggregate KDF work budget.");
        }
      }
      return {
        kind: "batch",
        packets,
        envelope: envelopes[0],
        envelopes
      };
    }
    if (source.length === 0 || source.length > MAX_LEGACY_BATCH_ITEMS) {
      throw new Error("Legacy batch arrays must contain between 1 and " + MAX_LEGACY_BATCH_ITEMS + " packets.");
    }
    const packets = source.map(validatePacket);
    if (packets.some((packet) => packet.version !== TRI_COLOR_PACKET_VERSION_V1)) {
      throw new Error(
        "Only legacy v1 packet arrays are accepted. v2 and v3 packets must be supplied inside a signed batch envelope."
      );
    }
    assertBatchWorkBudget(packets, 0, MAX_LEGACY_BATCH_TOTAL_ITERATIONS);
    return {
      kind: "batch",
      packets
    };
  }

  if (
    source &&
    (
      source.version === TRI_COLOR_PACKET_VERSION_V1 ||
      source.version === TRI_COLOR_PACKET_VERSION_V2 ||
      source.version === TRI_COLOR_PACKET_VERSION
    )
  ) {
    return {
      kind: "single",
      packets: [validatePacket(source)]
    };
  }

  if (
    source &&
    (
      source.version === TRI_COLOR_BATCH_VERSION_V1 ||
      source.version === TRI_COLOR_BATCH_VERSION_V2 ||
      source.version === TRI_COLOR_BATCH_VERSION
    )
  ) {
    const envelope = validateBatchEnvelope(source);
    return {
      kind: "batch",
      packets: envelope.packets,
      envelope
    };
  }

  throw new Error("Unsupported decrypt input. Expect a packet, batch envelope, or exported HTML page.");
}

function buildSplitPartTitle(rawPrefix, partIndex, parts) {
  if (parts <= 1) {
    return rawPrefix;
  }
  const suffix = " Part " + (partIndex + 1);
  const base = sanitizeFilename(rawPrefix, DEFAULT_BATCH_DIRECTORY)
    .slice(0, 64 - suffix.length)
    .replace(/-+$/g, "");
  return (base || DEFAULT_BATCH_DIRECTORY) + suffix;
}

function v3ItemsPerPartLimit(kdf) {
  const limit = kdf.name === "argon2id"
    ? Math.floor(MAX_V3_BATCH_ARGON2_WORK / (kdf.memoryKiB * kdf.iterations))
    : Math.floor((MAX_BATCH_TOTAL_ITERATIONS - BATCH_MAC_ITERATIONS) / kdf.iterations);
  return Math.max(1, Math.min(MAX_V3_BATCH_ITEMS, limit));
}

async function splitV3PacketsIntoEnvelopes(packets, prefix, colors, passphrase) {
  if (!packets.length) {
    throw new Error("Batch input cannot be empty.");
  }
  const rawPrefix = String(prefix ?? "").trim() || DEFAULT_BATCH_TITLE;
  requireString(rawPrefix, "Batch title", MAX_PACKET_TITLE_LENGTH);
  const maxItems = v3ItemsPerPartLimit(packets[0].kdf);
  const parts = Math.ceil(packets.length / maxItems);
  const envelopes = [];
  for (let partIndex = 0; partIndex < parts; partIndex += 1) {
    const chunk = packets.slice(partIndex * maxItems, (partIndex + 1) * maxItems);
    envelopes.push(
      await buildBatchEnvelope(chunk, buildSplitPartTitle(rawPrefix, partIndex, parts), colors, { passphrase })
    );
  }
  return envelopes;
}

function resolveCollectionPassphrase(options) {
  if (typeof options === "string") {
    return normalizePassphrase(options);
  }
  return normalizePassphrase(options && options.passphrase);
}

async function verifyCollectionBatchMac(collection, colors, passphrase) {
  const envelopes = Array.isArray(collection.envelopes)
    ? collection.envelopes
    : (collection.envelope ? [collection.envelope] : []);
  for (const envelope of envelopes) {
    if (envelope.version === TRI_COLOR_BATCH_VERSION_V2 || envelope.version === TRI_COLOR_BATCH_VERSION) {
      if (!(await verifyBatchEnvelopeMac(envelope, colors, passphrase))) {
        throw new Error(
          "Batch decryption failed. Check that the three colors match and the envelope has not been modified."
        );
      }
    }
  }
}

export async function decryptCollection(source, colors, options = {}) {
  const collection = resolvePacketCollection(source);
  const passphrase = resolveCollectionPassphrase(options);
  const results = [];
  const versions = new Set();

  await verifyCollectionBatchMac(collection, colors, passphrase);

  for (const packet of collection.packets) {
    results.push({
      title: packet.title,
      content: await decryptPacket(packet, colors, { passphrase }),
      version: packet.version
    });
    versions.add(packet.version);
  }

  return {
    kind: collection.kind,
    version: collection.envelope ? collection.envelope.version : collection.packets[0].version,
    legacy: versions.has(TRI_COLOR_PACKET_VERSION_V1),
    envelope: collection.envelope || null,
    envelopes: Array.isArray(collection.envelopes)
      ? collection.envelopes
      : (collection.envelope ? [collection.envelope] : null),
    results,
    formatted: formatDecryptedResults(results, collection.kind)
  };
}

export async function migrateCollection(source, colors, options = {}) {
  const collection = resolvePacketCollection(source);
  const force = Boolean(options.force);
  const passphrase = resolveCollectionPassphrase(options);
  const targetOptions = { ...options, passphrase };
  // Validate target KDF options even when an already-v3 artifact is reused.
  resolveV3KdfConfig(targetOptions);

  await verifyCollectionBatchMac(collection, colors, passphrase);

  if (collection.kind === "single") {
    const original = collection.packets[0];
    const plainText = await decryptPacket(original, colors, { passphrase });
    if (original.version === TRI_COLOR_PACKET_VERSION && !force && options.title === undefined) {
      return {
        kind: "single",
        migrated: false,
        reencrypted: false,
        fromVersion: original.version,
        packet: original
      };
    }
    const targetTitle = options.title === undefined ? original.title : options.title;
    const migratedPacket = await encryptPacket(
      plainText,
      targetTitle,
      colors,
      targetOptions
    );
    return {
      kind: "single",
      migrated: true,
      reencrypted: true,
      fromVersion: original.version,
      packet: migratedPacket
    };
  }

  const sourceEnvelopes = Array.isArray(collection.envelopes)
    ? collection.envelopes
    : (collection.envelope ? [collection.envelope] : []);
  const prefixOverride = options.prefix !== undefined;
  const prefix = prefixOverride
    ? options.prefix
    : (sourceEnvelopes[0] ? sourceEnvelopes[0].batchTitle : DEFAULT_BATCH_TITLE);
  const rawPrefix = String(prefix ?? "").trim() || DEFAULT_BATCH_TITLE;
  requireString(rawPrefix, "Batch title", MAX_PACKET_TITLE_LENGTH);
  const fromVersion = sourceEnvelopes[0] ? sourceEnvelopes[0].version : collection.packets[0].version;
  const needsReencrypt = force || collection.packets.some((packet) => packet.version !== TRI_COLOR_PACKET_VERSION);

  if (
    !needsReencrypt &&
    sourceEnvelopes.length > 0 &&
    sourceEnvelopes.every((envelope) => envelope.version === TRI_COLOR_BATCH_VERSION) &&
    !prefixOverride
  ) {
    // Reusing an already-v3 envelope still verifies every packet ciphertext/AAD.
    for (const packet of collection.packets) {
      await decryptPacket(packet, colors, { passphrase });
    }
    return {
      kind: "batch",
      migrated: false,
      reencrypted: false,
      envelopeRebuilt: false,
      fromVersion,
      envelope: sourceEnvelopes[0],
      envelopes: sourceEnvelopes,
      parts: sourceEnvelopes.length
    };
  }

  const migratedPackets = [];
  let reencrypted = false;

  for (const original of collection.packets) {
    const plainText = await decryptPacket(original, colors, { passphrase });
    if (original.version === TRI_COLOR_PACKET_VERSION && !force) {
      migratedPackets.push(original);
      continue;
    }
    migratedPackets.push(await encryptPacket(plainText, original.title, colors, targetOptions));
    reencrypted = true;
  }

  const envelopes = await splitV3PacketsIntoEnvelopes(migratedPackets, rawPrefix, colors, passphrase);
  const legacyInput = fromVersion === TRI_COLOR_BATCH_VERSION_V1 ||
    collection.packets.some((packet) => packet.version === TRI_COLOR_PACKET_VERSION_V1);
  return {
    kind: "batch",
    migrated: reencrypted || legacyInput,
    reencrypted,
    envelopeRebuilt: true,
    fromVersion,
    envelope: envelopes[0],
    envelopes,
    parts: envelopes.length
  };
}

export async function rotateCollection(source, oldColors, newColors, options = {}) {
  const collection = resolvePacketCollection(source);
  const oldPassphrase = normalizePassphrase(
    options.oldPassphrase !== undefined ? options.oldPassphrase : options.passphrase
  );
  const newPassphrase = normalizePassphrase(
    options.newPassphrase !== undefined ? options.newPassphrase : options.passphrase
  );
  const targetColors = canonicalizeColors(newColors);
  const targetOptions = { ...options, passphrase: newPassphrase };

  await verifyCollectionBatchMac(collection, oldColors, oldPassphrase);

  if (collection.kind === "single") {
    const original = collection.packets[0];
    const plainText = await decryptPacket(original, oldColors, { passphrase: oldPassphrase });
    const rotatedPacket = await encryptPacket(
      plainText,
      options.title === undefined ? original.title : options.title,
      targetColors,
      targetOptions
    );
    return {
      kind: "single",
      migrated: true,
      reencrypted: true,
      rotated: true,
      fromVersion: original.version,
      packet: rotatedPacket
    };
  }

  const sourceEnvelopes = Array.isArray(collection.envelopes)
    ? collection.envelopes
    : (collection.envelope ? [collection.envelope] : []);
  const prefix = options.prefix !== undefined
    ? options.prefix
    : (sourceEnvelopes[0] ? sourceEnvelopes[0].batchTitle : DEFAULT_BATCH_TITLE);
  const rawPrefix = String(prefix ?? "").trim() || DEFAULT_BATCH_TITLE;
  requireString(rawPrefix, "Batch title", MAX_PACKET_TITLE_LENGTH);
  const fromVersion = sourceEnvelopes[0] ? sourceEnvelopes[0].version : collection.packets[0].version;
  const rotatedPackets = [];
  for (const original of collection.packets) {
    const plainText = await decryptPacket(original, oldColors, { passphrase: oldPassphrase });
    rotatedPackets.push(
      await encryptPacket(plainText, original.title, targetColors, targetOptions)
    );
  }
  const envelopes = await splitV3PacketsIntoEnvelopes(rotatedPackets, rawPrefix, targetColors, newPassphrase);
  return {
    kind: "batch",
    migrated: true,
    reencrypted: true,
    rotated: true,
    envelopeRebuilt: true,
    fromVersion,
    envelope: envelopes[0],
    envelopes,
    parts: envelopes.length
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
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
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
  const normalized = String(name || "").replace(/\\/g, "/");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized.split("/").some((segment) => segment === ".." || segment === "." || segment === "")
  ) {
    throw new Error("Unsafe ZIP entry path: " + normalized);
  }
  return TEXT_ENCODER.encode(normalized);
}

const ZIP_UTF8_FLAG = 0x0800;

function makeLocalHeader(fileNameBytes, crcValue, size, dosTime, dosDate, flags) {
  const header = new Uint8Array(30 + fileNameBytes.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x04034B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, flags, true);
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

function makeCentralDirectoryHeader(fileNameBytes, crcValue, size, dosTime, dosDate, localOffset, flags) {
  const header = new Uint8Array(46 + fileNameBytes.length);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x02014B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, flags, true);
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
  if (!Array.isArray(entries) || entries.length > 0xFFFF) {
    throw new Error("ZIP entry count is outside the supported range.");
  }
  const localChunks = [];
  const centralChunks = [];
  let localOffset = 0;
  let centralSize = 0;

  for (const entry of entries) {
    const fileNameBytes = encodeFileName(entry.name);
    if (fileNameBytes.length > 0xFFFF) {
      throw new Error("ZIP entry name is too long.");
    }
    const contentBytes = typeof entry.content === "string"
      ? TEXT_ENCODER.encode(entry.content)
      : toUint8Array(entry.content);
    if (contentBytes.length > 0xFFFFFFFF) {
      throw new Error("ZIP entry is too large.");
    }
    const checksum = crc32(contentBytes);
    const { dosTime, dosDate } = dosDateTime(entry.date || new Date());
    const localHeader = makeLocalHeader(
      fileNameBytes,
      checksum,
      contentBytes.length,
      dosTime,
      dosDate,
      ZIP_UTF8_FLAG
    );
    const centralHeader = makeCentralDirectoryHeader(
      fileNameBytes,
      checksum,
      contentBytes.length,
      dosTime,
      dosDate,
      localOffset,
      ZIP_UTF8_FLAG
    );
    const localChunkSize = localHeader.length + contentBytes.length;
    if (localOffset + localChunkSize > 0xFFFFFFFF - 22) {
      throw new Error("ZIP archive exceeds the 4 GiB limit.");
    }
    if (centralSize + centralHeader.length > 0xFFFFFFFF - 22) {
      throw new Error("ZIP archive exceeds the 4 GiB limit.");
    }

    localChunks.push(localHeader, contentBytes);
    centralChunks.push(centralHeader);
    localOffset += localChunkSize;
    centralSize += centralHeader.length;
  }

  const centralDirectory = concatUint8Arrays(centralChunks);
  const localData = concatUint8Arrays(localChunks);
  if (localData.length + centralDirectory.length + 22 > 0xFFFFFFFF) {
    throw new Error("ZIP archive exceeds the 4 GiB limit.");
  }
  const endRecord = makeEndOfCentralDirectory(entries.length, centralDirectory.length, localData.length);

  return concatUint8Arrays([localData, centralDirectory, endRecord]);
}

function buildStandaloneDecryptRuntimeSource(packetVersion) {
  const isV3 = packetVersion === TRI_COLOR_PACKET_VERSION;
  const constants = [
    "const packet = JSON.parse(document.getElementById(\"tri-color-packet\").textContent);",
    "const TEXT_ENCODER = new TextEncoder();",
    "const TEXT_DECODER = new TextDecoder();",
    "const TRI_COLOR_PACKET_VERSION_V1 = " + JSON.stringify(TRI_COLOR_PACKET_VERSION_V1) + ";",
    "const TRI_COLOR_PACKET_VERSION_V2 = " + JSON.stringify(TRI_COLOR_PACKET_VERSION_V2) + ";",
    "const TRI_COLOR_PACKET_VERSION = " + JSON.stringify(TRI_COLOR_PACKET_VERSION) + ";",
    "const PBKDF2_ITERATIONS_V1 = " + JSON.stringify(PBKDF2_ITERATIONS_V1) + ";",
    "const PBKDF2_ITERATIONS_V2 = " + JSON.stringify(PBKDF2_ITERATIONS_V2) + ";",
    "const MIN_PBKDF2_ITERATIONS_V1 = " + JSON.stringify(MIN_PBKDF2_ITERATIONS_V1) + ";",
    "const MAX_PBKDF2_ITERATIONS = " + JSON.stringify(MAX_PBKDF2_ITERATIONS) + ";",
    "const MAX_PACKET_TITLE_LENGTH = " + JSON.stringify(MAX_PACKET_TITLE_LENGTH) + ";",
    "const MAX_LEGACY_TITLE_LENGTH = " + JSON.stringify(MAX_LEGACY_TITLE_LENGTH) + ";",
    "const MAX_PACKET_BYTES = " + JSON.stringify(MAX_PACKET_BYTES) + ";",
    "const ARGON2_MIN_MEMORY_KIB = " + JSON.stringify(ARGON2_MIN_MEMORY_KIB) + ";",
    "const ARGON2_MAX_MEMORY_KIB = " + JSON.stringify(ARGON2_MAX_MEMORY_KIB) + ";",
    "const ARGON2_MIN_ITERATIONS = " + JSON.stringify(ARGON2_MIN_ITERATIONS) + ";",
    "const ARGON2_MAX_ITERATIONS = " + JSON.stringify(ARGON2_MAX_ITERATIONS) + ";",
    "const ARGON2_MAX_PARALLELISM = " + JSON.stringify(ARGON2_MAX_PARALLELISM) + ";"
  ].join("\n");
  const functions = [
    getCryptoOrThrow,
    toUint8Array,
    normalizeHex,
    canonicalizeColors,
    colorToTrits,
    buildTriSkeleton,
    buildPassword,
    buildAdditionalAuthenticatedData,
    buildV2AuthenticatedData,
    buildV3AuthenticatedData,
    normalizePassphrase,
    buildV3KeyMaterial,
    validateV3Kdf,
    v3KdfAadFields,
    v3PacketAadFields,
    base64ToBytes,
    requirePlainObject,
    requireString,
    requireIsoDate,
    requireHexColor,
    requireIntegerInRange,
    requireBase64Field,
    validatePacket,
    deriveLegacyKey,
    deriveRawKeyV2,
    importRawAesKeyV2,
    deriveKey,
    deriveV3RawKey,
    decryptPacket
  ].map((fn) => fn.toString());
  const handler = [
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
    "    const passphraseField = document.getElementById(\"passphrase\");",
    "    const plainText = await decryptPacket(packet, colors, {",
    "      passphrase: passphraseField ? passphraseField.value : \"\"",
    "    });",
    "    statusBox.textContent = \"Decryption succeeded. The tri-color key set matches this page.\";",
    "    statusBox.classList.add(\"success\");",
    "    outputBox.style.display = \"block\";",
    "    outputBox.textContent = plainText;",
    "  } catch (error) {",
    "    statusBox.textContent = \"Decryption failed: \" + error.message;",
    "    statusBox.classList.add(\"error\");",
    "  }",
    "});"
  ].join("\n");
  const parts = [constants];
  if (isV3) {
    parts.push(ARGON2_RUNTIME_SOURCE);
  }
  parts.push(functions.join("\n\n"), handler);
  return parts.join("\n\n");
}

export function buildExportPage(packet) {
  const safePacket = validatePacket(packet);
  const escapedTitle = escapeHtml(safePacket.title);
  const packetJson = safeJson(safePacket);
  const fingerprintLabel = safePacket.version === TRI_COLOR_PACKET_VERSION_V1 ? "Tri Fingerprint" : "Packet ID";
  const fingerprintValue = safePacket.version === TRI_COLOR_PACKET_VERSION_V1
    ? safePacket.triFingerprint
    : safePacket.packetId;
  const legacyNotice = safePacket.version === TRI_COLOR_PACKET_VERSION_V1
    ? "<div class=\"meta legacy\">Legacy v1 packet: its public metadata leaks key information. Re-encrypt with v3 for new secrets.</div>"
    : (safePacket.version === TRI_COLOR_PACKET_VERSION_V2
      ? "<div class=\"meta\">Legacy v2 packet: still decryptable, but v3 adds Argon2id and an optional passphrase. Migrate with the PrismSeal CLI or workbench.</div>"
      : "");
  const needsPassphrase = safePacket.version === TRI_COLOR_PACKET_VERSION && safePacket.hasPassphrase;
  const passphraseFieldHtml = needsPassphrase
    ? `<div class="field">
          <label for="passphrase">Passphrase</label>
          <input id="passphrase" type="password" placeholder="Fourth secret" autocomplete="off">
        </div>`
    : "";
  const passphraseSentence = needsPassphrase
    ? " This v3 packet also requires its passphrase."
    : "";
  const failureHint = needsPassphrase
    ? "If decryption fails, the most common causes are a color code that does not exactly match the original set or a missing/incorrect passphrase."
    : "If decryption fails, the most common cause is that one or more of the three color codes does not exactly match the original set.";
  const runtimeSource = buildStandaloneDecryptRuntimeSource(safePacket.version);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <style>
    :root {
      --mix: ${safePacket.mixedColor};
      --light: ${safePacket.lightTone};
      --dark: ${safePacket.darkTone};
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
    .meta.legacy {
      color: #ffd29a;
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
        <p>This page only reveals the mixed-color surface. To recover the original plaintext, enter the exact three original color codes used during encryption.${passphraseSentence}</p>
        <div class="facts">
          <article class="fact">
            <strong>Mixed Color</strong>
            <span>${safePacket.mixedColor}</span>
          </article>
          <article class="fact">
            <strong>Created At</strong>
            <span>${escapeHtml(safePacket.createdAt)}</span>
          </article>
          <article class="fact">
            <strong>${fingerprintLabel}</strong>
            <span>${escapeHtml(fingerprintValue)}</span>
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
        ${passphraseFieldHtml}
        <button id="decryptButton" type="button">Decrypt page content</button>
        <div class="status" id="statusBox">Waiting for the original tri-color key set. This page stores ciphertext and the public mixed-color surface, not the original colors.</div>
        <div class="output" id="outputBox"></div>
        <div class="meta">${failureHint}</div>
        ${legacyNotice}
      </aside>
    </div>
  </div>

  <script id="tri-color-packet" type="application/json">${packetJson}</script>
  <script>
${runtimeSource}
  </script>
</body>
</html>`;
}

export function buildBatchExportEntries(envelope) {
  const safeEnvelope = validateBatchEnvelope(envelope);
  const rootDirectory = sanitizeFilename(safeEnvelope.batchTitle, DEFAULT_BATCH_DIRECTORY);
  const entries = [
    {
      name: rootDirectory + "/batch-envelope.json",
      content: JSON.stringify(safeEnvelope, null, 2)
    }
  ];

  safeEnvelope.packets.forEach((packet, index) => {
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

export const FILE_MAGIC_V2_TEXT = "PRISMSEALFILEv2\n";
export const FILE_MAGIC_V3_TEXT = "PRISMSEALFILEv3\n";
const FILE_MAGIC_BYTES_V2 = TEXT_ENCODER.encode(FILE_MAGIC_V2_TEXT);
const FILE_MAGIC_BYTES_V3 = TEXT_ENCODER.encode(FILE_MAGIC_V3_TEXT);
const MAX_FILENAME_LENGTH = 255;
const MAX_MIME_TYPE_LENGTH = 255;

function writeUint32BigEndian(value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, false);
  return bytes;
}

function readUint32BigEndian(bytes, offset) {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
}

function validateFileHeaderV2(header) {
  requirePlainObject(header, "File header");
  if (header.version !== TRI_COLOR_FILE_VERSION_V2) {
    throw new Error("Unsupported or invalid tri-color file container.");
  }

  return {
    version: header.version,
    iterations: requireIntegerInRange(
      header.iterations,
      "File iterations",
      PBKDF2_ITERATIONS_V2,
      MAX_PBKDF2_ITERATIONS
    ),
    salt: requireBase64Field(header.salt, "File salt", 32, 32),
    iv: requireBase64Field(header.iv, "File iv", 12, 12),
    mixedColor: requireHexColor(header.mixedColor, "File mixedColor"),
    lightTone: requireHexColor(header.lightTone, "File lightTone"),
    darkTone: requireHexColor(header.darkTone, "File darkTone"),
    packetId: (() => {
      if (typeof header.packetId !== "string" || !/^[0-9a-f]{16}$/.test(header.packetId)) {
        throw new Error("File packetId has an invalid format.");
      }
      return header.packetId;
    })()
  };
}

export function validateFileMetadata(metadata) {
  requirePlainObject(metadata, "File metadata");
  const filename = requireString(metadata.filename, "File metadata filename", MAX_FILENAME_LENGTH);
  if (/[\/\\\x00-\x1F]/.test(filename)) {
    throw new Error("File metadata filename contains unsafe path characters.");
  }
  const mimeType = requireString(metadata.mimeType, "File metadata mimeType", MAX_MIME_TYPE_LENGTH);
  if (!/^[\x20-\x7E]+$/.test(mimeType)) {
    throw new Error("File metadata mimeType must be printable ASCII.");
  }

  return {
    title: requireString(metadata.title, "File metadata title", MAX_PACKET_TITLE_LENGTH),
    filename: sanitizeFilename(filename, "file.bin"),
    mimeType,
    createdAt: requireIsoDate(metadata.createdAt, "File metadata createdAt")
  };
}

export function buildFileMetadata(filename, mimeType, title) {
  const safeFilename = sanitizeFilename(filename, "file.bin");
  const resolvedMimeType = String(mimeType || "application/octet-stream").trim();
  requireString(resolvedMimeType, "File mimeType", MAX_MIME_TYPE_LENGTH);
  if (!/^[\x20-\x7E]+$/.test(resolvedMimeType)) {
    throw new Error("File mimeType must be printable ASCII.");
  }
  const resolvedTitle = String(title ?? filename ?? "").trim() || safeFilename;
  requireString(resolvedTitle, "File title", MAX_PACKET_TITLE_LENGTH);
  return {
    title: resolvedTitle,
    filename: safeFilename,
    mimeType: resolvedMimeType,
    createdAt: new Date().toISOString()
  };
}

export function encodeFileMetadata(metadata) {
  const safeMetadata = validateFileMetadata(metadata);
  const metadataBytes = TEXT_ENCODER.encode(JSON.stringify(safeMetadata));
  if (metadataBytes.length > MAX_FILE_METADATA_BYTES) {
    throw new Error("File metadata is too large.");
  }
  return metadataBytes;
}

export function parseFileContainerV2(containerBytes) {
  const bytes = toUint8Array(containerBytes);
  if (bytes.length < FILE_MAGIC_BYTES_V2.length + 4 + 16) {
    throw new Error("Invalid tri-color file container.");
  }
  for (let index = 0; index < FILE_MAGIC_BYTES_V2.length; index += 1) {
    if (bytes[index] !== FILE_MAGIC_BYTES_V2[index]) {
      throw new Error("Invalid tri-color file container magic.");
    }
  }

  let offset = FILE_MAGIC_BYTES_V2.length;
  const headerLength = readUint32BigEndian(bytes, offset);
  offset += 4;
  if (
    headerLength < 2 ||
    headerLength > MAX_FILE_METADATA_BYTES ||
    offset + headerLength > bytes.length
  ) {
    throw new Error("Invalid tri-color file header length.");
  }

  let parsedHeader;
  try {
    parsedHeader = JSON.parse(TEXT_DECODER.decode(bytes.subarray(offset, offset + headerLength)));
  } catch (_) {
    throw new Error("Invalid tri-color file header JSON.");
  }
  offset += headerLength;
  const header = validateFileHeaderV2(parsedHeader);
  const cipherBytes = bytes.subarray(offset);
  const maxCipherBytes = MAX_FILE_BYTES + 4 + MAX_FILE_METADATA_BYTES + 16;
  if (cipherBytes.length < 16 || cipherBytes.length > maxCipherBytes) {
    throw new Error("Invalid tri-color file ciphertext length.");
  }

  return {
    header,
    cipherBytes
  };
}

function encodeFileContainerV2(header, cipherBytes) {
  const safeHeader = validateFileHeaderV2(header);
  const headerBytes = TEXT_ENCODER.encode(JSON.stringify(safeHeader));
  if (headerBytes.length > MAX_FILE_METADATA_BYTES) {
    throw new Error("File header is too large.");
  }
  return concatUint8Arrays([
    FILE_MAGIC_BYTES_V2,
    writeUint32BigEndian(headerBytes.length),
    headerBytes,
    toUint8Array(cipherBytes)
  ]);
}

async function encryptFileContainerV2(fileBytes, filename, mimeType, colors, options = {}) {
  const rawBytes = toUint8Array(fileBytes);
  if (rawBytes.length > MAX_FILE_BYTES) {
    throw new Error("File exceeds the supported size limit of " + MAX_FILE_BYTES + " bytes.");
  }
  const iterations = options.iterations === undefined ? PBKDF2_ITERATIONS_V2 : options.iterations;
  requireIntegerInRange(iterations, "PBKDF2 iterations", PBKDF2_ITERATIONS_V2, MAX_PBKDF2_ITERATIONS);

  const safeFilename = sanitizeFilename(filename, "file.bin");
  const resolvedMimeType = String(mimeType || "application/octet-stream").trim();
  requireString(resolvedMimeType, "File mimeType", MAX_MIME_TYPE_LENGTH);
  if (!/^[\x20-\x7E]+$/.test(resolvedMimeType)) {
    throw new Error("File mimeType must be printable ASCII.");
  }
  const resolvedTitle = String(options.title ?? filename ?? "").trim() || safeFilename;
  requireString(resolvedTitle, "File title", MAX_PACKET_TITLE_LENGTH);
  const metadata = {
    title: resolvedTitle,
    filename: safeFilename,
    mimeType: resolvedMimeType,
    createdAt: new Date().toISOString()
  };
  const metadataBytes = TEXT_ENCODER.encode(JSON.stringify(metadata));
  if (metadataBytes.length > MAX_FILE_METADATA_BYTES) {
    throw new Error("File metadata is too large.");
  }
  const payload = concatUint8Arrays([
    writeUint32BigEndian(metadataBytes.length),
    metadataBytes,
    rawBytes
  ]);

  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const salt = cryptoApi.getRandomValues(new Uint8Array(32));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const rawKey = await deriveRawKeyV2(canonical, salt, iterations);
  const surface = await deriveV2Surface(rawKey, salt, iv);
  const packetId = await deriveV2PacketId(salt, iv);
  const header = {
    version: TRI_COLOR_FILE_VERSION_V2,
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    mixedColor: surface.mixedColor,
    lightTone: surface.lightTone,
    darkTone: surface.darkTone,
    packetId
  };
  const aad = buildV2AuthenticatedData([
    "file",
    header.version,
    header.mixedColor,
    header.packetId,
    header.iterations
  ]);
  const key = await importRawAesKeyV2(rawKey, ["encrypt"]);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    payload
  );

  return encodeFileContainerV2(header, new Uint8Array(cipherBuffer));
}

async function decryptFileContainerV2(containerBytes, colors) {
  const parsed = parseFileContainerV2(containerBytes);
  const header = parsed.header;
  const saltBytes = base64ToBytes(header.salt);
  const iv = base64ToBytes(header.iv);
  const cryptoApi = getCryptoOrThrow();
  const key = await deriveKey(
    colors,
    saltBytes,
    header.iterations,
    ["decrypt"],
    TRI_COLOR_PACKET_VERSION_V2
  );
  const aad = buildV2AuthenticatedData([
    "file",
    header.version,
    header.mixedColor,
    header.packetId,
    header.iterations
  ]);

  let plainBuffer;
  try {
    plainBuffer = await cryptoApi.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: aad },
      key,
      parsed.cipherBytes
    );
  } catch (_) {
    throw new Error("File decryption failed. Check that the three colors match and the container has not been modified.");
  }

  const payload = new Uint8Array(plainBuffer);
  if (payload.length < 4) {
    throw new Error("Invalid decrypted file payload.");
  }
  const metadataLength = readUint32BigEndian(payload, 0);
  if (
    metadataLength < 2 ||
    metadataLength > MAX_FILE_METADATA_BYTES ||
    4 + metadataLength > payload.length
  ) {
    throw new Error("Invalid decrypted file metadata length.");
  }

  let parsedMetadata;
  try {
    parsedMetadata = JSON.parse(TEXT_DECODER.decode(payload.subarray(4, 4 + metadataLength)));
  } catch (_) {
    throw new Error("Invalid decrypted file metadata JSON.");
  }
  const metadata = validateFileMetadata(parsedMetadata);

  return {
    header,
    metadata,
    data: payload.slice(4 + metadataLength)
  };
}

function hasMagicPrefix(bytes, magic) {
  if (bytes.length < magic.length) {
    return false;
  }
  for (let index = 0; index < magic.length; index += 1) {
    if (bytes[index] !== magic[index]) {
      return false;
    }
  }
  return true;
}

function validateFileHeaderV3(header) {
  requirePlainObject(header, "File header");
  if (header.version !== TRI_COLOR_FILE_VERSION) {
    throw new Error("Unsupported or invalid tri-color file container.");
  }
  return {
    version: header.version,
    kdf: validateV3Kdf(header.kdf),
    hasPassphrase: (() => {
      if (typeof header.hasPassphrase !== "boolean") {
        throw new Error("File hasPassphrase must be a boolean.");
      }
      return header.hasPassphrase;
    })(),
    iv: requireBase64Field(header.iv, "File iv", 12, 12),
    mixedColor: requireHexColor(header.mixedColor, "File mixedColor"),
    lightTone: requireHexColor(header.lightTone, "File lightTone"),
    darkTone: requireHexColor(header.darkTone, "File darkTone"),
    packetId: (() => {
      if (typeof header.packetId !== "string" || !/^[0-9a-f]{16}$/.test(header.packetId)) {
        throw new Error("File packetId has an invalid format.");
      }
      return header.packetId;
    })(),
    chunkSize: requireIntegerInRange(
      header.chunkSize,
      "File chunkSize",
      MIN_FILE_CHUNK_SIZE,
      MAX_FILE_CHUNK_SIZE
    )
  };
}

function buildFileChunkAad(header, kind, index, isFinal) {
  return buildV3AuthenticatedData("chunk", [
    "file",
    header.version,
    ...v3KdfAadFields(header.kdf),
    header.hasPassphrase,
    header.packetId,
    header.mixedColor,
    header.lightTone,
    header.darkTone,
    header.iv,
    header.chunkSize,
    kind,
    index,
    isFinal
  ]);
}

function deriveFileRecordNonce(baseIvBytes, counter) {
  if (!Number.isInteger(counter) || counter < 0 || counter > 0xFFFFFFFF) {
    throw new Error("File record counter is out of range.");
  }
  const nonce = new Uint8Array(baseIvBytes);
  const view = new DataView(nonce.buffer, nonce.byteOffset, nonce.byteLength);
  view.setUint32(8, view.getUint32(8, false) ^ counter, false);
  return nonce;
}

function validateFileRecordArgs(chunkSize, kind, index, isFinal) {
  if (kind !== "meta" && kind !== "data") {
    throw new Error("Unsupported file record kind.");
  }
  requireIntegerInRange(index, "File record index", 0, kind === "meta" ? 0 : MAX_FILE_CHUNKS - 1);
  if (typeof isFinal !== "boolean") {
    throw new Error("File record isFinal must be a boolean.");
  }
  if (kind === "meta" && (index !== 0 || isFinal)) {
    throw new Error("File metadata record must use index 0 and isFinal false.");
  }
}

export function parseFileHeaderV3(containerBytes) {
  const bytes = toUint8Array(containerBytes);
  if (bytes.length < FILE_MAGIC_BYTES_V3.length + 4) {
    throw new Error("Invalid tri-color file container magic.");
  }
  if (!hasMagicPrefix(bytes, FILE_MAGIC_BYTES_V3)) {
    throw new Error("Invalid tri-color file container magic.");
  }
  let offset = FILE_MAGIC_BYTES_V3.length;
  const headerLength = readUint32BigEndian(bytes, offset);
  offset += 4;
  if (
    headerLength < 2 ||
    headerLength > MAX_FILE_METADATA_BYTES ||
    offset + headerLength > bytes.length
  ) {
    throw new Error("Invalid tri-color file header length.");
  }
  let parsedHeader;
  try {
    parsedHeader = JSON.parse(TEXT_DECODER.decode(bytes.subarray(offset, offset + headerLength)));
  } catch (_) {
    throw new Error("Invalid tri-color file header JSON.");
  }
  const header = validateFileHeaderV3(parsedHeader);
  return {
    header,
    headerLength: offset + headerLength
  };
}

function resolveFilePassphrase(options) {
  return resolveCollectionPassphrase(options);
}

export async function createFileEncryptor(colors, options = {}) {
  const passphrase = normalizePassphrase(options.passphrase);
  const hasPassphrase = passphrase.length > 0;
  const kdfConfig = resolveV3KdfConfig(options);
  const chunkSize = options.chunkSize === undefined ? DEFAULT_FILE_CHUNK_SIZE : options.chunkSize;
  requireIntegerInRange(chunkSize, "File chunkSize", MIN_FILE_CHUNK_SIZE, MAX_FILE_CHUNK_SIZE);
  const cryptoApi = getCryptoOrThrow();
  const canonical = canonicalizeColors(colors);
  const salt = cryptoApi.getRandomValues(new Uint8Array(32));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const kdf = kdfConfig.name === "argon2id"
    ? {
      name: kdfConfig.name,
      salt: bytesToBase64(salt),
      memoryKiB: kdfConfig.memoryKiB,
      iterations: kdfConfig.iterations,
      parallelism: kdfConfig.parallelism
    }
    : {
      name: kdfConfig.name,
      salt: bytesToBase64(salt),
      iterations: kdfConfig.iterations
    };
  const rawKey = await deriveV3RawKey(canonical, kdf, passphrase);
  const surface = await deriveV3Surface(rawKey, salt, iv);
  const packetId = await deriveV3PacketId(salt, iv);
  const header = {
    version: TRI_COLOR_FILE_VERSION,
    kdf,
    hasPassphrase,
    iv: bytesToBase64(iv),
    mixedColor: surface.mixedColor,
    lightTone: surface.lightTone,
    darkTone: surface.darkTone,
    packetId,
    chunkSize
  };
  const safeHeader = validateFileHeaderV3(header);
  const headerJsonBytes = TEXT_ENCODER.encode(JSON.stringify(safeHeader));
  if (headerJsonBytes.length > MAX_FILE_METADATA_BYTES) {
    throw new Error("File header is too large.");
  }
  const headerBytes = concatUint8Arrays([
    FILE_MAGIC_BYTES_V3,
    writeUint32BigEndian(headerJsonBytes.length),
    headerJsonBytes
  ]);
  const key = await importRawAesKeyV2(rawKey, ["encrypt"]);
  const baseIv = iv;

  return {
    header: safeHeader,
    headerBytes,
    packetId,
    chunkSize,
    async encryptRecord(kind, index, isFinal, plaintextBytes) {
      validateFileRecordArgs(chunkSize, kind, index, isFinal);
      const plainBytes = toUint8Array(plaintextBytes);
      const maxPlain = kind === "meta" ? MAX_FILE_METADATA_BYTES : chunkSize;
      if (plainBytes.length > maxPlain) {
        throw new Error("File record exceeds the maximum size of " + maxPlain + " bytes.");
      }
      const counter = kind === "meta" ? 0 : 1 + index;
      const nonce = deriveFileRecordNonce(baseIv, counter);
      const aad = buildFileChunkAad(safeHeader, kind, index, isFinal);
      const cipherBuffer = await cryptoApi.subtle.encrypt(
        { name: "AES-GCM", iv: nonce, additionalData: aad },
        key,
        plainBytes
      );
      const cipherBytes = new Uint8Array(cipherBuffer);
      return concatUint8Arrays([writeUint32BigEndian(cipherBytes.length), cipherBytes]);
    }
  };
}

export async function createFileDecryptor(header, colors, options = {}) {
  const safeHeader = validateFileHeaderV3(header);
  const passphrase = resolveFilePassphrase(options);
  if (safeHeader.hasPassphrase && !passphrase) {
    throw new Error("This v3 file requires a passphrase.");
  }
  const effectivePassphrase = safeHeader.hasPassphrase ? passphrase : "";
  const rawKey = await deriveV3RawKey(colors, safeHeader.kdf, effectivePassphrase);
  const key = await importRawAesKeyV2(rawKey, ["decrypt"]);
  const cryptoApi = getCryptoOrThrow();
  const baseIv = base64ToBytes(safeHeader.iv);
  const chunkSize = safeHeader.chunkSize;

  return {
    header: safeHeader,
    chunkSize,
    packetId: safeHeader.packetId,
    async decryptRecord(kind, index, isFinal, framedRecordBytes) {
      validateFileRecordArgs(chunkSize, kind, index, isFinal);
      const framed = toUint8Array(framedRecordBytes);
      if (framed.length < 4 + 16) {
        throw new Error("Invalid tri-color file record.");
      }
      const cipherLength = readUint32BigEndian(framed, 0);
      if (cipherLength < 16 || cipherLength !== framed.length - 4) {
        throw new Error("Invalid tri-color file record length.");
      }
      const maxCipher = (kind === "meta" ? MAX_FILE_METADATA_BYTES : chunkSize) + 16;
      if (cipherLength > maxCipher) {
        throw new Error("Invalid tri-color file record length.");
      }
      const counter = kind === "meta" ? 0 : 1 + index;
      const nonce = deriveFileRecordNonce(baseIv, counter);
      const aad = buildFileChunkAad(safeHeader, kind, index, isFinal);
      try {
        const plainBuffer = await cryptoApi.subtle.decrypt(
          { name: "AES-GCM", iv: nonce, additionalData: aad },
          key,
          framed.subarray(4)
        );
        return new Uint8Array(plainBuffer);
      } catch (_) {
        throw new Error(
          "File decryption failed. Check that the three colors and passphrase match and the container has not been modified."
        );
      }
    }
  };
}

async function encryptFileContainerV3(fileBytes, filename, mimeType, colors, options = {}) {
  const rawBytes = toUint8Array(fileBytes);
  if (rawBytes.length > MAX_STREAM_FILE_BYTES) {
    throw new Error("File exceeds the supported size limit of " + MAX_STREAM_FILE_BYTES + " bytes.");
  }
  const encryptor = await createFileEncryptor(colors, options);
  const chunkSize = encryptor.chunkSize;
  const chunkCount = Math.max(1, Math.ceil(rawBytes.length / chunkSize));
  if (chunkCount > MAX_FILE_CHUNKS) {
    throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
  }
  const metadata = buildFileMetadata(filename, mimeType, options.title);
  const metadataBytes = encodeFileMetadata(metadata);
  const parts = [
    encryptor.headerBytes,
    await encryptor.encryptRecord("meta", 0, false, metadataBytes)
  ];
  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * chunkSize;
    const chunk = rawBytes.subarray(start, Math.min(rawBytes.length, start + chunkSize));
    parts.push(await encryptor.encryptRecord("data", index, index === chunkCount - 1, chunk));
  }
  return concatUint8Arrays(parts);
}

async function decryptFileContainerV3(containerBytes, colors, options = {}) {
  const bytes = toUint8Array(containerBytes);
  const { header, headerLength } = parseFileHeaderV3(bytes);
  const decryptor = await createFileDecryptor(header, colors, options);
  const totalLength = bytes.length;
  let offset = headerLength;
  if (offset + 4 + 16 > totalLength) {
    throw new Error("Invalid tri-color file container.");
  }
  const metaLength = readUint32BigEndian(bytes, offset);
  if (
    metaLength < 16 ||
    metaLength > MAX_FILE_METADATA_BYTES + 16 ||
    offset + 4 + metaLength > totalLength
  ) {
    throw new Error("Invalid tri-color file metadata record length.");
  }
  if (offset + 4 + metaLength === totalLength) {
    throw new Error("Invalid tri-color file container: missing data record.");
  }
  const metaPlain = await decryptor.decryptRecord(
    "meta",
    0,
    false,
    bytes.subarray(offset, offset + 4 + metaLength)
  );
  offset += 4 + metaLength;
  let parsedMetadata;
  try {
    parsedMetadata = JSON.parse(TEXT_DECODER.decode(metaPlain));
  } catch (_) {
    throw new Error("Invalid decrypted file metadata JSON.");
  }
  const metadata = validateFileMetadata(parsedMetadata);
  const dataChunks = [];
  let totalDataBytes = 0;
  for (let index = 0; index < MAX_FILE_CHUNKS; index += 1) {
    if (offset + 4 > totalLength) {
      throw new Error("Invalid tri-color file container: missing final data record.");
    }
    const recordLength = readUint32BigEndian(bytes, offset);
    if (
      recordLength < 16 ||
      recordLength > header.chunkSize + 16 ||
      offset + 4 + recordLength > totalLength
    ) {
      throw new Error("Invalid tri-color file record length.");
    }
    const isFinal = offset + 4 + recordLength === totalLength;
    const framed = bytes.subarray(offset, offset + 4 + recordLength);
    const chunkPlain = await decryptor.decryptRecord("data", index, isFinal, framed);
    dataChunks.push(chunkPlain);
    totalDataBytes += chunkPlain.length;
    if (totalDataBytes > MAX_STREAM_FILE_BYTES) {
      throw new Error("Decrypted file exceeds the supported size limit.");
    }
    offset += 4 + recordLength;
    if (isFinal) {
      if (offset !== totalLength) {
        throw new Error("Invalid tri-color file container: trailing data.");
      }
      return {
        header,
        metadata,
        data: concatUint8Arrays(dataChunks)
      };
    }
  }
  throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
}

export async function encryptFileBytes(fileBytes, filename, mimeType, colors, options = {}) {
  const requested = options.version === undefined ? "v3" : options.version;
  if (requested === "v2") {
    return encryptFileContainerV2(fileBytes, filename, mimeType, colors, options);
  }
  if (requested === "v3") {
    return encryptFileContainerV3(fileBytes, filename, mimeType, colors, options);
  }
  throw new Error("Unsupported file container version: " + options.version);
}

export async function decryptFileBytes(containerBytes, colors, options = {}) {
  const bytes = toUint8Array(containerBytes);
  if (hasMagicPrefix(bytes, FILE_MAGIC_BYTES_V2)) {
    return decryptFileContainerV2(bytes, colors);
  }
  if (hasMagicPrefix(bytes, FILE_MAGIC_BYTES_V3)) {
    return decryptFileContainerV3(bytes, colors, options);
  }
  throw new Error("Invalid tri-color file container magic.");
}

export { parseFileContainerV2 as parseFileContainer };
