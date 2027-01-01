// Zero-dependency browser smoke test using the Chrome DevTools Protocol.
// Requires Node.js 22+ (global WebSocket) and an installed Chrome/Chromium/Edge.
// Set CHROME_PATH to choose a browser; set REQUIRE_BROWSER=1 to fail instead of skipping.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browserCandidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
].filter(Boolean);

const browserPath = browserCandidates.find((candidate) => fs.existsSync(candidate));
if (typeof WebSocket !== "function") {
  console.log("SKIP browser smoke: Node.js global WebSocket is unavailable (Node 22+ required).");
  process.exit(0);
}
if (!browserPath) {
  console.log("SKIP browser smoke: no Chrome/Chromium/Edge executable found. Set CHROME_PATH to run it.");
  if (process.env.REQUIRE_BROWSER === "1") {
    process.exit(1);
  }
  process.exit(0);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function waitForExit(child, timeoutMs) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve(true);
      return;
    }
    const timer = setTimeout(() => {
      child.removeListener("exit", onExit);
      resolve(false);
    }, timeoutMs);
    function onExit() {
      clearTimeout(timer);
      resolve(true);
    }
    child.once("exit", onExit);
  });
}

async function stopProcess(child, label) {
  if (!child || child.exitCode !== null) {
    return;
  }
  child.kill();
  const exited = await waitForExit(child, 3000);
  if (!exited && process.platform === "win32") {
    try {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch (_) {}
  }
  if (!exited) {
    console.warn("Warning: could not confirm exit of " + label + " process " + child.pid);
  }
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(rootDir, "scripts", "serve.mjs")], {
      cwd: rootDir,
      env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("Preview server did not start in time. Output: " + output));
      }
    }, 10000);
    child.stdout.on("data", (chunk) => {
      output += chunk.toString("utf8");
      const match = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ child, url: "http://127.0.0.1:" + match[1] + "/" });
      }
    });
    child.stderr.on("data", (chunk) => { output += chunk.toString("utf8"); });
    child.once("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error("Preview server exited early with code " + code + ". Output: " + output));
      }
    });
  });
}

class CdpClient {
  constructor(webSocketUrl) {
    this.webSocketUrl = webSocketUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.pageErrors = [];
  }

  async connect() {
    this.ws = new WebSocket(this.webSocketUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP WebSocket open timeout")), 10000);
      this.ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.addEventListener("error", (event) => {
        clearTimeout(timer);
        reject(new Error("CDP WebSocket error: " + (event && event.message ? event.message : "unknown")));
      });
    });
    this.ws.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === "string" ? event.data : Buffer.from(event.data).toString("utf8"));
      } catch (_) {
        return;
      }
      if (message.id !== undefined && this.pending.has(message.id)) {
        const waiter = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(waiter.timer);
        if (message.error) {
          waiter.reject(new Error(message.error.message || JSON.stringify(message.error)));
        } else {
          waiter.resolve(message.result);
        }
        return;
      }
      if (message.method === "Runtime.exceptionThrown") {
        const details = message.params.exceptionDetails || {};
        this.pageErrors.push(details.exception && details.exception.description ? details.exception.description : details.text);
      }
      if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
        this.pageErrors.push("console.error: " + (message.params.args || []).map((arg) => arg.value || arg.description || "").join(" "));
      }
      if (message.method === "Log.entryAdded" && message.params.entry && message.params.entry.level === "error") {
        this.pageErrors.push("log.error: " + message.params.entry.text);
      }
    });
  }

  send(method, params = {}, timeoutMs = 30000) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error("CDP timeout: " + method));
        }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (response.exceptionDetails) {
      const details = response.exceptionDetails;
      throw new Error("Page exception: " + (details.exception ? details.exception.description : details.text));
    }
    return response.result ? response.result.value : undefined;
  }

  async waitFor(expression, label, timeoutMs = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await this.evaluate(expression)) {
        return;
      }
      await sleep(100);
    }
    throw new Error("Timed out waiting for " + label);
  }

  close() {
    if (this.ws) {
      try { this.ws.close(); } catch (_) {}
    }
  }
}

let serverProcess = null;
let browserProcess = null;
let profileDir = null;
let cdp = null;
const transcript = [];

