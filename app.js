import {
  DEFAULT_BATCH_TITLE,
  DEFAULT_FILE_CHUNK_SIZE,
  DEFAULT_SINGLE_TITLE,
  FILE_MAGIC_V2_TEXT,
  FILE_MAGIC_V3_TEXT,
  FILE_MAGIC_V5_TEXT,
  FILE_MAGIC_V6_TEXT,
  FILE_MAGIC_V8_TEXT,
  MAX_FILE_CHUNKS,
  MAX_FILE_CONTAINER_BYTES,
  MAX_FILE_METADATA_BYTES,
  MAX_SOURCE_BYTES,
  MAX_STREAM_FILE_BYTES,
  MAX_V6_FILE_HEADER_BYTES,
  MAX_V8_FILE_HEADER_BYTES,
  TRI_COLOR_BATCH_VERSION,
  buildBatchExportEntries,
  buildBatchZipBytes,
  buildExportPage,
  buildFileMetadata,
  createFileDecryptor,
  createFileDecryptorV5,
  createFileDecryptorV6,
  createFileDecryptorV8,
  createFileEncryptor,
  createFileEncryptorV5,
  createFileEncryptorV6,
  createFileEncryptorV8,
  createZipBytes,
  decryptCollection,
  decryptFileBytes,
  encodeFileMetadata,
  encryptBatchText,
  encryptPacket,
  encryptPolicyPacket,
  encryptQuorumPacket,
  encryptQuorumPacketV5,
  extractPacketJsonFromHtml,
  formatTriSkeleton,
  normalizeHex,
  parseBatchLines,
  parseDecryptSource,
  parseFileHeaderV3,
  parseFileHeaderV5,
  parseFileHeaderV6,
  parseFileHeaderV8,
  resolveTheme,
  rotateCollection,
  sanitizeFilename,
  validatePacket,
  validatePrismPolicy,
  validatePrismPolicySetup,
  validateQuorumFileSetup,
  validateFileMetadata
} from "./shared/tri-color-core.js";
import {
  buildPrismCardPage,
  derivePrismCardId,
  derivePrismCardSwatches,
  generatePrismCard,
  normalizePrismCardCode,
  parsePrismCardCode
} from "./shared/prism-card.js";

const $ = (id) => document.getElementById(id);

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();
const FILE_MAGIC_V2_BYTES = TEXT_ENCODER.encode(FILE_MAGIC_V2_TEXT);
const FILE_MAGIC_V3_BYTES = TEXT_ENCODER.encode(FILE_MAGIC_V3_TEXT);
const FILE_MAGIC_V5_BYTES = TEXT_ENCODER.encode(FILE_MAGIC_V5_TEXT);
const FILE_MAGIC_V6_BYTES = TEXT_ENCODER.encode(FILE_MAGIC_V6_TEXT);
const FILE_MAGIC_V8_BYTES = TEXT_ENCODER.encode(FILE_MAGIC_V8_TEXT);
const FILE_HEADER_PROBE_BYTES =
  Math.max(FILE_MAGIC_V3_BYTES.length, FILE_MAGIC_V5_BYTES.length, FILE_MAGIC_V8_BYTES.length) +
  4 + MAX_FILE_METADATA_BYTES;
// v8 policy files keep their public JSON header (≤ 64 KiB) right after the 16-byte magic
// and the 4-byte big-endian header length: read only this bounded prefix for parsing.
const V6_FILE_HEADER_PREFIX_BYTES =
  FILE_MAGIC_V6_BYTES.length + 4 + MAX_V6_FILE_HEADER_BYTES;
const V8_FILE_HEADER_PREFIX_BYTES =
  FILE_MAGIC_V8_BYTES.length + 4 + MAX_V8_FILE_HEADER_BYTES;
// v6 quorum and v8 policy .pseal files both keep a ≤ 64 KiB public JSON header right after
// the 16-byte magic and the 4-byte length prefix; the Human Wall import reads only this prefix.
const HUMAN_FILE_HEADER_PREFIX_BYTES =
  Math.max(V6_FILE_HEADER_PREFIX_BYTES, V8_FILE_HEADER_PREFIX_BYTES);

const state = {
  latestSinglePacket: null,
  latestSinglePasskey: null,
  latestBatchEnvelope: null,
  latestTriSkeleton: "",
  latestOutputKind: null,
  latestRotate: null,
  latestFilePasskey: null,
  activeMode: "single",
  singleEncryptBusy: false,
  decryptBusy: false,
  decryptPasskeyInfo: null,
  decryptProbeTimer: null,
  fileBusy: false,
  rotateBusy: false,
  activeCard: null,
  cardGenerating: false,
  latestQuorumPacket: null,
  quorumEncryptBusy: false,
  quorumFileEncryptBusy: false,
  latestPolicyPacket: null,
  policyEncryptBusy: false,
  policyFileEncryptBusy: false,
  quorumDecryptPacket: null,
  quorumDecryptPacketId: "",
  quorumDecryptVersion: "",
  quorumDecryptFingerprint: "",
  quorumDecryptPasskeyShareIndices: [],
  quorumDecryptBusy: false,
  quorumDecryptParseTimer: null,
  quorumDecryptFile: null,
  cardStream: null,
  cardScanTimer: null,
  cardScanning: false,
  cardScanRequestId: 0
};

const PRISM_CARD_SCHEMA = "prism-card/v1";
const QUORUM_MAX_PARTICIPANTS = 16;
const QUORUM_DEFAULT_PARTICIPANTS = 2;
const MAX_CARD_FILE_BYTES = 2 * 1024 * 1024;

const keyBindings = [
  { picker: $("keyColorA"), text: $("keyHexA") },
  { picker: $("keyColorB"), text: $("keyHexB") },
  { picker: $("keyColorC"), text: $("keyHexC") }
];

const rotateNewKeyBindings = [
  { picker: $("rotateNewColorA"), text: $("rotateNewHexA") },
  { picker: $("rotateNewColorB"), text: $("rotateNewHexB") },
  { picker: $("rotateNewColorC"), text: $("rotateNewHexC") }
];

const ui = {
  previewModeBadge: $("previewModeBadge"),
  previewTitle: $("previewTitle"),
  previewSummary: $("previewSummary"),
  mixLabel: $("mixLabel"),
  canonicalLabel: $("canonicalLabel"),
  triShortLabel: $("triShortLabel"),
  mixSwatch: $("mixSwatch"),
  lightSwatch: $("lightSwatch"),
  darkSwatch: $("darkSwatch"),
  mixSwatchLabel: $("mixSwatchLabel"),
  lightSwatchLabel: $("lightSwatchLabel"),
  darkSwatchLabel: $("darkSwatchLabel"),
  triView: $("triView"),
  globalStatus: $("globalStatus"),
  keyPassphrase: $("keyPassphrase"),
  keyKdf: $("keyKdf"),
  singleTitle: $("singleTitle"),
  singlePlain: $("singlePlain"),
  singlePacketOutput: $("singlePacketOutput"),
  singleStatus: $("singleStatus"),
  batchTitlePrefix: $("batchTitlePrefix"),
  batchLines: $("batchLines"),
  batchPacketOutput: $("batchPacketOutput"),
  batchStatus: $("batchStatus"),
  batchCountLabel: $("batchCountLabel"),
  batchVersionLabel: $("batchVersionLabel"),
  batchFingerprintLabel: $("batchFingerprintLabel"),
  decryptInput: $("decryptInput"),
  decryptFile: $("decryptFile"),
  decryptStatus: $("decryptStatus"),
  decryptOutput: $("decryptOutput"),
  filePlainInput: $("filePlainInput"),
  fileCipherInput: $("fileCipherInput"),
  fileHumanGate: $("fileHumanGate"),
  filePasskeyGate: $("filePasskeyGate"),
  filePasskeyRow: $("filePasskeyRow"),
  filePasskeyActions: $("filePasskeyActions"),
  filePasskeyDownloadBtn: $("filePasskeyDownloadBtn"),
  fileEncryptBtn: $("fileEncryptBtn"),
  fileDecryptBtn: $("fileDecryptBtn"),
  fileStatus: $("fileStatus"),
  rotateSource: $("rotateSource"),
  rotateSourceFile: $("rotateSourceFile"),
  rotateChangeKey: $("rotateChangeKey"),
  rotateNewKeyFields: $("rotateNewKeyFields"),
  rotateNewPassphrase: $("rotateNewPassphrase"),
  rotateRunBtn: $("rotateRunBtn"),
  rotateDownloadJsonBtn: $("rotateDownloadJsonBtn"),
  rotateDownloadHtmlBtn: $("rotateDownloadHtmlBtn"),
  rotateDownloadZipBtn: $("rotateDownloadZipBtn"),
  rotateKindLabel: $("rotateKindLabel"),
  rotateVersionLabel: $("rotateVersionLabel"),
  rotateDetailLabel: $("rotateDetailLabel"),
  rotateOutput: $("rotateOutput"),
  rotateStatus: $("rotateStatus"),
  cardLabel: $("cardLabel"),
  cardGenerateBtn: $("cardGenerateBtn"),
  cardDownloadHtmlBtn: $("cardDownloadHtmlBtn"),
  cardDownloadJsonBtn: $("cardDownloadJsonBtn"),
  cardActiveInfo: $("cardActiveInfo"),
  cardPreview: $("cardPreview"),
  cardPreviewLabel: $("cardPreviewLabel"),
  cardPreviewId: $("cardPreviewId"),
  cardPreviewCode: $("cardPreviewCode"),
  cardPreviewSwatches: $("cardPreviewSwatches"),
  cardCodeInput: $("cardCodeInput"),
  cardImportBtn: $("cardImportBtn"),
  cardFileInput: $("cardFileInput"),
  cardVideo: $("cardVideo"),
  cardCanvas: $("cardCanvas"),
  cardScanBtn: $("cardScanBtn"),
  cardScanStopBtn: $("cardScanStopBtn"),
  cardScanStatus: $("cardScanStatus"),
  cardClearBtn: $("cardClearBtn"),
  cardStatus: $("cardStatus"),
  singleHumanGate: $("singleHumanGate"),
  singlePasskeyFields: $("singlePasskeyFields"),
  singlePasskeyGate: $("singlePasskeyGate"),
  singlePasskeyActions: $("singlePasskeyActions"),
  v5PasskeyDownloadBtn: $("v5PasskeyDownloadBtn"),
  singleEncryptBtn: $("singleEncryptBtn"),
  decryptBtn: $("decryptBtn"),
  passkeyDecryptRow: $("passkeyDecryptRow"),
  passkeyDecryptBtn: $("passkeyDecryptBtn"),
  passkeyDecryptNote: $("passkeyDecryptNote"),
  quorumParticipants: $("quorumParticipants"),
  quorumAddParticipantBtn: $("quorumAddParticipantBtn"),
  quorumThreshold: $("quorumThreshold"),
  quorumTitle: $("quorumTitle"),
  quorumPlain: $("quorumPlain"),
  quorumRunBtn: $("quorumRunBtn"),
  quorumStatus: $("quorumStatus"),
  quorumOutput: $("quorumOutput"),
  quorumDownloadJsonBtn: $("quorumDownloadJsonBtn"),
  quorumDownloadHtmlBtn: $("quorumDownloadHtmlBtn"),
  quorumFileInput: $("quorumFileInput"),
  quorumFileRunBtn: $("quorumFileRunBtn"),
  quorumFileStatus: $("quorumFileStatus"),
  policyText: $("policyText"),
  policyTemplateBtn: $("policyTemplateBtn"),
  policyRunBtn: $("policyRunBtn"),
  policyStatus: $("policyStatus"),
  policyOutput: $("policyOutput"),
  policyDownloadJsonBtn: $("policyDownloadJsonBtn"),
  policyDownloadHtmlBtn: $("policyDownloadHtmlBtn"),
  policyFileInput: $("policyFileInput"),
  policyFileRunBtn: $("policyFileRunBtn"),
  policyFileStatus: $("policyFileStatus"),
  quorumDecryptSource: $("quorumDecryptSource"),
  quorumDecryptFile: $("quorumDecryptFile"),
  quorumPolicyFileInput: $("quorumPolicyFileInput"),
  quorumParseBtn: $("quorumParseBtn"),
  quorumDecryptMeta: $("quorumDecryptMeta"),
  quorumDecryptRows: $("quorumDecryptRows"),
  quorumDecryptBtn: $("quorumDecryptBtn"),
  quorumPasskeyDecryptBtn: $("quorumPasskeyDecryptBtn"),
  quorumPasskeyDecryptNote: $("quorumPasskeyDecryptNote"),
  quorumDecryptStatus: $("quorumDecryptStatus"),
  quorumDecryptOutput: $("quorumDecryptOutput")
};

function getPassphrase() {
  return ui.keyPassphrase ? ui.keyPassphrase.value : "";
}

function getKdf() {
  const value = ui.keyKdf ? String(ui.keyKdf.value || "").trim().toLowerCase() : "argon2id";
  return value === "pbkdf2" || value === "pbkdf2-sha256" ? "pbkdf2-sha256" : "argon2id";
}

function describeKdf(name) {
  if (name === "argon2id") {
    return "Argon2id";
  }
  if (name === "pbkdf2-sha256" || name === "pbkdf2") {
    return "PBKDF2-SHA256";
  }
  return "legacy";
}

function countLabel(count, singular) {
  return count + " " + singular + (count === 1 ? "" : "s");
}

function getKeyColors() {
  return keyBindings.map((binding) => normalizeHex(binding.text.value));
}

function setStatus(node, message, tone = "") {
  node.textContent = message;
  node.dataset.tone = tone;
}

function delay(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function yieldToUi() {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return bytes + " B";
  }
  if (bytes < 1024 * 1024) {
    return (bytes / 1024).toFixed(1) + " KB";
  }
  if (bytes < 1024 * 1024 * 1024) {
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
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

function readUint32BigEndian(bytes, offset) {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
}

function syncColorBinding(binding, source) {
  try {
    const normalized = normalizeHex(source === "picker" ? binding.picker.value : binding.text.value);
    binding.picker.value = normalized;
    binding.text.value = normalized;
  } catch (_) {
    if (source === "picker") {
      binding.text.value = binding.picker.value.toUpperCase();
    }
  }

  refreshPreview();
}

function syncRotateNewBinding(binding, source) {
  try {
    const normalized = normalizeHex(source === "picker" ? binding.picker.value : binding.text.value);
    binding.picker.value = normalized;
    binding.text.value = normalized;
  } catch (_) {
    if (source === "picker") {
      binding.text.value = binding.picker.value.toUpperCase();
    }
  }
}

function assignPreset(colors) {
  colors.forEach((hex, index) => {
    const normalized = normalizeHex(hex);
    keyBindings[index].picker.value = normalized;
    keyBindings[index].text.value = normalized;
  });

  refreshPreview();
}

function randomColor() {
  const bytes = window.crypto.getRandomValues(new Uint8Array(3));
  return Array.from(bytes)
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .replace(/^/, "#");
}

function updateTheme(colors) {
  const theme = resolveTheme(colors);

  document.documentElement.style.setProperty("--mix-color", theme.mixedColor);
  document.documentElement.style.setProperty("--mix-light", theme.lightTone);
  document.documentElement.style.setProperty("--mix-dark", theme.darkTone);

  ui.mixLabel.textContent = theme.mixedColor;
  ui.canonicalLabel.textContent = theme.canonical.join(" · ");
  ui.triShortLabel.textContent = theme.triSkeleton.slice(0, 18) + " ... " + theme.triSkeleton.slice(-18);
  ui.mixSwatch.style.background = theme.mixedColor;
  ui.lightSwatch.style.background = theme.lightTone;
  ui.darkSwatch.style.background = theme.darkTone;
  ui.mixSwatchLabel.textContent = theme.mixedColor;
  ui.lightSwatchLabel.textContent = theme.lightTone;
  ui.darkSwatchLabel.textContent = theme.darkTone;
  ui.triView.textContent = "Ternary skeleton:\n" + formatTriSkeleton(theme.triSkeleton);

  state.latestTriSkeleton = theme.triSkeleton;
  return theme;
}

function getActiveModeText() {
  const count = parseBatchLines(ui.batchLines.value).length;

  if (state.activeMode === "batch") {
    const prefix = ui.batchTitlePrefix.value.trim() || DEFAULT_BATCH_TITLE;
    return {
      badge: "v3 Batch Run",
      title: prefix,
      summary: count > 0
        ? "Batch mode has detected " + count + " item(s). Batch stays on v3: every packet and the batch MAC share the same tri-color key set, passphrase mode, and KDF. v4/v5/v7 human-gate packets cannot enter batch envelopes."
        : "Batch mode treats each non-empty line as one item. v3 envelopes hold up to 20 packets with a shared KDF and passphrase mode; v4/v5/v7 human-gate packets stay single artifacts."
    };
  }

  if (state.activeMode === "decrypt") {
    return {
      badge: "Decrypt Check",
      title: "Restore with the original tri-color key",
      summary: "Decrypt accepts v1/v2/v3 single packets, batch envelopes, exported HTML pages, v4/v5 single-card packets, v5 human-gate packets (card-only or WebAuthn passkey PRF), and v7 Prism Policy packets. v5 passkey single packets use the explicit passkey verification button; v4/v5 k-of-n quorum packets and every v7 Prism Policy packet (including single-human policies) are routed to the Human Wall panel's policy/quorum decrypt section, where v5/v7 passkey-required shares are unlocked with the quorum Passkey PRF button and any one satisfied policy clause unlocks. v6 quorum streaming files and v8 Prism Policy streaming files are binary .pseal containers: import them directly in the Human Wall decrypt section via「导入 v6 阈值流 / v8 策略流 .pseal 文件」— they are not JSON and are not handled by this panel."
    };
  }

  if (state.activeMode === "file") {
    const fileHuman = Boolean(ui.fileHumanGate && ui.fileHumanGate.checked);
    const filePasskey = fileHuman && Boolean(ui.filePasskeyGate && ui.filePasskeyGate.checked);
    return {
      badge: filePasskey ? "v5 Passkey File Vault" : (fileHuman ? "v5 Human Gate File Vault" : "Streaming File Vault"),
      title: fileHuman
        ? "Encrypt a .pseal file behind the v5 human gate"
        : "Encrypt or decrypt a .pseal file in 1 MiB chunks",
      summary: fileHuman
        ? "v5 files are single-share streaming containers (PRISMSEALFILEv5) that also require the active Prism Card" +
          (filePasskey ? " and a WebAuthn passkey PRF user-verification factor" : "") +
          ". Recipients still need the three colors and optional passphrase; v3 stays the default when the v5 human gate is unchecked. v6 quorum streaming files (.pseal) and v8 Prism Policy streaming files (.pseal) are not handled by this File panel: import them in the Human Wall policy/quorum decrypt section."
        : "v3 containers stream 1 MiB chunks with AES-GCM 256 and Argon2id (or PBKDF2 fallback), up to 16 GiB and 16,384 chunks (browser memory still applies). Legacy v2 containers decrypt in memory up to 64 MiB. Check the v5 human gate to add the active Prism Card (and optional passkey PRF). v6 quorum streaming files and v8 Prism Policy streaming files (.pseal) are decrypted in the Human Wall decrypt section, not here."
    };
  }

  if (state.activeMode === "rotate") {
    return {
      badge: "Migrate / Rotate",
      title: "Upgrade old packets or rotate the tri-color key",
      summary: "Migrate / rotate always outputs v3: keep the current colors (v1/v2 are upgraded) or switch to a new tri-color key and passphrase. Batch output is split into multiple envelopes when needed. v4/v5/v7 human-gate packets, v6 quorum streaming files and v8 Prism Policy streaming files are not supported by migrate/rotate."
    };
  }

  if (state.activeMode === "human") {
    return {
      badge: "v4/v5/v6/v7/v8 Human Wall",
      title: "Prism Card · Passkey PRF · k-of-n Quorum · v6 Quorum Stream · Prism Policy v7 + v8 Stream",
      summary: state.activeCard
        ? "Active Prism Card " + state.activeCard.id + " (" + state.activeCard.label + "). v4/v5 single-card packets bind this offline card; v5 can add a WebAuthn passkey PRF factor in the Single and File panels. A k-of-n quorum needs any k complete human share rows; v5 quorum, v6 quorum files, v7 Prism Policy packets and v8 Prism Policy streaming files can bind a fresh WebAuthn passkey PRF to each selected participant. v6 (tri-color-file/v6 .pseal threshold streams), Prism Policy v7 (1–8 OR threshold clauses, JSON/HTML packets) and v8 (tri-color-file/v8 .pseal streaming files) are imported in the decrypt card below and reuse the quorum rows while reading each participant's manual Prism Card code, not this active card. Card codes stay in page memory only."
        : "Generate or import an offline Prism Card to seal a v4/v5 single-card packet or a v5 passkey file, or build a v4/v5 k-of-n human quorum (v5 with optional per-participant WebAuthn passkey PRF). v6 Quorum Stream files (tri-color-file/v6 .pseal threshold streams) reuse the quorum rows and threshold k without an active card. Prism Policy v7 (1–8 OR threshold clauses, JSON/HTML packets) and v8 (tri-color-file/v8 .pseal streaming policy files) also reuse the quorum rows and each participant's manual Prism Card code — no active card is required. v6/v8 .pseal files are imported in the decrypt card below, not in the File panel. Ordinary single, batch and rotate flows keep using v3."
    };
  }

  const singleTitle = ui.singleTitle.value.trim() || DEFAULT_SINGLE_TITLE;
  const singlePlain = ui.singlePlain.value.trim();
  const passphraseNote = getPassphrase() ? " plus the optional shared passphrase" : "";
  if (ui.singleHumanGate && ui.singleHumanGate.checked) {
    if (ui.singlePasskeyGate && ui.singlePasskeyGate.checked) {
      return {
        badge: "v5 Passkey Human Wall",
        title: singleTitle,
        summary: state.activeCard
          ? (singlePlain
            ? singlePlain.slice(0, 46) + (singlePlain.length > 46 ? "..." : "") + " · v5 passkey gate with Prism Card " + state.activeCard.id
            : "v5 passkey packet: the AES-GCM key is bound to the three colors, optional passphrase, KDF, offline Prism Card " + state.activeCard.id + ", and a WebAuthn passkey PRF released after user verification.")
          : "v5 human gate is selected but no Prism Card is loaded. Generate or import a Prism Card in the Human Wall panel before encrypting."
      };
    }
    return {
      badge: "v4 Human Wall Single",
      title: singleTitle,
      summary: state.activeCard
        ? (singlePlain
          ? singlePlain.slice(0, 46) + (singlePlain.length > 46 ? "..." : "") + " · v4 human gate with Prism Card " + state.activeCard.id
          : "v4 single-card packet: the AES-GCM key is bound to the three colors, optional passphrase, KDF, and offline Prism Card " + state.activeCard.id + ".")
        : "v4 human gate is selected but no Prism Card is loaded. Generate or import a Prism Card in the Human Wall panel before encrypting."
    };
  }
  return {
    badge: "Single Packet",
    title: singleTitle,
    summary: singlePlain
      ? singlePlain.slice(0, 58) + (singlePlain.length > 58 ? "..." : "")
      : "Only the mixed-color surface is public. v3 derives the AES-GCM key from the three colors" + passphraseNote + " using Argon2id by default."
  };
}

function refreshPreview() {
  try {
    const theme = updateTheme(getKeyColors());
    const modeText = getActiveModeText();
    const singleHuman = Boolean(ui.singleHumanGate && ui.singleHumanGate.checked);
    const singlePasskey = singleHuman && Boolean(ui.singlePasskeyGate && ui.singlePasskeyGate.checked);
    const fileHuman = Boolean(ui.fileHumanGate && ui.fileHumanGate.checked);
    const filePasskey = fileHuman && Boolean(ui.filePasskeyGate && ui.filePasskeyGate.checked);
    let humanNote = "";
    if (state.activeMode === "human" || singleHuman || fileHuman) {
      const gateLabels = [];
      if (singleHuman || fileHuman || state.activeMode === "human") {
        gateLabels.push("the offline Prism Card" + (state.activeCard ? " (" + state.activeCard.id + ")" : " (none loaded yet)"));
      }
      if (singlePasskey || filePasskey) {
        gateLabels.push("a WebAuthn passkey PRF factor on rpId " + location.hostname);
      }
      humanNote = " Human Wall binds " + gateLabels.join(" and ") + ".";
    }

    ui.previewModeBadge.textContent = modeText.badge;
    ui.previewTitle.textContent = modeText.title;
    ui.previewSummary.textContent = modeText.summary;
    setStatus(
      ui.globalStatus,
      "Theme refreshed. The active mixed color is " + theme.mixedColor + ". New v3 output uses " +
        describeKdf(getKdf()) + (getPassphrase() ? " with the shared passphrase" : " without a passphrase") +
        "; each encryption run adds a fresh salt and IV." + humanNote
    );
  } catch (error) {
    setStatus(ui.globalStatus, error.message, "danger");
  }
}

function activateMode(mode) {
  if (mode !== "human" && state.cardScanning) {
    stopCardScan("", "Camera scan stopped.");
  }
  state.activeMode = mode;
  document.querySelectorAll(".mode-tab").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === mode);
  });
  document.querySelectorAll(".mode-panel").forEach((panel) => {
    panel.classList.toggle("is-active", panel.dataset.panel === mode);
  });
  refreshPreview();
}

