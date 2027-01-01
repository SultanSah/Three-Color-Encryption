import {
  DEFAULT_BATCH_TITLE,
  DEFAULT_SINGLE_TITLE,
  MAX_FILE_BYTES,
  MAX_SOURCE_BYTES,
  TRI_COLOR_BATCH_VERSION,
  buildBatchZipBytes,
  buildExportPage,
  decryptCollection,
  decryptFileBytes,
  encryptBatchText,
  encryptFileBytes,
  encryptPacket,
  extractPacketJsonFromHtml,
  formatTriSkeleton,
  normalizeHex,
  parseBatchLines,
  parseDecryptSource,
  resolveTheme,
  sanitizeFilename
} from "./shared/tri-color-core.js";

const $ = (id) => document.getElementById(id);

const state = {
  latestSinglePacket: null,
  latestBatchEnvelope: null,
  latestTriSkeleton: "",
  latestOutputKind: null,
  activeMode: "single"
};

const keyBindings = [
  { picker: $("keyColorA"), text: $("keyHexA") },
  { picker: $("keyColorB"), text: $("keyHexB") },
  { picker: $("keyColorC"), text: $("keyHexC") }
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
  fileStatus: $("fileStatus")
};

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

function formatBytes(bytes) {
  if (bytes < 1024) {
    return bytes + " B";
  }
  if (bytes < 1024 * 1024) {
    return (bytes / 1024).toFixed(1) + " KB";
  }
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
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
  return "#" + Array.from(bytes)
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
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
      badge: "Batch Run",
      title: prefix,
      summary: count > 0
        ? "Batch mode has detected " + count + " item(s). The same tri-color key set will protect every generated packet."
        : "Batch mode treats each non-empty line as one item. Use it when one tri-color key set should protect many messages or pages."
    };
  }

  if (state.activeMode === "decrypt") {
    return {
      badge: "Decrypt Check",
      title: "Restore with the original tri-color key",
      summary: "Decrypt accepts single packets, batch envelopes, and exported HTML pages as long as the original three colors are re-entered."
    };
  }

  if (state.activeMode === "file") {
    return {
      badge: "File Vault",
      title: "Encrypt or decrypt a binary file",
      summary: "Files are sealed into self-describing .pseal containers (max 64 MB). File name, MIME type, title, and content are encrypted inside the AES-GCM payload."
    };
  }

  const singleTitle = ui.singleTitle.value.trim() || DEFAULT_SINGLE_TITLE;
  const singlePlain = ui.singlePlain.value.trim();
  return {
    badge: "Single Packet",
    title: singleTitle,
    summary: singlePlain
      ? singlePlain.slice(0, 58) + (singlePlain.length > 58 ? "..." : "")
      : "Only the mixed-color surface is public. The real decrypt key remains the original three color codes."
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
      "Theme refreshed. The active mixed color is " + theme.mixedColor + ". Each encryption run also adds a fresh salt and IV, so ciphertext changes each time."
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
  try {
    const packet = await encryptPacket(ui.singlePlain.value, ui.singleTitle.value, getKeyColors());
    state.latestSinglePacket = packet;
    state.latestOutputKind = "single";
    ui.singlePacketOutput.value = JSON.stringify(packet, null, 2);
    ui.decryptInput.value = JSON.stringify(packet, null, 2);
    setStatus(
      ui.singleStatus,
      "Single packet generated. You can now copy the JSON or export a standalone HTML page.",
      "success"
    );
  } catch (error) {
    setStatus(ui.singleStatus, error.message, "danger");
  }
}

async function handleBatchEncrypt() {
  try {
    const envelope = await encryptBatchText(
      ui.batchLines.value,
      ui.batchTitlePrefix.value,
      getKeyColors()
    );

    state.latestBatchEnvelope = envelope;
    state.latestOutputKind = "batch";
    ui.batchPacketOutput.value = JSON.stringify(envelope, null, 2);
    ui.decryptInput.value = JSON.stringify(envelope, null, 2);
    updateBatchSummary(envelope);
    setStatus(
      ui.batchStatus,
      "Batch encryption completed. " + envelope.itemCount + " packet(s) were packaged into one batch envelope.",
      "success"
    );
  } catch (error) {
    setStatus(ui.batchStatus, error.message, "danger");
  }
}

async function handleFileEncrypt() {
  try {
    const file = ui.filePlainInput.files && ui.filePlainInput.files[0];
    if (!file) {
      setStatus(ui.fileStatus, "Choose a file to encrypt first.", "danger");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setStatus(ui.fileStatus, "File exceeds the 64 MB browser limit.", "danger");
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const container = await encryptFileBytes(
      bytes,
      file.name,
      file.type || "application/octet-stream",
      getKeyColors()
    );
    const filename = sanitizeFilename(file.name, "prismseal-file") + ".pseal";
    triggerBlobDownload(filename, new Blob([container], { type: "application/octet-stream" }));
    setStatus(
      ui.fileStatus,
      "Encrypted " + file.name + " (" + formatBytes(file.size) + ") → " + filename +
        ". Metadata is encrypted inside the v2 container.",
      "success"
    );
  } catch (error) {
    setStatus(ui.fileStatus, "File encryption failed: " + error.message, "danger");
  }
}

async function handleFileDecrypt() {
  try {
    const file = ui.fileCipherInput.files && ui.fileCipherInput.files[0];
    if (!file) {
      setStatus(ui.fileStatus, "Choose a .pseal container to decrypt first.", "danger");
      return;
    }
    if (file.size > MAX_FILE_BYTES + 2 * 1024 * 1024) {
      setStatus(ui.fileStatus, "Container exceeds the supported browser size limit.", "danger");
      return;
    }
    const container = new Uint8Array(await file.arrayBuffer());
    const result = await decryptFileBytes(container, getKeyColors());
    const filename = sanitizeFilename(result.metadata.filename, "prismseal-restored");
    triggerBlobDownload(
      filename,
      new Blob([result.data], { type: result.metadata.mimeType || "application/octet-stream" })
    );
    setStatus(
      ui.fileStatus,
      "Decrypted " + result.metadata.filename + " (" + formatBytes(result.data.length) +
        ") · packet " + result.header.packetId + ".",
      "success"
    );
  } catch (error) {
    setStatus(ui.fileStatus, "File decryption failed: " + error.message, "danger");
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
    "Standalone HTML page exported. The recipient only needs this file and the original three colors.",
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

  try {
    const decryptResult = await decryptCollection(
      parseDecryptSource(ui.decryptInput.value),
      getKeyColors()
    );

    ui.decryptOutput.classList.remove("hidden");
    ui.decryptOutput.textContent = decryptResult.formatted;
    setStatus(
      ui.decryptStatus,
      decryptResult.kind === "single"
        ? "Single packet decrypted successfully. The tri-color key set matched."
        : "Batch decrypt succeeded and restored " + decryptResult.results.length + " item(s).",
      "success"
    );
  } catch (error) {
    setStatus(ui.decryptStatus, "Decrypt failed: " + error.message, "danger");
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

  $("fileEncryptBtn").addEventListener("click", handleFileEncrypt);
  $("fileDecryptBtn").addEventListener("click", handleFileDecrypt);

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
}

function init() {
  initSamples();
  bindEvents();
  assignPreset(["#FF0033", "#00C853", "#2979FF"]);
  activateMode("single");
}

window.addEventListener("DOMContentLoaded", init);
