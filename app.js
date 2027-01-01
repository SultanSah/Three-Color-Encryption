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
  extractPacketJsonFromHtml,
  formatTriSkeleton,
  normalizeHex,
  parseBatchLines,
  parseDecryptSource,
  parseFileHeaderV3,
  resolveTheme,
  rotateCollection,
  sanitizeFilename,
  validateFileMetadata
} from "./shared/tri-color-core.js";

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
  rotateBusy: false
};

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
  rotateStatus: $("rotateStatus")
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
        ? "Batch mode has detected " + count + " item(s). Every v3 packet and the batch MAC share the same tri-color key set, passphrase mode, and KDF."
        : "Batch mode treats each non-empty line as one item. v3 envelopes hold up to 20 packets with a shared KDF and passphrase mode."
    };
  }

  if (state.activeMode === "decrypt") {
    return {
      badge: "Decrypt Check",
      title: "Restore with the original tri-color key",
      summary: "Decrypt accepts v1/v2/v3 single packets, batch envelopes, and exported HTML pages. Protected v3 data also needs the shared passphrase; the packet's own KDF is used automatically."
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
      summary: "Migrate / rotate always outputs v3: keep the current colors (v1/v2 are upgraded) or switch to a new tri-color key and passphrase. Batch output is split into multiple envelopes when needed."
    };
  }

  const singleTitle = ui.singleTitle.value.trim() || DEFAULT_SINGLE_TITLE;
  const singlePlain = ui.singlePlain.value.trim();
  const passphraseNote = getPassphrase() ? " plus the optional shared passphrase" : "";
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

    ui.previewModeBadge.textContent = modeText.badge;
    ui.previewTitle.textContent = modeText.title;
    ui.previewSummary.textContent = modeText.summary;
    setStatus(
      ui.globalStatus,
      "Theme refreshed. The active mixed color is " + theme.mixedColor + ". New v3 output uses " +
        describeKdf(getKdf()) + (getPassphrase() ? " with the shared passphrase" : " without a passphrase") +
        "; each encryption run adds a fresh salt and IV."
    );
  } catch (error) {
    setStatus(ui.globalStatus, error.message, "danger");
  }
}

function activateMode(mode) {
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
  setStatus(ui.singleStatus, "Encrypting v3 packet...", "");
  try {
    const packet = await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors(), {
      passphrase: getPassphrase(),
      kdf: getKdf()
    });
    state.latestSinglePacket = packet;
    state.latestOutputKind = "single";
    ui.singlePacketOutput.value = JSON.stringify(packet, null, 2);
    ui.decryptInput.value = JSON.stringify(packet, null, 2);
    setStatus(
      ui.singleStatus,
      "Single v3 packet generated (" + describeKdf(packet.kdf && packet.kdf.name) + " · " +
        (packet.hasPassphrase ? "passphrase-protected" : "no passphrase") +
        "). You can now copy the JSON or export a standalone HTML page.",
      "success"
    );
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
  setStatus(
    ui.singleStatus,
    "Standalone HTML page exported. The recipient needs this file, the original three colors" +
      (state.latestSinglePacket.hasPassphrase ? ", and its passphrase." : "."),
    "success"
  );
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
    const decryptResult = await decryptCollection(
      parseDecryptSource(ui.decryptInput.value),
      getKeyColors(),
      { passphrase: getPassphrase() }
    );

    ui.decryptOutput.classList.remove("hidden");
    ui.decryptOutput.textContent = decryptResult.formatted;
    setStatus(
      ui.decryptStatus,
      decryptResult.kind === "single"
        ? "Single " + decryptResult.version + " packet decrypted successfully. The tri-color key set matched."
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
}

function init() {
  initSamples();
  bindEvents();
  assignPreset(["#FF0033", "#00C853", "#2979FF"]);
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