function updateBatchSummary(envelope) {
  if (!envelope) {
    ui.batchCountLabel.textContent = "0";
    ui.batchVersionLabel.textContent = TRI_COLOR_BATCH_VERSION;
    ui.batchFingerprintLabel.textContent = "-";
    return;
  }

  ui.batchCountLabel.textContent = String(envelope.itemCount);
  ui.batchVersionLabel.textContent = envelope.version;
  ui.batchFingerprintLabel.textContent = envelope.batchId || envelope.triFingerprint || "-";
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function triggerBlobDownload(filename, blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/* ---------- v5 Human Wall 2.0: WebAuthn passkey PRF helpers ---------- */

const PASSKEY_RP_NAME = "PrismSeal";
const PASSKEY_TIMEOUT_MS = 60000;

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return window.btoa(binary);
}

function base64ToBytes(base64) {
  const binary = window.atob(String(base64 || ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(text) {
  const normalized = String(text || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return base64ToBytes(padded);
}

function ensureWebAuthnAvailable() {
  if (!window.isSecureContext) {
    throw new Error(
      "WebAuthn passkey PRF requires a secure context (HTTPS or http://localhost). " +
        "Open PrismSeal over HTTPS/localhost, or use the CLI / exported v5 HTML page with a PRF output."
    );
  }
  if (
    !navigator.credentials ||
    typeof navigator.credentials.create !== "function" ||
    typeof navigator.credentials.get !== "function" ||
    typeof window.PublicKeyCredential !== "function"
  ) {
    throw new Error(
      "This browser does not support WebAuthn passkeys. Use a browser with WebAuthn PRF support, " +
        "or use the CLI / exported v5 HTML page with a PRF output."
    );
  }
  const host = String(location.hostname || "").trim();
  if (
    !host ||
    !/^[A-Za-z0-9.-]+$/.test(host) ||
    host.startsWith(".") ||
    host.endsWith(".") ||
    host.includes("..")
  ) {
    throw new Error(
      "WebAuthn passkeys require a valid RP ID domain (for example http://localhost or an HTTPS domain); " +
        "IP addresses are not valid RP IDs."
    );
  }
}

function describeWebAuthnError(error, action) {
  const name = error && error.name ? error.name : "";
  const message = error && error.message ? error.message : String(error);
  if (name === "NotAllowedError" || name === "AbortError") {
    return new Error(
      "Passkey " + action + " was cancelled, timed out, or no matching credential/authenticator was available."
    );
  }
  if (name === "SecurityError") {
    return new Error(
      "Passkey " + action + " failed for this origin: " + message + ". WebAuthn passkeys are origin-bound; " +
        "open PrismSeal on the domain that created the passkey (for example http://localhost:<port>), " +
        "or use the CLI / exported v5 HTML page with a PRF output obtained on the matching origin."
    );
  }
  if (name === "NotSupportedError") {
    return new Error("This authenticator/browser does not support the WebAuthn PRF extension: " + message);
  }
  if (name === "InvalidStateError") {
    return new Error("This passkey is already registered on the authenticator: " + message);
  }
  return new Error("Passkey " + action + " failed: " + message);
}

function readPasskeyPrfResult(credential) {
  let results = null;
  try {
    const extensionResults = credential && typeof credential.getClientExtensionResults === "function"
      ? credential.getClientExtensionResults()
      : null;
    results = extensionResults && extensionResults.prf && extensionResults.prf.results
      ? extensionResults.prf.results
      : null;
  } catch (_) {
    results = null;
  }
  if (!results) {
    throw new Error(
      "The authenticator did not return a WebAuthn PRF result. Use an authenticator that supports the " +
        "PRF extension (for example a platform passkey or a CTAP2 authenticator with PRF)."
    );
  }
  const first = results.first;
  if (!first) {
    throw new Error(
      "The authenticator returned a PRF extension without a 'first' result for this salt. " +
        "Use an authenticator with PRF support or re-register the passkey."
    );
  }
  let bytes;
  if (first instanceof ArrayBuffer) {
    bytes = new Uint8Array(first);
  } else if (ArrayBuffer.isView(first)) {
    bytes = new Uint8Array(first.buffer, first.byteOffset, first.byteLength);
  } else {
    throw new Error("The WebAuthn PRF result has an unsupported format.");
  }
  if (bytes.length !== 32) {
    throw new Error("The WebAuthn PRF result must be exactly 32 bytes (got " + bytes.length + ").");
  }
  return bytes;
}

async function evaluatePasskeyPrf(rawIdBytes, saltBytes, rpId) {
  let assertion;
  try {
    assertion = await navigator.credentials.get({
      publicKey: {
        challenge: window.crypto.getRandomValues(new Uint8Array(32)),
        rpId,
        allowCredentials: [{ type: "public-key", id: rawIdBytes }],
        userVerification: "required",
        timeout: PASSKEY_TIMEOUT_MS,
        extensions: { prf: { eval: { first: saltBytes } } }
      }
    });
  } catch (error) {
    throw describeWebAuthnError(error, "verification");
  }
  if (!assertion) {
    throw new Error("Passkey verification returned no assertion.");
  }
  return readPasskeyPrfResult(assertion);
}

async function createPasskeyPrf() {
  ensureWebAuthnAvailable();
  const rpId = location.hostname;
  const salt = window.crypto.getRandomValues(new Uint8Array(32));
  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const userId = window.crypto.getRandomValues(new Uint8Array(16));
  const userName = "prismseal-" + Array.from(userId, (byte) => byte.toString(16).padStart(2, "0")).join("");
  let credential;
  try {
    credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { id: rpId, name: PASSKEY_RP_NAME },
        user: { id: userId, name: userName, displayName: "PrismSeal Passkey" },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 }
        ],
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        timeout: PASSKEY_TIMEOUT_MS,
        extensions: { prf: { eval: { first: salt } } }
      }
    });
  } catch (error) {
    throw describeWebAuthnError(error, "registration");
  }
  if (!credential || !credential.rawId) {
    throw new Error("Passkey registration returned no credential.");
  }
  // Some authenticators only release the PRF output on assertion; always run get with the same salt.
  const prfBytes = await evaluatePasskeyPrf(new Uint8Array(credential.rawId), salt, rpId);
  return {
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    salt: bytesToBase64(salt),
    rpId,
    prf: bytesToBase64(prfBytes)
  };
}

async function acquirePasskeyPrf(descriptor) {
  const target = descriptor && typeof descriptor === "object" ? descriptor : {};
  if (
    typeof target.credentialId !== "string" ||
    target.credentialId.length < 8 ||
    target.credentialId.length > 1366 ||
    !/^[A-Za-z0-9_-]+$/.test(target.credentialId)
  ) {
    throw new Error("This v5 human share has an invalid passkey credentialId descriptor.");
  }
  if (typeof target.rpId !== "string" || !target.rpId.trim()) {
    throw new Error("This v5 human share has an invalid passkey rpId descriptor.");
  }
  if (target.rpId !== location.hostname) {
    throw new Error(
      "Passkey origin mismatch: this passkey is bound to RP ID \"" + target.rpId +
        "\", but the current page origin is \"" + location.hostname + "\". WebAuthn credentials are origin-bound. " +
        "Open PrismSeal on the origin that created the passkey (https://" + target.rpId + "/), " +
        "or use the CLI / exported v5 HTML page with a PRF output obtained on the matching origin."
    );
  }
  let saltBytes;
  try {
    saltBytes = base64ToBytes(String(target.salt || ""));
  } catch (_) {
    throw new Error("This v5 human share has an invalid passkey salt descriptor.");
  }
  if (saltBytes.length !== 32) {
    throw new Error("The passkey salt must be exactly 32 bytes.");
  }
  let rawIdBytes;
  try {
    rawIdBytes = base64UrlToBytes(target.credentialId);
  } catch (_) {
    throw new Error("This v5 human share has an invalid passkey credentialId descriptor.");
  }
  if (rawIdBytes.length < 8 || rawIdBytes.length > 1024) {
    throw new Error("This v5 human share has an invalid passkey credentialId length.");
  }
  ensureWebAuthnAvailable();
  const prfBytes = await evaluatePasskeyPrf(rawIdBytes, saltBytes, target.rpId);
  return {
    prf: bytesToBase64(prfBytes),
    credentialId: target.credentialId
  };
}

function syncPasskeyDownloadButtons() {
  const hasSinglePasskey = Boolean(state.latestSinglePasskey);
  const hasFilePasskey = Boolean(state.latestFilePasskey);
  if (ui.singlePasskeyActions) {
    ui.singlePasskeyActions.classList.toggle("hidden", !hasSinglePasskey);
  }
  if (ui.v5PasskeyDownloadBtn) {
    ui.v5PasskeyDownloadBtn.disabled = !hasSinglePasskey;
  }
  if (ui.filePasskeyActions) {
    ui.filePasskeyActions.classList.toggle("hidden", !hasFilePasskey);
  }
  if (ui.filePasskeyDownloadBtn) {
    ui.filePasskeyDownloadBtn.disabled = !hasFilePasskey;
  }
}

function handlePasskeyJsonDownload(passkey, statusNode, scopeLabel) {
  if (!passkey) {
    setStatus(
      statusNode,
      "No passkey PRF is available for the latest " + scopeLabel +
        " output yet. Encrypt with the passkey option checked first.",
      "danger"
    );
    return;
  }
  const payload = {
    credentialId: passkey.credentialId,
    salt: passkey.salt,
    rpId: passkey.rpId,
    prf: passkey.prf
  };
  const filename =
    sanitizeFilename("prismseal-passkey-" + passkey.rpId + "-" + passkey.credentialId.slice(0, 10), "prismseal-passkey") +
    ".json";
  triggerDownload(filename, JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
  setStatus(
    statusNode,
    "Passkey PRF JSON downloaded (" + filename + "). WARNING: it contains the PRF secret for this v5 " + scopeLabel +
      " — keep it offline and never upload it. For CLI interop pass it with --passkey-file (or as passkey in " +
      "--credential-file for quorum); it only works with the matching passkey descriptor and origin.",
    "success"
  );
}

function handleSinglePasskeyDownload() {
  handlePasskeyJsonDownload(state.latestSinglePasskey, ui.singleStatus, "single packet");
}

function handleFilePasskeyDownload() {
  handlePasskeyJsonDownload(state.latestFilePasskey, ui.fileStatus, "file");
}

async function copyText(text, successNode, successMessage) {
  await navigator.clipboard.writeText(text);
  setStatus(successNode, successMessage, "success");
}

async function handleSingleEncrypt() {
  if (state.singleEncryptBusy) {
    return;
  }
  const humanGate = Boolean(ui.singleHumanGate && ui.singleHumanGate.checked);
  const passkeyGate = humanGate && Boolean(ui.singlePasskeyGate && ui.singlePasskeyGate.checked);
  if (humanGate && !state.activeCard) {
    setStatus(
      ui.singleStatus,
      "Encryption failed: v4/v5 Human Wall requires an active Prism Card. Generate or import one in the Human Wall panel first.",
      "danger"
    );
    return;
  }
  const card = state.activeCard;
  state.singleEncryptBusy = true;
  if (ui.singleEncryptBtn) {
    ui.singleEncryptBtn.disabled = true;
  }
  try {
    let packet;
    let acquiredPasskey = null;
    if (passkeyGate) {
      setStatus(
        ui.singleStatus,
        "Waiting for WebAuthn passkey PRF user verification (create + get) for the v5 human gate...",
        ""
      );
      acquiredPasskey = await createPasskeyPrf();
      setStatus(ui.singleStatus, "Passkey PRF acquired; encrypting v5 Human Wall 2.0 packet...", "");
      packet = await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors(), {
        version: "v5",
        cardCode: card.code,
        passphrase: getPassphrase(),
        kdf: getKdf(),
        passkey: acquiredPasskey
      });
    } else if (humanGate) {
      setStatus(ui.singleStatus, "Encrypting v4 human-gate packet...", "");
      packet = await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors(), {
        version: "v4",
        cardCode: card.code,
        passphrase: getPassphrase(),
        kdf: getKdf()
      });
    } else {
      setStatus(ui.singleStatus, "Encrypting v3 packet...", "");
      packet = await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors(), {
        passphrase: getPassphrase(),
        kdf: getKdf()
      });
    }
    state.latestSinglePacket = packet;
    state.latestOutputKind = "single";
    state.latestSinglePasskey =
      packet.version === "tri-color-cipher/v5" && acquiredPasskey ? acquiredPasskey : null;
    ui.singlePacketOutput.value = JSON.stringify(packet, null, 2);
    ui.decryptInput.value = JSON.stringify(packet, null, 2);
    refreshDecryptPasskeyState();
    syncPasskeyDownloadButtons();
    if (packet.version === "tri-color-cipher/v5") {
      const share = packet.gate.shares[0] || {};
      setStatus(
        ui.singleStatus,
        "v5 Human Wall 2.0 passkey packet generated (1 of 1 · Prism Card " + card.id + " · " +
          describeKdf(share.kdf && share.kdf.name) + " · " +
          (share.hasPassphrase ? "passphrase-protected" : "no passphrase") +
          " · WebAuthn PRF passkey bound to rpId " + acquiredPasskey.rpId +
          "). Decryption needs the three colors, the passphrase, the matching Prism Card, and the same passkey on the same origin; you can download the passkey JSON for CLI interop.",
        "success"
      );
    } else if (packet.version === "tri-color-cipher/v4") {
      const share = packet.gate.shares[0] || {};
      setStatus(
        ui.singleStatus,
        "v4 Human Wall single-card packet generated (1 of 1 · Prism Card " + card.id + " · " +
          describeKdf(share.kdf && share.kdf.name) + " · " +
          (share.hasPassphrase ? "passphrase-protected" : "no passphrase") +
          "). The recipient also needs the three colors, the passphrase, and the matching Prism Card to decrypt.",
        "success"
      );
    } else {
      setStatus(
        ui.singleStatus,
        "Single v3 packet generated (" + describeKdf(packet.kdf && packet.kdf.name) + " · " +
          (packet.hasPassphrase ? "passphrase-protected" : "no passphrase") +
          "). You can now copy the JSON or export a standalone HTML page.",
        "success"
      );
    }
  } catch (error) {
    setStatus(ui.singleStatus, "Encryption failed: " + error.message, "danger");
  } finally {
    state.singleEncryptBusy = false;
    if (ui.singleEncryptBtn) {
      ui.singleEncryptBtn.disabled = false;
    }
  }
}

async function handleBatchEncrypt() {
  setStatus(ui.batchStatus, "Running v3 batch encryption...", "");
  try {
    const envelope = await encryptBatchText(
      ui.batchLines.value,
      ui.batchTitlePrefix.value,
      getKeyColors(),
      {
        passphrase: getPassphrase(),
        kdf: getKdf()
      }
    );

    state.latestBatchEnvelope = envelope;
    state.latestOutputKind = "batch";
    ui.batchPacketOutput.value = JSON.stringify(envelope, null, 2);
    ui.decryptInput.value = JSON.stringify(envelope, null, 2);
    refreshDecryptPasskeyState();
    updateBatchSummary(envelope);
    const sample = envelope.packets[0] || {};
    setStatus(
      ui.batchStatus,
      "Batch encryption completed. " + envelope.itemCount + " packet(s) were packaged into a " +
        envelope.version + " envelope (" + describeKdf(sample.kdf && sample.kdf.name) + " · " +
        (sample.hasPassphrase ? "passphrase-protected" : "no passphrase") + ").",
      "success"
    );
  } catch (error) {
    setStatus(ui.batchStatus, "Batch encryption failed: " + error.message, "danger");
  }
}

function setFileBusy(busy) {
  state.fileBusy = busy;
  ui.fileEncryptBtn.disabled = busy;
  ui.fileDecryptBtn.disabled = busy;
}

async function handleFileEncrypt() {
  if (state.fileBusy) {
    return;
  }
  const file = ui.filePlainInput.files && ui.filePlainInput.files[0];
  try {
    if (!file) {
      setStatus(ui.fileStatus, "Choose a file to encrypt first.", "danger");
      return;
    }
    const humanGate = Boolean(ui.fileHumanGate && ui.fileHumanGate.checked);
    const passkeyGate = humanGate && Boolean(ui.filePasskeyGate && ui.filePasskeyGate.checked);
    if (humanGate && !state.activeCard) {
      setStatus(
        ui.fileStatus,
        "File encryption failed: v5 human-gated files require an active Prism Card. Generate or import one in the Human Wall panel first.",
        "danger"
      );
      return;
    }
    const chunkSize = DEFAULT_FILE_CHUNK_SIZE;
    if (file.size > MAX_STREAM_FILE_BYTES) {
      setStatus(ui.fileStatus, "File exceeds the streaming file limit of 16 GiB.", "danger");
      return;
    }
    const chunkCount = Math.max(1, Math.ceil(file.size / chunkSize));
    if (chunkCount > MAX_FILE_CHUNKS) {
      setStatus(
        ui.fileStatus,
        "File exceeds the maximum of " + MAX_FILE_CHUNKS + " chunks at " + formatBytes(chunkSize) + " each.",
        "danger"
      );
      return;
    }

    setFileBusy(true);
    const kdf = getKdf();
    const passphrase = getPassphrase();
    const card = humanGate ? state.activeCard : null;
    const version = humanGate ? "v5" : "v3";
    let passkey = null;
    if (passkeyGate) {
      setStatus(
        ui.fileStatus,
        "Waiting for WebAuthn passkey PRF user verification (create + get) for the v5 human-gated file...",
        ""
      );
      passkey = await createPasskeyPrf();
      setStatus(
        ui.fileStatus,
        "Passkey PRF acquired; encrypting " + file.name + " with streaming v5 chunks (0 / " + chunkCount + ")...",
        ""
      );
    } else {
      setStatus(
        ui.fileStatus,
        "Encrypting " + file.name + " with streaming " + version + " chunks (0 / " + chunkCount + ")...",
        ""
      );
    }
    const encryptor = humanGate
      ? await createFileEncryptorV5(getKeyColors(), {
        cardCode: card.code,
        passphrase,
        kdf,
        chunkSize,
        ...(passkey ? { passkey } : {})
      })
      : await createFileEncryptor(getKeyColors(), {
        passphrase,
        kdf,
        chunkSize
      });
    const metadata = buildFileMetadata(file.name, file.type || "application/octet-stream", file.name);
    const metadataBytes = encodeFileMetadata(metadata);
    const parts = [
      encryptor.headerBytes,
      await encryptor.encryptRecord("meta", 0, false, metadataBytes)
    ];

    for (let index = 0; index < chunkCount; index += 1) {
      const start = index * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const plainBytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
      const isFinal = index === chunkCount - 1;
      parts.push(await encryptor.encryptRecord("data", index, isFinal, plainBytes));
      setStatus(
        ui.fileStatus,
        "Encrypting " + file.name + " with streaming " + version + " chunks (" + (index + 1) + " / " + chunkCount + ")...",
        ""
      );
      await yieldToUi();
    }

    const filename = sanitizeFilename(file.name, "prismseal-file") + ".pseal";
    triggerBlobDownload(filename, new Blob(parts, { type: "application/octet-stream" }));
    state.latestFilePasskey = passkey;
    syncPasskeyDownloadButtons();
    setStatus(
      ui.fileStatus,
      "Encrypted " + file.name + " (" + formatBytes(file.size) + ", " + chunkCount + " chunk(s)) → " + filename +
        ". " + version + " streaming container · " +
        (humanGate
          ? "Prism Card " + card.id + " · " + describeKdf(kdf) + (passphrase ? " + passphrase" : " · no passphrase") +
            (passkey
              ? " · passkey PRF verified (rpId " + passkey.rpId + ")"
              : " · no passkey")
          : describeKdf(kdf) + (passphrase ? " + passphrase" : " · no passphrase")) +
        " · metadata encrypted.",
      "success"
    );
  } catch (error) {
    setStatus(ui.fileStatus, "File encryption failed: " + error.message, "danger");
  } finally {
    setFileBusy(false);
  }
}

async function decryptLegacyV2(file) {
  if (file.size > MAX_FILE_CONTAINER_BYTES) {
    throw new Error("Legacy v2 container exceeds the 64 MiB in-memory limit; use the CLI for larger legacy files.");
  }
  setStatus(ui.fileStatus, "Decrypting legacy v2 container in memory (" + formatBytes(file.size) + ")...", "");
  await yieldToUi();
  const container = new Uint8Array(await file.arrayBuffer());
  const result = await decryptFileBytes(container, getKeyColors(), { passphrase: getPassphrase() });
  const filename = sanitizeFilename(result.metadata.filename, "prismseal-restored");
  triggerBlobDownload(
    filename,
    new Blob([result.data], { type: result.metadata.mimeType || "application/octet-stream" })
  );
  setStatus(
    ui.fileStatus,
    "Decrypted " + result.metadata.filename + " (" + formatBytes(result.data.length) +
      ") · v2 legacy in-memory · packet " + result.header.packetId + ".",
    "success"
  );
}

function validateStreamingFileLayout(file, header, headerLength) {
  const maxContainerBytes = headerLength +
    (4 + MAX_FILE_METADATA_BYTES + 16) +
    MAX_FILE_CHUNKS * (4 + header.chunkSize + 16);
  if (file.size > maxContainerBytes) {
    throw new Error("Container exceeds the maximum size allowed for its chunk layout.");
  }
  if (file.size < headerLength + 4 + 16 + 4 + 16) {
    throw new Error("Invalid tri-color file container: missing metadata or data record.");
  }
}

