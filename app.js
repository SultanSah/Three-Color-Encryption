import {
  DEFAULT_BATCH_TITLE,
  DEFAULT_FILE_CHUNK_SIZE,
  DEFAULT_SINGLE_TITLE,
  FILE_MAGIC_V2_TEXT,
  FILE_MAGIC_V3_TEXT,
  MAX_FILE_CHUNKS,
  MAX_FILE_CONTAINER_BYTES,
  MAX_FILE_METADATA_BYTES,
  MAX_SOURCE_BYTES,
  MAX_STREAM_FILE_BYTES,
  TRI_COLOR_BATCH_VERSION,
  buildBatchExportEntries,
  buildBatchZipBytes,
  buildExportPage,
  buildFileMetadata,
  createFileDecryptor,
  createFileEncryptor,
  createZipBytes,
  decryptCollection,
  decryptFileBytes,
  encodeFileMetadata,
  encryptBatchText,
  encryptPacket,
  encryptQuorumPacket,
  extractPacketJsonFromHtml,
  formatTriSkeleton,
  normalizeHex,
  parseBatchLines,
  parseDecryptSource,
  parseFileHeaderV3,
  resolveTheme,
  rotateCollection,
  sanitizeFilename,
  validatePacket,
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
const FILE_HEADER_PROBE_BYTES = FILE_MAGIC_V3_BYTES.length + 4 + MAX_FILE_METADATA_BYTES;

const state = {
  latestSinglePacket: null,
  latestBatchEnvelope: null,
  latestTriSkeleton: "",
  latestOutputKind: null,
  latestRotate: null,
  activeMode: "single",
  fileBusy: false,
  rotateBusy: false,
  activeCard: null,
  cardGenerating: false,
  latestQuorumPacket: null,
  quorumEncryptBusy: false,
  quorumDecryptPacket: null,
  quorumDecryptPacketId: "",
  quorumDecryptBusy: false,
  quorumDecryptParseTimer: null,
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
  singleEncryptBtn: $("singleEncryptBtn"),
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
  quorumDecryptSource: $("quorumDecryptSource"),
  quorumDecryptFile: $("quorumDecryptFile"),
  quorumParseBtn: $("quorumParseBtn"),
  quorumDecryptMeta: $("quorumDecryptMeta"),
  quorumDecryptRows: $("quorumDecryptRows"),
  quorumDecryptBtn: $("quorumDecryptBtn"),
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
        ? "Batch mode has detected " + count + " item(s). Batch stays on v3: every packet and the batch MAC share the same tri-color key set, passphrase mode, and KDF. v4 human-gate packets cannot enter batch envelopes."
        : "Batch mode treats each non-empty line as one item. v3 envelopes hold up to 20 packets with a shared KDF and passphrase mode; v4 human-gate packets stay single artifacts."
    };
  }

  if (state.activeMode === "decrypt") {
    return {
      badge: "Decrypt Check",
      title: "Restore with the original tri-color key",
      summary: "Decrypt accepts v1/v2/v3 single packets, batch envelopes, exported HTML pages, and v4 single-card packets. v4 single-card decryption also needs the active Prism Card and passphrase; v4 quorum packets are routed to the Human Wall panel."
    };
  }

  if (state.activeMode === "file") {
    return {
      badge: "Streaming File Vault",
      title: "Encrypt or decrypt a .pseal file in 1 MiB chunks",
      summary: "v3 containers stream 1 MiB chunks with AES-GCM 256 and Argon2id (or PBKDF2 fallback), up to 16 GiB and 16,384 chunks (browser memory still applies). Legacy v2 containers decrypt in memory up to 64 MiB."
    };
  }

  if (state.activeMode === "rotate") {
    return {
      badge: "Migrate / Rotate",
      title: "Upgrade old packets or rotate the tri-color key",
      summary: "Migrate / rotate always outputs v3: keep the current colors (v1/v2 are upgraded) or switch to a new tri-color key and passphrase. Batch output is split into multiple envelopes when needed. v4 human-gate packets are not supported by migrate/rotate."
    };
  }

  if (state.activeMode === "human") {
    return {
      badge: "v4 Human Wall",
      title: "Prism Card · k-of-n Quorum",
      summary: state.activeCard
        ? "Active Prism Card " + state.activeCard.id + " (" + state.activeCard.label + "). v4 single-card packets bind this offline card; a k-of-n quorum needs any k complete human share rows. Card codes stay in page memory only."
        : "Generate or import an offline Prism Card to seal a v4 single-card packet, or build a k-of-n human quorum. Ordinary single, batch, file and rotate flows keep using v3."
    };
  }

  const singleTitle = ui.singleTitle.value.trim() || DEFAULT_SINGLE_TITLE;
  const singlePlain = ui.singlePlain.value.trim();
  const passphraseNote = getPassphrase() ? " plus the optional shared passphrase" : "";
  if (ui.singleHumanGate && ui.singleHumanGate.checked) {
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
    const humanNote = (state.activeMode === "human" || (ui.singleHumanGate && ui.singleHumanGate.checked))
      ? " v4 Human Wall also binds the offline Prism Card" +
        (state.activeCard ? " (" + state.activeCard.id + ")" : " (none loaded yet)") + "."
      : "";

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

async function copyText(text, successNode, successMessage) {
  await navigator.clipboard.writeText(text);
  setStatus(successNode, successMessage, "success");
}

async function handleSingleEncrypt() {
  const humanGate = Boolean(ui.singleHumanGate && ui.singleHumanGate.checked);
  if (humanGate && !state.activeCard) {
    setStatus(
      ui.singleStatus,
      "Encryption failed: v4 Human Wall requires an active Prism Card. Generate or import one in the Human Wall panel first.",
      "danger"
    );
    return;
  }
  setStatus(ui.singleStatus, humanGate ? "Encrypting v4 human-gate packet..." : "Encrypting v3 packet...", "");
  try {
    const packet = humanGate
      ? await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors(), {
        version: "v4",
        cardCode: state.activeCard.code,
        passphrase: getPassphrase(),
        kdf: getKdf()
      })
      : await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors(), {
        passphrase: getPassphrase(),
        kdf: getKdf()
      });
    state.latestSinglePacket = packet;
    state.latestOutputKind = "single";
    ui.singlePacketOutput.value = JSON.stringify(packet, null, 2);
    ui.decryptInput.value = JSON.stringify(packet, null, 2);
    if (packet.version === "tri-color-cipher/v4") {
      const share = packet.gate.shares[0] || {};
      setStatus(
        ui.singleStatus,
        "v4 Human Wall single-card packet generated (1 of 1 · Prism Card " + state.activeCard.id + " · " +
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
    const chunkSize = DEFAULT_FILE_CHUNK_SIZE;
    if (file.size > MAX_STREAM_FILE_BYTES) {
      setStatus(ui.fileStatus, "File exceeds the v3 streaming limit of 16 GiB.", "danger");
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
    setStatus(
      ui.fileStatus,
      "Encrypting " + file.name + " with streaming v3 chunks (0 / " + chunkCount + ")...",
      ""
    );

    const kdf = getKdf();
    const passphrase = getPassphrase();
    const encryptor = await createFileEncryptor(getKeyColors(), {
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
        "Encrypting " + file.name + " with streaming v3 chunks (" + (index + 1) + " / " + chunkCount + ")...",
        ""
      );
      await yieldToUi();
    }

    const filename = sanitizeFilename(file.name, "prismseal-file") + ".pseal";
    triggerBlobDownload(filename, new Blob(parts, { type: "application/octet-stream" }));
    setStatus(
      ui.fileStatus,
      "Encrypted " + file.name + " (" + formatBytes(file.size) + ", " + chunkCount + " chunk(s)) → " + filename +
        ". v3 streaming container · " + describeKdf(kdf) + (passphrase ? " + passphrase" : " · no passphrase") +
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

async function decryptStreamingV3(file, probe) {
  const { header, headerLength } = parseFileHeaderV3(probe);
  const maxContainerBytes = headerLength +
    (4 + MAX_FILE_METADATA_BYTES + 16) +
    MAX_FILE_CHUNKS * (4 + header.chunkSize + 16);
  if (file.size > maxContainerBytes) {
    throw new Error("Container exceeds the maximum size allowed for its chunk layout.");
  }
  if (file.size < headerLength + 4 + 16 + 4 + 16) {
    throw new Error("Invalid tri-color file container: missing metadata or data record.");
  }

  setStatus(ui.fileStatus, "Deriving the v3 file key from the header...", "");
  await yieldToUi();
  const decryptor = await createFileDecryptor(header, getKeyColors(), { passphrase: getPassphrase() });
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

  setStatus(ui.fileStatus, "Decrypting " + metadata.filename + " (v3 streaming, 0 chunks)...", "");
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
      "Decrypting " + metadata.filename + " (v3 streaming, " + index + " chunk(s), " +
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
    "Decrypted " + metadata.filename + " (" + formatBytes(totalBytes) + ") · v3 streaming · " +
      index + " chunk(s) · packet " + header.packetId + ".",
    "success"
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
    if (hasMagicPrefix(probe, FILE_MAGIC_V3_BYTES)) {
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
  if (state.latestSinglePacket.version === "tri-color-cipher/v4") {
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

async function handleDecrypt() {
  ui.decryptOutput.classList.add("hidden");
  ui.decryptOutput.textContent = "";
  setStatus(ui.decryptStatus, "Decrypting...", "");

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

    const decryptResult = await decryptCollection(
      source,
      getKeyColors(),
      {
        passphrase: getPassphrase(),
        cardCode: state.activeCard ? state.activeCard.code : undefined
      }
    );

    ui.decryptOutput.classList.remove("hidden");
    ui.decryptOutput.textContent = decryptResult.formatted;
    setStatus(
      ui.decryptStatus,
      decryptResult.kind === "single"
        ? (decryptResult.version === "tri-color-cipher/v4"
          ? "v4 Human Wall single-card packet decrypted successfully (Prism Card " +
            (state.activeCard ? state.activeCard.id : "unknown") + " · tri-color key set matched)."
          : "Single " + decryptResult.version + " packet decrypted successfully. The tri-color key set matched.")
        : "Batch decrypt succeeded (" + decryptResult.version + ") and restored " + decryptResult.results.length + " item(s).",
      "success"
    );
  } catch (error) {
    setStatus(ui.decryptStatus, "Decrypt failed: " + error.message, "danger");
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
    setStatus(ui.decryptStatus, "Loaded the most recent batch output.", "success");
    return;
  }

  if (state.latestSinglePacket) {
    ui.decryptInput.value = JSON.stringify(state.latestSinglePacket, null, 2);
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
  setStatus(ui.decryptStatus, "Loaded the most recent single packet.", "success");
}

function loadLatestBatch() {
  if (!state.latestBatchEnvelope) {
    setStatus(ui.decryptStatus, "No batch envelope has been generated in this session yet.", "danger");
    return;
  }

  ui.decryptInput.value = JSON.stringify(state.latestBatchEnvelope, null, 2);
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
    setStatus(ui.decryptStatus, "Extracted packet JSON from the exported HTML page.", "success");
    return;
  }

  try {
    JSON.parse(text);
    ui.decryptInput.value = text.trim();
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
  if (state.activeMode === "human" || (ui.singleHumanGate && ui.singleHumanGate.checked)) {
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

/* ---------- v4 Human Wall: k-of-n quorum encrypt ---------- */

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
    </div>`;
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
  ui.quorumAddParticipantBtn.disabled = rows.length >= QUORUM_MAX_PARTICIPANTS;
}

function handleQuorumAddParticipant() {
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
    const isEmpty = !label && colors.every((value) => !value) && !passphrase && !cardCode;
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
      cardCode
    });
  }
  return participants;
}

async function handleQuorumEncrypt() {
  if (state.quorumEncryptBusy) {
    return;
  }
  setStatus(ui.quorumStatus, "Encrypting v4 k-of-n quorum packet...", "");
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
    state.quorumEncryptBusy = true;
    ui.quorumRunBtn.disabled = true;
    const packet = await encryptQuorumPacket(
      ui.quorumPlain.value,
      ui.quorumTitle.value,
      participants,
      { threshold, kdf: getKdf() }
    );
    state.latestQuorumPacket = packet;
    const jsonText = JSON.stringify(packet, null, 2);
    ui.quorumOutput.value = jsonText;
    setQuorumDecryptSource(jsonText);
    ui.quorumDownloadJsonBtn.disabled = false;
    ui.quorumDownloadHtmlBtn.disabled = false;
    const gate = packet.gate;
    const labels = gate.shares.map((share) => share.label).join(", ");
    const sampleKdf = gate.shares[0] && gate.shares[0].kdf ? gate.shares[0].kdf.name : "";
    setStatus(
      ui.quorumStatus,
      "v4 human-wall quorum packet generated: " + gate.threshold + " of " + gate.total +
        " shares required · labels: " + labels + " · " + describeKdf(sampleKdf) +
        ". Any " + gate.threshold + " complete human share rows can clear the gate.",
      "success"
    );
  } catch (error) {
    setStatus(ui.quorumStatus, "Quorum encryption failed: " + error.message, "danger");
  } finally {
    state.quorumEncryptBusy = false;
    ui.quorumRunBtn.disabled = false;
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
    const html = buildExportPage(state.latestQuorumPacket);
    const filename = sanitizeFilename(state.latestQuorumPacket.title, "prismseal-quorum") + ".html";
    triggerDownload(filename, html, "text/html;charset=utf-8");
    setStatus(
      ui.quorumStatus,
      "Standalone v4 Human Wall HTML page exported (" + filename +
        "). It renders one share row per human; share colors, passphrases and Prism Card codes are never embedded in the page.",
      "success"
    );
  } catch (error) {
    setStatus(ui.quorumStatus, "HTML export failed: " + error.message, "danger");
  }
}

/* ---------- v4 Human Wall: k-of-n quorum decrypt ---------- */

function clearQuorumDecryptRows(message, tone = "") {
  ui.quorumDecryptRows.innerHTML = "";
  state.quorumDecryptPacket = null;
  state.quorumDecryptPacketId = "";
  ui.quorumDecryptBtn.disabled = true;
  if (message !== undefined) {
    setStatus(ui.quorumDecryptMeta, message, tone);
  }
}

function renderQuorumDecryptRows(packet) {
  const gate = packet.gate;
  ui.quorumDecryptRows.innerHTML = "";
  for (const share of gate.shares) {
    const row = document.createElement("section");
    row.className = "share-row quorum-decrypt-row";
    row.dataset.shareIndex = String(share.index);
    row.innerHTML = `
      <div class="share-head">
        <div>
          <strong>${escapeHtmlText(share.label)}</strong>
          <span class="share-head-meta">份额 ${escapeHtmlText(String(share.index))} / ${escapeHtmlText(String(gate.total))} · ${share.hasPassphrase ? "需要口令" : "无需口令"}</span>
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
      </div>`;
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
    clearQuorumDecryptRows("Waiting for a v4 multi-human quorum packet (JSON or exported HTML).", "");
    return false;
  }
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
      "This block only decrypts v4 k-of-n quorum packets. Batch/single v1-v3 packets belong in the Decrypt panel.",
      "danger"
    );
    return false;
  }
  if (!parsed || typeof parsed !== "object" || parsed.version !== "tri-color-cipher/v4") {
    const versionText = parsed && typeof parsed === "object" && parsed.version
      ? String(parsed.version)
      : "unknown format";
    clearQuorumDecryptRows(
      "This block only decrypts v4 k-of-n quorum packets (got " + versionText +
        "). Use the Decrypt panel for v1/v2/v3 packets.",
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
  const gate = safePacket.gate;
  if (gate.total <= 1) {
    clearQuorumDecryptRows(
      "This is a v4 single-card (1-of-1) packet. Decrypt it in the Decrypt panel with its Prism Card loaded above.",
      ""
    );
    return false;
  }
  const samePacket = state.quorumDecryptPacketId === safePacket.packetId &&
    ui.quorumDecryptRows.children.length === gate.total;
  state.quorumDecryptPacket = safePacket;
  state.quorumDecryptPacketId = safePacket.packetId;
  if (!samePacket) {
    renderQuorumDecryptRows(safePacket);
  }
  ui.quorumDecryptBtn.disabled = false;
  const labels = gate.shares.map((share) => share.label).join(", ");
  setStatus(
    ui.quorumDecryptMeta,
    "Parsed v4 human-wall packet: " + gate.threshold + " of " + gate.total +
      " shares required · title: " + safePacket.title + " · labels: " + labels +
      ". Fill at least " + gate.threshold + " complete share row(s) below.",
    "success"
  );
  if (!options.silent) {
    setStatus(
      ui.quorumDecryptStatus,
      "Packet parsed. Enter at least " + gate.threshold + " complete share rows and click the decrypt button.",
      ""
    );
  }
  return true;
}

function setQuorumDecryptSource(text) {
  if (state.quorumDecryptParseTimer !== null) {
    window.clearTimeout(state.quorumDecryptParseTimer);
    state.quorumDecryptParseTimer = null;
  }
  ui.quorumDecryptSource.value = text;
  return prepareQuorumDecryptSource(text, { silent: true });
}

function handleQuorumParse() {
  if (state.quorumDecryptParseTimer !== null) {
    window.clearTimeout(state.quorumDecryptParseTimer);
    state.quorumDecryptParseTimer = null;
  }
  prepareQuorumDecryptSource(ui.quorumDecryptSource.value);
}

async function handleQuorumDecryptFile(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }
  try {
    if (file.size > MAX_SOURCE_BYTES) {
      throw new Error("File exceeds the supported source size limit.");
    }
    const text = await file.text();
    setQuorumDecryptSource(text);
  } catch (error) {
    setStatus(ui.quorumDecryptMeta, "Import failed: " + error.message, "danger");
  } finally {
    event.target.value = "";
  }
}

async function handleQuorumDecrypt() {
  if (state.quorumDecryptBusy) {
    return;
  }
  ui.quorumDecryptOutput.value = "";
  setStatus(ui.quorumDecryptStatus, "Verifying human shares and clearing the human gate...", "");
  try {
    const packet = state.quorumDecryptPacket;
    if (!packet || packet.version !== "tri-color-cipher/v4" || !packet.gate || packet.gate.total <= 1) {
      throw new Error("Paste or import a v4 multi-human quorum packet first.");
    }
    const rows = [...ui.quorumDecryptRows.querySelectorAll("[data-share-index]")];
    const credentials = [];
    for (const row of rows) {
      const shareIndex = Number(row.dataset.shareIndex);
      const colors = [...row.querySelectorAll(".quorum-share-color")].map((input) => input.value.trim());
      if (!colors.every(Boolean)) {
        continue;
      }
      credentials.push({
        colors,
        passphrase: row.querySelector(".quorum-share-passphrase").value,
        cardCode: row.querySelector(".quorum-share-card").value.trim(),
        shareIndex
      });
    }
    if (credentials.length === 0) {
      throw new Error(
        "Enter all three colors for at least one human share row (passphrase and Prism Card code are also required when the share uses them)."
      );
    }
    state.quorumDecryptBusy = true;
    ui.quorumDecryptBtn.disabled = true;
    const result = await decryptCollection(packet, null, { credentials });
    ui.quorumDecryptOutput.value = result.formatted;
    setStatus(
      ui.quorumDecryptStatus,
      "Human gate cleared. v4 quorum packet decrypted (" + packet.gate.threshold + " of " +
        packet.gate.total + " required; " + credentials.length + " share row(s) submitted).",
      "success"
    );
  } catch (error) {
    setStatus(ui.quorumDecryptStatus, "Decrypt failed: " + error.message, "danger");
  } finally {
    state.quorumDecryptBusy = false;
    ui.quorumDecryptBtn.disabled = !state.quorumDecryptPacket;
  }
}

function syncSingleHumanGateUi() {
  const enabled = Boolean(ui.singleHumanGate && ui.singleHumanGate.checked);
  if (ui.singleEncryptBtn) {
    ui.singleEncryptBtn.textContent = enabled ? "生成 v4 人类气闸密文包" : "生成 v3 密文包";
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
  ui.quorumDownloadJsonBtn.addEventListener("click", handleQuorumDownloadJson);
  ui.quorumDownloadHtmlBtn.addEventListener("click", handleQuorumDownloadHtml);
  ui.quorumParseBtn.addEventListener("click", handleQuorumParse);
  ui.quorumDecryptSource.addEventListener("input", () => {
    if (state.quorumDecryptParseTimer !== null) {
      window.clearTimeout(state.quorumDecryptParseTimer);
    }
    state.quorumDecryptParseTimer = window.setTimeout(() => {
      state.quorumDecryptParseTimer = null;
      prepareQuorumDecryptSource(ui.quorumDecryptSource.value, { silent: true });
    }, 250);
  });
  ui.quorumDecryptFile.addEventListener("change", handleQuorumDecryptFile);
  ui.quorumDecryptBtn.addEventListener("click", handleQuorumDecrypt);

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