try {
  const server = await startServer();
  serverProcess = server.child;
  const appUrl = server.url;
  transcript.push("server " + appUrl);

  const debugPort = await getFreePort();
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "prismseal-smoke-"));
  const chromeArgs = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--window-size=1440,1200",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + profileDir,
    "about:blank"
  ];
  if (process.platform === "linux" && process.env.CI === "true") {
    chromeArgs.unshift("--no-sandbox");
  }
  browserProcess = spawn(browserPath, chromeArgs, {
    cwd: rootDir,
    stdio: ["ignore", "ignore", "pipe"]
  });
  let browserStderr = "";
  browserProcess.stderr.on("data", (chunk) => {
    browserStderr += chunk.toString("utf8");
    if (browserStderr.length > 12000) {
      browserStderr = browserStderr.slice(-12000);
    }
  });

  const debugBase = "http://127.0.0.1:" + debugPort;
  let version = null;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(debugBase + "/json/version");
      if (response.ok) {
        version = await response.json();
        break;
      }
    } catch (_) {}
    await sleep(150);
  }
  if (!version) {
    throw new Error("Chrome DevTools endpoint did not come up. " + browserStderr.slice(-800));
  }
  transcript.push("browser " + (version.Browser || "unknown"));

  const targetResponse = await fetch(
    debugBase + "/json/new?" + encodeURIComponent(appUrl),
    { method: "PUT" }
  );
  if (!targetResponse.ok) {
    throw new Error("Could not create a browser target: HTTP " + targetResponse.status);
  }
  const target = await targetResponse.json();
  if (!target.webSocketDebuggerUrl) {
    throw new Error("Browser target did not expose a WebSocket debugger URL.");
  }
  cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Page.enable");
  await cdp.send("Page.navigate", { url: appUrl });
  await cdp.waitFor(
    'document.readyState === "complete" && !!document.getElementById("singleEncryptBtn") && document.getElementById("mixLabel").textContent !== "#555555"',
    "app initialization"
  );

  const expectSuccess = async (statusId, label, timeoutMs = 60000) => {
    const statusLiteral = JSON.stringify(statusId);
    await cdp.waitFor(
      '(() => { const s = document.getElementById(' + statusLiteral + '); return !!s && (s.dataset.tone === "success" || s.dataset.tone === "danger"); })()',
      label,
      timeoutMs
    );
    const result = await cdp.evaluate(
      '(() => { const s = document.getElementById(' + statusLiteral + '); return { tone: s.dataset.tone, text: s.textContent }; })()'
    );
    if (result.tone !== "success") {
      throw new Error(label + " failed: " + result.text);
    }
    return result;
  };

  const interactiveCheck = await cdp.evaluate(`(() => {
    const tabs = [...document.querySelectorAll(".mode-tab")].map((el) => el.dataset.mode);
    const fileInputs = ["filePlainInput", "fileCipherInput"].every((id) => !!document.getElementById(id));
    const version = document.getElementById("batchVersionLabel").textContent;
    const kdf = document.getElementById("keyKdf");
    const kdfOptions = kdf ? [...kdf.options].map((option) => ({ value: option.value, selected: option.selected })) : [];
    const passphrase = document.getElementById("keyPassphrase");
    const rotateIds = [
      "rotateSource", "rotateSourceFile", "rotateChangeKey", "rotateNewKeyFields",
      "rotateNewHexA", "rotateNewHexB", "rotateNewHexC",
      "rotateNewPassphrase", "rotateRunBtn", "rotateStatus", "rotateOutput",
      "rotateDownloadJsonBtn", "rotateDownloadHtmlBtn", "rotateDownloadZipBtn"
    ].every((id) => !!document.getElementById(id));
    return {
      tabs,
      fileInputs,
      version,
      kdfOptions,
      passType: passphrase ? passphrase.type : "",
      passAutocomplete: passphrase ? passphrase.getAttribute("autocomplete") : "",
      rotateIds,
      rotatePanel: !!document.querySelector('.mode-panel[data-panel="rotate"]'),
      rotateFieldsHidden: document.getElementById("rotateNewKeyFields").classList.contains("hidden"),
      rotateFieldsDisabled: ["rotateNewHexA", "rotateNewHexB", "rotateNewHexC"].every((id) => document.getElementById(id).disabled)
    };
  })()`);
  if (JSON.stringify(interactiveCheck.tabs) !== JSON.stringify(["single", "batch", "decrypt", "file", "rotate"])) {
    throw new Error("Unexpected tabs: " + JSON.stringify(interactiveCheck.tabs));
  }
  if (!interactiveCheck.fileInputs) {
    throw new Error("File mode inputs are missing.");
  }
  if (interactiveCheck.version !== "tri-color-cipher-batch/v3") {
    throw new Error("Unexpected initial batch version: " + interactiveCheck.version);
  }
  if (interactiveCheck.passType !== "password" || interactiveCheck.passAutocomplete !== "off") {
    throw new Error("Shared passphrase input is missing or misconfigured.");
  }
  const argonOption = interactiveCheck.kdfOptions.find((option) => option.value === "argon2id");
  const pbkdf2Option = interactiveCheck.kdfOptions.find((option) => option.value === "pbkdf2-sha256");
  if (!argonOption || !argonOption.selected || !pbkdf2Option) {
    throw new Error("KDF selector options are missing: " + JSON.stringify(interactiveCheck.kdfOptions));
  }
  if (!interactiveCheck.rotateIds || !interactiveCheck.rotatePanel) {
    throw new Error("Rotate panel controls are missing.");
  }
  if (!interactiveCheck.rotateFieldsHidden || !interactiveCheck.rotateFieldsDisabled) {
    throw new Error("New color inputs should start hidden/disabled until the change-key box is checked.");
  }
  transcript.push("tabs " + interactiveCheck.tabs.join(",") + "; v3 batch label, passphrase/KDF controls, rotate panel present");

  // Intercept downloads (capture Blob objects and anchor names instead of writing files).
  await cdp.evaluate(`(() => {
    window.__smoke = { blobs: [], lastBlob: null, lastDownload: null };
    window.__smoke.setValue = (id, value) => {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    window.__smoke.setChecked = (id, checked) => {
      const el = document.getElementById(id);
      el.checked = checked;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    window.__smoke.clickTab = (mode) => {
      document.querySelector('.mode-tab[data-mode="' + mode + '"]').click();
    };
    const originalCreate = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      window.__smoke.blobs.push(blob);
      window.__smoke.lastBlob = blob;
      return originalCreate(blob);
    };
    HTMLAnchorElement.prototype.click = function () {
      window.__smoke.lastDownload = { name: this.download, href: this.href };
    };
  })()`);

  // --- Single v3 with Argon2id + shared passphrase (encrypt, decrypt, reject wrong passphrase).
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyPassphrase", "smoke-pass-1");
    smoke.setValue("keyKdf", "argon2id");
    smoke.clickTab("single");
    smoke.setValue("singleTitle", "Smoke Single v3");
    smoke.setValue("singlePlain", "浏览器冒烟测试 · v3 secret");
    document.getElementById("singleEncryptBtn").click();
  })()`);
  await expectSuccess("singleStatus", "single v3 encryption", 60000);
  const singlePacket = await cdp.evaluate('JSON.parse(document.getElementById("singlePacketOutput").value)');
  if (
    singlePacket.version !== "tri-color-cipher/v3" ||
    !singlePacket.kdf ||
    singlePacket.kdf.name !== "argon2id" ||
    singlePacket.kdf.memoryKiB !== 19456 ||
    singlePacket.kdf.iterations !== 2 ||
    singlePacket.kdf.parallelism !== 1 ||
    singlePacket.hasPassphrase !== true ||
    singlePacket.title !== "Smoke Single v3" ||
    !/^[0-9a-f]{16}$/.test(singlePacket.packetId || "")
  ) {
    throw new Error("Unexpected single v3 packet: " + JSON.stringify(singlePacket).slice(0, 240));
  }
  await cdp.evaluate(`(() => {
    window.__smoke.clickTab("decrypt");
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && !document.getElementById("decryptOutput").classList.contains("hidden") && document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v3 secret"',
    "single v3 decryption",
    60000
  );
  await cdp.evaluate(`(() => {
    window.__smoke.setValue("keyPassphrase", "wrong-passphrase");
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger"',
    "single v3 wrong passphrase rejection",
    60000
  );
  await cdp.evaluate('window.__smoke.setValue("keyPassphrase", "smoke-pass-1")');
  transcript.push("single v3 (Argon2id + passphrase) encrypt/decrypt OK; wrong passphrase rejected");

  // --- Batch v3 with the PBKDF2-SHA256 fallback + shared passphrase.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "pbkdf2-sha256");
    smoke.setValue("keyPassphrase", "smoke-pass-1");
    smoke.clickTab("batch");
    smoke.setValue("batchTitlePrefix", "Smoke Batch v3");
    smoke.setValue("batchLines", "One | first browser item\\nTwo | second browser item");
    document.getElementById("batchEncryptBtn").click();
  })()`);
  await expectSuccess("batchStatus", "batch v3 encryption", 60000);
  const batchEnvelope = await cdp.evaluate('JSON.parse(document.getElementById("batchPacketOutput").value)');
  if (
    batchEnvelope.version !== "tri-color-cipher-batch/v3" ||
    batchEnvelope.itemCount !== 2 ||
    batchEnvelope.packets.length !== 2 ||
    !/^[0-9a-f]{16}$/.test(batchEnvelope.batchId || "") ||
    !batchEnvelope.packets.every((packet) =>
      packet.version === "tri-color-cipher/v3" &&
      packet.kdf.name === "pbkdf2-sha256" &&
      packet.kdf.iterations === 600000 &&
      packet.hasPassphrase === true
    )
  ) {
    throw new Error("Unexpected batch v3 envelope: " + JSON.stringify(batchEnvelope).slice(0, 240));
  }
  await cdp.evaluate(`(() => {
    window.__smoke.clickTab("decrypt");
    document.getElementById("loadLatestBatchBtn").click();
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent.includes("first browser item") && document.getElementById("decryptOutput").textContent.includes("second browser item")',
    "batch v3 decryption",
    60000
  );
  transcript.push("batch v3 (PBKDF2-SHA256 fallback + passphrase) encrypt/decrypt OK");

  // --- File mode v3: stream a multi-chunk file, then an empty file, with passphrase.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "smoke-pass-1");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("file");
  })()`);

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const total = 2 * 1024 * 1024 + 777;
    const original = new Uint8Array(total);
    for (let i = 0; i < total; i += 1) {
      original[i] = (i * 31 + ((i >> 8) * 7)) & 255;
    }
    smoke.original = original;
    const file = new File([original], "smoke-大文件.bin", { type: "application/octet-stream" });
    smoke.encSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.encSliceSizes.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("filePlainInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileEncryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "file v3 encryption", 120000);
  const encInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const container = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    smoke.container = container;
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", smoke.original));
    return {
      magic: new TextDecoder().decode(container.slice(0, 16)),
      containerSize: container.length,
      sliceSizes: smoke.encSliceSizes.slice(),
      status: document.getElementById("fileStatus").textContent,
      digest: Array.from(digest)
    };
  })()`);
  if (encInfo.magic !== "PRISMSEALFILEv3\n") {
    throw new Error("Encrypted file does not start with the v3 magic: " + JSON.stringify(encInfo.magic));
  }
  if (JSON.stringify(encInfo.sliceSizes) !== JSON.stringify([1048576, 1048576, 777])) {
    throw new Error("Encrypt did not read 1 MiB chunks from File.slice: " + JSON.stringify(encInfo.sliceSizes));
  }
  if (!encInfo.status.includes("3 chunk(s)") || !encInfo.status.includes("smoke-大文件.bin.pseal")) {
    throw new Error("Unexpected file encrypt status: " + encInfo.status);
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([smoke.container], "smoke-大文件.bin.pseal", { type: "application/octet-stream" });
    smoke.decSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.decSliceSizes.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "file v3 decryption", 120000);
  const decInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return {
      plainSize: bytes.length,
      digest,
      sliceSizes: smoke.decSliceSizes.slice(),
      status: document.getElementById("fileStatus").textContent,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : ""
    };
  })()`);
  if (decInfo.plainSize !== 2 * 1024 * 1024 + 777 || JSON.stringify(decInfo.digest) !== JSON.stringify(encInfo.digest)) {
    throw new Error("File v3 roundtrip changed the payload.");
  }
  if (decInfo.sliceSizes.length < 7 || Math.max(...decInfo.sliceSizes) > 1048576 + 20) {
    throw new Error("Decrypt did not stream bounded slices: " + JSON.stringify(decInfo.sliceSizes));
  }
  if (!decInfo.status.includes("v3 streaming") || !decInfo.status.includes("3 chunk(s)") || !decInfo.status.includes("Decrypted smoke-大文件.bin")) {
    throw new Error("Unexpected file decrypt status: " + decInfo.status);
  }
  if (decInfo.downloadName !== "smoke-大文件.bin") {
    throw new Error("Unexpected decrypted download name: " + decInfo.downloadName);
  }

  // Empty file still produces one final data record.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([], "empty-空.bin", { type: "application/octet-stream" });
    smoke.emptyEncSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.emptyEncSliceSizes.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("filePlainInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileEncryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "empty file v3 encryption", 60000);
  const emptyEncInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    smoke.emptyContainer = bytes;
    return {
      size: bytes.length,
      magic: new TextDecoder().decode(bytes.slice(0, 16)),
      sliceSizes: smoke.emptyEncSliceSizes.slice(),
      status: document.getElementById("fileStatus").textContent
    };
  })()`);
  if (
    emptyEncInfo.magic !== "PRISMSEALFILEv3\n" ||
    emptyEncInfo.size <= 16 ||
    JSON.stringify(emptyEncInfo.sliceSizes) !== JSON.stringify([0]) ||
    !emptyEncInfo.status.includes("1 chunk(s)")
  ) {
    throw new Error("Unexpected empty file encryption: " + JSON.stringify(emptyEncInfo));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([smoke.emptyContainer], "empty-空.bin.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "empty file v3 decryption", 60000);
  const emptyDecInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    return {
      plainSize: bytes.length,
      status: document.getElementById("fileStatus").textContent,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : ""
    };
  })()`);
  if (
    emptyDecInfo.plainSize !== 0 ||
    !emptyDecInfo.status.includes("v3 streaming") ||
    !emptyDecInfo.status.includes("Decrypted empty-空.bin") ||
    emptyDecInfo.downloadName !== "empty-空.bin"
  ) {
    throw new Error("Unexpected empty file decryption: " + JSON.stringify(emptyDecInfo));
  }
  transcript.push("file v3 streaming (Argon2id + passphrase; 2 MiB + 777 B in 3 chunks, empty file = 1 final chunk) encrypt/decrypt OK");

  // --- Legacy v2 file container still decrypts in memory (shared passphrase is ignored for v2).
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    window.__smoke.legacyContainer = await core.encryptFileBytes(
      new TextEncoder().encode("file smoke roundtrip"),
      "legacy-v2.txt",
      "text/plain",
      colors,
      { version: "v2" }
    );
  })()`);
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([smoke.legacyContainer], "legacy-v2.txt.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "file v2 legacy decryption", 60000);
  const legacyInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    return {
      text: await smoke.lastBlob.text(),
      status: document.getElementById("fileStatus").textContent
    };
  })()`);
  if (legacyInfo.text !== "file smoke roundtrip" || !legacyInfo.status.includes("v2 legacy in-memory")) {
    throw new Error("Legacy v2 file decryption failed: " + JSON.stringify(legacyInfo));
  }
  transcript.push("file v2 legacy in-memory decrypt OK");

  // --- Rotate panel: single packet, change colors + passphrases.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "smoke-pass-1");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("rotate");
    smoke.setChecked("rotateChangeKey", true);
  })()`);
  const rotateUi = await cdp.evaluate(`(() => ({
    prefilled: ["rotateNewHexA", "rotateNewHexB", "rotateNewHexC"].map((id) => document.getElementById(id).value),
    hidden: document.getElementById("rotateNewKeyFields").classList.contains("hidden"),
    disabled: ["rotateNewHexA", "rotateNewHexB", "rotateNewHexC"].some((id) => document.getElementById(id).disabled)
  }))()`);
  if (JSON.stringify(rotateUi.prefilled) !== JSON.stringify(["#FF0033", "#00C853", "#2979FF"]) || rotateUi.hidden || rotateUi.disabled) {
    throw new Error("Rotate new-color fields were not prefilled/enabled correctly: " + JSON.stringify(rotateUi));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("rotateNewHexA", "#112233");
    smoke.setValue("rotateNewHexB", "#445566");
    smoke.setValue("rotateNewHexC", "#778899");
    smoke.setValue("rotateNewPassphrase", "rotated-pass-2");
    smoke.setValue("rotateSource", ${JSON.stringify(JSON.stringify(singlePacket, null, 2))});
    document.getElementById("rotateRunBtn").click();
  })()`);
  await expectSuccess("rotateStatus", "single rotate", 60000);
  const rotatedSingle = await cdp.evaluate('JSON.parse(document.getElementById("rotateOutput").value)');
  const rotateButtons = await cdp.evaluate(`(() => ({
    htmlDisabled: document.getElementById("rotateDownloadHtmlBtn").disabled,
    htmlHidden: document.getElementById("rotateDownloadHtmlBtn").classList.contains("hidden"),
    zipDisabled: document.getElementById("rotateDownloadZipBtn").disabled,
    jsonDisabled: document.getElementById("rotateDownloadJsonBtn").disabled,
    kind: document.getElementById("rotateKindLabel").textContent,
    version: document.getElementById("rotateVersionLabel").textContent
  }))()`);
  if (
    rotatedSingle.version !== "tri-color-cipher/v3" ||
    rotatedSingle.kdf.name !== "argon2id" ||
    rotatedSingle.hasPassphrase !== true ||
    rotatedSingle.title !== "Smoke Single v3" ||
    !/^[0-9a-f]{16}$/.test(rotatedSingle.packetId || "") ||
    rotateButtons.htmlDisabled || rotateButtons.htmlHidden || !rotateButtons.zipDisabled || rotateButtons.jsonDisabled
  ) {
    throw new Error("Unexpected rotated single packet or button state: " + JSON.stringify({ rotatedSingle, rotateButtons }).slice(0, 400));
  }
  const rotateDownloads = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    document.getElementById("rotateDownloadJsonBtn").click();
    const jsonName = smoke.lastDownload ? smoke.lastDownload.name : "";
    const jsonText = await smoke.lastBlob.text();
    document.getElementById("rotateDownloadHtmlBtn").click();
    const htmlName = smoke.lastDownload ? smoke.lastDownload.name : "";
    const htmlText = await smoke.lastBlob.text();
    return {
      jsonName,
      jsonMatchesOutput: jsonText === document.getElementById("rotateOutput").value,
      htmlName,
      htmlHasPacket: htmlText.includes('<script id="tri-color-packet" type="application/json">'),
      htmlIsV3: htmlText.includes('"version": "tri-color-cipher/v3"')
    };
  })()`);
  if (
    !rotateDownloads.jsonName.endsWith(".json") ||
    !rotateDownloads.jsonMatchesOutput ||
    !rotateDownloads.htmlName.endsWith(".html") ||
    !rotateDownloads.htmlHasPacket ||
    !rotateDownloads.htmlIsV3
  ) {
    throw new Error("Rotated single downloads failed: " + JSON.stringify(rotateDownloads));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyHexA", "#112233");
    smoke.setValue("keyHexB", "#445566");
    smoke.setValue("keyHexC", "#778899");
    smoke.setValue("keyPassphrase", "rotated-pass-2");
    smoke.clickTab("decrypt");
    smoke.setValue("decryptInput", ${JSON.stringify(JSON.stringify(rotatedSingle, null, 2))});
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v3 secret"',
    "rotated single decryption",
    60000
  );
  transcript.push("rotate single v3 (new colors, old/new passphrases, JSON + HTML downloads) OK");

  // --- Rotate panel: batch envelope, change colors + passphrase, ZIP output.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "smoke-pass-1");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("rotate");
    smoke.setChecked("rotateChangeKey", true);
    smoke.setValue("rotateNewHexA", "#112233");
    smoke.setValue("rotateNewHexB", "#445566");
    smoke.setValue("rotateNewHexC", "#778899");
    smoke.setValue("rotateNewPassphrase", "rotated-batch-pass-3");
    smoke.setValue("rotateSource", ${JSON.stringify(JSON.stringify(batchEnvelope, null, 2))});
    document.getElementById("rotateRunBtn").click();
  })()`);
  await expectSuccess("rotateStatus", "batch rotate", 120000);
  const rotatedBatch = await cdp.evaluate('JSON.parse(document.getElementById("rotateOutput").value)');
  const batchRotateButtons = await cdp.evaluate(`(() => ({
    htmlDisabled: document.getElementById("rotateDownloadHtmlBtn").disabled,
    htmlHidden: document.getElementById("rotateDownloadHtmlBtn").classList.contains("hidden"),
    zipDisabled: document.getElementById("rotateDownloadZipBtn").disabled,
    jsonDisabled: document.getElementById("rotateDownloadJsonBtn").disabled,
    kind: document.getElementById("rotateKindLabel").textContent
  }))()`);
  if (
    Array.isArray(rotatedBatch) ||
    rotatedBatch.version !== "tri-color-cipher-batch/v3" ||
    rotatedBatch.itemCount !== 2 ||
    rotatedBatch.packets.length !== 2 ||
    !rotatedBatch.packets.every((packet) =>
      packet.version === "tri-color-cipher/v3" &&
      packet.kdf.name === "argon2id" &&
      packet.hasPassphrase === true
    ) ||
    !batchRotateButtons.htmlDisabled || !batchRotateButtons.htmlHidden ||
    batchRotateButtons.zipDisabled || batchRotateButtons.jsonDisabled
  ) {
    throw new Error("Unexpected rotated batch envelope or button state: " + JSON.stringify({ rotatedBatch, batchRotateButtons }).slice(0, 400));
  }
  const zipInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    document.getElementById("rotateDownloadZipBtn").click();
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const text = new TextDecoder("latin1").decode(bytes);
    return {
      name: smoke.lastDownload ? smoke.lastDownload.name : "",
      size: bytes.length,
      magic: String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]),
      envelopeEntries: (text.match(/batch-envelope\\.json/g) || []).length,
      htmlEntries: (text.match(/\\.html/g) || []).length
    };
  })()`);
  if (
    !zipInfo.name.endsWith(".zip") ||
    zipInfo.magic !== "PK\u0003\u0004" ||
    zipInfo.envelopeEntries !== 2 ||
    zipInfo.htmlEntries < 4
  ) {
    // Each ZIP entry name appears twice: once in the local file header, once in the central directory.
    throw new Error("Rotated batch ZIP is invalid: " + JSON.stringify(zipInfo));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyHexA", "#112233");
    smoke.setValue("keyHexB", "#445566");
    smoke.setValue("keyHexC", "#778899");
    smoke.setValue("keyPassphrase", "rotated-batch-pass-3");
    smoke.clickTab("decrypt");
    smoke.setValue("decryptInput", ${JSON.stringify(JSON.stringify(rotatedBatch, null, 2))});
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent.includes("first browser item") && document.getElementById("decryptOutput").textContent.includes("second browser item")',
    "rotated batch decryption",
    120000
  );
  transcript.push("rotate batch v3 (new colors + new passphrase, ZIP download, decrypted) OK");

  // --- Migrate semantics: v2 -> v3 with colors kept; shared passphrase/KDF carry over when the new passphrase is empty.
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    window.__smoke.legacyV2Packet = await core.encryptPacket("legacy v2 payload", "Legacy v2 Migrate", colors, { version: "v2" });
  })()`);
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "migrated-pass-4");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("rotate");
    smoke.setChecked("rotateChangeKey", false);
    smoke.setValue("rotateNewPassphrase", "");
    smoke.setValue("rotateSource", JSON.stringify(smoke.legacyV2Packet, null, 2));
    document.getElementById("rotateRunBtn").click();
  })()`);
  await expectSuccess("rotateStatus", "v2 migrate", 60000);
  const migratedV2 = await cdp.evaluate('JSON.parse(document.getElementById("rotateOutput").value)');
  const migrateUi = await cdp.evaluate(`(() => ({
    hidden: document.getElementById("rotateNewKeyFields").classList.contains("hidden"),
    disabled: ["rotateNewHexA", "rotateNewHexB", "rotateNewHexC"].every((id) => document.getElementById(id).disabled)
  }))()`);
  if (
    migratedV2.version !== "tri-color-cipher/v3" ||
    migratedV2.kdf.name !== "argon2id" ||
    migratedV2.hasPassphrase !== true ||
    migratedV2.title !== "Legacy v2 Migrate" ||
    !migrateUi.hidden || !migrateUi.disabled
  ) {
    throw new Error("Unexpected v2 migrate result: " + JSON.stringify({ migratedV2, migrateUi }).slice(0, 400));
  }
  await cdp.evaluate(`(() => {
    window.__smoke.clickTab("decrypt");
    window.__smoke.setValue("decryptInput", ${JSON.stringify(JSON.stringify(migratedV2, null, 2))});
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "legacy v2 payload"',
    "migrated v2 decryption",
    60000
  );
  transcript.push("migrate v2 -> v3 (colors kept, shared passphrase/KDF carried over) OK");

  // --- Multi-part batch rotate: 21 legacy v1 packets -> 2 v3 envelopes (JSON array + multi-part ZIP).
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    const packets = [];
    for (let i = 0; i < 21; i += 1) {
      packets.push(await core.encryptPacket("legacy rotate item " + i, "Legacy Rotate " + i, colors, { version: "v1" }));
    }
    window.__smoke.legacyArrayJson = JSON.stringify(packets);
  })()`);
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("rotate");
    smoke.setChecked("rotateChangeKey", true);
    smoke.setValue("rotateNewHexA", "#102030");
    smoke.setValue("rotateNewHexB", "#405060");
    smoke.setValue("rotateNewHexC", "#708090");
    smoke.setValue("rotateNewPassphrase", "rotated-legacy-pass-5");
    smoke.setValue("rotateSource", smoke.legacyArrayJson);
    document.getElementById("rotateRunBtn").click();
  })()`);
  await expectSuccess("rotateStatus", "legacy multi-part rotate", 240000);
  const multiPartInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const output = JSON.parse(document.getElementById("rotateOutput").value);
    document.getElementById("rotateDownloadZipBtn").click();
    const zipBytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const zipText = new TextDecoder("latin1").decode(zipBytes);
    const core = await import("./shared/tri-color-core.js");
    const newColors = ["#102030", "#405060", "#708090"];
    const samplePlain = await core.decryptPacket(output[1].packets[0], newColors, { passphrase: "rotated-legacy-pass-5" });
    return {
      isArray: Array.isArray(output),
      parts: output.length,
      itemCounts: output.map((envelope) => envelope.itemCount),
      allV3: output.every((envelope) =>
        envelope.version === "tri-color-cipher-batch/v3" &&
        envelope.packets.every((packet) =>
          packet.version === "tri-color-cipher/v3" &&
          packet.kdf.name === "argon2id" &&
          packet.hasPassphrase === true
        )
      ),
      zipName: smoke.lastDownload ? smoke.lastDownload.name : "",
      zipMagic: String.fromCharCode(zipBytes[0], zipBytes[1], zipBytes[2], zipBytes[3]),
      envelopeEntries: (zipText.match(/batch-envelope\\.json/g) || []).length,
      htmlEntries: (zipText.match(/\\.html/g) || []).length,
      samplePlain,
      htmlDisabled: document.getElementById("rotateDownloadHtmlBtn").disabled,
      htmlHidden: document.getElementById("rotateDownloadHtmlBtn").classList.contains("hidden")
    };
  })()`);
  if (
    !multiPartInfo.isArray ||
    multiPartInfo.parts !== 2 ||
    JSON.stringify(multiPartInfo.itemCounts) !== JSON.stringify([20, 1]) ||
    !multiPartInfo.allV3 ||
    !multiPartInfo.zipName.endsWith(".zip") ||
    multiPartInfo.zipMagic !== "PK\u0003\u0004" ||
    multiPartInfo.envelopeEntries !== 4 ||
    multiPartInfo.htmlEntries < 42 ||
    multiPartInfo.samplePlain !== "legacy rotate item 20" ||
    !multiPartInfo.htmlDisabled || !multiPartInfo.htmlHidden
  ) {
    throw new Error("Multi-part batch rotate failed: " + JSON.stringify(multiPartInfo).slice(0, 500));
  }
  transcript.push("multi-part rotate (21 legacy v1 packets -> 2 v3 envelopes, JSON array + ZIP with all parts) OK");

  if (cdp.pageErrors.length > 0) {
    throw new Error("Browser reported errors: " + cdp.pageErrors.join(" | "));
  }
  transcript.push("no page errors");
  console.log("Browser smoke passed:");
  for (const line of transcript) {
    console.log("  - " + line);
  }
} catch (error) {
  console.error("Browser smoke FAILED:", error.message);
  if (cdp) {
    try {
      const diagnostic = await cdp.evaluate(`({
        globalStatus: document.getElementById("globalStatus").textContent.slice(0, 160),
        singleStatus: document.getElementById("singleStatus").textContent.slice(0, 200),
        batchStatus: document.getElementById("batchStatus").textContent.slice(0, 200),
        decryptStatus: document.getElementById("decryptStatus").textContent.slice(0, 240),
        decryptTone: document.getElementById("decryptStatus").dataset.tone,
        decryptOutput: document.getElementById("decryptOutput").textContent.slice(0, 120),
        decryptHidden: document.getElementById("decryptOutput").classList.contains("hidden"),
        fileStatus: document.getElementById("fileStatus").textContent.slice(0, 240),
        fileTone: document.getElementById("fileStatus").dataset.tone,
        rotateStatus: document.getElementById("rotateStatus").textContent.slice(0, 240),
        rotateTone: document.getElementById("rotateStatus").dataset.tone,
        rotateOutputStart: document.getElementById("rotateOutput").value.slice(0, 80)
      })`);
      console.error("Diagnostic:", JSON.stringify(diagnostic));
    } catch (diagnosticError) {
      console.error("Diagnostic unavailable:", diagnosticError.message);
    }
  }
  console.error("Completed steps:", transcript.join("; ") || "(none)");
  process.exitCode = 1;
} finally {
  if (cdp) cdp.close();
  await stopProcess(browserProcess, "browser");
  await stopProcess(serverProcess, "server");
  if (profileDir) {
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
  }
}