async function decryptStreamingRecords(file, header, headerLength, decryptor, version, suffix) {
  let offset = headerLength;

  const metaLengthBytes = new Uint8Array(await file.slice(offset, offset + 4).arrayBuffer());
  if (metaLengthBytes.length !== 4) {
    throw new Error("Invalid tri-color file metadata record length.");
  }
  const metaLength = readUint32BigEndian(metaLengthBytes, 0);
  if (
    metaLength < 16 ||
    metaLength > MAX_FILE_METADATA_BYTES + 16 ||
    offset + 4 + metaLength > file.size
  ) {
    throw new Error("Invalid tri-color file metadata record length.");
  }
  if (offset + 4 + metaLength === file.size) {
    throw new Error("Invalid tri-color file container: missing data record.");
  }
  const metaFramed = new Uint8Array(await file.slice(offset, offset + 4 + metaLength).arrayBuffer());
  const metaPlain = await decryptor.decryptRecord("meta", 0, false, metaFramed);
  offset += 4 + metaLength;

  let parsedMetadata;
  try {
    parsedMetadata = JSON.parse(TEXT_DECODER.decode(metaPlain));
  } catch (_) {
    throw new Error("Invalid decrypted file metadata JSON.");
  }
  const metadata = validateFileMetadata(parsedMetadata);

  setStatus(ui.fileStatus, "Decrypting " + metadata.filename + " (" + version + " streaming, 0 chunks)...", "");
  await yieldToUi();

  const plainParts = [];
  let totalBytes = 0;
  let index = 0;
  let finished = false;
  while (index < MAX_FILE_CHUNKS && !finished) {
    if (offset + 4 > file.size) {
      throw new Error("Invalid tri-color file container: missing final data record.");
    }
    const lengthBytes = new Uint8Array(await file.slice(offset, offset + 4).arrayBuffer());
    if (lengthBytes.length !== 4) {
      throw new Error("Invalid tri-color file record length.");
    }
    const recordLength = readUint32BigEndian(lengthBytes, 0);
    if (
      recordLength < 16 ||
      recordLength > header.chunkSize + 16 ||
      offset + 4 + recordLength > file.size
    ) {
      throw new Error("Invalid tri-color file record length.");
    }
    const isFinal = offset + 4 + recordLength === file.size;
    const framed = new Uint8Array(await file.slice(offset, offset + 4 + recordLength).arrayBuffer());
    const chunkPlain = await decryptor.decryptRecord("data", index, isFinal, framed);
    plainParts.push(chunkPlain);
    totalBytes += chunkPlain.length;
    if (totalBytes > MAX_STREAM_FILE_BYTES) {
      throw new Error("Decrypted file exceeds the supported size limit.");
    }
    offset += 4 + recordLength;
    index += 1;
    if (isFinal) {
      finished = true;
      break;
    }
    setStatus(
      ui.fileStatus,
      "Decrypting " + metadata.filename + " (" + version + " streaming, " + index + " chunk(s), " +
        formatBytes(totalBytes) + ")...",
      ""
    );
    await yieldToUi();
  }

  if (!finished) {
    throw new Error(
      "File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + " or is missing its final data record."
    );
  }
  if (offset !== file.size) {
    throw new Error("Invalid tri-color file container: trailing data.");
  }

  const filename = sanitizeFilename(metadata.filename, "prismseal-restored");
  triggerBlobDownload(
    filename,
    new Blob(plainParts, { type: metadata.mimeType || "application/octet-stream" })
  );
  setStatus(
    ui.fileStatus,
    "Decrypted " + metadata.filename + " (" + formatBytes(totalBytes) + ") · " + version + " streaming · " +
      index + " chunk(s) · packet " + (header.packetId || header.fileId) + suffix + ".",
    "success"
  );
}

async function decryptStreamingV3(file, probe) {
  const { header, headerLength } = parseFileHeaderV3(probe);
  validateStreamingFileLayout(file, header, headerLength);
  setStatus(ui.fileStatus, "Deriving the v3 file key from the header...", "");
  await yieldToUi();
  const decryptor = await createFileDecryptor(header, getKeyColors(), { passphrase: getPassphrase() });
  await decryptStreamingRecords(file, header, headerLength, decryptor, "v3", "");
}

async function decryptStreamingV5(file, probe) {
  const { header, headerLength } = parseFileHeaderV5(probe);
  validateStreamingFileLayout(file, header, headerLength);
  const card = state.activeCard;
  if (!card) {
    throw new Error(
      "A Prism Card is required to decrypt this v5 file. Generate or import one in the Human Wall panel first."
    );
  }
  const share = header.gate.shares[0] || {};
  let passkey = null;
  if (share.passkey) {
    setStatus(ui.fileStatus, "Waiting for WebAuthn passkey PRF user verification for this v5 file...", "");
    passkey = await acquirePasskeyPrf(share.passkey);
  }
  setStatus(ui.fileStatus, "Deriving the v5 file key from the header...", "");
  await yieldToUi();
  const credentials = { cardCode: card.code, passphrase: getPassphrase() };
  if (passkey) {
    credentials.passkey = passkey;
  }
  const decryptor = await createFileDecryptorV5(header, getKeyColors(), credentials);
  await decryptStreamingRecords(
    file,
    header,
    headerLength,
    decryptor,
    "v5",
    passkey ? " · passkey PRF verified" : " · no passkey"
  );
}

async function handleFileDecrypt() {
  if (state.fileBusy) {
    return;
  }
  const file = ui.fileCipherInput.files && ui.fileCipherInput.files[0];
  try {
    if (!file) {
      setStatus(ui.fileStatus, "Choose a .pseal container to decrypt first.", "danger");
      return;
    }

    setFileBusy(true);
    setStatus(ui.fileStatus, "Reading .pseal container header...", "");
    const probe = new Uint8Array(
      await file.slice(0, Math.min(file.size, FILE_HEADER_PROBE_BYTES)).arrayBuffer()
    );
    if (hasMagicPrefix(probe, FILE_MAGIC_V6_BYTES) || hasMagicPrefix(probe, FILE_MAGIC_V8_BYTES)) {
      throw new Error(
        "v6 Quorum Stream and v8 Prism Policy streaming files are decrypted in the Human Wall「多人类阈值 / Prism Policy 解密」section via「导入 v6 阈值流 / v8 策略流 .pseal 文件」; the File panel handles v3/v5 single-share files."
      );
    }
    if (hasMagicPrefix(probe, FILE_MAGIC_V5_BYTES)) {
      await decryptStreamingV5(file, probe);
    } else if (hasMagicPrefix(probe, FILE_MAGIC_V3_BYTES)) {
      await decryptStreamingV3(file, probe);
    } else if (hasMagicPrefix(probe, FILE_MAGIC_V2_BYTES)) {
      await decryptLegacyV2(file);
    } else {
      throw new Error("Invalid tri-color file container magic.");
    }
  } catch (error) {
    setStatus(ui.fileStatus, "File decryption failed: " + error.message, "danger");
  } finally {
    setFileBusy(false);
  }
}

function handleSinglePageDownload() {
  if (!state.latestSinglePacket) {
    setStatus(ui.singleStatus, "Generate a single packet before exporting a standalone page.", "danger");
    return;
  }

  const filename = sanitizeFilename(state.latestSinglePacket.title, "prismseal-single") + ".html";
  triggerDownload(filename, buildExportPage(state.latestSinglePacket), "text/html;charset=utf-8");
  if (state.latestSinglePacket.version === "tri-color-cipher/v5") {
    const share = state.latestSinglePacket.gate.shares[0] || {};
    setStatus(
      ui.singleStatus,
      "Standalone v5 Human Wall HTML page exported. The recipient needs this file, the original three colors" +
        (share.hasPassphrase ? ", its passphrase" : "") +
        ", and the matching offline Prism Card code" +
        (share.passkey
          ? ", plus the passkey PRF output for credential " + share.passkey.credentialId +
            " — the exported page cannot call WebAuthn directly because passkeys are origin-bound (rpId " +
            share.passkey.rpId + "); open this workbench on that origin or paste a PRF output obtained there."
          : " (this v5 packet does not require a passkey)."),
      "success"
    );
  } else if (state.latestSinglePacket.version === "tri-color-cipher/v4") {
    const share = state.latestSinglePacket.gate.shares[0] || {};
    setStatus(
      ui.singleStatus,
      "Standalone v4 Human Wall HTML page exported. The recipient needs this file, the original three colors" +
        (share.hasPassphrase ? ", its passphrase" : "") +
        ", and the matching offline Prism Card code to clear the human gate.",
      "success"
    );
  } else {
    setStatus(
      ui.singleStatus,
      "Standalone HTML page exported. The recipient needs this file, the original three colors" +
        (state.latestSinglePacket.hasPassphrase ? ", and its passphrase." : "."),
      "success"
    );
  }
}

function handleBatchJsonDownload() {
  if (!state.latestBatchEnvelope) {
    setStatus(ui.batchStatus, "Run batch generation before downloading the batch JSON.", "danger");
    return;
  }

  const filename = sanitizeFilename(state.latestBatchEnvelope.batchTitle, "prismseal-batch") + ".json";
  triggerDownload(
    filename,
    JSON.stringify(state.latestBatchEnvelope, null, 2),
    "application/json;charset=utf-8"
  );
  setStatus(ui.batchStatus, "Batch JSON downloaded.", "success");
}

async function handleBatchPagesDownload() {
  if (!state.latestBatchEnvelope || !state.latestBatchEnvelope.packets.length) {
    setStatus(ui.batchStatus, "Run batch generation before exporting HTML pages.", "danger");
    return;
  }

  for (const [index, packet] of state.latestBatchEnvelope.packets.entries()) {
    const filename = sanitizeFilename(
      String(index + 1).padStart(2, "0") + "-" + packet.title,
      "prismseal-page-" + String(index + 1).padStart(2, "0")
    ) + ".html";
    triggerDownload(filename, buildExportPage(packet), "text/html;charset=utf-8");
    await delay(180);
  }

  setStatus(
    ui.batchStatus,
    "Batch HTML page downloads triggered for " + state.latestBatchEnvelope.packets.length + " item(s).",
    "success"
  );
}

function handleBatchZipDownload() {
  if (!state.latestBatchEnvelope || !state.latestBatchEnvelope.packets.length) {
    setStatus(ui.batchStatus, "Run batch generation before downloading the ZIP package.", "danger");
    return;
  }

  const filename = sanitizeFilename(state.latestBatchEnvelope.batchTitle, "prismseal-batch") + ".zip";
  const zipBytes = buildBatchZipBytes(state.latestBatchEnvelope);
  const blob = new Blob([zipBytes], { type: "application/zip" });

  triggerBlobDownload(filename, blob);
  setStatus(
    ui.batchStatus,
    "Batch ZIP created. It contains the batch envelope JSON and all standalone HTML pages.",
    "success"
  );
}

function inspectDecryptValue(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    return { kind: "empty" };
  }
  let parsed;
  try {
    parsed = parseDecryptSource(trimmed);
  } catch (_) {
    return { kind: "unparsed" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { kind: "other" };
  }
  if (parsed.version === "tri-color-cipher/v7") {
    if (
      !Array.isArray(parsed.humans) || parsed.humans.length === 0 ||
      !parsed.policy || typeof parsed.policy !== "object" ||
      !Array.isArray(parsed.policy.clauses)
    ) {
      return { kind: "other" };
    }
    return {
      kind: "v7-policy",
      total: parsed.humans.length,
      clauseCount: parsed.policy.clauses.length,
      clauses: parsed.policy.clauses,
      passkeyShares: parsed.humans.filter((human) => human && human.passkey)
    };
  }
  if (parsed.version === "tri-color-cipher/v5") {
    const gate = parsed.gate && typeof parsed.gate === "object" ? parsed.gate : null;
    if (!gate || !Array.isArray(gate.shares)) {
      return { kind: "other" };
    }
    const total = Number.isInteger(gate.total) ? gate.total : gate.shares.length;
    if (total > 1) {
      return {
        kind: "v5-quorum",
        threshold: Number.isInteger(gate.threshold) ? gate.threshold : 1,
        total,
        passkeyShares: gate.shares.filter((share) => share && share.passkey)
      };
    }
    const share = gate.shares[0] || {};
    if (share.passkey && typeof share.passkey === "object") {
      return { kind: "v5-single-passkey", descriptor: share.passkey };
    }
    return { kind: "v5-single-card" };
  }
  return { kind: "other" };
}

function describePasskeyDecryptState(info) {
  if (info && info.kind === "v5-single-passkey") {
    const descriptor = info.descriptor || {};
    const rpId = typeof descriptor.rpId === "string" ? descriptor.rpId : "(unknown)";
    const mismatch = rpId !== location.hostname;
    const note = mismatch
      ? "Origin mismatch: this v5 packet's passkey is bound to rpId \"" + rpId + "\", but this page origin is \"" +
        location.hostname + "\". WebAuthn passkeys are origin-bound; open PrismSeal on the origin that created the " +
        "passkey (https://" + rpId + "/), or use the CLI / exported v5 HTML page with a PRF output obtained on the matching origin."
      : "v5 passkey packet detected (rpId " + rpId + "). Click「使用 Passkey 验证并解密」to run WebAuthn user verification; " +
        "you also need the matching three colors, passphrase (if any) and active Prism Card. Passkeys are origin-bound: " +
        "this button only works on " + rpId + ".";
    return { showButton: true, note, noteDanger: mismatch };
  }
  if (info && info.kind === "v5-quorum") {
    const passkeyCount = info.passkeyShares ? info.passkeyShares.length : 0;
    const note =
      "v5 multi-human quorum packet (" + info.threshold + " of " + info.total + " shares required" +
      (passkeyCount > 0 ? ", " + passkeyCount + " passkey share(s)" : ", no passkey shares") +
      "). Use the Human Wall panel's quorum decrypt section: paste it there or click「执行解密」to route it, " +
      "fill at least " + info.threshold + " complete share rows, and click " +
      (passkeyCount > 0
        ? "「使用 Passkey PRF 验证并解密」(it requests passkey PRFs only for filled passkey rows)."
        : "「用人类份额解密」.");
    return { showButton: false, note, noteDanger: false };
  }
  if (info && info.kind === "v7-policy") {
    const passkeyCount = info.passkeyShares ? info.passkeyShares.length : 0;
    const clauseList = (info.clauses || [])
      .filter((clause) => clause && typeof clause === "object" && !Array.isArray(clause))
      .map((clause) =>
        (clause.label || clause.id) + " " + clause.threshold + "-of-" +
        (Array.isArray(clause.members) ? clause.members.length : 0)
      ).join(" / ");
    const note =
      "v7 Prism Policy packet (" + countLabel(info.total, "human") + ", " + countLabel(info.clauseCount, "clause") +
      (clauseList ? ": " + clauseList : "") +
      "; any one satisfied clause unlocks the packet; " +
      (passkeyCount > 0 ? countLabel(passkeyCount, "passkey share") : "no passkey shares") +
      "). Use the Human Wall panel's quorum decrypt section: click「执行解密」to route it there, fill the complete " +
      "human share rows for any one clause, and click " +
      (passkeyCount > 0
        ? "「使用 Passkey PRF 验证并解密」(it requests passkey PRFs only for filled passkey rows)."
        : "「用人类份额解密」.");
    return { showButton: false, note, noteDanger: false };
  }
  return { showButton: false, note: "", noteDanger: false };
}

function refreshDecryptPasskeyState() {
  const info = inspectDecryptValue(ui.decryptInput.value);
  state.decryptPasskeyInfo = info;
  const view = describePasskeyDecryptState(info);
  if (ui.passkeyDecryptRow) {
    ui.passkeyDecryptRow.classList.toggle("hidden", !view.showButton);
  }
  if (ui.passkeyDecryptNote) {
    ui.passkeyDecryptNote.classList.toggle("hidden", !view.note);
    ui.passkeyDecryptNote.classList.toggle("is-danger", Boolean(view.noteDanger));
    ui.passkeyDecryptNote.textContent = view.note;
  }
  if (ui.passkeyDecryptBtn) {
    ui.passkeyDecryptBtn.disabled = !view.showButton || state.decryptBusy;
  }
  return info;
}

function scheduleDecryptPasskeyProbe() {
  if (state.decryptProbeTimer !== null) {
    window.clearTimeout(state.decryptProbeTimer);
  }
  state.decryptProbeTimer = window.setTimeout(() => {
    state.decryptProbeTimer = null;
    refreshDecryptPasskeyState();
  }, 150);
}

function setDecryptBusy(busy) {
  state.decryptBusy = busy;
  if (ui.decryptBtn) {
    ui.decryptBtn.disabled = busy;
  }
  if (ui.passkeyDecryptBtn) {
    ui.passkeyDecryptBtn.disabled =
      busy || !(state.decryptPasskeyInfo && state.decryptPasskeyInfo.kind === "v5-single-passkey");
  }
}

function updateDecryptResult(result, message, tone) {
  ui.decryptOutput.classList.remove("hidden");
  ui.decryptOutput.textContent = result.formatted;
  setStatus(ui.decryptStatus, message, tone);
}

async function handleDecrypt() {
  if (state.decryptBusy) {
    return;
  }
  ui.decryptOutput.classList.add("hidden");
  ui.decryptOutput.textContent = "";
  const probe = refreshDecryptPasskeyState();
  if (probe.kind === "v5-single-passkey") {
    const descriptor = probe.descriptor || {};
    const rpId = typeof descriptor.rpId === "string" ? descriptor.rpId : "(unknown)";
    if (rpId !== location.hostname) {
      setStatus(
        ui.decryptStatus,
        "Passkey origin mismatch: this v5 packet is bound to rpId \"" + rpId + "\", but the current page origin is \"" +
          location.hostname + "\". WebAuthn passkeys are origin-bound; open PrismSeal on the origin that created the " +
          "passkey (https://" + rpId + "/), or use the CLI / exported v5 HTML page with a PRF output obtained on the matching origin.",
        "danger"
      );
    } else {
      setStatus(
        ui.decryptStatus,
        "Passkey verification required: this v5 packet is bound to a WebAuthn PRF passkey (rpId " + rpId +
          "). Click「使用 Passkey 验证并解密」to run user verification and decrypt. Nothing was decrypted by this click.",
        ""
      );
    }
    return;
  }
  if (probe.kind === "v5-quorum") {
    setQuorumDecryptSource(ui.decryptInput.value);
    const passkeyCount = probe.passkeyShares ? probe.passkeyShares.length : 0;
    setStatus(
      ui.decryptStatus,
      "This is a v5 multi-human quorum packet (" + probe.threshold + " of " + probe.total +
        " shares required" + (passkeyCount > 0 ? ", " + passkeyCount + " passkey share(s)" : "") +
        "). It was loaded into the Human Wall panel's quorum decrypt section; fill at least " +
        probe.threshold + " complete share rows there" +
        (passkeyCount > 0
          ? " and use「使用 Passkey PRF 验证并解密」— it requests passkey PRFs only for filled passkey rows."
          : " and click「用人类份额解密」."),
      "danger"
    );
    return;
  }
  if (probe.kind === "v7-policy") {
    const loaded = setQuorumDecryptSource(ui.decryptInput.value);
    if (!loaded) {
      setStatus(
        ui.decryptStatus,
        "v7 Prism Policy packet could not be loaded into the Human Wall panel: " +
          (ui.quorumDecryptMeta.textContent || "packet validation failed."),
        "danger"
      );
      return;
    }
    const passkeyCount = probe.passkeyShares ? probe.passkeyShares.length : 0;
    setStatus(
      ui.decryptStatus,
      "This is a v7 Prism Policy packet (" + countLabel(probe.total, "human") + ", " +
        countLabel(probe.clauseCount, "clause") + "; any one satisfied clause unlocks the packet" +
        (passkeyCount > 0 ? ", " + countLabel(passkeyCount, "passkey share") : ", no passkey shares") +
        "). It was loaded into the Human Wall panel's quorum decrypt section; fill the complete human share rows for any one clause there and click " +
        (passkeyCount > 0
          ? "「使用 Passkey PRF 验证并解密」— it requests passkey PRFs only for filled passkey rows."
          : "「用人类份额解密」."),
      "danger"
    );
    return;
  }

  setStatus(ui.decryptStatus, "Decrypting...", "");
  setDecryptBusy(true);
  try {
    const source = parseDecryptSource(ui.decryptInput.value);
    if (
      source &&
      !Array.isArray(source) &&
      typeof source === "object" &&
      source.version === "tri-color-cipher/v4"
    ) {
      const safePacket = validatePacket(source);
      if (safePacket.gate.total > 1) {
        setQuorumDecryptSource(ui.decryptInput.value);
        setStatus(
          ui.decryptStatus,
          "This is a v4 multi-human quorum packet (" + safePacket.gate.threshold + " of " + safePacket.gate.total +
            " shares required). It was loaded into the Human Wall panel's quorum decrypt section; fill at least " +
            safePacket.gate.threshold + " complete share rows there to clear the gate.",
          "danger"
        );
        return;
      }
    }
    if (
      source &&
      !Array.isArray(source) &&
      typeof source === "object" &&
      source.version === "tri-color-cipher/v7"
    ) {
      setQuorumDecryptSource(ui.decryptInput.value);
      setStatus(
        ui.decryptStatus,
        "This is a v7 Prism Policy packet. It was loaded into the Human Wall panel's quorum decrypt section; fill the complete human share rows for any one clause there and use its decrypt button.",
        "danger"
      );
      return;
    }

    const decryptResult = await decryptCollection(
      source,
      getKeyColors(),
      {
        passphrase: getPassphrase(),
        cardCode: state.activeCard ? state.activeCard.code : undefined
      }
    );

    let successMessage;
    if (decryptResult.kind === "single") {
      if (decryptResult.version === "tri-color-cipher/v4") {
        successMessage = "v4 Human Wall single-card packet decrypted successfully (Prism Card " +
          (state.activeCard ? state.activeCard.id : "unknown") + " · tri-color key set matched).";
      } else if (decryptResult.version === "tri-color-cipher/v5") {
        successMessage = "v5 Human Wall 2.0 packet decrypted successfully (Prism Card " +
          (state.activeCard ? state.activeCard.id : "unknown") +
          " · no passkey required for this v5 packet · tri-color key set matched).";
      } else {
        successMessage = "Single " + decryptResult.version + " packet decrypted successfully. The tri-color key set matched.";
      }
    } else {
      successMessage = "Batch decrypt succeeded (" + decryptResult.version + ") and restored " +
        decryptResult.results.length + " item(s).";
    }
    updateDecryptResult(decryptResult, successMessage, "success");
  } catch (error) {
    setStatus(ui.decryptStatus, "Decrypt failed: " + error.message, "danger");
  } finally {
    setDecryptBusy(false);
    refreshDecryptPasskeyState();
  }
}

async function handlePasskeyDecrypt() {
  if (state.decryptBusy) {
    return;
  }
  ui.decryptOutput.classList.add("hidden");
  ui.decryptOutput.textContent = "";
  const info = refreshDecryptPasskeyState();
  if (info.kind !== "v5-single-passkey") {
    setStatus(
      ui.decryptStatus,
      "Load a v5 packet with a passkey share first (ordinary packets use「执行解密」).",
      "danger"
    );
    return;
  }
  if (!state.activeCard) {
    setStatus(
      ui.decryptStatus,
      "Passkey decryption failed: a matching Prism Card is required for this v5 packet. Generate or import it in the Human Wall panel first.",
      "danger"
    );
    return;
  }
  const card = state.activeCard;
  setDecryptBusy(true);
  try {
    setStatus(
      ui.decryptStatus,
      "Waiting for WebAuthn passkey PRF user verification (rpId " + info.descriptor.rpId + ")...",
      ""
    );
    const passkey = await acquirePasskeyPrf(info.descriptor);
    setStatus(ui.decryptStatus, "Passkey PRF verified; decrypting v5 Human Wall 2.0 packet...", "");
    const source = parseDecryptSource(ui.decryptInput.value);
    const decryptResult = await decryptCollection(
      source,
      getKeyColors(),
      {
        passphrase: getPassphrase(),
        cardCode: card.code,
        passkey
      }
    );
    updateDecryptResult(
      decryptResult,
      "v5 Human Wall 2.0 passkey packet decrypted successfully (WebAuthn PRF verified · Prism Card " + card.id +
        " · tri-color key set matched).",
      "success"
    );
  } catch (error) {
    setStatus(ui.decryptStatus, "Passkey decryption failed: " + error.message, "danger");
  } finally {
    setDecryptBusy(false);
    refreshDecryptPasskeyState();
  }
}

function resetRotateResult() {
  state.latestRotate = null;
  ui.rotateOutput.value = "";
  ui.rotateKindLabel.textContent = "-";
  ui.rotateVersionLabel.textContent = "-";
  ui.rotateDetailLabel.textContent = "-";
  ui.rotateDownloadJsonBtn.disabled = true;
  ui.rotateDownloadHtmlBtn.disabled = true;
  ui.rotateDownloadHtmlBtn.classList.remove("hidden");
  ui.rotateDownloadZipBtn.disabled = true;
}

async function handleRotate() {
  if (state.rotateBusy) {
    return;
  }
  state.rotateBusy = true;
  ui.rotateRunBtn.disabled = true;
  resetRotateResult();
  setStatus(ui.rotateStatus, "Migrating / rotating to v3...", "");

  try {
    const source = parseDecryptSource(ui.rotateSource.value);
    const oldColors = getKeyColors();
    const changeKey = Boolean(ui.rotateChangeKey.checked);
    let newColors = oldColors;

    if (changeKey) {
      const rawNewColors = rotateNewKeyBindings.map((binding) => binding.text.value.trim());
      if (rawNewColors.some((value) => !value)) {
        throw new Error("New colors A, B and C are required when changing the tri-color key.");
      }
      newColors = rawNewColors.map((value) => normalizeHex(value));
    }

    const oldPassphrase = getPassphrase();
    const typedNewPassphrase = ui.rotateNewPassphrase ? ui.rotateNewPassphrase.value : "";
    const newPassphrase = typedNewPassphrase || (changeKey ? "" : oldPassphrase);
    const kdf = getKdf();

    const result = await rotateCollection(source, oldColors, newColors, {
      oldPassphrase,
      newPassphrase,
      kdf
    });

    if (result.kind === "single") {
      const packet = result.packet;
      const jsonText = JSON.stringify(packet, null, 2);
      state.latestRotate = {
        kind: "single",
        packet,
        envelopes: [],
        jsonText,
        htmlText: buildExportPage(packet)
      };
      ui.rotateOutput.value = jsonText;
      ui.rotateKindLabel.textContent = "Single";
      ui.rotateVersionLabel.textContent = packet.version;
      ui.rotateDetailLabel.textContent = describeKdf(packet.kdf && packet.kdf.name) + " · " +
        (packet.hasPassphrase ? "passphrase" : "no passphrase");
      ui.rotateDownloadJsonBtn.disabled = false;
      ui.rotateDownloadHtmlBtn.disabled = false;
      ui.rotateDownloadHtmlBtn.classList.remove("hidden");
      ui.rotateDownloadZipBtn.disabled = true;
      setStatus(
        ui.rotateStatus,
        "Single packet migrated / rotated (" + result.fromVersion + " → " + packet.version + " · " +
          describeKdf(packet.kdf && packet.kdf.name) + " · " +
          (packet.hasPassphrase ? "new passphrase" : "no passphrase") + " · " +
          (changeKey ? "colors changed" : "colors kept") + ").",
        "success"
      );
      return;
    }

    const envelopes = result.envelopes;
    const totalItems = envelopes.reduce((sum, envelope) => sum + envelope.itemCount, 0);
    const sample = envelopes[0].packets[0] || {};
    const jsonValue = envelopes.length > 1 ? envelopes : envelopes[0];
    const jsonText = JSON.stringify(jsonValue, null, 2);
    state.latestRotate = {
      kind: "batch",
      packet: null,
      envelopes,
      jsonText,
      htmlText: ""
    };
    ui.rotateOutput.value = jsonText;
    ui.rotateKindLabel.textContent = "Batch";
    ui.rotateVersionLabel.textContent = envelopes[0].version +
      (envelopes.length > 1 ? " × " + envelopes.length : "");
    ui.rotateDetailLabel.textContent = describeKdf(sample.kdf && sample.kdf.name) + " · " +
      (sample.hasPassphrase ? "passphrase" : "no passphrase") + " · " + totalItems + " item(s)";
    ui.rotateDownloadJsonBtn.disabled = false;
    ui.rotateDownloadHtmlBtn.disabled = true;
    ui.rotateDownloadHtmlBtn.classList.add("hidden");
    ui.rotateDownloadZipBtn.disabled = false;
    setStatus(
      ui.rotateStatus,
      "Batch migrated / rotated (" + result.fromVersion + " → " + envelopes[0].version + " · " +
        totalItems + " item(s) in " + envelopes.length + " envelope(s) · " +
        describeKdf(sample.kdf && sample.kdf.name) + " · " +
        (sample.hasPassphrase ? "new passphrase" : "no passphrase") + "). " +
        (envelopes.length > 1
          ? "JSON output is an array of " + envelopes.length + " envelopes; download the ZIP for all parts."
          : "Download the JSON or the batch ZIP package."),
      "success"
    );
  } catch (error) {
    setStatus(ui.rotateStatus, "Migrate / rotate failed: " + error.message, "danger");
  } finally {
    state.rotateBusy = false;
    ui.rotateRunBtn.disabled = false;
  }
}

function handleRotateJsonDownload() {
  if (!state.latestRotate) {
    setStatus(ui.rotateStatus, "Run migrate / rotate before downloading the rotated JSON.", "danger");
    return;
  }
  const result = state.latestRotate;
  const baseTitle = result.kind === "single"
    ? result.packet.title
    : result.envelopes[0].batchTitle;
  const filename = sanitizeFilename(baseTitle, "prismseal-rotated") + ".json";
  triggerDownload(filename, result.jsonText, "application/json;charset=utf-8");
  setStatus(ui.rotateStatus, "Rotated JSON downloaded.", "success");
}

function handleRotateHtmlDownload() {
  const result = state.latestRotate;
  if (!result || result.kind !== "single" || !result.htmlText) {
    setStatus(
      ui.rotateStatus,
      "HTML export is only available for a single rotated packet; use the batch ZIP for batch results.",
      "danger"
    );
    return;
  }
  const filename = sanitizeFilename(result.packet.title, "prismseal-rotated") + ".html";
  triggerDownload(filename, result.htmlText, "text/html;charset=utf-8");
  setStatus(ui.rotateStatus, "Standalone HTML page exported for the rotated packet.", "success");
}

function handleRotateZipDownload() {
  const result = state.latestRotate;
  if (!result || result.kind !== "batch" || !result.envelopes.length) {
    setStatus(
      ui.rotateStatus,
      "ZIP download is only available after a batch migrate / rotate run.",
      "danger"
    );
    return;
  }
  const entries = result.envelopes.flatMap((envelope) => buildBatchExportEntries(envelope));
  const zipBytes = createZipBytes(entries);
  const firstTitle = result.envelopes[0].batchTitle;
  const baseTitle = result.envelopes.length > 1 ? firstTitle.replace(/\s+Part\s+\d+$/, "") : firstTitle;
  const filename = sanitizeFilename(baseTitle, "prismseal-rotated-batch") + ".zip";
  triggerBlobDownload(filename, new Blob([zipBytes], { type: "application/zip" }));
  setStatus(
    ui.rotateStatus,
    "Rotated batch ZIP created (" + entries.length + " entries from " + result.envelopes.length +
      " envelope(s)).",
    "success"
  );
}

async function handleRotateImport(file) {
  if (!file) {
    return;
  }
  if (file.size > MAX_SOURCE_BYTES) {
    setStatus(ui.rotateStatus, "Import failed: file exceeds the supported source size limit.", "danger");
    return;
  }

  const text = await file.text();
  const embeddedJson = extractPacketJsonFromHtml(text);
  const candidate = (embeddedJson || text).trim();
  try {
    parseDecryptSource(candidate);
    ui.rotateSource.value = candidate;
    setStatus(
      ui.rotateStatus,
      embeddedJson ? "Extracted packet JSON from the exported HTML page." : "Imported JSON data.",
      "success"
    );
  } catch (_) {
    setStatus(ui.rotateStatus, "Import failed: the file does not contain supported packet data.", "danger");
  }
}

function loadLatestOutput() {
  if (state.latestOutputKind === "batch" && state.latestBatchEnvelope) {
    ui.decryptInput.value = JSON.stringify(state.latestBatchEnvelope, null, 2);
    refreshDecryptPasskeyState();
    setStatus(ui.decryptStatus, "Loaded the most recent batch output.", "success");
    return;
  }

  if (state.latestSinglePacket) {
    ui.decryptInput.value = JSON.stringify(state.latestSinglePacket, null, 2);
    refreshDecryptPasskeyState();
    setStatus(ui.decryptStatus, "Loaded the most recent single packet.", "success");
    return;
  }

  setStatus(ui.decryptStatus, "There is no previous output in the current session.", "danger");
}

function loadLatestSingle() {
  if (!state.latestSinglePacket) {
    setStatus(ui.decryptStatus, "No single packet has been generated in this session yet.", "danger");
    return;
  }

  ui.decryptInput.value = JSON.stringify(state.latestSinglePacket, null, 2);
  refreshDecryptPasskeyState();
  setStatus(ui.decryptStatus, "Loaded the most recent single packet.", "success");
}

function loadLatestBatch() {
  if (!state.latestBatchEnvelope) {
    setStatus(ui.decryptStatus, "No batch envelope has been generated in this session yet.", "danger");
    return;
  }

  ui.decryptInput.value = JSON.stringify(state.latestBatchEnvelope, null, 2);
  refreshDecryptPasskeyState();
  setStatus(ui.decryptStatus, "Loaded the most recent batch envelope.", "success");
}

async function handleImport(file) {
  if (!file) {
    return;
  }
  if (file.size > MAX_SOURCE_BYTES) {
    setStatus(ui.decryptStatus, "Import failed: file exceeds the supported source size limit.", "danger");
    return;
  }

  const text = await file.text();
  const embeddedJson = extractPacketJsonFromHtml(text);

  if (embeddedJson) {
    ui.decryptInput.value = embeddedJson;
    refreshDecryptPasskeyState();
    setStatus(ui.decryptStatus, "Extracted packet JSON from the exported HTML page.", "success");
    return;
  }

  try {
    JSON.parse(text);
    ui.decryptInput.value = text.trim();
    refreshDecryptPasskeyState();
    setStatus(ui.decryptStatus, "Imported JSON data.", "success");
  } catch (_) {
    setStatus(ui.decryptStatus, "Import failed: the file does not contain supported packet data.", "danger");
  }
}

function escapeHtmlText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- v4 Human Wall: Prism Card ---------- */

function renderCardPreview(card) {
  if (!card) {
    ui.cardPreview.classList.add("hidden");
    ui.cardPreviewLabel.textContent = "-";
    ui.cardPreviewId.textContent = "-";
    ui.cardPreviewCode.textContent = "-";
    ui.cardPreviewSwatches.innerHTML = "";
    return;
  }
  ui.cardPreviewLabel.textContent = card.label || "Prism Card";
  ui.cardPreviewId.textContent = card.id;
  ui.cardPreviewCode.textContent = card.code;
  ui.cardPreviewSwatches.innerHTML = card.swatches.map((swatch) => `
    <div class="card-swatch" data-hex="${escapeHtmlText(swatch.hex)}" title="${escapeHtmlText(swatch.glyph + " " + swatch.hex)}">
      <div class="card-swatch-color" style="background:${escapeHtmlText(swatch.hex)}"></div>
      <span class="card-swatch-glyph">${escapeHtmlText(swatch.glyph)}</span>
      <span class="card-swatch-hex">${escapeHtmlText(swatch.hex)}</span>
    </div>`).join("");
  ui.cardPreview.classList.remove("hidden");
}

function renderActiveCardInfo(card) {
  if (!card) {
    ui.cardActiveInfo.innerHTML =
      '<span class="active-card-empty">尚未载入 Prism Card。生成或导入后仅保存在当前页面内存中（不写入 localStorage）。</span>';
    return;
  }
  ui.cardActiveInfo.innerHTML = `
    <div class="active-card-main">
      <span class="active-card-badge">ACTIVE</span>
      <strong>${escapeHtmlText(card.id)}</strong>
      <span>${escapeHtmlText(card.label || "Prism Card")}</span>
    </div>
    <div class="active-card-swatches" aria-label="Prism Card 12 色块与符号预览">
      ${card.swatches.map((swatch, index) => `
        <span class="mini-swatch" style="background:${escapeHtmlText(swatch.hex)}" title="${escapeHtmlText(String(index + 1).padStart(2, "0") + " " + swatch.glyph + " " + swatch.hex)}">${escapeHtmlText(swatch.glyph)}</span>`).join("")}
    </div>`;
}

function syncCardButtons() {
  const hasCard = Boolean(state.activeCard);
  ui.cardDownloadHtmlBtn.disabled = !hasCard;
  ui.cardDownloadJsonBtn.disabled = !hasCard;
  ui.cardClearBtn.disabled = !hasCard;
}

function setActiveCard(card, message, tone = "") {
  state.activeCard = card;
  renderCardPreview(card);
  renderActiveCardInfo(card);
  syncCardButtons();
  if (message !== undefined) {
    setStatus(ui.cardStatus, message, tone);
  }
  if (
    state.activeMode === "human" ||
    (ui.singleHumanGate && ui.singleHumanGate.checked) ||
    (ui.fileHumanGate && ui.fileHumanGate.checked)
  ) {
    refreshPreview();
  }
}

async function loadCardFromText(text) {
  const raw = String(text ?? "").trim();
  if (!raw) {
    throw new Error("Paste a Prism Card code or import a card JSON/HTML file.");
  }
  let parsedJson = null;
  try {
    parsedJson = JSON.parse(raw);
  } catch (_) {
    parsedJson = null;
  }
  let candidate = "";
  let jsonLabel = "";
  let jsonCreatedAt = "";
  if (parsedJson && typeof parsedJson === "object" && !Array.isArray(parsedJson)) {
    const codeField = parsedJson.code !== undefined ? parsedJson.code : parsedJson.cardCode;
    if (typeof codeField === "string" && codeField.trim()) {
      candidate = codeField.trim();
      if (typeof parsedJson.label === "string") {
        jsonLabel = parsedJson.label.trim().slice(0, 80);
      }
      if (typeof parsedJson.createdAt === "string" && /^\d{4}-\d{2}-\d{2}T/.test(parsedJson.createdAt)) {
        jsonCreatedAt = parsedJson.createdAt;
      }
    }
  }
  if (!candidate) {
    const match = raw.match(/PSPC1(?:-[0-9A-Za-z]{4}){9}/i);
    candidate = match ? match[0] : raw;
  }
  const canonical = normalizePrismCardCode(candidate);
  parsePrismCardCode(canonical);
  const [id, swatches] = await Promise.all([
    derivePrismCardId(canonical),
    derivePrismCardSwatches(canonical)
  ]);
  const card = {
    schema: PRISM_CARD_SCHEMA,
    id,
    label: jsonLabel || "Imported Prism Card",
    code: canonical,
    swatches,
    createdAt: jsonCreatedAt || new Date().toISOString()
  };
  setActiveCard(card);
  if (ui.cardCodeInput) {
    ui.cardCodeInput.value = canonical;
  }
  return card;
}

async function handleCardGenerate() {
  if (state.cardGenerating) {
    return;
  }
  state.cardGenerating = true;
  ui.cardGenerateBtn.disabled = true;
  setStatus(ui.cardStatus, "Generating a Prism Card locally (160-bit secret, never leaves the browser)...", "");
  try {
    const card = await generatePrismCard({ label: ui.cardLabel.value });
    setActiveCard(
      card,
      "Prism Card generated in memory: " + card.id + " · " + card.label +
        ". Download the printable HTML or JSON and store it offline — the card code is the offline secret and cannot be recovered later.",
      "success"
    );
  } catch (error) {
    setStatus(ui.cardStatus, "Generation failed: " + error.message, "danger");
  } finally {
    state.cardGenerating = false;
    ui.cardGenerateBtn.disabled = false;
  }
}

async function handleCardImportCode() {
  setStatus(ui.cardStatus, "Importing Prism Card code...", "");
  try {
    const card = await loadCardFromText(ui.cardCodeInput.value);
    setStatus(
      ui.cardStatus,
      "Prism Card imported: " + card.id + " · " + card.label +
        ". Verify the 12 color/glyph swatches against the physical card before use.",
      "success"
    );
  } catch (error) {
    setStatus(ui.cardStatus, "Import failed: " + error.message, "danger");
  }
}

async function handleCardFileImport(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }
  try {
    if (file.size > MAX_CARD_FILE_BYTES) {
      throw new Error("Card file is too large (maximum 2 MiB).");
    }
    setStatus(ui.cardStatus, "Reading card file " + file.name + "...", "");
    const card = await loadCardFromText(await file.text());
    setStatus(
      ui.cardStatus,
      "Imported Prism Card " + card.id + " · " + card.label + " from " + file.name +
        ". Verify the 12 color/glyph swatches against the physical card.",
      "success"
    );
  } catch (error) {
    setStatus(ui.cardStatus, "Import failed: " + error.message, "danger");
  } finally {
    event.target.value = "";
  }
}

async function handleCardDownloadHtml() {
  if (!state.activeCard) {
    setStatus(ui.cardStatus, "Generate or import a Prism Card before downloading.", "danger");
    return;
  }
  setStatus(ui.cardStatus, "Building printable Prism Card page...", "");
  try {
    const html = await buildPrismCardPage(state.activeCard);
    const filename = sanitizeFilename("prism-card-" + state.activeCard.id, "prism-card") + ".html";
    triggerDownload(filename, html, "text/html;charset=utf-8");
    setStatus(
      ui.cardStatus,
      "Printable Prism Card page downloaded (" + filename + "). It contains the secret card code and QR; keep it offline.",
      "success"
    );
  } catch (error) {
    setStatus(ui.cardStatus, "Download failed: " + error.message, "danger");
  }
}

function handleCardDownloadJson() {
  if (!state.activeCard) {
    setStatus(ui.cardStatus, "Generate or import a Prism Card before downloading.", "danger");
    return;
  }
  const filename = sanitizeFilename("prism-card-" + state.activeCard.id, "prism-card") + ".json";
  triggerDownload(filename, JSON.stringify(state.activeCard, null, 2), "application/json;charset=utf-8");
  setStatus(
    ui.cardStatus,
    "Prism Card JSON downloaded (" + filename + "). Warning: it contains the secret card code — store it offline, never upload it.",
    "success"
  );
}

function stopCardStream() {
  // Invalidate any getUserMedia request still waiting for permission.
  state.cardScanRequestId += 1;
  if (state.cardScanTimer !== null) {
    window.clearTimeout(state.cardScanTimer);
    state.cardScanTimer = null;
  }
  state.cardScanning = false;
  const stream = state.cardStream;
  state.cardStream = null;
  if (stream && typeof stream.getTracks === "function") {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch (_) {}
    });
  }
  if (ui.cardVideo) {
    try {
      ui.cardVideo.pause();
    } catch (_) {}
    ui.cardVideo.srcObject = null;
    ui.cardVideo.classList.add("hidden");
  }
  ui.cardScanBtn.disabled = false;
  ui.cardScanStopBtn.disabled = true;
}

function stopCardScan(tone = "", message = "") {
  stopCardStream();
  if (message) {
    setStatus(ui.cardScanStatus, message, tone);
  }
}

function scheduleCardScan() {
  if (!state.cardScanning) {
    return;
  }
  state.cardScanTimer = window.setTimeout(async () => {
    state.cardScanTimer = null;
    try {
      await scanCardFrame();
    } catch (error) {
      stopCardScan("danger", "Camera scan failed: " + error.message + ". Use manual code entry or import a card file instead.");
      return;
    }
    if (state.cardScanning) {
      scheduleCardScan();
    }
  }, 250);
}

async function scanCardFrame() {
  if (!state.cardScanning) {
    return;
  }
  const video = ui.cardVideo;
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return;
  }
  if (typeof jsQR !== "function") {
    throw new Error("jsQR is not loaded");
  }
  const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));
  const canvas = ui.cardCanvas;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Canvas 2D is unavailable");
  }
  context.drawImage(video, 0, 0, width, height);
  const imageData = context.getImageData(0, 0, width, height);
  let decoded = null;
  try {
    decoded = jsQR(imageData.data, width, height, { inversionAttempts: "dontInvert" });
  } catch (_) {
    decoded = null;
  }
  if (!decoded || typeof decoded.data !== "string") {
    return;
  }
  const text = decoded.data.trim();
  stopCardStream();
  setStatus(ui.cardScanStatus, "QR code detected; importing Prism Card...", "");
  try {
    const card = await loadCardFromText(text);
    setStatus(
      ui.cardScanStatus,
      "QR code recognized. Active Prism Card: " + card.id + " · " + card.label + " (kept in page memory only).",
      "success"
    );
    setStatus(
      ui.cardStatus,
      "Prism Card imported from camera QR: " + card.id + " · " + card.label +
        ". Verify the 12 color/glyph swatches against the physical card.",
      "success"
    );
  } catch (error) {
    setStatus(ui.cardScanStatus, "QR code recognized but the card code is invalid: " + error.message, "danger");
    setStatus(ui.cardStatus, "Camera QR import failed: " + error.message, "danger");
  }
}

async function startCardScan() {
  if (state.cardScanning) {
    return;
  }
  if (typeof jsQR !== "function") {
    setStatus(
      ui.cardScanStatus,
      "jsQR is not loaded in this page; use manual code entry or import a card JSON/HTML file instead.",
      "danger"
    );
    return;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    setStatus(
      ui.cardScanStatus,
      "Camera access is not supported in this browser/context (HTTPS or localhost is required). Use manual code entry or import a card file instead.",
      "danger"
    );
    return;
  }
  setStatus(ui.cardScanStatus, "Requesting camera permission...", "");
  ui.cardScanBtn.disabled = true;
  const requestId = state.cardScanRequestId + 1;
  state.cardScanRequestId = requestId;
  // Mark the request as active immediately so switching tabs or pressing stop
  // cancels it even while the browser permission prompt is still open.
  state.cardScanning = true;
  ui.cardScanStopBtn.disabled = false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false
    });
    if (requestId !== state.cardScanRequestId || !state.cardScanning) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      return;
    }
    if (!ui.cardVideo) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      throw new Error("video element is missing");
    }
    state.cardStream = stream;
    ui.cardVideo.srcObject = stream;
    ui.cardVideo.classList.remove("hidden");
    ui.cardScanStopBtn.disabled = false;
    try {
      await ui.cardVideo.play();
    } catch (_) {}
    setStatus(
      ui.cardScanStatus,
      "Camera started (local QR decoding only; frames never leave the browser). Point the Prism Card QR code at the camera...",
      ""
    );
    scheduleCardScan();
  } catch (error) {
    if (requestId !== state.cardScanRequestId || !state.cardScanning) {
      return;
    }
    stopCardStream();
    const reason = error && error.message ? error.message : "permission denied or no camera found";
    setStatus(
      ui.cardScanStatus,
      "Camera unavailable: " + reason + ". Use manual code entry or import a card JSON/HTML file instead.",
      "danger"
    );
  }
}

function handleCardClear() {
  stopCardScan("", state.cardScanning ? "Camera scan stopped." : "");
  if (ui.cardCodeInput) {
    ui.cardCodeInput.value = "";
  }
  document.querySelectorAll(".quorum-card-code, .quorum-share-card").forEach((input) => {
    input.value = "";
  });
  setActiveCard(
    null,
    "Active Prism Card cleared from page memory and card-code form fields cleared. Offline card files are unchanged.",
    ""
  );
}

/* ---------- v4/v5 Human Wall: k-of-n quorum encrypt ---------- */

function createQuorumParticipantRow() {
  const row = document.createElement("section");
  row.className = "share-row quorum-participant-row";
  row.innerHTML = `
    <div class="share-head">
      <strong>参与者 <span class="participant-index"></span></strong>
      <button type="button" class="ghost-button quorum-remove-participant">移除</button>
    </div>
    <div class="share-pair">
      <div class="field">
        <label>标签</label>
        <input type="text" class="quorum-label" maxlength="64" placeholder="例如：Alice" aria-label="参与者标签" autocomplete="off">
      </div>
      <div class="field">
        <label>口令（可选）</label>
        <input type="password" class="quorum-passphrase" placeholder="该份额的口令" aria-label="参与者口令" autocomplete="off" spellcheck="false">
      </div>
    </div>
    <div class="share-color-grid">
      <div class="field"><label>颜色 A</label><input type="text" class="quorum-color" placeholder="#RRGGBB" aria-label="参与者颜色 A" autocomplete="off" spellcheck="false"></div>
      <div class="field"><label>颜色 B</label><input type="text" class="quorum-color" placeholder="#RRGGBB" aria-label="参与者颜色 B" autocomplete="off" spellcheck="false"></div>
      <div class="field"><label>颜色 C</label><input type="text" class="quorum-color" placeholder="#RRGGBB" aria-label="参与者颜色 C" autocomplete="off" spellcheck="false"></div>
    </div>
    <div class="field">
      <label>Prism Card 代码</label>
      <input type="text" class="quorum-card-code" placeholder="PSPC1-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" aria-label="参与者 Prism Card 代码" autocomplete="off" spellcheck="false">
    </div>
    <label class="check-row quorum-passkey-check">
      <input type="checkbox" class="quorum-participant-passkey" aria-label="参与者 Passkey PRF 用户验证（v5）">
      <span>Passkey PRF 用户验证（v5）</span>
    </label>`;
  row.querySelector(".quorum-remove-participant").addEventListener("click", () => {
    row.remove();
    refreshQuorumRowNumbers();
  });
  return row;
}

function refreshQuorumRowNumbers() {
  const rows = [...ui.quorumParticipants.querySelectorAll(".quorum-participant-row")];
  rows.forEach((row, index) => {
    const label = row.querySelector(".participant-index");
    if (label) {
      label.textContent = String(index + 1);
    }
  });
  const count = Math.max(1, rows.length);
  ui.quorumThreshold.max = String(count);
  let value = Number(ui.quorumThreshold.value);
  if (!Number.isInteger(value)) {
    value = Math.min(QUORUM_DEFAULT_PARTICIPANTS, count);
  }
  value = Math.max(1, Math.min(count, value));
  ui.quorumThreshold.value = String(value);
  ui.quorumAddParticipantBtn.disabled =
    isHumanWallEncryptBusy() || rows.length >= QUORUM_MAX_PARTICIPANTS;
  if (ui.quorumFileRunBtn) {
    ui.quorumFileRunBtn.disabled = isHumanWallEncryptBusy();
  }
}

function handleQuorumAddParticipant() {
  if (isHumanWallEncryptBusy()) {
    return;
  }
  const rows = ui.quorumParticipants.querySelectorAll(".quorum-participant-row");
  if (rows.length >= QUORUM_MAX_PARTICIPANTS) {
    setStatus(ui.quorumStatus, "Quorum supports at most " + QUORUM_MAX_PARTICIPANTS + " participants.", "danger");
    return;
  }
  ui.quorumParticipants.appendChild(createQuorumParticipantRow());
  refreshQuorumRowNumbers();
  setStatus(ui.quorumStatus, "Participant " + (rows.length + 1) + " added (" + QUORUM_MAX_PARTICIPANTS + " maximum).", "");
}

function collectQuorumParticipants() {
  const rows = [...ui.quorumParticipants.querySelectorAll(".quorum-participant-row")];
  const participants = [];
  for (const [index, row] of rows.entries()) {
    const label = row.querySelector(".quorum-label").value.trim();
    const colors = [...row.querySelectorAll(".quorum-color")].map((input) => input.value.trim());
    const passphrase = row.querySelector(".quorum-passphrase").value;
    const cardCode = row.querySelector(".quorum-card-code").value.trim();
    const passkeyCheckbox = row.querySelector(".quorum-participant-passkey");
    const wantsPasskey = Boolean(passkeyCheckbox && passkeyCheckbox.checked);
    const isEmpty = !label && colors.every((value) => !value) && !passphrase && !cardCode && !wantsPasskey;
    if (isEmpty) {
      continue;
    }
    if (!colors.every(Boolean)) {
      throw new Error(
        "Participant " + (index + 1) + " is missing colors. Fill color A, B and C (or clear the whole row)."
      );
    }
    if (!cardCode) {
      throw new Error("Participant " + (index + 1) + " is missing its Prism Card code.");
    }
    participants.push({
      label: label || undefined,
      colors,
      passphrase,
      cardCode,
      wantsPasskey
    });
  }
  return participants;
}

async function handleQuorumEncrypt() {
  if (isHumanWallEncryptBusy()) {
    return;
  }
  try {
    const participants = collectQuorumParticipants();
    if (participants.length < 2) {
      throw new Error(
        "Quorum encryption needs at least 2 complete participants (three colors + Prism Card code each)."
      );
    }
    const threshold = Number(ui.quorumThreshold.value);
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > participants.length) {
      throw new Error(
        "Threshold must be an integer between 1 and " + participants.length +
        " (complete participants: " + participants.length + ")."
      );
    }
    const passkeyParticipants = participants.filter((participant) => participant.wantsPasskey);
    const useV5 = passkeyParticipants.length > 0;
    state.quorumEncryptBusy = true;
    ui.quorumRunBtn.disabled = true;
    ui.quorumAddParticipantBtn.disabled = true;
    syncPolicyButtons();
    let packet;
    if (!useV5) {
      setStatus(ui.quorumStatus, "Encrypting v4 k-of-n quorum packet...", "");
      packet = await encryptQuorumPacket(
        ui.quorumPlain.value,
        ui.quorumTitle.value,
        participants.map(({ wantsPasskey, ...participant }) => participant),
        { threshold, kdf: getKdf() }
      );
    } else {
      const totalPasskeys = passkeyParticipants.length;
      let acquiredCount = 0;
      for (const [index, participant] of participants.entries()) {
        if (!participant.wantsPasskey) {
          continue;
        }
        const who = "participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "");
        setStatus(
          ui.quorumStatus,
          "Waiting for WebAuthn passkey PRF user verification (create + get) for " + who + " — " +
            (acquiredCount + 1) + " / " + totalPasskeys + " passkey(s). Approve each prompt in order...",
          ""
        );
        try {
          participant.passkey = await createPasskeyPrf();
        } catch (error) {
          throw new Error(
            "Participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "") +
              " passkey setup failed: " + error.message
          );
        }
        acquiredCount += 1;
      }
      setStatus(
        ui.quorumStatus,
        "Passkey PRF acquired for " + totalPasskeys + " participant(s); encrypting v5 k-of-n quorum packet...",
        ""
      );
      packet = await encryptQuorumPacketV5(
        ui.quorumPlain.value,
        ui.quorumTitle.value,
        participants.map(({ wantsPasskey, ...participant }) => participant),
        { threshold, kdf: getKdf() }
      );
    }
    state.latestQuorumPacket = packet;
    const jsonText = JSON.stringify(packet, null, 2);
    ui.quorumOutput.value = jsonText;
    setQuorumDecryptSource(jsonText);
    ui.quorumDownloadJsonBtn.disabled = false;
    ui.quorumDownloadHtmlBtn.disabled = false;
    const gate = packet.gate;
    const labels = gate.shares.map((share) => share.label).join(", ");
    const sampleKdf = gate.shares[0] && gate.shares[0].kdf ? gate.shares[0].kdf.name : "";
    if (packet.version === "tri-color-cipher/v5") {
      const passkeyShares = gate.shares.filter((share) => share && share.passkey);
      const passkeyLabels = passkeyShares.map((share) => share.label).join(", ");
      const rpIds = [...new Set(passkeyShares.map((share) => share.passkey.rpId))].join(", ");
      setStatus(
        ui.quorumStatus,
        "v5 human-wall quorum packet generated: " + gate.threshold + " of " + gate.total +
          " shares required · labels: " + labels + " · " + describeKdf(sampleKdf) +
          " · passkey PRF required for " + passkeyShares.length + " of " + gate.total +
          " share(s) (" + passkeyLabels + ") · rpId " + rpIds +
          ". Any " + gate.threshold +
          " complete human share rows can clear the gate; passkey PRF is requested only for filled passkey shares.",
        "success"
      );
    } else {
      setStatus(
        ui.quorumStatus,
        "v4 human-wall quorum packet generated: " + gate.threshold + " of " + gate.total +
          " shares required · labels: " + labels + " · " + describeKdf(sampleKdf) +
          ". Any " + gate.threshold + " complete human share rows can clear the gate.",
        "success"
      );
    }
  } catch (error) {
    setStatus(ui.quorumStatus, "Quorum encryption failed: " + error.message, "danger");
  } finally {
    state.quorumEncryptBusy = false;
    ui.quorumRunBtn.disabled = false;
    refreshQuorumRowNumbers();
    syncPolicyButtons();
  }
}

function handleQuorumDownloadJson() {
  if (!state.latestQuorumPacket) {
    setStatus(ui.quorumStatus, "Generate a quorum packet before downloading the JSON.", "danger");
    return;
  }
  const filename = sanitizeFilename(state.latestQuorumPacket.title, "prismseal-quorum") + ".json";
  triggerDownload(
    filename,
    JSON.stringify(state.latestQuorumPacket, null, 2),
    "application/json;charset=utf-8"
  );
  setStatus(ui.quorumStatus, "Quorum packet JSON downloaded (" + filename + ").", "success");
}

function handleQuorumDownloadHtml() {
  if (!state.latestQuorumPacket) {
    setStatus(ui.quorumStatus, "Generate a quorum packet before downloading the HTML page.", "danger");
    return;
  }
  try {
    const packet = state.latestQuorumPacket;
    const html = buildExportPage(packet);
    const filename = sanitizeFilename(packet.title, "prismseal-quorum") + ".html";
    triggerDownload(filename, html, "text/html;charset=utf-8");
    if (packet.version === "tri-color-cipher/v5") {
      const passkeyShares = packet.gate.shares.filter((share) => share && share.passkey);
      setStatus(
        ui.quorumStatus,
        "Standalone v5 Human Wall HTML page exported (" + filename +
          "). It renders one share row per human; share colors, passphrases, Prism Card codes and PRF outputs are never embedded in the page." +
          (passkeyShares.length > 0
            ? " This v5 quorum packet has " + passkeyShares.length +
              " passkey share(s): the exported page cannot call WebAuthn (passkeys are origin-bound), so obtain each PRF output on the matching origin and paste it into the share row manually."
            : " This v5 quorum packet has no passkey shares."),
        "success"
      );
    } else {
      setStatus(
        ui.quorumStatus,
        "Standalone v4 Human Wall HTML page exported (" + filename +
          "). It renders one share row per human; share colors, passphrases and Prism Card codes are never embedded in the page.",
        "success"
      );
    }
  } catch (error) {
    setStatus(ui.quorumStatus, "HTML export failed: " + error.message, "danger");
  }
}

async function handleQuorumFileEncrypt() {
  if (isHumanWallEncryptBusy()) {
    return;
  }
  const file = ui.quorumFileInput && ui.quorumFileInput.files ? ui.quorumFileInput.files[0] : null;
  let participants;
  let participantInputs;
  let threshold;
  let kdf;
  let chunkSize;
  let chunkCount;
  try {
    if (!file) {
      throw new Error("Choose a file to encrypt as a v6 Quorum Stream first.");
    }
    if (file.size > MAX_STREAM_FILE_BYTES) {
      throw new Error("File exceeds the supported size limit of " + MAX_STREAM_FILE_BYTES + " bytes.");
    }
    chunkSize = DEFAULT_FILE_CHUNK_SIZE;
    chunkCount = Math.max(1, Math.ceil(file.size / chunkSize));
    if (chunkCount > MAX_FILE_CHUNKS) {
      throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
    }
    participants = collectQuorumParticipants();
    if (participants.length < 2) {
      throw new Error(
        "v6 Quorum Stream encryption needs at least 2 complete participants (three colors + Prism Card code each; " +
          QUORUM_DEFAULT_PARTICIPANTS + "–" + QUORUM_MAX_PARTICIPANTS + " rows)."
      );
    }
    const requestedThreshold = Number(ui.quorumThreshold.value);
    if (
      !Number.isInteger(requestedThreshold) ||
      requestedThreshold < 1 ||
      requestedThreshold > participants.length
    ) {
      throw new Error(
        "Threshold must be an integer between 1 and " + participants.length +
          " (complete participants: " + participants.length + ")."
      );
    }
    threshold = requestedThreshold;
    kdf = getKdf();
    participantInputs = participants.map(({ wantsPasskey, ...participant }) => ({ ...participant }));
    // Validate the complete v6 quorum setup — participant colors/cards/passphrases/KDFs, the
    // aggregate KDF work budget, the duplicate Prism Card / identical-factor guard for
    // threshold > 1 and the chunk size — before any WebAuthn prompt creates a passkey.
    const validated = validateQuorumFileSetup(participantInputs, { threshold, kdf, chunkSize });
    threshold = validated.threshold;
    chunkSize = validated.chunkSize;
  } catch (error) {
    setStatus(ui.quorumFileStatus, "v6 文件加密失败：" + error.message, "danger");
    return;
  }

  const totalPasskeys = participants.filter((participant) => participant.wantsPasskey).length;
  state.quorumFileEncryptBusy = true;
  syncPolicyButtons();
  refreshQuorumRowNumbers();
  try {
    let acquiredCount = 0;
    for (const [index, participant] of participants.entries()) {
      if (!participant.wantsPasskey) {
        continue;
      }
      const who = "participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "");
      setStatus(
        ui.quorumFileStatus,
        "Waiting for WebAuthn passkey PRF user verification (create + get) for " + who + " — " +
          (acquiredCount + 1) + " / " + totalPasskeys + " passkey(s). Approve each prompt in order...",
        ""
      );
      try {
        participantInputs[index].passkey = await createPasskeyPrf();
      } catch (error) {
        throw new Error(
          "Participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "") +
            " passkey setup failed: " + error.message
        );
      }
      acquiredCount += 1;
    }
    setStatus(
      ui.quorumFileStatus,
      (totalPasskeys > 0
        ? "Passkey PRF acquired for " + totalPasskeys + " participant(s); encrypting "
        : "Encrypting ") +
        file.name + " as a v6 Quorum Stream (0 / " + chunkCount + " chunks)...",
      ""
    );
    const encryptor = await createFileEncryptorV6(participantInputs, { threshold, kdf, chunkSize });
    const metadata = buildFileMetadata(file.name, file.type || "application/octet-stream", file.name);
    const metadataBytes = encodeFileMetadata(metadata);
    const parts = [
      encryptor.headerBytes,
      await encryptor.encryptRecord("meta", 0, false, metadataBytes)
    ];
    for (let index = 0; index < chunkCount; index += 1) {
      const start = index * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const plainBytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
      const isFinal = index === chunkCount - 1;
      parts.push(await encryptor.encryptRecord("data", index, isFinal, plainBytes));
      setStatus(
        ui.quorumFileStatus,
        "Encrypting " + file.name + " as a v6 Quorum Stream (" + (index + 1) + " / " + chunkCount + " chunks)...",
        ""
      );
      await yieldToUi();
    }
    const containerBytes = parts.reduce((sum, part) => sum + part.length, 0);
    const headerJsonBytes = encryptor.headerBytes.length - FILE_MAGIC_V6_BYTES.length - 4;
    const downloadName = sanitizeFilename(file.name, "prismseal-file") + ".pseal";
    triggerBlobDownload(downloadName, new Blob(parts, { type: "application/octet-stream" }));
    const gate = encryptor.header.gate;
    const labels = gate.shares.map((share) => share.label).join(", ");
    const passkeyShares = gate.shares.filter((share) => share && share.passkey);
    const passkeyLabels = passkeyShares.map((share) => share.label).join(", ");
    const passkeyRpIds = [...new Set(
      passkeyShares.map((share) => share.passkey && share.passkey.rpId).filter(Boolean)
    )].join(", ");
    const sampleKdf = gate.shares[0] && gate.shares[0].kdf ? gate.shares[0].kdf.name : kdf;
    setStatus(
      ui.quorumFileStatus,
      "v6 Quorum Stream file generated: " + gate.threshold + " of " + gate.total +
        " shares required · labels: " + labels + " · " +
        chunkCount + " chunks (" + formatBytes(file.size) + ", " + containerBytes + " bytes container) · " +
        describeKdf(sampleKdf) + " · " +
        (passkeyShares.length > 0
          ? "passkey PRF required for " + countLabel(passkeyShares.length, "share") + " (" + passkeyLabels +
            ") · rpId " + passkeyRpIds
          : "no passkey shares (0)") +
        " · metadata encrypted; public header JSON (" + headerJsonBytes +
        " bytes, ≤64 KiB) contains no filename, title or MIME · " + downloadName +
        ". Any " + gate.threshold + " valid human shares unlock the file; no active Prism Card required; " +
        "v6 quorum files have no JSON/HTML export.",
      "success"
    );
  } catch (error) {
    setStatus(ui.quorumFileStatus, "v6 文件加密失败：" + error.message, "danger");
  } finally {
    state.quorumFileEncryptBusy = false;
    syncPolicyButtons();
    refreshQuorumRowNumbers();
  }
}

/* ---------- v7 Human Wall: Prism Policy composer (OR threshold clauses) ---------- */

function isHumanWallEncryptBusy() {
  return Boolean(
    state.quorumEncryptBusy ||
    state.quorumFileEncryptBusy ||
    state.policyEncryptBusy ||
    state.policyFileEncryptBusy
  );
}

function policyClauseSummaryText(clauses) {
  return clauses.map((clause) =>
    (clause.label || clause.id) + " " + clause.threshold + "-of-" + clause.members.length
  ).join(" · ");
}

function syncPolicyButtons() {
  const busy = isHumanWallEncryptBusy();
  const hasPacket = Boolean(state.latestPolicyPacket);
  if (ui.policyTemplateBtn) {
    ui.policyTemplateBtn.disabled = busy;
  }
  if (ui.policyRunBtn) {
    ui.policyRunBtn.disabled = busy;
  }
  if (ui.policyFileRunBtn) {
    ui.policyFileRunBtn.disabled = busy;
  }
  if (ui.quorumRunBtn) {
    ui.quorumRunBtn.disabled = busy;
  }
  if (ui.quorumFileRunBtn) {
    ui.quorumFileRunBtn.disabled = busy;
  }
  if (ui.quorumAddParticipantBtn) {
    const rowCount = ui.quorumParticipants
      ? ui.quorumParticipants.querySelectorAll(".quorum-participant-row").length
      : 0;
    ui.quorumAddParticipantBtn.disabled = busy || rowCount >= QUORUM_MAX_PARTICIPANTS;
  }
  if (ui.policyDownloadJsonBtn) {
    ui.policyDownloadJsonBtn.disabled = busy || !hasPacket;
  }
  if (ui.policyDownloadHtmlBtn) {
    ui.policyDownloadHtmlBtn.disabled = busy || !hasPacket;
  }
}

function handlePolicyTemplate() {
  try {
    const participants = collectQuorumParticipants();
    if (participants.length < 1) {
      throw new Error(
        "Prism Policy 模板至少需要 1 位完整参与者（建议 2 位以上）：每位需填写三色与 Prism Card 代码。"
      );
    }
    const threshold = Number(ui.quorumThreshold.value);
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > participants.length) {
      throw new Error(
        "阈值 k 必须是 1 到 " + participants.length + " 之间的整数（当前完整参与者数：" +
          participants.length + "）。"
      );
    }
    const template = {
      schema: "prism-policy/v1",
      clauses: [
        {
          id: "quorum",
          label: "Quorum",
          threshold,
          members: participants.map((_, index) => index + 1)
        }
      ]
    };
    validatePrismPolicy(template, participants.length);
    ui.policyText.value = JSON.stringify(template, null, 2);
    setStatus(
      ui.policyStatus,
      "已按当前 " + participants.length + " 位完整参与者与阈值 k=" + threshold +
        " 生成单条款模板（未加密）。可继续编辑为多个 OR 条款，再点击「生成 v7 棱镜条款密文包」。",
      ""
    );
  } catch (error) {
    setStatus(ui.policyStatus, "生成模板失败：" + error.message, "danger");
  }
}

async function handlePolicyEncrypt() {
  if (isHumanWallEncryptBusy()) {
    return;
  }
  let participants;
  let policy;
  let kdf;
  try {
    participants = collectQuorumParticipants();
    if (participants.length < 1) {
      throw new Error(
        "Prism Policy 加密至少需要 1 位完整参与者（建议 2 位以上）：每位需三色与 Prism Card 代码，可另加口令与 Passkey PRF。"
      );
    }
    let parsedPolicy;
    try {
      parsedPolicy = JSON.parse(ui.policyText.value);
    } catch (error) {
      throw new Error("策略 JSON 解析失败：" + error.message);
    }
    kdf = getKdf();
    // Validate the full policy setup — including KDF budgets and the per-clause
    // duplicate Prism Card / factor guard — before any WebAuthn prompt creates a passkey.
    policy = validatePrismPolicySetup(participants, parsedPolicy, { kdf });
  } catch (error) {
    setStatus(ui.policyStatus, "生成失败：" + error.message, "danger");
    return;
  }
  const totalPasskeys = participants.filter((participant) => participant.wantsPasskey).length;
  state.policyEncryptBusy = true;
  syncPolicyButtons();
  refreshQuorumRowNumbers();
  try {
    const participantInputs = participants.map(({ wantsPasskey, ...participant }) => ({ ...participant }));
    let acquiredCount = 0;
    for (const [index, participant] of participants.entries()) {
      if (!participant.wantsPasskey) {
        continue;
      }
      const who = "participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "");
      setStatus(
        ui.policyStatus,
        "Waiting for WebAuthn passkey PRF user verification (create + get) for " + who + " — " +
          (acquiredCount + 1) + " / " + totalPasskeys + " passkey(s). Approve each prompt in order...",
        ""
      );
      try {
        participantInputs[index].passkey = await createPasskeyPrf();
      } catch (error) {
        throw new Error(
          "Participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "") +
            " passkey setup failed: " + error.message
        );
      }
      acquiredCount += 1;
    }
    setStatus(
      ui.policyStatus,
      totalPasskeys > 0
        ? "Passkey PRF acquired for " + totalPasskeys + " participant(s); encrypting v7 Prism Policy packet..."
        : "Encrypting v7 Prism Policy packet...",
      ""
    );
    const packet = await encryptPolicyPacket(
      ui.quorumPlain.value,
      ui.quorumTitle.value,
      participantInputs,
      policy,
      { kdf }
    );
    state.latestPolicyPacket = packet;
    const jsonText = JSON.stringify(packet, null, 2);
    ui.policyOutput.value = jsonText;
    setQuorumDecryptSource(jsonText);
    syncPolicyButtons();
    const clauses = packet.policy.clauses;
    const passkeyHumans = packet.humans.filter((human) => human && human.passkey);
    const passkeyLabels = passkeyHumans.map((human) => human.label).join(", ");
    const passkeyRpIds = [...new Set(
      passkeyHumans.map((human) => human.passkey && human.passkey.rpId).filter(Boolean)
    )].join(", ");
    const sampleKdf = packet.humans[0] && packet.humans[0].kdf ? packet.humans[0].kdf.name : kdf;
    setStatus(
      ui.policyStatus,
      "v7 Prism Policy packet generated: policyId " + packet.policyId + " · " +
        countLabel(clauses.length, "clause") + " (" + policyClauseSummaryText(clauses) + ") · " +
        countLabel(packet.humans.length, "human") + " · " + describeKdf(sampleKdf) + " · " +
        (passkeyHumans.length > 0
          ? "passkey PRF required for " + countLabel(passkeyHumans.length, "share") + " (" + passkeyLabels +
            ") · rpId " + passkeyRpIds
          : "no passkey shares (0)") +
        ". Any one satisfied clause unlocks the packet; duplicate Prism Card secrets / identical factors are rejected in clauses with threshold > 1.",
      "success"
    );
  } catch (error) {
    setStatus(ui.policyStatus, "生成失败：" + error.message, "danger");
  } finally {
    state.policyEncryptBusy = false;
    syncPolicyButtons();
    refreshQuorumRowNumbers();
  }
}

function handlePolicyDownloadJson() {
  if (!state.latestPolicyPacket) {
    setStatus(ui.policyStatus, "请先生成 v7 棱镜条款密文包，再下载 JSON。", "danger");
    return;
  }
  const filename = sanitizeFilename(state.latestPolicyPacket.title, "prismseal-policy") + ".json";
  triggerDownload(
    filename,
    JSON.stringify(state.latestPolicyPacket, null, 2),
    "application/json;charset=utf-8"
  );
  setStatus(ui.policyStatus, "v7 Prism Policy packet JSON downloaded (" + filename + ").", "success");
}

function handlePolicyDownloadHtml() {
  if (!state.latestPolicyPacket) {
    setStatus(ui.policyStatus, "请先生成 v7 棱镜条款密文包，再下载独立 HTML 页面。", "danger");
    return;
  }
  try {
    const packet = state.latestPolicyPacket;
    const html = buildExportPage(packet);
    const filename = sanitizeFilename(packet.title, "prismseal-policy") + ".html";
    triggerDownload(filename, html, "text/html;charset=utf-8");
    const passkeyHumans = packet.humans.filter((human) => human && human.passkey);
    setStatus(
      ui.policyStatus,
      "Standalone v7 Prism Policy HTML page exported (" + filename +
        "). It renders one human row per share with every policy clause; share colors, passphrases, Prism Card codes and PRF outputs are never embedded in the page." +
        (passkeyHumans.length > 0
          ? " This v7 packet has " + passkeyHumans.length +
            " passkey share(s): exported pages cannot call WebAuthn (passkeys are origin-bound), so obtain each PRF output on the matching origin and paste it manually into that human row's PRF field."
          : " This v7 packet has no passkey shares."),
      "success"
    );
  } catch (error) {
    setStatus(ui.policyStatus, "HTML export failed: " + error.message, "danger");
  }
}

async function handlePolicyFileEncrypt() {
  if (isHumanWallEncryptBusy()) {
    return;
  }
  const file = ui.policyFileInput && ui.policyFileInput.files ? ui.policyFileInput.files[0] : null;
  let participants;
  let policy;
  let kdf;
  let chunkSize;
  let chunkCount;
  try {
    if (!file) {
      throw new Error("Choose a file to encrypt as a v8 Prism Policy stream first.");
    }
    if (file.size > MAX_STREAM_FILE_BYTES) {
      throw new Error("File exceeds the supported size limit of " + MAX_STREAM_FILE_BYTES + " bytes.");
    }
    chunkSize = DEFAULT_FILE_CHUNK_SIZE;
    chunkCount = Math.max(1, Math.ceil(file.size / chunkSize));
    if (chunkCount > MAX_FILE_CHUNKS) {
      throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
    }
    participants = collectQuorumParticipants();
    if (participants.length < 1) {
      throw new Error(
        "v8 Prism Policy 文件加密至少需要 1 位完整参与者（建议 2 位以上）：每位需三色与 Prism Card 代码，可另加口令与 Passkey PRF。"
      );
    }
    let parsedPolicy;
    try {
      parsedPolicy = JSON.parse(ui.policyText.value);
    } catch (error) {
      throw new Error("策略 JSON 解析失败：" + error.message);
    }
    kdf = getKdf();
    // Validate the full policy setup — including KDF budgets and the per-clause
    // duplicate Prism Card / factor guard — before any WebAuthn prompt creates a passkey.
    policy = validatePrismPolicySetup(participants, parsedPolicy, { kdf });
  } catch (error) {
    setStatus(ui.policyFileStatus, "v8 文件加密失败：" + error.message, "danger");
    return;
  }

  const totalPasskeys = participants.filter((participant) => participant.wantsPasskey).length;
  state.policyFileEncryptBusy = true;
  syncPolicyButtons();
  refreshQuorumRowNumbers();
  try {
    const participantInputs = participants.map(({ wantsPasskey, ...participant }) => ({ ...participant }));
    let acquiredCount = 0;
    for (const [index, participant] of participants.entries()) {
      if (!participant.wantsPasskey) {
        continue;
      }
      const who = "participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "");
      setStatus(
        ui.policyFileStatus,
        "Waiting for WebAuthn passkey PRF user verification (create + get) for " + who + " — " +
          (acquiredCount + 1) + " / " + totalPasskeys + " passkey(s). Approve each prompt in order...",
        ""
      );
      try {
        participantInputs[index].passkey = await createPasskeyPrf();
      } catch (error) {
        throw new Error(
          "Participant " + (index + 1) + (participant.label ? " (" + participant.label + ")" : "") +
            " passkey setup failed: " + error.message
        );
      }
      acquiredCount += 1;
    }
    setStatus(
      ui.policyFileStatus,
      (totalPasskeys > 0
        ? "Passkey PRF acquired for " + totalPasskeys + " participant(s); encrypting "
        : "Encrypting ") +
        file.name + " as a v8 Prism Policy stream (0 / " + chunkCount + " chunks)...",
      ""
    );
    const encryptor = await createFileEncryptorV8(participantInputs, policy, { kdf, chunkSize });
    const metadata = buildFileMetadata(file.name, file.type || "application/octet-stream", file.name);
    const metadataBytes = encodeFileMetadata(metadata);
    const parts = [
      encryptor.headerBytes,
      await encryptor.encryptRecord("meta", 0, false, metadataBytes)
    ];
    for (let index = 0; index < chunkCount; index += 1) {
      const start = index * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const plainBytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
      const isFinal = index === chunkCount - 1;
      parts.push(await encryptor.encryptRecord("data", index, isFinal, plainBytes));
      setStatus(
        ui.policyFileStatus,
        "Encrypting " + file.name + " as a v8 Prism Policy stream (" + (index + 1) + " / " + chunkCount + " chunks)...",
        ""
      );
      await yieldToUi();
    }
    const containerBytes = parts.reduce((total, part) => total + part.length, 0);
    const downloadName = sanitizeFilename(file.name, "prismseal-file") + ".pseal";
    triggerBlobDownload(downloadName, new Blob(parts, { type: "application/octet-stream" }));
    const clauses = encryptor.header.policy.clauses;
    const passkeyHumans = encryptor.header.humans.filter((human) => human && human.passkey);
    const passkeyLabels = passkeyHumans.map((human) => human.label).join(", ");
    const passkeyRpIds = [...new Set(
      passkeyHumans.map((human) => human.passkey && human.passkey.rpId).filter(Boolean)
    )].join(", ");
    const sampleKdf = encryptor.header.humans[0] && encryptor.header.humans[0].kdf
      ? encryptor.header.humans[0].kdf.name
      : kdf;
    setStatus(
      ui.policyFileStatus,
      "v8 Prism Policy stream file generated: policyId " + encryptor.policyId + " · " +
        countLabel(clauses.length, "clause") + " (" + policyClauseSummaryText(clauses) + ") · " +
        countLabel(encryptor.header.humans.length, "human") + " · " +
        chunkCount + " chunks (" + formatBytes(file.size) + ", " + containerBytes + " bytes container) · " +
        describeKdf(sampleKdf) + " · " +
        (passkeyHumans.length > 0
          ? "passkey PRF required for " + countLabel(passkeyHumans.length, "share") + " (" + passkeyLabels +
            ") · rpId " + passkeyRpIds
          : "no passkey shares (0)") +
        " · metadata encrypted; public header JSON (" +
        (encryptor.headerBytes.length - FILE_MAGIC_V8_BYTES.length - 4) +
        " bytes, ≤64 KiB) contains no filename or title · " + downloadName +
        ". Any one satisfied clause unlocks the file; v8 files have no JSON/HTML export and are not decrypted by the File panel.",
      "success"
    );
  } catch (error) {
    setStatus(ui.policyFileStatus, "v8 文件加密失败：" + error.message, "danger");
  } finally {
    state.policyFileEncryptBusy = false;
    syncPolicyButtons();
    refreshQuorumRowNumbers();
  }
}

/* ---------- v4/v5 Human Wall quorum + v7 Prism Policy packet / v8 policy stream decrypt ---------- */

function isV7PolicyPacket(packet) {
  return Boolean(
    packet && typeof packet === "object" &&
    packet.version === "tri-color-cipher/v7" &&
    Array.isArray(packet.humans) && packet.humans.length > 0 &&
    packet.policy && typeof packet.policy === "object" &&
    Array.isArray(packet.policy.clauses)
  );
}

function isV8PolicyFileSource(source) {
  return Boolean(
    source && typeof source === "object" &&
    source.version === "tri-color-file/v8" &&
    Array.isArray(source.humans) && source.humans.length > 0 &&
    source.policy && typeof source.policy === "object" &&
    Array.isArray(source.policy.clauses)
  );
}

function isV6QuorumFileSource(source) {
  return Boolean(
    source && typeof source === "object" &&
    source.version === "tri-color-file/v6" &&
    source.gate && typeof source.gate === "object" &&
    Array.isArray(source.gate.shares) && source.gate.shares.length > 0
  );
}

function isSupportedQuorumPacket(packet) {
  if (!packet || typeof packet !== "object") {
    return false;
  }
  if (isV7PolicyPacket(packet) || isV6QuorumFileSource(packet) || isV8PolicyFileSource(packet)) {
    return true;
  }
  return Boolean(
    (packet.version === "tri-color-cipher/v4" || packet.version === "tri-color-cipher/v5") &&
    packet.gate && packet.gate.total > 1
  );
}

function getQuorumShares(packet) {
  if (!packet || typeof packet !== "object") {
    return [];
  }
  if (isV7PolicyPacket(packet) || isV8PolicyFileSource(packet)) {
    return packet.humans;
  }
  if (packet.gate && Array.isArray(packet.gate.shares)) {
    return packet.gate.shares;
  }
  return [];
}

function getQuorumPasskeyShares(packet) {
  if (isV7PolicyPacket(packet) || isV8PolicyFileSource(packet)) {
    return packet.humans.filter((human) => human && human.passkey);
  }
  if (
    !packet ||
    (packet.version !== "tri-color-cipher/v5" && !isV6QuorumFileSource(packet)) ||
    !packet.gate ||
    !Array.isArray(packet.gate.shares)
  ) {
    return [];
  }
  return packet.gate.shares.filter((share) => share && share.passkey);
}

function policyClauseDetailText(packet) {
  return packet.policy.clauses.map((clause) => {
    const memberLabels = clause.members.map((member) => {
      const human = packet.humans[member.index - 1];
      return human && human.label ? human.label : "#" + member.index;
    }).join(", ");
    return (clause.label || clause.id) + " (" + clause.id + "): " + clause.threshold + " of " +
      clause.members.length + " humans [" + memberLabels + "]";
  }).join("; ");
}

function syncQuorumDecryptButtons() {
  const packet = state.quorumDecryptPacket;
  const loaded = isSupportedQuorumPacket(packet);
  const passkeyShares = getQuorumPasskeyShares(packet);
  const hasPasskeyShares = passkeyShares.length > 0;
  const busy = Boolean(state.quorumDecryptBusy);
  ui.quorumDecryptBtn.disabled = !loaded || state.quorumDecryptBusy;
  if (ui.quorumPasskeyDecryptBtn) {
    ui.quorumPasskeyDecryptBtn.classList.toggle("hidden", !hasPasskeyShares);
    ui.quorumPasskeyDecryptBtn.disabled = !hasPasskeyShares || state.quorumDecryptBusy;
  }
  if (ui.quorumParseBtn) {
    ui.quorumParseBtn.disabled = busy;
  }
  if (ui.quorumDecryptSource) {
    ui.quorumDecryptSource.disabled = busy;
  }
  if (ui.quorumDecryptFile) {
    ui.quorumDecryptFile.disabled = busy;
  }
  if (ui.quorumPolicyFileInput) {
    ui.quorumPolicyFileInput.disabled = busy;
  }
  if (ui.quorumPasskeyDecryptNote) {
    ui.quorumPasskeyDecryptNote.classList.toggle("hidden", !hasPasskeyShares);
    if (hasPasskeyShares) {
      const rpIds = [...new Set(
        passkeyShares.map((share) => share.passkey && share.passkey.rpId).filter(Boolean)
      )];
      const mismatched = rpIds.filter((rpId) => rpId !== location.hostname);
      const labels = passkeyShares.map((share) => share.label).join(", ");
      const isV6 = isV6QuorumFileSource(packet);
      const isV7 = isV7PolicyPacket(packet);
      const isV8 = isV8PolicyFileSource(packet);
      ui.quorumPasskeyDecryptNote.classList.toggle("is-danger", mismatched.length > 0);
      ui.quorumPasskeyDecryptNote.textContent =
        (isV6 ? "v6 阈值文件" : (isV8 ? "v8 Prism Policy 文件" : (isV7 ? "v7 Prism Policy" : "v5"))) +
        " 含 Passkey 份额（" + labels + "，rpId " +
        (rpIds.join(", ") || "(unknown)") + "）。点击" +
        "「使用 Passkey PRF 验证并解密」时只会为已填写的 Passkey 行逐个请求 WebAuthn 验证；已填写的非 Passkey 行无需 PRF，" +
        (isV7 || isV8
          ? "任意一个条款满足即可解密（只用非 Passkey 行满足条款时不会触发 WebAuthn）。"
          : "任意 k 份有效份额即可解密（只用非 Passkey 行满足阈值时不会触发 WebAuthn）。") +
        (mismatched.length > 0
          ? " 注意：当前页面来源为 " + location.hostname + "，与 rpId " + mismatched.join(", ") +
            " 不一致；填写这些份额时需在匹配来源打开本页。"
          : "");
    } else {
      ui.quorumPasskeyDecryptNote.classList.remove("is-danger");
      ui.quorumPasskeyDecryptNote.textContent = "";
    }
  }
}

function clearQuorumFileState() {
  state.quorumDecryptFile = null;
  if (ui.quorumPolicyFileInput) {
    ui.quorumPolicyFileInput.value = "";
  }
}

function clearQuorumDecryptRows(message, tone = "") {
  ui.quorumDecryptRows.innerHTML = "";
  state.quorumDecryptPacket = null;
  state.quorumDecryptPacketId = "";
  state.quorumDecryptVersion = "";
  state.quorumDecryptFingerprint = "";
  state.quorumDecryptPasskeyShareIndices = [];
  clearQuorumFileState();
  syncQuorumDecryptButtons();
  if (message !== undefined) {
    setStatus(ui.quorumDecryptMeta, message, tone);
  }
}

function renderQuorumDecryptRows(packet) {
  const isV7 = packet.version === "tri-color-cipher/v7";
  const isV6 = isV6QuorumFileSource(packet);
  const isV8 = isV8PolicyFileSource(packet);
  const isPolicySource = isV7 || isV8;
  const isGatePasskeyAware = packet.version === "tri-color-cipher/v5" || isV6;
  const gate = isPolicySource ? null : packet.gate;
  const shares = getQuorumShares(packet);
  const total = isPolicySource ? shares.length : gate.total;
  ui.quorumDecryptRows.innerHTML = "";
  for (const share of shares) {
    const row = document.createElement("section");
    row.className = "share-row quorum-decrypt-row";
    row.dataset.shareIndex = String(share.index);
    const sharePasskey =
      share.passkey && typeof share.passkey === "object" ? share.passkey : null;
    if (sharePasskey) {
      row.classList.add("quorum-passkey-share");
      row.dataset.passkeyRequired = "true";
    } else if (isGatePasskeyAware || isPolicySource) {
      row.dataset.passkeyRequired = "false";
    }
    const originMismatch = Boolean(sharePasskey && sharePasskey.rpId !== location.hostname);
    const passkeyMeta = sharePasskey
      ? " · 需要 Passkey PRF"
      : ((isGatePasskeyAware || isPolicySource) ? " · 无需 Passkey" : "");
    const passkeyNote = sharePasskey
      ? `<p class="field-note passkey-note quorum-share-passkey-note${originMismatch ? " is-danger" : ""}">需要 Passkey PRF 用户验证：credentialId <code>${escapeHtmlText(String(sharePasskey.credentialId || ""))}</code> · rpId <code>${escapeHtmlText(String(sharePasskey.rpId || ""))}</code>。${originMismatch ? "来源不匹配：当前页面来源为 " + escapeHtmlText(location.hostname) + "，WebAuthn 凭据与来源绑定，请切换到 rpId 对应来源再验证。" : "仅在填写本行并参与解密时才需要该 Passkey。"}</p>`
      : "";
    const shareMetaPrefix = isPolicySource ? "Human" : "份额";
    row.innerHTML = `
      <div class="share-head">
        <div>
          <strong>${escapeHtmlText(share.label)}</strong>
          <span class="share-head-meta">${shareMetaPrefix} ${escapeHtmlText(String(share.index))} / ${escapeHtmlText(String(total))} · ${share.hasPassphrase ? "需要口令" : "无需口令"}${passkeyMeta}</span>
        </div>
        <button type="button" class="ghost-button quorum-fill-current-card">填入当前卡</button>
      </div>
      <div class="share-color-grid">
        <div class="field"><label>颜色 A</label><input type="text" class="quorum-share-color" data-color-index="1" placeholder="#RRGGBB" aria-label="份额 ${escapeHtmlText(String(share.index))} 颜色 A" autocomplete="off" spellcheck="false"></div>
        <div class="field"><label>颜色 B</label><input type="text" class="quorum-share-color" data-color-index="2" placeholder="#RRGGBB" aria-label="份额 ${escapeHtmlText(String(share.index))} 颜色 B" autocomplete="off" spellcheck="false"></div>
        <div class="field"><label>颜色 C</label><input type="text" class="quorum-share-color" data-color-index="3" placeholder="#RRGGBB" aria-label="份额 ${escapeHtmlText(String(share.index))} 颜色 C" autocomplete="off" spellcheck="false"></div>
      </div>
      <div class="field">
        <label>份额口令${share.hasPassphrase ? "（必填）" : "（可选）"}</label>
        <input type="password" class="quorum-share-passphrase" aria-label="份额 ${escapeHtmlText(String(share.index))} 口令" autocomplete="off" spellcheck="false" placeholder="${share.hasPassphrase ? "该份额已启用口令" : "该份额未设置口令，可留空"}">
      </div>
      <div class="field">
        <label>Prism Card 代码</label>
        <input type="text" class="quorum-share-card" aria-label="份额 ${escapeHtmlText(String(share.index))} Prism Card 代码" placeholder="PSPC1-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false">
      </div>
      ${passkeyNote}`;
    row.querySelector(".quorum-fill-current-card").addEventListener("click", () => {
      if (!state.activeCard) {
        setStatus(
          ui.quorumDecryptStatus,
          "No active Prism Card. Generate or import one in the Prism Card section first.",
          "danger"
        );
        return;
      }
      row.querySelector(".quorum-share-card").value = state.activeCard.code;
      setStatus(
        ui.quorumDecryptStatus,
        "Filled share " + share.index + " with the active Prism Card (" + state.activeCard.id + ").",
        ""
      );
    });
    ui.quorumDecryptRows.appendChild(row);
  }
}

function prepareQuorumDecryptSource(rawText, options = {}) {
  const raw = String(rawText ?? "").trim();
  if (!raw) {
    clearQuorumDecryptRows(
      "Waiting for a v4/v5 multi-human quorum packet, a v7 Prism Policy packet (JSON or exported HTML), or an imported v6 quorum / v8 policy .pseal file.",
      ""
    );
    return false;
  }
  // A pasted/imported packet source always replaces any loaded v6 quorum / v8 policy file.
  clearQuorumFileState();
  let parsed;
  try {
    parsed = parseDecryptSource(raw);
  } catch (error) {
    clearQuorumDecryptRows("Parse failed: " + error.message, "danger");
    return false;
  }
  if (
    Array.isArray(parsed) ||
    (parsed && typeof parsed === "object" && typeof parsed.version === "string" &&
      parsed.version.indexOf("tri-color-cipher-batch") === 0)
  ) {
    clearQuorumDecryptRows(
      "This block only decrypts v4/v5 k-of-n quorum packets and v7 Prism Policy packets. Batch/single v1-v3 packets belong in the Decrypt panel.",
      "danger"
    );
    return false;
  }
  const parsedVersion = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed.version
    : undefined;
  if (
    !parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
    (parsedVersion !== "tri-color-cipher/v4" &&
      parsedVersion !== "tri-color-cipher/v5" &&
      parsedVersion !== "tri-color-cipher/v7")
  ) {
    const versionText = parsed && typeof parsed === "object" && parsedVersion
      ? String(parsedVersion)
      : "unknown format";
    clearQuorumDecryptRows(
      "This block only decrypts v4/v5 k-of-n quorum packets and v7 Prism Policy packets (got " +
        versionText + "). Use the Decrypt panel for v1/v2/v3 packets and single-card v4/v5 packets.",
      "danger"
    );
    return false;
  }
  let safePacket;
  try {
    safePacket = validatePacket(parsed);
  } catch (error) {
    clearQuorumDecryptRows("Packet validation failed: " + error.message, "danger");
    return false;
  }
  const isV7 = safePacket.version === "tri-color-cipher/v7";
  const isV5 = safePacket.version === "tri-color-cipher/v5";
  if (!isV7 && safePacket.gate.total <= 1) {
    const gate = safePacket.gate;
    if (isV5) {
      const singleShare = gate.shares[0] || {};
      clearQuorumDecryptRows(
        "This is a v5 single-card (1-of-1) packet. Decrypt it in the Decrypt panel with its Prism Card loaded above" +
          (singleShare.passkey && typeof singleShare.passkey === "object"
            ? "; v5 passkey packets use「使用 Passkey 验证并解密」there."
            : "."),
        ""
      );
    } else {
      clearQuorumDecryptRows(
        "This is a v4 single-card (1-of-1) packet. Decrypt it in the Decrypt panel with its Prism Card loaded above.",
        ""
      );
    }
    return false;
  }
  const totalHumans = isV7 ? safePacket.humans.length : safePacket.gate.total;
  // Include the full validated gate (or humans + policy for v7) in the fingerprint so a
  // replacement packet that reuses public ids cannot leave stale passkey labels or
  // credential metadata in the rendered rows.
  const fingerprint = isV7
    ? JSON.stringify([
      safePacket.version,
      safePacket.packetId,
      safePacket.policyId,
      safePacket.humans,
      safePacket.policy
    ])
    : JSON.stringify([safePacket.version, safePacket.packetId, safePacket.gate]);
  const samePacket = state.quorumDecryptFingerprint === fingerprint &&
    ui.quorumDecryptRows.children.length === totalHumans;
  state.quorumDecryptPacket = safePacket;
  state.quorumDecryptPacketId = safePacket.packetId;
  state.quorumDecryptVersion = safePacket.version;
  state.quorumDecryptFingerprint = fingerprint;
  const passkeyShares = getQuorumPasskeyShares(safePacket);
  state.quorumDecryptPasskeyShareIndices = passkeyShares.map((share) => share.index);
  if (!samePacket) {
    renderQuorumDecryptRows(safePacket);
  }
  syncQuorumDecryptButtons();
  const passkeyLabels = passkeyShares.map((share) => share.label).join(", ");
  if (isV7) {
    const humanLabels = safePacket.humans.map((human) => human.label).join(", ");
    setStatus(
      ui.quorumDecryptMeta,
      "Parsed v7 Prism Policy packet: any one clause unlocks (OR semantics) · " +
        countLabel(safePacket.policy.clauses.length, "clause") + " · title: " + safePacket.title +
        " · " + countLabel(safePacket.humans.length, "human") + " (" + humanLabels + ") · clauses: " +
        policyClauseDetailText(safePacket) +
        (passkeyShares.length > 0
          ? " · passkey PRF required for " + countLabel(passkeyShares.length, "share") + " (" + passkeyLabels + ")"
          : " · no passkey shares") +
        ". Fill the complete human share rows of any one clause below" +
        (passkeyShares.length > 0
          ? "; passkey PRF is requested only for filled passkey rows, and clauses satisfied entirely by non-passkey rows need 0 PRFs."
          : "; click「用人类份额解密」to satisfy a clause."),
      "success"
    );
  } else if (isV5) {
    const gate = safePacket.gate;
    const labels = gate.shares.map((share) => share.label).join(", ");
    setStatus(
      ui.quorumDecryptMeta,
      "Parsed v5 human-wall quorum packet: " + gate.threshold + " of " + gate.total +
        " shares required · title: " + safePacket.title + " · labels: " + labels +
        (passkeyShares.length > 0
          ? " · passkey PRF required for " + passkeyShares.length + " share(s) (" + passkeyLabels + ")"
          : " · no passkey shares") +
        ". Fill at least " + gate.threshold + " complete share row(s) below" +
        (passkeyShares.length > 0
          ? "; any " + gate.threshold + " valid shares suffice, and passkey PRF is requested only for filled passkey rows."
          : "; click「用人类份额解密」to clear the gate."),
      "success"
    );
  } else {
    const gate = safePacket.gate;
    const labels = gate.shares.map((share) => share.label).join(", ");
    setStatus(
      ui.quorumDecryptMeta,
      "Parsed v4 human-wall packet: " + gate.threshold + " of " + gate.total +
        " shares required · title: " + safePacket.title + " · labels: " + labels +
        ". Fill at least " + gate.threshold + " complete share row(s) below.",
      "success"
    );
  }
  if (!options.silent) {
    if (isV7) {
      if (passkeyShares.length > 0) {
        setStatus(
          ui.quorumDecryptStatus,
          "Packet parsed. Fill the complete human share rows for any one policy clause, then click" +
            "「使用 Passkey PRF 验证并解密」(it only requests PRFs for filled passkey rows; clauses satisfied" +
            " entirely by non-passkey humans need 0 PRFs). Any one satisfied clause unlocks the packet.",
          ""
        );
      } else {
        setStatus(
          ui.quorumDecryptStatus,
          "Packet parsed. Fill the complete human share rows for any one policy clause and click「用人类份额解密」." +
            " Any one satisfied clause unlocks the packet.",
          ""
        );
      }
    } else if (isV5 && passkeyShares.length > 0) {
      setStatus(
        ui.quorumDecryptStatus,
        "Packet parsed. Enter at least " + safePacket.gate.threshold +
          " complete share rows, then click「使用 Passkey PRF 验证并解密」(it only requests PRFs for filled passkey rows); any " +
          safePacket.gate.threshold + " valid shares — including non-passkey rows alone — can clear the gate.",
        ""
      );
    } else {
      setStatus(
        ui.quorumDecryptStatus,
        "Packet parsed. Enter at least " + safePacket.gate.threshold +
          " complete share rows and click the decrypt button.",
        ""
      );
    }
  }
  return true;
}

function setQuorumDecryptSource(text, options = { silent: true }) {
  if (state.quorumDecryptParseTimer !== null) {
    window.clearTimeout(state.quorumDecryptParseTimer);
    state.quorumDecryptParseTimer = null;
  }
  ui.quorumDecryptSource.value = text;
  return prepareQuorumDecryptSource(text, options);
}

function buildQuorumV8Source(header) {
  return {
    version: header.version,
    policyId: header.policyId,
    fileId: header.fileId,
    packetId: header.fileId,
    humans: header.humans,
    policy: header.policy,
    chunkSize: header.chunkSize,
    packetSalt: header.packetSalt,
    iv: header.iv,
    mixedColor: header.mixedColor,
    lightTone: header.lightTone,
    darkTone: header.darkTone
  };
}

function buildQuorumV6Source(header) {
  return {
    version: header.version,
    fileId: header.fileId,
    packetId: header.fileId,
    gate: header.gate,
    chunkSize: header.chunkSize,
    packetSalt: header.packetSalt,
    iv: header.iv,
    mixedColor: header.mixedColor,
    lightTone: header.lightTone,
    darkTone: header.darkTone
  };
}

function quorumV8MetaText(packet, file, headerLength) {
  const passkeyShares = getQuorumPasskeyShares(packet);
  const passkeyLabels = passkeyShares.map((share) => share.label).join(", ");
  const humanLabels = packet.humans.map((human) => human.label).join(", ");
  return "Parsed v8 Prism Policy file: any one clause unlocks (OR semantics) · filename (local): " +
    file.name + " · policyId " + packet.policyId + " · " +
    countLabel(packet.policy.clauses.length, "clause") + " (" +
    policyClauseSummaryText(packet.policy.clauses) + ") · " +
    countLabel(packet.humans.length, "human") + " (" + humanLabels + ") · clauses: " +
    policyClauseDetailText(packet) +
    (passkeyShares.length > 0
      ? " · passkey PRF required for " + countLabel(passkeyShares.length, "share") + " (" + passkeyLabels + ")"
      : " · no passkey shares") +
    " · public header " + headerLength + " bytes · metadata encrypted (title, filename and MIME stay inside the container, not in the public header)";
}

function quorumV6MetaText(packet, file, headerLength) {
  const gate = packet.gate;
  const passkeyShares = getQuorumPasskeyShares(packet);
  const passkeyLabels = passkeyShares.map((share) => share.label).join(", ");
  const labels = gate.shares.map((share) => share.label).join(", ");
  return "Parsed v6 Quorum Stream file: " + gate.threshold + " of " + gate.total +
    " shares required · filename (local): " + file.name +
    " · fileId " + packet.fileId +
    " · labels: " + labels +
    (passkeyShares.length > 0
      ? " · passkey PRF required for " + countLabel(passkeyShares.length, "share") + " (" + passkeyLabels + ")"
      : " · no passkey shares") +
    " · public header " + headerLength + " bytes · metadata encrypted (title, filename and MIME stay inside the container, not in the public header)";
}

function quorumFileFingerprint(entry) {
  const file = entry.file;
  const meta = entry.meta || {};
  return JSON.stringify([
    "file",
    entry.kind,
    entry.header,
    meta.name === undefined ? file.name : meta.name,
    meta.size === undefined ? file.size : meta.size,
    meta.lastModified === undefined ? file.lastModified : meta.lastModified
  ]);
}

function applyQuorumFileState(options = {}) {
  const entry = state.quorumDecryptFile;
  if (!entry || !entry.file || !entry.header || !entry.headerLength) {
    return false;
  }
  const { kind, file, header, headerLength } = entry;
  const isV6 = kind === "v6";
  const isV8 = kind === "v8";
  if (
    !(isV6 && header.version === "tri-color-file/v6") &&
    !(isV8 && header.version === "tri-color-file/v8")
  ) {
    return false;
  }
  const packet = isV6 ? buildQuorumV6Source(header) : buildQuorumV8Source(header);
  const fingerprint = quorumFileFingerprint(entry);
  const sameFile = state.quorumDecryptFingerprint === fingerprint &&
    ui.quorumDecryptRows.children.length === getQuorumShares(packet).length;
  state.quorumDecryptPacket = packet;
  state.quorumDecryptPacketId = header.fileId;
  state.quorumDecryptVersion = header.version;
  state.quorumDecryptFingerprint = fingerprint;
  const passkeyShares = getQuorumPasskeyShares(packet);
  state.quorumDecryptPasskeyShareIndices = passkeyShares.map((share) => share.index);
  if (!sameFile) {
    renderQuorumDecryptRows(packet);
  }
  syncQuorumDecryptButtons();
  if (isV6) {
    setStatus(
      ui.quorumDecryptMeta,
      quorumV6MetaText(packet, file, headerLength) +
        ". Fill at least " + header.gate.threshold + " complete share row(s) below" +
        (passkeyShares.length > 0
          ? "; any " + header.gate.threshold + " valid shares suffice, and passkey PRF is requested only for filled passkey rows (non-passkey rows alone need 0 PRFs)."
          : "; click「用人类份额解密」to clear the gate."),
      "success"
    );
  } else {
    setStatus(
      ui.quorumDecryptMeta,
      quorumV8MetaText(packet, file, headerLength) +
        ". Fill the complete human share rows of any one clause below" +
        (passkeyShares.length > 0
          ? "; passkey PRF is requested only for filled passkey rows, and clauses satisfied entirely by non-passkey rows need 0 PRFs."
          : "; click「用人类份额解密」to satisfy a clause."),
      "success"
    );
  }
  if (!options.keepStatus) {
    ui.quorumDecryptOutput.value = "";
    if (isV6 && passkeyShares.length > 0) {
      setStatus(
        ui.quorumDecryptStatus,
        "v6 Quorum Stream file parsed. Fill at least " + header.gate.threshold +
          " complete share row(s), then click「使用 Passkey PRF 验证并解密」(it only requests PRFs for filled passkey rows; " +
          "valid non-passkey rows alone can satisfy the threshold with 0 PRFs). Any " + header.gate.threshold +
          " valid shares can clear the gate; decryption downloads the restored file instead of showing text here.",
        ""
      );
    } else if (isV6) {
      setStatus(
        ui.quorumDecryptStatus,
        "v6 Quorum Stream file parsed. Fill at least " + header.gate.threshold +
          " complete share row(s) and click「用人类份额解密」. Any " + header.gate.threshold +
          " valid shares can clear the gate; decryption downloads the restored file instead of showing text here.",
        ""
      );
    } else if (passkeyShares.length > 0) {
      setStatus(
        ui.quorumDecryptStatus,
        "v8 Prism Policy file parsed. Fill the complete human share rows for any one policy clause, then click" +
          "「使用 Passkey PRF 验证并解密」(it only requests PRFs for filled passkey rows; clauses satisfied" +
          " entirely by non-passkey humans need 0 PRFs). Any one satisfied clause unlocks the file; decryption" +
          " downloads the restored file instead of showing text here.",
        ""
      );
    } else {
      setStatus(
        ui.quorumDecryptStatus,
        "v8 Prism Policy file parsed. Fill the complete human share rows for any one policy clause and click" +
          "「用人类份额解密」. Any one satisfied clause unlocks the file; decryption downloads the restored file" +
          " instead of showing text here.",
        ""
      );
    }
  }
  return true;
}

function handleQuorumParse() {
  if (state.quorumDecryptBusy) {
    return;
  }
  if (state.quorumDecryptParseTimer !== null) {
    window.clearTimeout(state.quorumDecryptParseTimer);
    state.quorumDecryptParseTimer = null;
  }
  const raw = ui.quorumDecryptSource.value.trim();
  if (!raw && state.quorumDecryptFile && state.quorumDecryptFile.header) {
    // A loaded v6 quorum / v8 policy .pseal file is the active source; re-apply it without
    // discarding typed share rows.
    applyQuorumFileState();
    return;
  }
  prepareQuorumDecryptSource(ui.quorumDecryptSource.value);
}

async function handleQuorumHumanFileImport(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }
  if (state.quorumDecryptBusy) {
    event.target.value = "";
    return;
  }
  if (state.quorumDecryptParseTimer !== null) {
    window.clearTimeout(state.quorumDecryptParseTimer);
    state.quorumDecryptParseTimer = null;
  }
  // Loading a v6 quorum / v8 policy stream replaces any pasted packet source and stale rows.
  ui.quorumDecryptSource.value = "";
  ui.quorumDecryptOutput.value = "";
  clearQuorumDecryptRows("Reading v6/v8 Human Wall .pseal file header...", "");
  try {
    const prefixLength = Math.min(file.size, HUMAN_FILE_HEADER_PREFIX_BYTES);
    if (prefixLength < FILE_MAGIC_V6_BYTES.length + 4) {
      throw new Error(
        "Not a v6/v8 Human Wall .pseal file: the file is too short to contain a PRISMSEALFILEv6/PRISMSEALFILEv8 header " +
          "(Not a v8 Prism Policy .pseal file and not a v6 Quorum Stream .pseal file). " +
          "Import v6 quorum files or v8 policy streams here; v3/v5 files belong in the「文件加解密」panel."
      );
    }
    const prefix = new Uint8Array(await file.slice(0, prefixLength).arrayBuffer());
    if (hasMagicPrefix(prefix, FILE_MAGIC_V6_BYTES)) {
      let parsed;
      try {
        parsed = parseFileHeaderV6(prefix);
      } catch (error) {
        throw new Error("v6 quorum file header parse failed: " + error.message);
      }
      state.quorumDecryptFile = {
        kind: "v6",
        file,
        header: parsed.header,
        headerLength: parsed.headerLength,
        meta: { name: file.name, size: file.size, lastModified: file.lastModified }
      };
      applyQuorumFileState();
      return;
    }
    if (hasMagicPrefix(prefix, FILE_MAGIC_V8_BYTES)) {
      let parsed;
      try {
        parsed = parseFileHeaderV8(prefix);
      } catch (error) {
        throw new Error("v8 Prism Policy header parse failed: " + error.message);
      }
      state.quorumDecryptFile = {
        kind: "v8",
        file,
        header: parsed.header,
        headerLength: parsed.headerLength,
        meta: { name: file.name, size: file.size, lastModified: file.lastModified }
      };
      applyQuorumFileState();
      return;
    }
    throw new Error(
      "Not a v6/v8 Human Wall .pseal file: missing PRISMSEALFILEv6/PRISMSEALFILEv8 magic " +
        "(Not a v8 Prism Policy .pseal file and not a v6 Quorum Stream .pseal file). " +
        "Import v6 quorum files or v8 policy streams here; v3/v5 files belong in the「文件加解密」panel."
    );
  } catch (error) {
    ui.quorumDecryptOutput.value = "";
    clearQuorumDecryptRows(error.message, "danger");
  } finally {
    event.target.value = "";
  }
}

async function handleQuorumDecryptFile(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }
  if (state.quorumDecryptBusy) {
    event.target.value = "";
    return;
  }
  try {
    const hadFile = Boolean(state.quorumDecryptFile);
    clearQuorumFileState();
    if (file.size > MAX_SOURCE_BYTES) {
      throw new Error("File exceeds the supported source size limit.");
    }
    const text = await file.text();
    setQuorumDecryptSource(text, { silent: !hadFile });
  } catch (error) {
    clearQuorumDecryptRows("Import failed: " + error.message, "danger");
  } finally {
    event.target.value = "";
  }
}

function collectQuorumDecryptCredentials(packet) {
  const rows = [...ui.quorumDecryptRows.querySelectorAll("[data-share-index]")];
  const credentials = [];
  const passkeyRows = [];
  const shares = getQuorumShares(packet);
  const supportsPasskey =
    packet.version === "tri-color-cipher/v5" ||
    packet.version === "tri-color-cipher/v7" ||
    isV6QuorumFileSource(packet) ||
    isV8PolicyFileSource(packet);
  for (const row of rows) {
    const shareIndex = Number(row.dataset.shareIndex);
    const colors = [...row.querySelectorAll(".quorum-share-color")].map((input) => input.value.trim());
    if (!colors.every(Boolean)) {
      continue;
    }
    const credential = {
      colors,
      passphrase: row.querySelector(".quorum-share-passphrase").value,
      cardCode: row.querySelector(".quorum-share-card").value.trim(),
      shareIndex
    };
    credentials.push(credential);
    const share = shares.find((item) => item.index === shareIndex);
    if (supportsPasskey && share && share.passkey) {
      passkeyRows.push({ credential, share });
    }
  }
  return { credentials, passkeyRows };
}

async function runQuorumFileDecrypt(packet, credentials, verifiedPasskeys, snapshot) {
  const kind = snapshot && snapshot.kind;
  const isV6 = kind === "v6";
  const isV8 = kind === "v8";
  const file = snapshot && snapshot.file;
  const header = snapshot && snapshot.header;
  const headerLength = snapshot && snapshot.headerLength;
  const kindLabel = isV6 ? "v6 Quorum Stream" : "v8 Prism Policy";
  if (
    (!isV6 && !isV8) ||
    !file ||
    !header ||
    !Number.isInteger(headerLength) ||
    headerLength <= 0
  ) {
    throw new Error(
      "The " + kindLabel + " .pseal file is no longer loaded. Import it again with「导入 v6 阈值流 / v8 策略流 .pseal 文件」."
    );
  }
  setStatus(
    ui.quorumDecryptStatus,
    "Verifying human shares and deriving the " + (isV6 ? "v6" : "v8") + " file content key...",
    ""
  );
  await yieldToUi();
  const decryptor = isV6
    ? await createFileDecryptorV6(header, null, { credentials })
    : await createFileDecryptorV8(header, null, { credentials });
  const totalLength = file.size;
  let offset = headerLength;
  if (offset + 4 > totalLength) {
    throw new Error("Invalid tri-color file metadata record length.");
  }
  const metaLengthBytes = new Uint8Array(await file.slice(offset, offset + 4).arrayBuffer());
  if (metaLengthBytes.length !== 4) {
    throw new Error("Invalid tri-color file metadata record length.");
  }
  const metaLength = readUint32BigEndian(metaLengthBytes, 0);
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
  const metaFramed = new Uint8Array(await file.slice(offset, offset + 4 + metaLength).arrayBuffer());
  if (metaFramed.length !== 4 + metaLength) {
    throw new Error("Invalid tri-color file metadata record length.");
  }
  const metaPlain = await decryptor.decryptRecord("meta", 0, false, metaFramed);
  offset += 4 + metaLength;
  let parsedMetadata;
  try {
    parsedMetadata = JSON.parse(TEXT_DECODER.decode(metaPlain));
  } catch (_) {
    throw new Error("Invalid decrypted file metadata JSON.");
  }
  const metadata = validateFileMetadata(parsedMetadata);

  setStatus(
    ui.quorumDecryptStatus,
    "Decrypting " + metadata.filename + " (" + kindLabel + " streaming, 0 chunks)...",
    ""
  );
  await yieldToUi();

  const plainParts = [];
  let totalBytes = 0;
  let chunks = 0;
  let finished = false;
  for (let index = 0; index < MAX_FILE_CHUNKS; index += 1) {
    if (offset + 4 > totalLength) {
      throw new Error("Invalid tri-color file container: missing final data record.");
    }
    const lengthBytes = new Uint8Array(await file.slice(offset, offset + 4).arrayBuffer());
    if (lengthBytes.length !== 4) {
      throw new Error("Invalid tri-color file record length.");
    }
    const recordLength = readUint32BigEndian(lengthBytes, 0);
    if (
      recordLength < 16 ||
      recordLength > header.chunkSize + 16 ||
      offset + 4 + recordLength > totalLength
    ) {
      throw new Error("Invalid tri-color file record length.");
    }
    const isFinal = offset + 4 + recordLength === totalLength;
    const framed = new Uint8Array(await file.slice(offset, offset + 4 + recordLength).arrayBuffer());
    if (framed.length !== 4 + recordLength) {
      throw new Error("Invalid tri-color file record length.");
    }
    const chunkPlain = await decryptor.decryptRecord("data", index, isFinal, framed);
    plainParts.push(chunkPlain);
    totalBytes += chunkPlain.length;
    if (totalBytes > MAX_STREAM_FILE_BYTES) {
      throw new Error("Decrypted file exceeds the supported size limit.");
    }
    offset += 4 + recordLength;
    chunks = index + 1;
    if (isFinal) {
      finished = true;
      break;
    }
    setStatus(
      ui.quorumDecryptStatus,
      "Decrypting " + metadata.filename + " (" + kindLabel + " streaming, " + chunks + " chunk(s), " +
        formatBytes(totalBytes) + ")...",
      ""
    );
    await yieldToUi();
  }
  if (!finished) {
    throw new Error("File exceeds the maximum chunk count of " + MAX_FILE_CHUNKS + ".");
  }
  if (offset !== totalLength) {
    throw new Error("Invalid tri-color file container: trailing data.");
  }
  if (chunks < 1) {
    throw new Error("Invalid tri-color file container: missing final data record.");
  }

  const downloadName = sanitizeFilename(metadata.filename, "prismseal-restored");
  triggerBlobDownload(
    downloadName,
    new Blob(plainParts, { type: metadata.mimeType || "application/octet-stream" })
  );
  if (isV6) {
    setStatus(
      ui.quorumDecryptStatus,
      "Human gate cleared. v6 quorum file decrypted (" + header.gate.threshold + " of " + header.gate.total +
        " required; " + chunks + " chunk(s); " + totalBytes + " bytes (" + formatBytes(totalBytes) + "); " +
        credentials.length + " share row(s) submitted; " +
        verifiedPasskeys + " passkey PRF verified; downloaded " + downloadName + ").",
      "success"
    );
  } else {
    setStatus(
      ui.quorumDecryptStatus,
      "Policy clause satisfied. v8 Prism Policy file decrypted (policyId " + header.policyId + "; " +
        countLabel(header.policy.clauses.length, "clause") + "; " +
        countLabel(header.humans.length, "human") + "; " +
        chunks + " chunk(s); " + totalBytes + " bytes (" + formatBytes(totalBytes) + "); " +
        credentials.length + " share row(s) submitted; " +
        verifiedPasskeys + " passkey PRF verified; downloaded " + downloadName + ").",
      "success"
    );
  }
}

async function runQuorumDecrypt(usePasskey) {
  if (state.quorumDecryptBusy) {
    return;
  }
  ui.quorumDecryptOutput.value = "";
  const packet = state.quorumDecryptPacket;
  if (!isSupportedQuorumPacket(packet)) {
    setStatus(
      ui.quorumDecryptStatus,
      "Decrypt failed: paste or import a v4/v5 multi-human quorum packet or a v7 Prism Policy packet, or import a v6 quorum / v8 policy .pseal file first.",
      "danger"
    );
    return;
  }
  const isV7 = packet.version === "tri-color-cipher/v7";
  const isV6 = isV6QuorumFileSource(packet);
  const isV8 = isV8PolicyFileSource(packet);
  const isFileSource = isV6 || isV8;
  const fileSnapshot = isFileSource
    ? {
      kind: isV6 ? "v6" : "v8",
      file: state.quorumDecryptFile ? state.quorumDecryptFile.file : null,
      header: state.quorumDecryptFile ? state.quorumDecryptFile.header : null,
      headerLength: state.quorumDecryptFile ? state.quorumDecryptFile.headerLength : null,
      fingerprint: state.quorumDecryptFingerprint
    }
    : null;
  state.quorumDecryptBusy = true;
  syncQuorumDecryptButtons();
  try {
    setStatus(ui.quorumDecryptStatus, "Verifying human shares and clearing the human gate...", "");
    if (isFileSource && (!fileSnapshot.file || !fileSnapshot.header || !fileSnapshot.headerLength)) {
      throw new Error(
        "The " + (isV6 ? "v6 Quorum Stream" : "v8 Prism Policy") +
          " .pseal file is no longer loaded. Import it again with「导入 v6 阈值流 / v8 策略流 .pseal 文件」."
      );
    }
    const { credentials, passkeyRows } = collectQuorumDecryptCredentials(packet);
    if (credentials.length === 0) {
      throw new Error(
        "Enter all three colors for at least one human share row (passphrase and Prism Card code are also required when the share uses them)."
      );
    }
    let verifiedPasskeys = 0;
    if (usePasskey && passkeyRows.length > 0) {
      for (const [index, entry] of passkeyRows.entries()) {
        const label = entry.share.label ? " (" + entry.share.label + ")" : "";
        setStatus(
          ui.quorumDecryptStatus,
          "Waiting for WebAuthn passkey PRF user verification for share " +
            entry.credential.shareIndex + label + " — " + (index + 1) + " / " +
            passkeyRows.length + " filled passkey row(s)...",
          ""
        );
        try {
          const acquired = await acquirePasskeyPrf(entry.share.passkey);
          entry.credential.passkey = {
            prf: acquired.prf,
            credentialId: acquired.credentialId
          };
        } catch (error) {
          throw new Error(
            "Share " + entry.credential.shareIndex + label + " passkey verification failed: " + error.message
          );
        }
        verifiedPasskeys += 1;
      }
    }
    setStatus(
      ui.quorumDecryptStatus,
      verifiedPasskeys > 0
        ? "Passkey PRF verified for " + verifiedPasskeys + " filled share row(s); decrypting " +
          (isV6
            ? "v6 quorum file..."
            : (isV8
              ? "v8 Prism Policy file..."
              : (isV7 ? "v7 Prism Policy" : "v5 quorum") + " packet..."))
        : (isV6
          ? "Decrypting v6 quorum file..."
          : (isV8 ? "Decrypting v8 Prism Policy file..." : "Verifying human shares and clearing the human gate...")),
      ""
    );
    if (isFileSource) {
      const currentFile = state.quorumDecryptFile;
      if (
        !currentFile ||
        currentFile.kind !== fileSnapshot.kind ||
        currentFile.file !== fileSnapshot.file ||
        currentFile.header !== fileSnapshot.header ||
        currentFile.headerLength !== fileSnapshot.headerLength ||
        state.quorumDecryptFingerprint !== fileSnapshot.fingerprint
      ) {
        throw new Error(
          "The loaded " + (isV6 ? "v6 Quorum Stream" : "v8 Prism Policy") +
            " .pseal file or its metadata changed before decryption started. Nothing was decrypted; reload the file and try again."
        );
      }
      await runQuorumFileDecrypt(packet, credentials, verifiedPasskeys, fileSnapshot);
      return;
    }
    const result = await decryptCollection(packet, null, { credentials });
    ui.quorumDecryptOutput.value = result.formatted;
    if (isV7) {
      setStatus(
        ui.quorumDecryptStatus,
        "Policy clause satisfied. v7 Prism Policy packet decrypted (" +
          countLabel(packet.humans.length, "human") + "; " +
          countLabel(packet.policy.clauses.length, "clause") + "; " +
          countLabel(credentials.length, "share row") + " submitted; " +
          verifiedPasskeys + " passkey PRF verified).",
        "success"
      );
    } else if (packet.version === "tri-color-cipher/v5") {
      const gate = packet.gate;
      setStatus(
        ui.quorumDecryptStatus,
        "Human gate cleared. v5 quorum packet decrypted (" + gate.threshold + " of " + gate.total +
          " required; " + credentials.length + " share row(s) submitted; " + verifiedPasskeys +
          " passkey PRF verified).",
        "success"
      );
    } else {
      const gate = packet.gate;
      setStatus(
        ui.quorumDecryptStatus,
        "Human gate cleared. v4 quorum packet decrypted (" + gate.threshold + " of " +
          gate.total + " required; " + credentials.length + " share row(s) submitted).",
        "success"
      );
    }
  } catch (error) {
    setStatus(ui.quorumDecryptStatus, "Decrypt failed: " + error.message, "danger");
  } finally {
    state.quorumDecryptBusy = false;
    syncQuorumDecryptButtons();
  }
}

async function handleQuorumDecrypt() {
  if (state.quorumDecryptBusy) {
    return;
  }
  const packet = state.quorumDecryptPacket;
  if (!isSupportedQuorumPacket(packet)) {
    ui.quorumDecryptOutput.value = "";
    setStatus(
      ui.quorumDecryptStatus,
      "Decrypt failed: paste or import a v4/v5 multi-human quorum packet or a v7 Prism Policy packet, or import a v6 quorum / v8 policy .pseal file first.",
      "danger"
    );
    return;
  }
  if (getQuorumPasskeyShares(packet).length > 0) {
    ui.quorumDecryptOutput.value = "";
    if (isV6QuorumFileSource(packet)) {
      setStatus(
        ui.quorumDecryptStatus,
        "Passkey verification available: this v6 quorum file has passkey-protected share(s). Click「使用 Passkey PRF 验证并解密」" +
          "to run WebAuthn user verification for the filled passkey rows only; any " + packet.gate.threshold +
          " valid shares suffice, and non-passkey rows alone can clear the gate when they meet the threshold. Nothing was decrypted by this click.",
        ""
      );
    } else if (isV8PolicyFileSource(packet)) {
      setStatus(
        ui.quorumDecryptStatus,
        "Passkey verification available: this v8 Prism Policy file has passkey-protected human share(s). Click" +
          "「使用 Passkey PRF 验证并解密」to run WebAuthn user verification for the filled passkey rows only; any one" +
          " satisfied policy clause unlocks the file, and clauses satisfied entirely by non-passkey humans need no PRF." +
          " Nothing was decrypted by this click.",
        ""
      );
    } else if (isV7PolicyPacket(packet)) {
      setStatus(
        ui.quorumDecryptStatus,
        "Passkey verification available: this v7 Prism Policy packet has passkey-protected human share(s). Click" +
          "「使用 Passkey PRF 验证并解密」to run WebAuthn user verification for the filled passkey rows only; any one" +
          " satisfied policy clause unlocks the packet, and clauses satisfied entirely by non-passkey humans need no PRF." +
          " Nothing was decrypted by this click.",
        ""
      );
    } else {
      setStatus(
        ui.quorumDecryptStatus,
        "Passkey verification available: this v5 quorum packet has passkey-protected share(s). Click「使用 Passkey PRF 验证并解密」" +
          "to run WebAuthn user verification for the filled passkey rows only; any " + packet.gate.threshold +
          " valid shares suffice, and non-passkey rows alone can clear the gate when they meet the threshold. Nothing was decrypted by this click.",
        ""
      );
    }
    return;
  }
  await runQuorumDecrypt(false);
}

async function handleQuorumPasskeyDecrypt() {
  if (state.quorumDecryptBusy) {
    return;
  }
  const packet = state.quorumDecryptPacket;
  if (!isSupportedQuorumPacket(packet)) {
    ui.quorumDecryptOutput.value = "";
    setStatus(
      ui.quorumDecryptStatus,
      "Decrypt failed: paste or import a v4/v5 multi-human quorum packet or a v7 Prism Policy packet, or import a v6 quorum / v8 policy .pseal file first.",
      "danger"
    );
    return;
  }
  if (getQuorumPasskeyShares(packet).length === 0) {
    setStatus(
      ui.quorumDecryptStatus,
      isV6QuorumFileSource(packet)
        ? "This loaded v6 quorum file has no passkey-protected shares. Use「用人类份额解密」."
        : (isV8PolicyFileSource(packet)
          ? "This loaded v8 Prism Policy file has no passkey-protected shares. Use「用人类份额解密」."
          : "This loaded quorum/policy packet has no passkey-protected shares. Use「用人类份额解密」."),
      "danger"
    );
    return;
  }
  await runQuorumDecrypt(true);
}

function syncSingleHumanGateUi() {
  const enabled = Boolean(ui.singleHumanGate && ui.singleHumanGate.checked);
  const passkeyEnabled = enabled && Boolean(ui.singlePasskeyGate && ui.singlePasskeyGate.checked);
  if (ui.singlePasskeyFields) {
    ui.singlePasskeyFields.classList.toggle("hidden", !enabled);
  }
  if (ui.singlePasskeyGate) {
    if (!enabled) {
      ui.singlePasskeyGate.checked = false;
    }
    ui.singlePasskeyGate.disabled = !enabled;
  }
  if (ui.singleEncryptBtn) {
    ui.singleEncryptBtn.textContent = passkeyEnabled
      ? "生成 v5 Passkey 密文包"
      : (enabled ? "生成 v4 人类气闸密文包" : "生成 v3 密文包");
  }
  refreshPreview();
}

function syncFileHumanGateUi() {
  const humanGate = Boolean(ui.fileHumanGate && ui.fileHumanGate.checked);
  if (ui.filePasskeyGate) {
    if (!humanGate) {
      ui.filePasskeyGate.checked = false;
    }
    ui.filePasskeyGate.disabled = !humanGate;
  }
  if (ui.filePasskeyRow) {
    ui.filePasskeyRow.classList.toggle("is-disabled", !humanGate);
  }
  refreshPreview();
}

function initHumanPanel() {
  renderCardPreview(null);
  renderActiveCardInfo(null);
  syncCardButtons();
  if (ui.quorumParticipants && !ui.quorumParticipants.children.length) {
    for (let index = 0; index < QUORUM_DEFAULT_PARTICIPANTS; index += 1) {
      ui.quorumParticipants.appendChild(createQuorumParticipantRow());
    }
  }
  refreshQuorumRowNumbers();
  syncSingleHumanGateUi();
  syncFileHumanGateUi();
  syncPasskeyDownloadButtons();
  syncQuorumDecryptButtons();
  syncPolicyButtons();
  refreshDecryptPasskeyState();
}

function syncRotateNewKeyFields() {
  const enabled = Boolean(ui.rotateChangeKey.checked);
  ui.rotateNewKeyFields.classList.toggle("hidden", !enabled);
  rotateNewKeyBindings.forEach((binding) => {
    binding.picker.disabled = !enabled;
    binding.text.disabled = !enabled;
  });
}

function handleRotateChangeKeyToggle() {
  if (ui.rotateChangeKey.checked) {
    try {
      const current = getKeyColors();
      current.forEach((hex, index) => {
        rotateNewKeyBindings[index].picker.value = hex;
        rotateNewKeyBindings[index].text.value = hex;
      });
    } catch (error) {
      setStatus(ui.rotateStatus, "Could not prefill the new colors: " + error.message, "danger");
    }
  }
  syncRotateNewKeyFields();
}

function initSamples() {
  ui.singlePlain.value = "Example: this text is protected by the tri-color key set. Only the original three colors can restore it.";
  ui.batchLines.value = [
    "Project token | Batch item one, suitable for generating multiple standalone pages quickly.",
    "Release note | Batch item two, protected by the same tri-color key set.",
    "A third line without a custom title will still receive an automatic page title."
  ].join("\n");
  updateBatchSummary(null);
}

function bindEvents() {
  keyBindings.forEach((binding) => {
    binding.picker.addEventListener("input", () => syncColorBinding(binding, "picker"));
    binding.text.addEventListener("input", () => syncColorBinding(binding, "text"));
    binding.text.addEventListener("blur", () => syncColorBinding(binding, "text"));
  });

  rotateNewKeyBindings.forEach((binding) => {
    binding.picker.addEventListener("input", () => syncRotateNewBinding(binding, "picker"));
    binding.text.addEventListener("input", () => syncRotateNewBinding(binding, "text"));
    binding.text.addEventListener("blur", () => syncRotateNewBinding(binding, "text"));
  });

  ui.keyKdf.addEventListener("change", refreshPreview);
  ui.rotateChangeKey.addEventListener("change", handleRotateChangeKeyToggle);

  document.querySelectorAll(".mode-tab").forEach((button) => {
    button.addEventListener("click", () => activateMode(button.dataset.mode));
  });

  ui.singleTitle.addEventListener("input", refreshPreview);
  ui.singlePlain.addEventListener("input", refreshPreview);
  ui.batchTitlePrefix.addEventListener("input", refreshPreview);
  ui.batchLines.addEventListener("input", refreshPreview);

  $("presetClassic").addEventListener("click", () => assignPreset(["#FF0000", "#00FF00", "#0000FF"]));
  $("presetCinema").addEventListener("click", () => assignPreset(["#F45D48", "#0F8B8D", "#FFD166"]));
  $("presetRandom").addEventListener("click", () => {
    const colors = new Set();
    while (colors.size < 3) {
      colors.add(randomColor());
    }
    assignPreset(Array.from(colors));
  });

  $("singleEncryptBtn").addEventListener("click", handleSingleEncrypt);
  $("singleDownloadPageBtn").addEventListener("click", handleSinglePageDownload);
  $("singleCopyPacketBtn").addEventListener("click", async () => {
    if (!ui.singlePacketOutput.value.trim()) {
      setStatus(ui.singleStatus, "There is no single packet to copy yet.", "danger");
      return;
    }
    try {
      await copyText(ui.singlePacketOutput.value, ui.singleStatus, "Single packet JSON copied to the clipboard.");
    } catch (error) {
      setStatus(ui.singleStatus, "Copy failed: " + error.message, "danger");
    }
  });

  $("singleCopyTriBtn").addEventListener("click", async () => {
    if (!state.latestTriSkeleton) {
      setStatus(ui.singleStatus, "There is no ternary skeleton available yet.", "danger");
      return;
    }
    try {
      await copyText(state.latestTriSkeleton, ui.singleStatus, "Ternary skeleton copied to the clipboard.");
    } catch (error) {
      setStatus(ui.singleStatus, "Copy failed: " + error.message, "danger");
    }
  });

  $("batchEncryptBtn").addEventListener("click", handleBatchEncrypt);
  $("batchDownloadJsonBtn").addEventListener("click", handleBatchJsonDownload);
  $("batchDownloadPagesBtn").addEventListener("click", handleBatchPagesDownload);
  $("batchDownloadZipBtn").addEventListener("click", handleBatchZipDownload);
  $("batchCopyPacketBtn").addEventListener("click", async () => {
    if (!ui.batchPacketOutput.value.trim()) {
      setStatus(ui.batchStatus, "There is no batch output to copy yet.", "danger");
      return;
    }
    try {
      await copyText(ui.batchPacketOutput.value, ui.batchStatus, "Batch envelope copied to the clipboard.");
    } catch (error) {
      setStatus(ui.batchStatus, "Copy failed: " + error.message, "danger");
    }
  });

  ui.fileEncryptBtn.addEventListener("click", handleFileEncrypt);
  ui.fileDecryptBtn.addEventListener("click", handleFileDecrypt);

  ui.rotateRunBtn.addEventListener("click", handleRotate);
  ui.rotateDownloadJsonBtn.addEventListener("click", handleRotateJsonDownload);
  ui.rotateDownloadHtmlBtn.addEventListener("click", handleRotateHtmlDownload);
  ui.rotateDownloadZipBtn.addEventListener("click", handleRotateZipDownload);

  $("decryptBtn").addEventListener("click", handleDecrypt);
  $("loadLatestBtn").addEventListener("click", loadLatestOutput);
  $("loadLatestSingleBtn").addEventListener("click", loadLatestSingle);
  $("loadLatestBatchBtn").addEventListener("click", loadLatestBatch);
  $("copyDecryptedBtn").addEventListener("click", async () => {
    if (!ui.decryptOutput.textContent.trim()) {
      setStatus(ui.decryptStatus, "There is no decrypted output to copy yet.", "danger");
      return;
    }
    try {
      await copyText(ui.decryptOutput.textContent, ui.decryptStatus, "Decrypted output copied to the clipboard.");
    } catch (error) {
      setStatus(ui.decryptStatus, "Copy failed: " + error.message, "danger");
    }
  });

  ui.decryptFile.addEventListener("change", async (event) => {
    const [file] = event.target.files || [];
    try {
      await handleImport(file);
    } catch (error) {
      setStatus(ui.decryptStatus, "Import failed: " + error.message, "danger");
    } finally {
      event.target.value = "";
    }
  });

  ui.rotateSourceFile.addEventListener("change", async (event) => {
    const [file] = event.target.files || [];
    try {
      await handleRotateImport(file);
    } catch (error) {
      setStatus(ui.rotateStatus, "Import failed: " + error.message, "danger");
    } finally {
      event.target.value = "";
    }
  });

  ui.singleHumanGate.addEventListener("change", syncSingleHumanGateUi);
  if (ui.singlePasskeyGate) {
    ui.singlePasskeyGate.addEventListener("change", syncSingleHumanGateUi);
  }
  if (ui.fileHumanGate) {
    ui.fileHumanGate.addEventListener("change", syncFileHumanGateUi);
  }
  if (ui.filePasskeyGate) {
    ui.filePasskeyGate.addEventListener("change", syncFileHumanGateUi);
  }
  if (ui.v5PasskeyDownloadBtn) {
    ui.v5PasskeyDownloadBtn.addEventListener("click", handleSinglePasskeyDownload);
  }
  if (ui.filePasskeyDownloadBtn) {
    ui.filePasskeyDownloadBtn.addEventListener("click", handleFilePasskeyDownload);
  }
  if (ui.passkeyDecryptBtn) {
    ui.passkeyDecryptBtn.addEventListener("click", handlePasskeyDecrypt);
  }
  ui.decryptInput.addEventListener("input", scheduleDecryptPasskeyProbe);
  ui.decryptInput.addEventListener("change", () => {
    refreshDecryptPasskeyState();
  });

  ui.cardGenerateBtn.addEventListener("click", handleCardGenerate);
  ui.cardImportBtn.addEventListener("click", handleCardImportCode);
  ui.cardCodeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleCardImportCode();
    }
  });
  ui.cardFileInput.addEventListener("change", handleCardFileImport);
  ui.cardDownloadHtmlBtn.addEventListener("click", handleCardDownloadHtml);
  ui.cardDownloadJsonBtn.addEventListener("click", handleCardDownloadJson);
  ui.cardClearBtn.addEventListener("click", handleCardClear);
  ui.cardScanBtn.addEventListener("click", () => {
    startCardScan().catch((error) => {
      stopCardScan("danger", "Camera scan failed: " + error.message);
    });
  });
  ui.cardScanStopBtn.addEventListener("click", () => {
    stopCardScan("", "Camera scan stopped.");
  });

  ui.quorumAddParticipantBtn.addEventListener("click", handleQuorumAddParticipant);
  ui.quorumRunBtn.addEventListener("click", handleQuorumEncrypt);
  if (ui.quorumFileRunBtn) {
    ui.quorumFileRunBtn.addEventListener("click", handleQuorumFileEncrypt);
  }
  ui.quorumDownloadJsonBtn.addEventListener("click", handleQuorumDownloadJson);
  ui.quorumDownloadHtmlBtn.addEventListener("click", handleQuorumDownloadHtml);
  ui.policyTemplateBtn.addEventListener("click", handlePolicyTemplate);
  ui.policyRunBtn.addEventListener("click", handlePolicyEncrypt);
  if (ui.policyFileRunBtn) {
    ui.policyFileRunBtn.addEventListener("click", handlePolicyFileEncrypt);
  }
  ui.policyDownloadJsonBtn.addEventListener("click", handlePolicyDownloadJson);
  ui.policyDownloadHtmlBtn.addEventListener("click", handlePolicyDownloadHtml);
  ui.quorumParseBtn.addEventListener("click", handleQuorumParse);
  ui.quorumDecryptSource.addEventListener("input", () => {
    if (state.quorumDecryptBusy) {
      return;
    }
    if (state.quorumDecryptParseTimer !== null) {
      window.clearTimeout(state.quorumDecryptParseTimer);
    }
    const replacedFile = Boolean(state.quorumDecryptFile);
    if (replacedFile) {
      // Editing the textarea switches the active source back to a pasted packet.
      ui.quorumDecryptOutput.value = "";
      clearQuorumDecryptRows("Parsing pasted packet source...", "");
    }
    state.quorumDecryptParseTimer = window.setTimeout(() => {
      state.quorumDecryptParseTimer = null;
      // Refresh the status box when a loaded v6/v8 file is replaced by pasted text so no stale file prompt remains.
      prepareQuorumDecryptSource(ui.quorumDecryptSource.value, replacedFile ? {} : { silent: true });
    }, 250);
  });
  ui.quorumDecryptFile.addEventListener("change", handleQuorumDecryptFile);
  if (ui.quorumPolicyFileInput) {
    ui.quorumPolicyFileInput.addEventListener("change", handleQuorumHumanFileImport);
  }
  ui.quorumDecryptBtn.addEventListener("click", handleQuorumDecrypt);
  if (ui.quorumPasskeyDecryptBtn) {
    ui.quorumPasskeyDecryptBtn.addEventListener("click", handleQuorumPasskeyDecrypt);
  }

  window.addEventListener("pagehide", () => {
    stopCardStream();
  });
}

function init() {
  initSamples();
  bindEvents();
  assignPreset(["#FF0033", "#00C853", "#2979FF"]);
  initHumanPanel();
  try {
    const current = getKeyColors();
    current.forEach((hex, index) => {
      rotateNewKeyBindings[index].picker.value = hex;
      rotateNewKeyBindings[index].text.value = hex;
    });
  } catch (_) {}
  syncRotateNewKeyFields();
  activateMode("single");
}

window.addEventListener("DOMContentLoaded", init);
