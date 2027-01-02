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
        // WebAuthn requires a valid RP ID domain: localhost works (127.0.0.1 is rejected
        // with "SecurityError: This is an invalid domain"). Chrome maps localhost to 127.0.0.1.
        resolve({ child, url: "http://localhost:" + match[1] + "/" });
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
      returnByValue: true,
      userGesture: true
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
    "--host-resolver-rules=MAP localhost 127.0.0.1",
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
  await cdp.send("WebAuthn.enable", { enableUI: false });
  const virtualAuthenticator = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      hasPrf: true
    }
  });
  if (!virtualAuthenticator || !virtualAuthenticator.authenticatorId) {
    throw new Error("Could not register the WebAuthn virtual authenticator.");
  }
  transcript.push("WebAuthn virtual authenticator (ctap2/internal, PRF enabled) attached to " + appUrl);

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
    const humanIds = [
      "cardLabel", "cardGenerateBtn", "cardPreview", "cardPreviewId", "cardPreviewLabel",
      "cardPreviewCode", "cardPreviewSwatches", "cardDownloadHtmlBtn", "cardDownloadJsonBtn",
      "cardCodeInput", "cardImportBtn", "cardFileInput", "cardVideo", "cardCanvas",
      "cardScanBtn", "cardScanStopBtn", "cardScanStatus", "cardStatus", "cardActiveInfo", "cardClearBtn",
      "singleHumanGate",
      "quorumParticipants", "quorumAddParticipantBtn", "quorumThreshold", "quorumTitle",
      "quorumPlain", "quorumRunBtn", "quorumStatus", "quorumOutput",
      "quorumDownloadJsonBtn", "quorumDownloadHtmlBtn",
      "quorumFileInput", "quorumFileRunBtn", "quorumFileStatus",
      "quorumDecryptSource", "quorumDecryptFile", "quorumParseBtn", "quorumDecryptMeta",
      "quorumDecryptRows", "quorumDecryptBtn", "quorumPasskeyDecryptBtn", "quorumPasskeyDecryptNote",
      "quorumDecryptStatus", "quorumDecryptOutput",
      "policyText", "policyTemplateBtn", "policyRunBtn", "policyStatus",
      "policyOutput", "policyDownloadJsonBtn", "policyDownloadHtmlBtn",
      "policyFileInput", "policyFileRunBtn", "policyFileStatus", "quorumPolicyFileInput"
    ].every((id) => !!document.getElementById(id));
    const v5Ids = [
      "singlePasskeyFields", "singlePasskeyGate", "singlePasskeyActions", "v5PasskeyDownloadBtn",
      "passkeyDecryptRow", "passkeyDecryptBtn", "passkeyDecryptNote",
      "fileHumanGate", "filePasskeyGate", "filePasskeyRow", "filePasskeyActions", "filePasskeyDownloadBtn"
    ].every((id) => !!document.getElementById(id));
    const v5Init = {
      singlePasskeyType: document.getElementById("singlePasskeyGate").type,
      singlePasskeyDisabled: document.getElementById("singlePasskeyGate").disabled,
      singlePasskeyHidden: document.getElementById("singlePasskeyFields").classList.contains("hidden"),
      singlePasskeyDownloadHidden: document.getElementById("singlePasskeyActions").classList.contains("hidden"),
      passkeyDecryptHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
      passkeyDecryptNoteHidden: document.getElementById("passkeyDecryptNote").classList.contains("hidden"),
      passkeyDecryptDisabled: document.getElementById("passkeyDecryptBtn").disabled,
      fileHumanGateType: document.getElementById("fileHumanGate").type,
      filePasskeyDisabled: document.getElementById("filePasskeyGate").disabled,
      filePasskeyRowDisabled: document.getElementById("filePasskeyRow").classList.contains("is-disabled"),
      filePasskeyDownloadHidden: document.getElementById("filePasskeyActions").classList.contains("hidden")
    };
    const v7Init = (() => {
      const text = document.getElementById("policyText");
      const output = document.getElementById("policyOutput");
      const card = document.querySelector(".policy-card");
      let defaultPolicy = null;
      try {
        defaultPolicy = JSON.parse(text.value);
      } catch (_) {}
      return {
        policyTextTag: text.tagName,
        defaultPolicyValid: Boolean(
          defaultPolicy &&
          defaultPolicy.schema === "prism-policy/v1" &&
          Array.isArray(defaultPolicy.clauses) &&
          defaultPolicy.clauses.length === 1 &&
          defaultPolicy.clauses[0].id === "quorum" &&
          defaultPolicy.clauses[0].threshold === 2 &&
          JSON.stringify(defaultPolicy.clauses[0].members) === JSON.stringify([1, 2])
        ),
        runLabel: document.getElementById("policyRunBtn").textContent,
        templateLabel: document.getElementById("policyTemplateBtn").textContent,
        outputReadonly: output.readOnly,
        outputEmpty: output.value === "",
        downloadsDisabled: document.getElementById("policyDownloadJsonBtn").disabled &&
          document.getElementById("policyDownloadHtmlBtn").disabled,
        hint: card && card.querySelector(".policy-hint") ? card.querySelector(".policy-hint").textContent : "",
        cardCopy: card ? card.textContent : ""
      };
    })();
    const v8Init = (() => {
      const card = document.querySelector(".policy-card");
      const input = document.getElementById("policyFileInput");
      const runBtn = document.getElementById("policyFileRunBtn");
      const status = document.getElementById("policyFileStatus");
      const decryptInput = document.getElementById("quorumPolicyFileInput");
      return {
        inputType: input ? input.type : "",
        runLabel: runBtn ? runBtn.textContent : "",
        status: status ? status.textContent : "",
        decryptAccept: decryptInput ? decryptInput.getAttribute("accept") : "",
        cardCopy: card ? card.textContent : ""
      };
    })();
    const v6Init = (() => {
      const card = document.querySelector(".human-grid .human-card:nth-child(2)");
      const input = document.getElementById("quorumFileInput");
      const runBtn = document.getElementById("quorumFileRunBtn");
      const status = document.getElementById("quorumFileStatus");
      const decryptLabel = document.querySelector('label[for="quorumPolicyFileInput"]');
      return {
        inputType: input ? input.type : "",
        runLabel: runBtn ? runBtn.textContent : "",
        status: status ? status.textContent : "",
        decryptLabel: decryptLabel ? decryptLabel.textContent : "",
        cardCopy: card ? card.textContent : ""
      };
    })();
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
      rotateFieldsDisabled: ["rotateNewHexA", "rotateNewHexB", "rotateNewHexC"].every((id) => document.getElementById(id).disabled),
      humanIds,
      humanPanel: !!document.querySelector('.mode-panel[data-panel="human"]'),
      jsQrLoaded: typeof window.jsQR === "function",
      quorumInitRows: document.querySelectorAll("#quorumParticipants .quorum-participant-row").length,
      quorumInitThreshold: document.getElementById("quorumThreshold").value,
      quorumInitMax: document.getElementById("quorumThreshold").max,
      quorumPasskeyInit: (() => {
        const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
        const boxes = rows.map((row) => row.querySelector(".quorum-participant-passkey"));
        const note = document.getElementById("quorumPasskeyDecryptNote");
        return {
          rows: rows.length,
          allCheckboxes: boxes.every((box) =>
            !!box &&
            box.type === "checkbox" &&
            !box.checked &&
            !!box.closest("label") &&
            /Passkey PRF/.test(box.closest("label").textContent) &&
            /v5/.test(box.closest("label").textContent)
          ),
          buttonHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
          buttonDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
          noteHidden: !!note && note.classList.contains("hidden")
        };
      })(),
      singleHumanGateType: document.getElementById("singleHumanGate").type,
      v5Ids,
      v5Init,
      v7Init,
      v8Init,
      v6Init
    };
  })()`);
  if (JSON.stringify(interactiveCheck.tabs) !== JSON.stringify(["single", "batch", "decrypt", "file", "rotate", "human"])) {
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
  if (!interactiveCheck.humanIds || !interactiveCheck.humanPanel) {
    throw new Error("Human Wall panel controls are missing.");
  }
  if (!interactiveCheck.jsQrLoaded) {
    throw new Error("jsQR classic script was not loaded before the app module.");
  }
  if (
    interactiveCheck.quorumInitRows !== 2 ||
    interactiveCheck.quorumInitThreshold !== "2" ||
    interactiveCheck.quorumInitMax !== "2" ||
    interactiveCheck.singleHumanGateType !== "checkbox"
  ) {
    throw new Error("Human Wall panel did not initialize as expected: " + JSON.stringify(interactiveCheck).slice(0, 400));
  }
  const quorumPasskeyInit = interactiveCheck.quorumPasskeyInit;
  if (
    !quorumPasskeyInit ||
    quorumPasskeyInit.rows !== 2 ||
    !quorumPasskeyInit.allCheckboxes ||
    !quorumPasskeyInit.buttonHidden ||
    !quorumPasskeyInit.buttonDisabled ||
    !quorumPasskeyInit.noteHidden
  ) {
    throw new Error("v5 quorum passkey controls did not initialize as expected: " + JSON.stringify(quorumPasskeyInit));
  }
  if (!interactiveCheck.v5Ids) {
    throw new Error("v5 passkey controls are missing from index.html.");
  }
  const v5Init = interactiveCheck.v5Init;
  if (
    v5Init.singlePasskeyType !== "checkbox" ||
    !v5Init.singlePasskeyDisabled ||
    !v5Init.singlePasskeyHidden ||
    !v5Init.singlePasskeyDownloadHidden ||
    !v5Init.passkeyDecryptHidden ||
    !v5Init.passkeyDecryptNoteHidden ||
    !v5Init.passkeyDecryptDisabled ||
    v5Init.fileHumanGateType !== "checkbox" ||
    !v5Init.filePasskeyDisabled ||
    !v5Init.filePasskeyRowDisabled ||
    !v5Init.filePasskeyDownloadHidden
  ) {
    throw new Error("v5 passkey controls did not start disabled/hidden: " + JSON.stringify(v5Init));
  }
  const v7Init = interactiveCheck.v7Init;
  if (
    !v7Init || v7Init.policyTextTag !== "TEXTAREA" || !v7Init.defaultPolicyValid ||
    !/v7/.test(v7Init.runLabel) || !/策略|棱镜|条款/.test(v7Init.runLabel) ||
    !/模板/.test(v7Init.templateLabel) ||
    !v7Init.outputReadonly || !v7Init.outputEmpty || !v7Init.downloadsDisabled ||
    !/当前生效/.test(v7Init.hint) || !/Passkey/.test(v7Init.hint) ||
    !/prism-policy\/v1/.test(v7Init.cardCopy) || !/OR/.test(v7Init.cardCopy) ||
    !/8 个条款/.test(v7Init.cardCopy) || !/64 个成员槽位/.test(v7Init.cardCopy) ||
    !/16 位人类/.test(v7Init.cardCopy) || !/v6/.test(v7Init.cardCopy) ||
    !/审计/.test(v7Init.cardCopy) || !/重复/.test(v7Init.cardCopy)
  ) {
    throw new Error("v7 Prism Policy controls/copy did not initialize as expected: " + JSON.stringify(v7Init).slice(0, 700));
  }
  const v8Init = interactiveCheck.v8Init;
  if (
    !v8Init || v8Init.inputType !== "file" ||
    !/v8/.test(v8Init.runLabel) || !/策略流|文件/.test(v8Init.runLabel) ||
    !/v8/.test(v8Init.status) || !/尚未生成/.test(v8Init.status) ||
    !/\.pseal/.test(v8Init.decryptAccept) ||
    !/tri-color-file\/v8/.test(v8Init.cardCopy) ||
    !/64 KiB/.test(v8Init.cardCopy) || !/16 KiB/.test(v8Init.cardCopy) ||
    !/1 MiB/.test(v8Init.cardCopy) || !/16 GiB/.test(v8Init.cardCopy) ||
    !/16,384/.test(v8Init.cardCopy) || !/OR/.test(v8Init.cardCopy) ||
    !/元数据/.test(v8Init.cardCopy) || !/文件名/.test(v8Init.cardCopy) ||
    !/无 JSON\/HTML 导出|没有 JSON\/HTML 导出/.test(v8Init.cardCopy) ||
    !/v6/.test(v8Init.cardCopy) || !/审计/.test(v8Init.cardCopy) ||
    !/Passkey/.test(v8Init.cardCopy)
  ) {
    throw new Error("v8 Prism Policy Stream controls/copy did not initialize as expected: " + JSON.stringify(v8Init).slice(0, 700));
  }
  const v6Init = interactiveCheck.v6Init;
  if (
    !v6Init || v6Init.inputType !== "file" ||
    !/v6/.test(v6Init.runLabel) || !/阈值流|文件/.test(v6Init.runLabel) ||
    !/v6/.test(v6Init.status) || !/尚未生成/.test(v6Init.status) ||
    !/导入 v6 阈值流 \/ v8 策略流 \.pseal 文件/.test(v6Init.decryptLabel) ||
    !/tri-color-file\/v6/.test(v6Init.cardCopy) || !/PRISMSEALFILEv6/.test(v6Init.cardCopy) ||
    !/1 MiB/.test(v6Init.cardCopy) || !/64 KiB/.test(v6Init.cardCopy) ||
    !/16 KiB/.test(v6Init.cardCopy) || !/16 GiB/.test(v6Init.cardCopy) ||
    !/16,384/.test(v6Init.cardCopy) || !/至少 2 位/.test(v6Init.cardCopy) ||
    !/无 JSON\/HTML 导出|没有 JSON\/HTML 导出/.test(v6Init.cardCopy) ||
    !/当前生效/.test(v6Init.cardCopy) || !/Passkey/.test(v6Init.cardCopy) ||
    /仅由 CLI|仅 CLI \/ core|CLI\/core only|CLI \/ core only|不在工作台|not in the workbench UI/i.test(v6Init.cardCopy)
  ) {
    throw new Error("v6 Quorum Stream controls/copy did not initialize as expected: " + JSON.stringify(v6Init).slice(0, 900));
  }
  transcript.push("tabs " + interactiveCheck.tabs.join(",") + "; v3 batch label, passphrase/KDF controls, rotate panel and Human Wall panel present; v5 passkey controls (single/file/quorum) present and initially gated; v7 Prism Policy composer present (valid default policy, template/run/download controls, limits + no-audit copy); v8 Prism Policy Stream controls present (policyFileInput/policyFileRunBtn/policyFileStatus/quorumPolicyFileInput, 64 KiB header + 16 KiB encrypted metadata + 1 MiB/16 GiB/16,384 chunk + no-export copy); v6 Quorum Stream controls present (quorumFileInput/quorumFileRunBtn/quorumFileStatus, tri-color-file/v6 magic + 1 MiB/64 KiB/16 KiB/16 GiB/16,384 copy, shared import label); jsQR loaded");

  // --- v9.1 "Prism Atelier" design contract: slim topbar, editorial hero with prism art
  // and live preview card, three how-to steps, collapsed spec details, and a strict
  // visible-copy budget (the page should read as a calm, usage-first atelier).
  const designCheck = await cdp.evaluate(`(() => {
    const heroTitle = (document.querySelector(".hero-title")?.innerText || "").replace(/\\s+/g, "");
    const steps = [...document.querySelectorAll("#how-to .step-card")];
    const navLinks = [...document.querySelectorAll(".topbar a[href^='#']")].map((a) => a.getAttribute("href"));
    const visibleText = document.body.innerText || "";
    const visibleCjk = (visibleText.match(/[\\u4e00-\\u9fff]/g) || []).length;
    const specDetails = [...document.querySelectorAll("details.spec-details")];
    return {
      heroTitle,
      heroEyebrow: document.querySelector(".hero-eyebrow")?.textContent || "",
      heroCtas: [...document.querySelectorAll(".hero-actions a")].map((a) => a.textContent.trim()),
      trustChips: [...document.querySelectorAll(".trust-chips li")].map((li) => li.textContent.trim()),
      steps: steps.map((step) => ({
        num: step.querySelector(".step-num")?.textContent.trim() || "",
        title: step.querySelector("h3")?.textContent.trim() || "",
        paragraph: step.querySelector("p")?.textContent.trim() || "",
        text: step.textContent
      })),
      navLinks,
      prismSvg: !!document.querySelector("svg.prism-art"),
      previewInHero: !!document.querySelector(".hero #previewPanel"),
      githubLink: !!document.querySelector('.topbar a[href*="github.com"]'),
      footerLinks: [...document.querySelectorAll("#boundary .footer-links a")].map((a) => a.getAttribute("href")),
      boundaryDetails: document.querySelectorAll("#boundary details.spec-details").length,
      detailsCount: specDetails.length,
      allDetailsClosed: specDetails.every((details) => !details.open),
      visibleTextLength: visibleText.length,
      visibleCjk,
      previewTitle: document.getElementById("previewTitle").textContent,
      previewSummary: document.getElementById("previewSummary").textContent,
      globalStatus: document.getElementById("globalStatus").textContent
    };
  })()`);
  if (
    !designCheck.heroTitle.includes("三色为钥") ||
    !designCheck.heroTitle.includes("人为闸") ||
    !designCheck.heroTitle.includes("光为证") ||
    !/LOCAL-ONLY ENCRYPTION WORKBENCH/.test(designCheck.heroEyebrow) ||
    designCheck.heroCtas.length !== 2 ||
    !designCheck.heroCtas.some((label) => /开始使用/.test(label)) ||
    designCheck.trustChips.length !== 3 ||
    !designCheck.trustChips.some((label) => label.includes("本地计算")) ||
    !designCheck.trustChips.some((label) => label.includes("零上传")) ||
    !designCheck.trustChips.some((label) => label.includes("零账户"))
  ) {
    throw new Error("v9.1 hero design is incomplete: " + JSON.stringify(designCheck).slice(0, 600));
  }
  if (
    designCheck.steps.length !== 3 ||
    designCheck.steps.map((step) => step.num).join(",") !== "01,02,03" ||
    !designCheck.steps.every((step) => step.title.length > 0 && step.paragraph.length >= 6) ||
    !designCheck.steps[0].paragraph.includes("颜色") ||
    !designCheck.steps[1].paragraph.includes("文件") ||
    !designCheck.steps[2].paragraph.includes("密文")
  ) {
    throw new Error("v9.1 how-to steps are incomplete: " + JSON.stringify(designCheck.steps).slice(0, 400));
  }
  if (
    !designCheck.navLinks.includes("#how-to") ||
    !designCheck.navLinks.includes("#workbench") ||
    !designCheck.navLinks.includes("#boundary") ||
    !designCheck.githubLink ||
    !designCheck.prismSvg ||
    !designCheck.previewInHero
  ) {
    throw new Error("v9.1 topbar/hero anchors or visuals are missing: " + JSON.stringify(designCheck).slice(0, 600));
  }
  if (
    designCheck.boundaryDetails !== 1 ||
    designCheck.detailsCount !== 10 ||
    !designCheck.allDetailsClosed ||
    designCheck.footerLinks.length !== 4
  ) {
    throw new Error("v9.1 collapsed spec details / footer links are missing: " + JSON.stringify(designCheck).slice(0, 600));
  }
  if (designCheck.visibleTextLength > 1100 || designCheck.visibleCjk > 380) {
    throw new Error(
      "v9.1 visible copy budget exceeded (want <= 1100 chars / <= 380 CJK): " +
      designCheck.visibleTextLength + " chars / " + designCheck.visibleCjk + " CJK"
    );
  }
  transcript.push(
    "v9.1 Prism Atelier design: hero motif + prism SVG + live preview card, 3 how-to steps, topbar anchors, " +
    designCheck.detailsCount + " collapsed spec details, visible copy " + designCheck.visibleTextLength +
    " chars / " + designCheck.visibleCjk + " CJK at initial load"
  );

  // Intercept downloads (capture Blob objects and anchor names instead of writing files).
  await cdp.evaluate(`(() => {
    window.__smoke = { blobs: [], lastBlob: null, lastDownload: null };
    window.__smoke.defaultPolicyText = document.getElementById("policyText").value;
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
    // Count WebAuthn PRF assertion requests so 0-PRF clauses can be verified directly.
    const originalCredentialGet = navigator.credentials.get;
    const boundCredentialGet = originalCredentialGet.bind(navigator.credentials);
    window.__smoke.passkeyGetCount = 0;
    try {
      navigator.credentials.get = function (...args) {
        window.__smoke.passkeyGetCount += 1;
        return boundCredentialGet(...args);
      };
    } catch (_) {}
    window.__smoke.credentialGetWrapped = navigator.credentials.get !== originalCredentialGet;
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

  // --- v4 Human Wall: Prism Card lifecycle, v4 single-card, k-of-n quorum, and v4 scope limits.
  const humanInit = await cdp.evaluate(`(() => {
    window.__smoke.clickTab("human");
    return {
      active: document.querySelector('.mode-panel[data-panel="human"]').classList.contains("is-active"),
      rows: document.querySelectorAll("#quorumParticipants .quorum-participant-row").length,
      threshold: document.getElementById("quorumThreshold").value,
      thresholdMax: document.getElementById("quorumThreshold").max
    };
  })()`);
  if (!humanInit.active || humanInit.rows !== 2 || humanInit.threshold !== "2" || humanInit.thresholdMax !== "2") {
    throw new Error("Human panel did not activate: " + JSON.stringify(humanInit));
  }

  const cards = [];
  for (let index = 0; index < 3; index += 1) {
    const cardLabel = "Smoke Card " + (index + 1);
    await cdp.evaluate(`(() => {
      const smoke = window.__smoke;
      smoke.setValue("cardLabel", ${JSON.stringify(cardLabel)});
      document.getElementById("cardGenerateBtn").click();
    })()`);
    await expectSuccess("cardStatus", "Prism Card generation " + (index + 1), 30000);
    const cardInfo = await cdp.evaluate(`(() => {
      const preview = document.getElementById("cardPreview");
      const swatches = [...document.querySelectorAll("#cardPreviewSwatches .card-swatch")];
      const activeInfo = document.getElementById("cardActiveInfo");
      const previewId = document.getElementById("cardPreviewId").textContent.trim();
      return {
        hidden: preview.classList.contains("hidden"),
        code: document.getElementById("cardPreviewCode").textContent.trim(),
        id: previewId,
        label: document.getElementById("cardPreviewLabel").textContent.trim(),
        swatchCount: swatches.length,
        swatchesOk: swatches.every((el) => /^#[0-9A-F]{6}$/.test(el.dataset.hex || "") && el.textContent.trim().length > 0),
        activeHasId: activeInfo.textContent.includes(previewId),
        miniSwatches: activeInfo.querySelectorAll(".mini-swatch").length,
        htmlDisabled: document.getElementById("cardDownloadHtmlBtn").disabled,
        jsonDisabled: document.getElementById("cardDownloadJsonBtn").disabled,
        clearDisabled: document.getElementById("cardClearBtn").disabled
      };
    })()`);
    if (
      cardInfo.hidden ||
      !/^PSPC1(?:-[0-9A-Z]{4}){9}$/.test(cardInfo.code) ||
      !/^PC-[0-9A-F]{8}$/.test(cardInfo.id) ||
      cardInfo.label !== cardLabel ||
      cardInfo.swatchCount !== 12 ||
      !cardInfo.swatchesOk ||
      !cardInfo.activeHasId ||
      cardInfo.miniSwatches !== 12 ||
      cardInfo.htmlDisabled ||
      cardInfo.jsonDisabled ||
      cardInfo.clearDisabled
    ) {
      throw new Error("Unexpected generated Prism Card UI: " + JSON.stringify(cardInfo).slice(0, 500));
    }
    cards.push(cardInfo);
  }
  if (new Set(cards.map((card) => card.code)).size !== 3 || new Set(cards.map((card) => card.id)).size !== 3) {
    throw new Error("Generated Prism Cards are not unique.");
  }

  await cdp.evaluate('document.getElementById("cardDownloadHtmlBtn").click()');
  await expectSuccess("cardStatus", "Prism Card HTML download", 30000);
  const cardHtmlDownload = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const html = await smoke.lastBlob.text();
    return {
      name: smoke.lastDownload ? smoke.lastDownload.name : "",
      hasCode: html.includes(${JSON.stringify(cards[2].code)}),
      hasQrSvg: html.includes("<svg"),
      hasTitle: html.includes("Prism Card"),
      hasPrintRule: html.includes("@media print"),
      status: document.getElementById("cardStatus").textContent
    };
  })()`);
  if (
    !cardHtmlDownload.name.endsWith(".html") ||
    !cardHtmlDownload.hasCode ||
    !cardHtmlDownload.hasQrSvg ||
    !cardHtmlDownload.hasTitle ||
    !cardHtmlDownload.hasPrintRule ||
    !/secret|offline/i.test(cardHtmlDownload.status)
  ) {
    throw new Error("Prism Card HTML download failed: " + JSON.stringify(cardHtmlDownload).slice(0, 500));
  }

  await cdp.evaluate('document.getElementById("cardDownloadJsonBtn").click()');
  const cardJsonDownload = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const card = JSON.parse(await smoke.lastBlob.text());
    return {
      name: smoke.lastDownload ? smoke.lastDownload.name : "",
      code: card.code,
      id: card.id,
      label: card.label,
      schema: card.schema,
      swatches: Array.isArray(card.swatches) ? card.swatches.length : 0,
      status: document.getElementById("cardStatus").textContent
    };
  })()`);
  if (
    !cardJsonDownload.name.endsWith(".json") ||
    cardJsonDownload.code !== cards[2].code ||
    cardJsonDownload.id !== cards[2].id ||
    cardJsonDownload.label !== cards[2].label ||
    cardJsonDownload.schema !== "prism-card/v1" ||
    cardJsonDownload.swatches !== 12 ||
    !/contains the secret card code/i.test(cardJsonDownload.status)
  ) {
    throw new Error("Prism Card JSON download failed: " + JSON.stringify(cardJsonDownload).slice(0, 500));
  }

  // Card file import from JSON.
  await cdp.evaluate(`(() => {
    const file = new File([JSON.stringify({ label: ${JSON.stringify(cards[1].label)}, code: ${JSON.stringify(cards[1].code)} })], "smoke-card-2.json", { type: "application/json" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("cardFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await expectSuccess("cardStatus", "Prism Card file import", 30000);
  const cardFileImport = await cdp.evaluate(`(() => ({
    code: document.getElementById("cardPreviewCode").textContent.trim(),
    label: document.getElementById("cardPreviewLabel").textContent.trim(),
    id: document.getElementById("cardPreviewId").textContent.trim()
  }))()`);
  if (cardFileImport.code !== cards[1].code || cardFileImport.label !== cards[1].label || cardFileImport.id !== cards[1].id) {
    throw new Error("Card file import did not activate the card: " + JSON.stringify(cardFileImport));
  }

  // Manual card import (lowercase, hyphens stripped) normalizes the code.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(cards[0].code.toLowerCase().replace(/-/g, ""))});
    document.getElementById("cardImportBtn").click();
  })()`);
  await expectSuccess("cardStatus", "Prism Card manual import", 30000);
  const cardManualImport = await cdp.evaluate(`(() => ({
    code: document.getElementById("cardPreviewCode").textContent.trim(),
    id: document.getElementById("cardPreviewId").textContent.trim(),
    activeText: document.getElementById("cardActiveInfo").textContent,
    inputValue: document.getElementById("cardCodeInput").value
  }))()`);
  if (
    cardManualImport.code !== cards[0].code ||
    cardManualImport.id !== cards[0].id ||
    !cardManualImport.activeText.includes(cards[0].id) ||
    cardManualImport.inputValue !== cards[0].code
  ) {
    throw new Error("Manual Prism Card import failed: " + JSON.stringify(cardManualImport));
  }

  // Invalid card code must be rejected and keep the previous active card.
  const badCardCode = cards[0].code.slice(0, -1) + (cards[0].code.endsWith("A") ? "B" : "A");
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(badCardCode)});
    document.getElementById("cardImportBtn").click();
  })()`);
  await cdp.waitFor('document.getElementById("cardStatus").dataset.tone === "danger"', "invalid Prism Card rejection", 15000);
  const cardReject = await cdp.evaluate(`(() => ({
    status: document.getElementById("cardStatus").textContent,
    code: document.getElementById("cardPreviewCode").textContent.trim(),
    activeId: document.getElementById("cardPreviewId").textContent.trim()
  }))()`);
  if (!/checksum mismatch/i.test(cardReject.status) || cardReject.code !== cards[0].code || cardReject.activeId !== cards[0].id) {
    throw new Error("Invalid Prism Card import was not rejected cleanly: " + JSON.stringify(cardReject));
  }
  transcript.push("Human Wall panel init OK; 3 Prism Cards generated, HTML/JSON downloads, file+manual import and checksum rejection OK");

  // --- v4 single-card Human Wall.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "human-pass-1");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("single");
    smoke.setChecked("singleHumanGate", true);
    smoke.setValue("singleTitle", "Smoke v4 Human Wall");
    smoke.setValue("singlePlain", "浏览器冒烟测试 · v4 human wall secret");
    document.getElementById("singleEncryptBtn").click();
  })()`);
  await expectSuccess("singleStatus", "v4 single-card encryption", 60000);
  const v4SingleInfo = await cdp.evaluate(`(() => {
    const packet = JSON.parse(document.getElementById("singlePacketOutput").value);
    return {
      packet,
      serialized: document.getElementById("singlePacketOutput").value,
      status: document.getElementById("singleStatus").textContent,
      buttonLabel: document.getElementById("singleEncryptBtn").textContent
    };
  })()`);
  const v4Single = v4SingleInfo.packet;
  if (
    v4Single.version !== "tri-color-cipher/v4" ||
    !v4Single.gate ||
    v4Single.gate.schema !== "prism-seal-human-gate/v1" ||
    v4Single.gate.threshold !== 1 ||
    v4Single.gate.total !== 1 ||
    v4Single.gate.shares.length !== 1 ||
    v4Single.gate.shares[0].label !== "Human 1" ||
    v4Single.gate.shares[0].hasPassphrase !== true ||
    v4Single.gate.shares[0].kdf.name !== "argon2id" ||
    v4SingleInfo.serialized.includes("浏览器冒烟测试 · v4 human wall secret") ||
    v4SingleInfo.serialized.includes(cards[0].code) ||
    !/v4 Human Wall/i.test(v4SingleInfo.status) ||
    !v4SingleInfo.status.includes(cards[0].id) ||
    !/v4/.test(v4SingleInfo.buttonLabel)
  ) {
    throw new Error("Unexpected v4 single-card packet: " + JSON.stringify(v4SingleInfo).slice(0, 600));
  }

  await cdp.evaluate(`(() => {
    window.__smoke.clickTab("decrypt");
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v4 human wall secret"',
    "v4 single-card decryption",
    60000
  );
  const v4SingleDecryptStatus = await cdp.evaluate('document.getElementById("decryptStatus").textContent');
  if (!/v4 Human Wall/i.test(v4SingleDecryptStatus) || !v4SingleDecryptStatus.includes(cards[0].id)) {
    throw new Error("Unexpected v4 single-card decrypt status: " + v4SingleDecryptStatus);
  }

  // Missing card.
  await cdp.evaluate(`(() => {
    document.getElementById("cardClearBtn").click();
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger" && /Prism Card is required/.test(document.getElementById("decryptStatus").textContent)',
    "v4 single-card missing Prism Card rejection",
    30000
  );
  const clearedCard = await cdp.evaluate(`(() => ({
    previewHidden: document.getElementById("cardPreview").classList.contains("hidden"),
    activeText: document.getElementById("cardActiveInfo").textContent,
    clearDisabled: document.getElementById("cardClearBtn").disabled,
    downloadDisabled: document.getElementById("cardDownloadHtmlBtn").disabled
  }))()`);
  if (!clearedCard.previewHidden || clearedCard.activeText.includes("PC-") || !clearedCard.clearDisabled || !clearedCard.downloadDisabled) {
    throw new Error("Card clear did not reset the active card UI: " + JSON.stringify(clearedCard));
  }

  // Wrong card.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(cards[1].code)});
    document.getElementById("cardImportBtn").click();
  })()`);
  await expectSuccess("cardStatus", "wrong-card import for rejection test", 30000);
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger" && /Check that the three colors, passphrase, and Prism Card match/.test(document.getElementById("decryptStatus").textContent)',
    "v4 single-card wrong Prism Card rejection",
    60000
  );

  // Restore the correct card and decrypt again.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(cards[0].code)});
    document.getElementById("cardImportBtn").click();
  })()`);
  await expectSuccess("cardStatus", "restore active Prism Card", 30000);
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v4 human wall secret"',
    "v4 single-card decryption after restoring card",
    60000
  );

  const v4SingleHtml = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("single");
    document.getElementById("singleDownloadPageBtn").click();
    const html = await smoke.lastBlob.text();
    return {
      name: smoke.lastDownload ? smoke.lastDownload.name : "",
      hasShareIndex: html.includes('data-share-index="1"'),
      hasV4Banner: html.includes("PrismSeal Export Page · Human Wall v4"),
      hasPacketScript: html.includes("tri-color-cipher/v4"),
      hasPlain: html.includes("浏览器冒烟测试 · v4 human wall secret"),
      hasCardCode: html.includes(${JSON.stringify(cards[0].code)}),
      status: document.getElementById("singleStatus").textContent
    };
  })()`);
  if (
    !v4SingleHtml.name.endsWith(".html") ||
    !v4SingleHtml.hasShareIndex ||
    !v4SingleHtml.hasV4Banner ||
    !v4SingleHtml.hasPacketScript ||
    v4SingleHtml.hasPlain ||
    v4SingleHtml.hasCardCode ||
    !/Prism Card/i.test(v4SingleHtml.status)
  ) {
    throw new Error("v4 single HTML export is invalid: " + JSON.stringify(v4SingleHtml).slice(0, 500));
  }
  transcript.push("v4 single-card encrypt/decrypt OK; missing/wrong Prism Card rejected; v4 HTML export includes data-share-index");

  // --- v4 k-of-n quorum encrypt (2 of 3).
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    smoke.setValue("quorumTitle", "Smoke Quorum 2 of 3");
    smoke.setValue("quorumPlain", "浏览器冒烟测试 · v4 quorum secret");
    document.getElementById("quorumAddParticipantBtn").click();
  })()`);
  const quorumUiBefore = await cdp.evaluate(`(() => ({
    rows: document.querySelectorAll("#quorumParticipants .quorum-participant-row").length,
    max: document.getElementById("quorumThreshold").max,
    value: document.getElementById("quorumThreshold").value
  }))()`);
  if (quorumUiBefore.rows !== 3 || quorumUiBefore.max !== "3" || quorumUiBefore.value !== "2") {
    throw new Error("Quorum participant row add / threshold max failed: " + JSON.stringify(quorumUiBefore));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    const specs = [
      { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", card: ${JSON.stringify(cards[0].code)} },
      { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", card: ${JSON.stringify(cards[1].code)} },
      { label: "Carol", colors: ["#102030", "#405060", "#708090"], passphrase: "quorum-pass-3", card: ${JSON.stringify(cards[2].code)} }
    ];
    rows.forEach((row, index) => {
      const spec = specs[index];
      row.querySelector(".quorum-label").value = spec.label;
      [...row.querySelectorAll(".quorum-color")].forEach((input, colorIndex) => {
        input.value = spec.colors[colorIndex];
      });
      row.querySelector(".quorum-passphrase").value = spec.passphrase;
      row.querySelector(".quorum-card-code").value = spec.card;
    });
    smoke.setValue("quorumThreshold", "2");
    document.getElementById("quorumRunBtn").click();
  })()`);
  await expectSuccess("quorumStatus", "v4 quorum encryption", 180000);
  const quorumInfo = await cdp.evaluate(`(() => {
    const packet = JSON.parse(document.getElementById("quorumOutput").value);
    window.__smoke.quorumJson = document.getElementById("quorumOutput").value;
    return {
      packet,
      serialized: document.getElementById("quorumOutput").value,
      status: document.getElementById("quorumStatus").textContent,
      decryptRows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
      decryptMeta: document.getElementById("quorumDecryptMeta").textContent,
      passkeyBoxes: [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")]
        .map((row) => row.querySelector(".quorum-participant-passkey").checked),
      passkeyDecryptHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyDecryptDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
      jsonDisabled: document.getElementById("quorumDownloadJsonBtn").disabled,
      htmlDisabled: document.getElementById("quorumDownloadHtmlBtn").disabled
    };
  })()`);
  const quorumPacket = quorumInfo.packet;
  if (
    quorumPacket.version !== "tri-color-cipher/v4" ||
    quorumPacket.gate.threshold !== 2 ||
    quorumPacket.gate.total !== 3 ||
    quorumPacket.gate.shares.length !== 3 ||
    JSON.stringify(quorumPacket.gate.shares.map((share) => share.label)) !== JSON.stringify(["Alice", "Bob", "Carol"]) ||
    !quorumPacket.gate.shares.every((share) => share.kdf.name === "argon2id") ||
    JSON.stringify(quorumPacket.gate.shares.map((share) => share.hasPassphrase)) !== JSON.stringify([true, false, true]) ||
    quorumInfo.serialized.includes("浏览器冒烟测试 · v4 quorum secret") ||
    quorumInfo.serialized.includes(cards[0].code) ||
    !quorumInfo.status.includes("2 of 3 shares required") ||
    !quorumInfo.status.includes("Alice, Bob, Carol") ||
    quorumInfo.decryptRows !== 3 ||
    !quorumInfo.decryptMeta.includes("2 of 3 shares required") ||
    !quorumInfo.passkeyBoxes.every((checked) => checked === false) ||
    !quorumInfo.passkeyDecryptHidden ||
    !quorumInfo.passkeyDecryptDisabled ||
    quorumInfo.jsonDisabled ||
    quorumInfo.htmlDisabled
  ) {
    throw new Error("Unexpected v4 quorum packet/UI state: " + JSON.stringify(quorumInfo).slice(0, 700));
  }

  await cdp.evaluate('document.getElementById("quorumDownloadJsonBtn").click()');
  const quorumJsonDownload = await cdp.evaluate(`(async () => ({
    name: window.__smoke.lastDownload ? window.__smoke.lastDownload.name : "",
    matches: (await window.__smoke.lastBlob.text()) === document.getElementById("quorumOutput").value
  }))()`);
  if (!quorumJsonDownload.name.endsWith(".json") || !quorumJsonDownload.matches) {
    throw new Error("Quorum JSON download failed: " + JSON.stringify(quorumJsonDownload));
  }
  await cdp.evaluate('document.getElementById("quorumDownloadHtmlBtn").click()');
  const quorumHtmlDownload = await cdp.evaluate(`(async () => {
    const html = await window.__smoke.lastBlob.text();
    return {
      name: window.__smoke.lastDownload ? window.__smoke.lastDownload.name : "",
      shareRows: (html.match(/data-share-index=/g) || []).length,
      hasThreshold: html.includes("2 of 3 humans required"),
      hasV4Banner: html.includes("PrismSeal Export Page · Human Wall v4"),
      hasPlain: html.includes("浏览器冒烟测试 · v4 quorum secret"),
      hasCardCode: html.includes(${JSON.stringify(cards[0].code)}) || html.includes(${JSON.stringify(cards[1].code)}) || html.includes(${JSON.stringify(cards[2].code)})
    };
  })()`);
  if (
    !quorumHtmlDownload.name.endsWith(".html") ||
    quorumHtmlDownload.shareRows !== 3 ||
    !quorumHtmlDownload.hasThreshold ||
    !quorumHtmlDownload.hasV4Banner ||
    quorumHtmlDownload.hasPlain ||
    quorumHtmlDownload.hasCardCode
  ) {
    throw new Error("v4 quorum HTML export is invalid: " + JSON.stringify(quorumHtmlDownload).slice(0, 500));
  }

  // Parse the quorum packet through #quorumParseBtn and verify rendered share rows.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("quorumDecryptSource", smoke.quorumJson);
    document.getElementById("quorumParseBtn").click();
  })()`);
  const quorumParsed = await cdp.evaluate(`(() => ({
    tone: document.getElementById("quorumDecryptMeta").dataset.tone,
    meta: document.getElementById("quorumDecryptMeta").textContent,
    rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
    labels: [...document.querySelectorAll("#quorumDecryptRows .share-head strong")].map((el) => el.textContent),
    buttonDisabled: document.getElementById("quorumDecryptBtn").disabled,
    rowsOk: [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")].every((row) =>
      row.querySelectorAll(".quorum-share-color").length === 3 &&
      !!row.querySelector(".quorum-share-passphrase") &&
      !!row.querySelector(".quorum-share-card") &&
      !!row.querySelector(".quorum-fill-current-card")
    )
  }))()`);
  if (
    quorumParsed.tone !== "success" ||
    quorumParsed.rows !== 3 ||
    JSON.stringify(quorumParsed.labels) !== JSON.stringify(["Alice", "Bob", "Carol"]) ||
    !quorumParsed.rowsOk ||
    quorumParsed.buttonDisabled ||
    !quorumParsed.meta.includes("Fill at least 2 complete share row(s)")
  ) {
    throw new Error("Quorum decrypt rows were not rendered correctly: " + JSON.stringify(quorumParsed).slice(0, 500));
  }

  // Decrypt with shares 1 and 3 (share 1 card filled via "填入当前卡").
  const quorumFill = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row1 = byIndex.get("1");
    const row3 = byIndex.get("3");
    const setColors = (row, colors) => {
      [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => { input.value = colors[index]; });
    };
    setColors(row1, ["#FF0033", "#00C853", "#2979FF"]);
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-fill-current-card").click();
    setColors(row3, ["#102030", "#405060", "#708090"]);
    row3.querySelector(".quorum-share-passphrase").value = "quorum-pass-3";
    row3.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[2].code)};
    return { row1Card: row1.querySelector(".quorum-share-card").value };
  })()`);
  if (quorumFill.row1Card !== cards[0].code) {
    throw new Error("'填入当前卡' did not fill the active Prism Card: " + JSON.stringify(quorumFill));
  }
  await cdp.evaluate('document.getElementById("quorumDecryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "浏览器冒烟测试 · v4 quorum secret"',
    "v4 quorum decryption with 2 of 3 shares",
    120000
  );
  const quorumDecryptOk = await cdp.evaluate('document.getElementById("quorumDecryptStatus").textContent');
  if (!/Human gate cleared/.test(quorumDecryptOk) || !/2 of 3 required/.test(quorumDecryptOk) || !/2 share row\(s\) submitted/.test(quorumDecryptOk)) {
    throw new Error("Unexpected quorum decrypt status: " + quorumDecryptOk);
  }

  // Only one valid share must be rejected.
  await cdp.evaluate(`(() => {
    const row3 = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")].find((row) => row.dataset.shareIndex === "3");
    row3.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    document.getElementById("quorumDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "danger" && /Not enough valid human shares/.test(document.getElementById("quorumDecryptStatus").textContent)',
    "v4 quorum insufficient share rejection",
    120000
  );
  const quorumInsufficient = await cdp.evaluate(`(() => ({
    status: document.getElementById("quorumDecryptStatus").textContent,
    output: document.getElementById("quorumDecryptOutput").value
  }))()`);
  if (quorumInsufficient.output !== "" || !/2 of 3 required/.test(quorumInsufficient.status)) {
    throw new Error("Insufficient quorum shares were not rejected cleanly: " + JSON.stringify(quorumInsufficient));
  }

  // The generic decrypt panel must route v4 quorum packets to the Human Wall panel.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("decrypt");
    smoke.setValue("decryptInput", smoke.quorumJson);
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger" && /multi-human quorum packet/.test(document.getElementById("decryptStatus").textContent) && /quorum decrypt section/.test(document.getElementById("decryptStatus").textContent)',
    "v4 quorum packet routed from decrypt panel",
    30000
  );
  transcript.push("v4 quorum 2-of-3 encrypt (Argon2id, 3 cards) OK; decrypt with 2 shares OK; 1 share rejected; JSON/HTML exports valid; decrypt panel routes quorum packets");

  // --- v4 scope limits: batch stays v3 with the single gate checked; rotate rejects v4.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("batch");
    smoke.setValue("batchTitlePrefix", "Smoke v3 Batch (human gate checked)");
    smoke.setValue("batchLines", "One | batch item stays v3 while the single human gate is checked");
    document.getElementById("batchEncryptBtn").click();
  })()`);
  await expectSuccess("batchStatus", "batch v3 encryption with single human gate checked", 120000);
  const batchLimit = await cdp.evaluate(`(() => {
    const envelope = JSON.parse(document.getElementById("batchPacketOutput").value);
    return {
      version: envelope.version,
      packetVersions: envelope.packets.map((packet) => packet.version),
      gateChecked: document.getElementById("singleHumanGate").checked
    };
  })()`);
  if (
    !batchLimit.gateChecked ||
    batchLimit.version !== "tri-color-cipher-batch/v3" ||
    !batchLimit.packetVersions.every((version) => version === "tri-color-cipher/v3")
  ) {
    throw new Error("Batch mode must remain v3 even when the single v4 gate is checked: " + JSON.stringify(batchLimit));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("rotate");
    smoke.setValue("rotateSource", smoke.quorumJson);
    document.getElementById("rotateRunBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("rotateStatus").dataset.tone === "danger" && document.getElementById("rotateStatus").textContent.includes("not supported by migrate/rotate")',
    "v4 packet rejected by migrate/rotate",
    30000
  );
  transcript.push("v4 scope: batch stays v3 with single gate checked, and migrate/rotate rejects v4 packets OK");

  // --- v5 Human Wall 2.0: real WebAuthn PRF through the CDP virtual authenticator.
  const v5Ui = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("single");
    smoke.setChecked("singleHumanGate", false);
    const passkeyDisabledWhenOff = document.getElementById("singlePasskeyGate").disabled;
    const fieldsHiddenWhenOff = document.getElementById("singlePasskeyFields").classList.contains("hidden");
    const checkedAfterOff = document.getElementById("singlePasskeyGate").checked;
    smoke.setChecked("singleHumanGate", true);
    const passkeyEnabled = !document.getElementById("singlePasskeyGate").disabled;
    const fieldsVisible = !document.getElementById("singlePasskeyFields").classList.contains("hidden");
    smoke.setChecked("singlePasskeyGate", true);
    return {
      passkeyDisabledWhenOff,
      fieldsHiddenWhenOff,
      checkedAfterOff,
      passkeyEnabled,
      fieldsVisible,
      passkeyChecked: document.getElementById("singlePasskeyGate").checked,
      buttonLabel: document.getElementById("singleEncryptBtn").textContent,
      passkeyRowLabel: document.getElementById("singlePasskeyGate").closest("label").textContent,
      passkeyNote: document.querySelector("#singlePasskeyFields .passkey-note").textContent,
      filePasskeyDisabled: document.getElementById("filePasskeyGate").disabled,
      filePasskeyChecked: document.getElementById("filePasskeyGate").checked,
      passkeyDownloadHidden: document.getElementById("singlePasskeyActions").classList.contains("hidden"),
      passkeyDecryptHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden")
    };
  })()`);
  if (
    !v5Ui.passkeyDisabledWhenOff || !v5Ui.fieldsHiddenWhenOff || v5Ui.checkedAfterOff ||
    !v5Ui.passkeyEnabled || !v5Ui.fieldsVisible || !v5Ui.passkeyChecked ||
    !/v5/.test(v5Ui.buttonLabel) || !/Passkey/i.test(v5Ui.buttonLabel) ||
    !/WebAuthn PRF/i.test(v5Ui.passkeyRowLabel) || !/Prism Card/i.test(v5Ui.passkeyRowLabel) ||
    !/WebAuthn/.test(v5Ui.passkeyNote) || !/rpId|RP ID/i.test(v5Ui.passkeyNote) ||
    !v5Ui.filePasskeyDisabled || v5Ui.filePasskeyChecked ||
    !v5Ui.passkeyDownloadHidden || !v5Ui.passkeyDecryptHidden
  ) {
    throw new Error("v5 passkey controls did not toggle as expected: " + JSON.stringify(v5Ui).slice(0, 600));
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "v5-pass-1");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("single");
    smoke.setChecked("singleHumanGate", true);
    smoke.setChecked("singlePasskeyGate", true);
    smoke.setValue("singleTitle", "Smoke v5 Passkey Single");
    smoke.setValue("singlePlain", "浏览器冒烟测试 · v5 passkey secret");
    document.getElementById("singleEncryptBtn").click();
  })()`);
  await expectSuccess("singleStatus", "v5 single passkey encryption", 120000);
  const v5SingleInfo = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const packet = JSON.parse(document.getElementById("singlePacketOutput").value);
    return {
      packet,
      serialized: document.getElementById("singlePacketOutput").value,
      status: document.getElementById("singleStatus").textContent,
      buttonLabel: document.getElementById("singleEncryptBtn").textContent,
      decryptInputMatches: document.getElementById("decryptInput").value === document.getElementById("singlePacketOutput").value,
      passkeyRowVisible: !document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
      passkeyNote: document.getElementById("passkeyDecryptNote").textContent,
      passkeyNoteDanger: document.getElementById("passkeyDecryptNote").classList.contains("is-danger"),
      passkeyButtonDisabled: document.getElementById("passkeyDecryptBtn").disabled,
      downloadVisible: !document.getElementById("singlePasskeyActions").classList.contains("hidden"),
      downloadDisabled: document.getElementById("v5PasskeyDownloadBtn").disabled
    };
  })()`);
  const v5Single = v5SingleInfo.packet;
  const v5Share = v5Single.gate && v5Single.gate.shares ? v5Single.gate.shares[0] : {};
  if (
    v5Single.version !== "tri-color-cipher/v5" ||
    !v5Single.gate ||
    v5Single.gate.schema !== "prism-seal-human-gate/v2" ||
    v5Single.gate.threshold !== 1 ||
    v5Single.gate.total !== 1 ||
    v5Single.gate.shares.length !== 1 ||
    !v5Share.passkey ||
    !/^[A-Za-z0-9_-]{8,1366}$/.test(v5Share.passkey.credentialId || "") ||
    v5Share.passkey.rpId !== "localhost" ||
    !v5Share.passkey.salt ||
    v5Share.kdf.name !== "argon2id" ||
    v5Share.hasPassphrase !== true ||
    v5SingleInfo.serialized.includes("浏览器冒烟测试 · v5 passkey secret") ||
    v5SingleInfo.serialized.includes("v5-pass-1") ||
    v5SingleInfo.serialized.includes(cards[0].code) ||
    !/v5/.test(v5SingleInfo.status) || !/passkey/i.test(v5SingleInfo.status) ||
    !v5SingleInfo.status.includes(cards[0].id) ||
    !v5SingleInfo.decryptInputMatches ||
    !v5SingleInfo.passkeyRowVisible || v5SingleInfo.passkeyNoteDanger || v5SingleInfo.passkeyButtonDisabled ||
    !/passkey/i.test(v5SingleInfo.passkeyNote) || !/localhost/.test(v5SingleInfo.passkeyNote) ||
    !v5SingleInfo.downloadVisible || v5SingleInfo.downloadDisabled ||
    !/v5/.test(v5SingleInfo.buttonLabel) || !/Passkey/i.test(v5SingleInfo.buttonLabel)
  ) {
    throw new Error("Unexpected v5 single passkey packet/UI: " + JSON.stringify(v5SingleInfo).slice(0, 900));
  }

  await cdp.evaluate('document.getElementById("v5PasskeyDownloadBtn").click()');
  const v5PasskeyFile = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const parsed = JSON.parse(await smoke.lastBlob.text());
    return {
      parsed,
      name: smoke.lastDownload ? smoke.lastDownload.name : "",
      status: document.getElementById("singleStatus").textContent,
      saltBytes: atob(parsed.salt).length,
      prfBytes: atob(parsed.prf).length
    };
  })()`);
  if (
    !v5PasskeyFile.name.endsWith(".json") ||
    Object.keys(v5PasskeyFile.parsed).sort().join(",") !== "credentialId,prf,rpId,salt" ||
    v5PasskeyFile.parsed.credentialId !== v5Share.passkey.credentialId ||
    v5PasskeyFile.parsed.salt !== v5Share.passkey.salt ||
    v5PasskeyFile.parsed.rpId !== "localhost" ||
    v5PasskeyFile.saltBytes !== 32 ||
    v5PasskeyFile.prfBytes !== 32 ||
    !/WARNING/.test(v5PasskeyFile.status) || !/PRF secret/i.test(v5PasskeyFile.status) ||
    v5SingleInfo.serialized.includes(v5PasskeyFile.parsed.prf)
  ) {
    throw new Error("v5 passkey JSON download invalid: " + JSON.stringify(v5PasskeyFile).slice(0, 600));
  }
  const v5Auto = await cdp.evaluate(`(async () => {
    window.__smoke.clickTab("decrypt");
    document.getElementById("decryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const s = document.getElementById("decryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      outputHidden: document.getElementById("decryptOutput").classList.contains("hidden"),
      buttonVisible: !document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
      buttonDisabled: document.getElementById("passkeyDecryptBtn").disabled
    };
  })()`);
  if (
    v5Auto.tone !== "" || !/Passkey verification required/.test(v5Auto.text) ||
    !/使用 Passkey 验证并解密/.test(v5Auto.text) ||
    !v5Auto.outputHidden || !v5Auto.buttonVisible || v5Auto.buttonDisabled
  ) {
    throw new Error("Auto-decrypt of a v5 passkey packet did not prompt cleanly: " + JSON.stringify(v5Auto).slice(0, 500));
  }

  await cdp.evaluate('document.getElementById("passkeyDecryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v5 passkey secret"',
    "v5 single passkey decryption via WebAuthn",
    120000
  );
  const v5DecryptStatus = await cdp.evaluate('document.getElementById("decryptStatus").textContent');
  if (
    !/v5/.test(v5DecryptStatus) || !/WebAuthn PRF verified/.test(v5DecryptStatus) ||
    !v5DecryptStatus.includes(cards[0].id)
  ) {
    throw new Error("Unexpected v5 passkey decrypt status: " + v5DecryptStatus);
  }

  // Missing Prism Card must be rejected before any WebAuthn ceremony starts.
  await cdp.evaluate(`(() => {
    document.getElementById("cardClearBtn").click();
    document.getElementById("passkeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger" && /Prism Card is required/.test(document.getElementById("decryptStatus").textContent)',
    "v5 single passkey missing Prism Card rejection",
    30000
  );
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(cards[0].code)});
    document.getElementById("cardImportBtn").click();
  })()`);
  await expectSuccess("cardStatus", "restore Prism Card after missing-card v5 test", 30000);

  // A passkey bound to another origin (rpId example.test) must fail with clear origin guidance.
  const foreignCredentialId = Buffer.from("foreign-origin-credential").toString("base64url");
  const foreignSalt = Buffer.alloc(32, 5).toString("base64");
  const foreignPrf = Buffer.alloc(32, 6).toString("base64");
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    window.__smoke.foreignOriginJson = JSON.stringify(await core.encryptPacket("foreign-origin secret", "Foreign Origin v5", colors, {
      version: "v5",
      cardCode: ${JSON.stringify(cards[0].code)},
      passphrase: "v5-pass-1",
      kdf: "pbkdf2",
      iterations: 600000,
      passkey: {
        credentialId: ${JSON.stringify(foreignCredentialId)},
        salt: ${JSON.stringify(foreignSalt)},
        rpId: "example.test",
        prf: ${JSON.stringify(foreignPrf)}
      }
    }), null, 2);
  })()`);
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("decryptInput", smoke.foreignOriginJson);
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger" && /Passkey origin mismatch/.test(document.getElementById("decryptStatus").textContent) && document.getElementById("decryptStatus").textContent.includes("example.test") && document.getElementById("decryptStatus").textContent.includes("localhost")',
    "v5 passkey origin mismatch rejection",
    30000
  );
  const v5ForeignUi = await cdp.evaluate(`(() => {
    const note = document.getElementById("passkeyDecryptNote");
    return {
      note: note.textContent,
      noteVisible: !note.classList.contains("hidden"),
      noteDanger: note.classList.contains("is-danger"),
      buttonVisible: !document.getElementById("passkeyDecryptRow").classList.contains("hidden")
    };
  })()`);
  if (
    !v5ForeignUi.noteVisible || !v5ForeignUi.noteDanger || !v5ForeignUi.buttonVisible ||
    !/Origin mismatch/.test(v5ForeignUi.note) || !/example\.test/.test(v5ForeignUi.note)
  ) {
    throw new Error("Origin mismatch note was not shown clearly: " + JSON.stringify(v5ForeignUi).slice(0, 500));
  }
  await cdp.evaluate('document.getElementById("passkeyDecryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "danger" && /Passkey decryption failed: Passkey origin mismatch/.test(document.getElementById("decryptStatus").textContent) && document.getElementById("decryptStatus").textContent.includes("example.test")',
    "v5 passkey button origin mismatch rejection",
    30000
  );

  // The passkey button stays hidden for v4 and for v5 packets without a passkey.
  await cdp.evaluate(`(() => {
    window.__smoke.setValue("decryptInput", ${JSON.stringify(JSON.stringify(v5Single, null, 2))});
  })()`);
  const v5Restored = await cdp.evaluate(`(() => ({
    buttonVisible: !document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
    noteDanger: document.getElementById("passkeyDecryptNote").classList.contains("is-danger"),
    noteHidden: document.getElementById("passkeyDecryptNote").classList.contains("hidden")
  }))()`);
  if (!v5Restored.buttonVisible || v5Restored.noteDanger || v5Restored.noteHidden) {
    throw new Error("v5 passkey decrypt controls were not restored: " + JSON.stringify(v5Restored));
  }
  await cdp.evaluate(`(() => {
    window.__smoke.setValue("decryptInput", ${JSON.stringify(JSON.stringify(v4Single, null, 2))});
  })()`);
  const v4PasskeyHidden = await cdp.evaluate(`(() => ({
    rowHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
    noteHidden: document.getElementById("passkeyDecryptNote").classList.contains("hidden"),
    buttonDisabled: document.getElementById("passkeyDecryptBtn").disabled
  }))()`);
  if (!v4PasskeyHidden.rowHidden || !v4PasskeyHidden.noteHidden || !v4PasskeyHidden.buttonDisabled) {
    throw new Error("Passkey controls must stay hidden for v4 packets: " + JSON.stringify(v4PasskeyHidden));
  }

  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    const smoke = window.__smoke;
    smoke.v5CardOnly = await core.encryptPacket("v5 card only secret", "V5 Card Only", colors, {
      version: "v5",
      cardCode: ${JSON.stringify(cards[0].code)},
      passphrase: "v5-pass-1",
      kdf: "pbkdf2",
      iterations: 600000
    });
    smoke.setValue("decryptInput", JSON.stringify(smoke.v5CardOnly, null, 2));
  })()`);
  const v5CardOnlyUi = await cdp.evaluate(`(() => ({
    rowHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
    noteHidden: document.getElementById("passkeyDecryptNote").classList.contains("hidden")
  }))()`);
  if (!v5CardOnlyUi.rowHidden || !v5CardOnlyUi.noteHidden) {
    throw new Error("v5 card-only packets without a passkey must not show the passkey button: " + JSON.stringify(v5CardOnlyUi));
  }
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "v5 card only secret" && /v5 Human Wall 2.0 packet decrypted successfully/.test(document.getElementById("decryptStatus").textContent)',
    "v5 card-only packet decryption",
    60000
  );

  // Re-run the passkey assertion on the real v5 packet.
  await cdp.evaluate(`(() => {
    window.__smoke.setValue("decryptInput", ${JSON.stringify(JSON.stringify(v5Single, null, 2))});
  })()`);
  await cdp.evaluate('document.getElementById("passkeyDecryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptStatus").dataset.tone === "success" && document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v5 passkey secret"',
    "v5 single passkey re-decryption",
    120000
  );

  transcript.push("v5 single passkey packet (real WebAuthn PRF create+get) encrypt/decrypt OK; passkey JSON download OK; missing Prism Card, origin mismatch and v4/v5-card-only button states OK");

  // --- v5 k-of-n quorum with real WebAuthn Passkey PRF (mixed passkey/card-only shares).
  // Clear the active Prism Card first: quorum encryption uses per-participant card codes and must not depend on it.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    document.getElementById("cardClearBtn").click();
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "");
    smoke.setValue("quorumTitle", "Smoke v5 Quorum 2 of 3");
    smoke.setValue("quorumPlain", "浏览器冒烟测试 · v5 quorum secret");
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length < 3) {
      document.getElementById("quorumAddParticipantBtn").click();
    }
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length > 3) {
      const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
      rows[rows.length - 1].querySelector(".quorum-remove-participant").click();
    }
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    const specs = [
      { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", card: ${JSON.stringify(cards[0].code)}, passkey: true },
      { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", card: ${JSON.stringify(cards[1].code)}, passkey: false },
      { label: "Carol", colors: ["#102030", "#405060", "#708090"], passphrase: "quorum-pass-3", card: ${JSON.stringify(cards[2].code)}, passkey: false }
    ];
    rows.forEach((row, index) => {
      const spec = specs[index];
      row.querySelector(".quorum-label").value = spec.label;
      [...row.querySelectorAll(".quorum-color")].forEach((input, colorIndex) => {
        input.value = spec.colors[colorIndex];
      });
      row.querySelector(".quorum-passphrase").value = spec.passphrase;
      row.querySelector(".quorum-card-code").value = spec.card;
      const box = row.querySelector(".quorum-participant-passkey");
      box.checked = spec.passkey;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    });
    smoke.setValue("quorumThreshold", "2");
    window.__smoke.quorumEncryptUi = {
      rowCount: rows.length,
      thresholdMax: document.getElementById("quorumThreshold").max,
      rowPasskeyBoxes: rows.map((row) => {
        const box = row.querySelector(".quorum-participant-passkey");
        return {
          checked: box.checked,
          type: box.type,
          label: box.closest("label").textContent.trim()
        };
      }),
      cardActive: document.getElementById("cardActiveInfo").textContent,
      runButtonLabel: document.getElementById("quorumRunBtn").textContent
    };
    document.getElementById("quorumRunBtn").click();
  })()`);
  const v5QuorumEncryptUi = await cdp.evaluate("window.__smoke.quorumEncryptUi");
  if (
    v5QuorumEncryptUi.rowCount !== 3 ||
    v5QuorumEncryptUi.thresholdMax !== "3" ||
    !v5QuorumEncryptUi.rowPasskeyBoxes[0].checked ||
    v5QuorumEncryptUi.rowPasskeyBoxes[1].checked ||
    v5QuorumEncryptUi.rowPasskeyBoxes[2].checked ||
    !v5QuorumEncryptUi.rowPasskeyBoxes.every((box) =>
      box.type === "checkbox" && /Passkey PRF/.test(box.label) && /v5/.test(box.label)) ||
    !/v4\/v5/.test(v5QuorumEncryptUi.runButtonLabel) ||
    !/尚未载入|cleared|No active/i.test(v5QuorumEncryptUi.cardActive)
  ) {
    throw new Error("v5 quorum participant UI did not initialize: " + JSON.stringify(v5QuorumEncryptUi));
  }
  await expectSuccess("quorumStatus", "v5 quorum encryption with real WebAuthn PRF", 240000);
  const v5QuorumInfo = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const packet = JSON.parse(document.getElementById("quorumOutput").value);
    smoke.v5QuorumJson = document.getElementById("quorumOutput").value;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      packet,
      serialized: document.getElementById("quorumOutput").value,
      status: document.getElementById("quorumStatus").textContent,
      decryptRows: rows.length,
      decryptMeta: document.getElementById("quorumDecryptMeta").textContent,
      shareMeta: rows.map((row) => row.querySelector(".share-head-meta").textContent),
      shareNotes: rows.map((row) => {
        const note = row.querySelector(".quorum-share-passkey-note");
        return note ? note.textContent : "";
      }),
      passkeyRowFlags: rows.map((row) => row.dataset.passkeyRequired),
      passkeyRowClasses: rows.map((row) => row.classList.contains("quorum-passkey-share")),
      quorumDecryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
      passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      passkeyNote: document.getElementById("quorumPasskeyDecryptNote").textContent,
      jsonDisabled: document.getElementById("quorumDownloadJsonBtn").disabled,
      htmlDisabled: document.getElementById("quorumDownloadHtmlBtn").disabled
    };
  })()`);
  const v5QuorumPacket = v5QuorumInfo.packet;
  const v5QuorumPasskeyShares = v5QuorumPacket.gate.shares.filter((share) => share.passkey);
  const v5QuorumPasskey = v5QuorumPacket.gate.shares[0].passkey;
  if (
    v5QuorumPacket.version !== "tri-color-cipher/v5" ||
    !v5QuorumPacket.gate ||
    v5QuorumPacket.gate.schema !== "prism-seal-human-gate/v2" ||
    v5QuorumPacket.gate.threshold !== 2 ||
    v5QuorumPacket.gate.total !== 3 ||
    v5QuorumPacket.gate.shares.length !== 3 ||
    JSON.stringify(v5QuorumPacket.gate.shares.map((share) => share.label)) !== JSON.stringify(["Alice", "Bob", "Carol"]) ||
    !v5QuorumPacket.gate.shares.every((share) => share.kdf.name === "argon2id") ||
    JSON.stringify(v5QuorumPacket.gate.shares.map((share) => share.hasPassphrase)) !== JSON.stringify([true, false, true]) ||
    v5QuorumPasskeyShares.length !== 1 ||
    v5QuorumPacket.gate.shares[0].passkey === null ||
    v5QuorumPacket.gate.shares[1].passkey !== null ||
    v5QuorumPacket.gate.shares[2].passkey !== null ||
    !v5QuorumPasskey ||
    Object.keys(v5QuorumPasskey).sort().join(",") !== "credentialId,rpId,salt" ||
    !/^[A-Za-z0-9_-]{8,1366}$/.test(v5QuorumPasskey.credentialId || "") ||
    v5QuorumPasskey.rpId !== "localhost" ||
    v5QuorumPasskey.salt.length !== 44 ||
    typeof v5QuorumPasskey.prf !== "undefined" ||
    v5QuorumInfo.serialized.includes("浏览器冒烟测试 · v5 quorum secret") ||
    v5QuorumInfo.serialized.includes("quorum-pass-1") ||
    v5QuorumInfo.serialized.includes(cards[0].code) ||
    !/v5/.test(v5QuorumInfo.status) || !/2 of 3 shares required/.test(v5QuorumInfo.status) ||
    !/Argon2id/i.test(v5QuorumInfo.status) || !/Alice/.test(v5QuorumInfo.status) ||
    !/passkey/i.test(v5QuorumInfo.status) || !/localhost/.test(v5QuorumInfo.status) ||
    v5QuorumInfo.decryptRows !== 3 ||
    !/Parsed v5 human-wall quorum packet/.test(v5QuorumInfo.decryptMeta) ||
    !/2 of 3 shares required/.test(v5QuorumInfo.decryptMeta) ||
    !/passkey PRF required for 1 share/.test(v5QuorumInfo.decryptMeta) ||
    !/需要 Passkey PRF/.test(v5QuorumInfo.shareMeta[0]) ||
    !/无需 Passkey/.test(v5QuorumInfo.shareMeta[1]) ||
    !v5QuorumInfo.shareNotes[0].includes(v5QuorumPasskey.credentialId) ||
    !/localhost/.test(v5QuorumInfo.shareNotes[0]) ||
    v5QuorumInfo.shareNotes[1] !== "" || v5QuorumInfo.shareNotes[2] !== "" ||
    JSON.stringify(v5QuorumInfo.passkeyRowFlags) !== JSON.stringify(["true", "false", "false"]) ||
    JSON.stringify(v5QuorumInfo.passkeyRowClasses) !== JSON.stringify([true, false, false]) ||
    v5QuorumInfo.quorumDecryptDisabled ||
    v5QuorumInfo.passkeyBtnHidden ||
    v5QuorumInfo.passkeyBtnDisabled ||
    v5QuorumInfo.passkeyNoteHidden ||
    !/Alice/.test(v5QuorumInfo.passkeyNote) || !/localhost/.test(v5QuorumInfo.passkeyNote) ||
    v5QuorumInfo.jsonDisabled || v5QuorumInfo.htmlDisabled
  ) {
    throw new Error("Unexpected v5 quorum packet/UI state: " + JSON.stringify(v5QuorumInfo).slice(0, 1200));
  }

  await cdp.evaluate('document.getElementById("quorumDownloadJsonBtn").click()');
  const v5QuorumJsonDownload = await cdp.evaluate(`(async () => ({
    name: window.__smoke.lastDownload ? window.__smoke.lastDownload.name : "",
    matches: (await window.__smoke.lastBlob.text()) === document.getElementById("quorumOutput").value
  }))()`);
  if (!v5QuorumJsonDownload.name.endsWith(".json") || !v5QuorumJsonDownload.matches) {
    throw new Error("v5 quorum JSON download failed: " + JSON.stringify(v5QuorumJsonDownload));
  }
  await cdp.evaluate('document.getElementById("quorumDownloadHtmlBtn").click()');
  const v5QuorumHtmlDownload = await cdp.evaluate(`(async () => {
    const html = await window.__smoke.lastBlob.text();
    return {
      name: window.__smoke.lastDownload ? window.__smoke.lastDownload.name : "",
      shareRows: (html.match(/data-share-index=/g) || []).length,
      passkeyTrueRows: (html.match(/data-passkey="true"/g) || []).length,
      passkeyFalseRows: (html.match(/data-passkey="false"/g) || []).length,
      hasThreshold: html.includes("2 of 3 humans · 1 passkey share(s)"),
      hasV5Banner: html.includes("PrismSeal Export Page · Human Wall v5"),
      hasPrfInput: html.includes('class="share-prf"') && html.includes("Passkey PRF output for Alice"),
      hasCredential: html.includes(${JSON.stringify(v5QuorumPasskey.credentialId)}),
      hasPlain: html.includes("浏览器冒烟测试 · v5 quorum secret"),
      hasCardCode: html.includes(${JSON.stringify(cards[0].code)}) || html.includes(${JSON.stringify(cards[1].code)}) || html.includes(${JSON.stringify(cards[2].code)}),
      hasPassphrase: html.includes("quorum-pass-1") || html.includes("quorum-pass-3"),
      status: document.getElementById("quorumStatus").textContent
    };
  })()`);
  if (
    !v5QuorumHtmlDownload.name.endsWith(".html") ||
    v5QuorumHtmlDownload.shareRows !== 3 ||
    v5QuorumHtmlDownload.passkeyTrueRows !== 1 ||
    v5QuorumHtmlDownload.passkeyFalseRows !== 2 ||
    !v5QuorumHtmlDownload.hasThreshold ||
    !v5QuorumHtmlDownload.hasV5Banner ||
    !v5QuorumHtmlDownload.hasPrfInput ||
    !v5QuorumHtmlDownload.hasCredential ||
    v5QuorumHtmlDownload.hasPlain ||
    v5QuorumHtmlDownload.hasCardCode ||
    v5QuorumHtmlDownload.hasPassphrase ||
    !/v5/.test(v5QuorumHtmlDownload.status) || !/PRF/i.test(v5QuorumHtmlDownload.status)
  ) {
    throw new Error("v5 quorum HTML export is invalid: " + JSON.stringify(v5QuorumHtmlDownload).slice(0, 700));
  }

  // Fill share 1 (passkey) + share 2 (card-only). The normal decrypt button must prompt cleanly.
  const v5QuorumFill = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const setColors = (row, colors) => {
      [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => { input.value = colors[index]; });
    };
    const row1 = byIndex.get("1");
    const row2 = byIndex.get("2");
    setColors(row1, ["#FF0033", "#00C853", "#2979FF"]);
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    setColors(row2, ["#112233", "#445566", "#778899"]);
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    return { rows: rows.length };
  })()`);
  if (v5QuorumFill.rows !== 3) {
    throw new Error("v5 quorum decrypt rows were not rendered: " + JSON.stringify(v5QuorumFill));
  }
  const v5QuorumNeutral = await cdp.evaluate(`(async () => {
    document.getElementById("quorumDecryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      output: document.getElementById("quorumDecryptOutput").value
    };
  })()`);
  if (
    v5QuorumNeutral.tone !== "" ||
    !/Passkey verification available/.test(v5QuorumNeutral.text) ||
    !/使用 Passkey PRF 验证并解密/.test(v5QuorumNeutral.text) ||
    !/Nothing was decrypted/.test(v5QuorumNeutral.text) ||
    v5QuorumNeutral.output !== ""
  ) {
    throw new Error("v5 quorum auto decrypt did not prompt cleanly: " + JSON.stringify(v5QuorumNeutral).slice(0, 600));
  }
  await cdp.evaluate('document.getElementById("quorumPasskeyDecryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "浏览器冒烟测试 · v5 quorum secret"',
    "v5 quorum decryption with passkey + non-passkey shares",
    180000
  );
  const v5QuorumDecryptOk = await cdp.evaluate(`(() => ({
    status: document.getElementById("quorumDecryptStatus").textContent,
    quorumDisabled: document.getElementById("quorumDecryptBtn").disabled,
    passkeyDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
    output: document.getElementById("quorumDecryptOutput").value
  }))()`);
  if (
    !/Human gate cleared\. v5 quorum packet decrypted/.test(v5QuorumDecryptOk.status) ||
    !/2 of 3 required/.test(v5QuorumDecryptOk.status) ||
    !/2 share row\(s\) submitted/.test(v5QuorumDecryptOk.status) ||
    !/1 passkey PRF verified/.test(v5QuorumDecryptOk.status) ||
    v5QuorumDecryptOk.quorumDisabled ||
    v5QuorumDecryptOk.passkeyDisabled
  ) {
    throw new Error("Unexpected v5 quorum decrypt status/controls: " + JSON.stringify(v5QuorumDecryptOk).slice(0, 700));
  }

  // Only the two card-only shares (2 + 3) meet the threshold: no WebAuthn prompt, zero passkey PRFs acquired.
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row1 = byIndex.get("1");
    row1.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row1.querySelector(".quorum-share-passphrase").value = "";
    row1.querySelector(".quorum-share-card").value = "";
    const row3 = byIndex.get("3");
    [...row3.querySelectorAll(".quorum-share-color")].forEach((input, index) => {
      input.value = ["#102030", "#405060", "#708090"][index];
    });
    row3.querySelector(".quorum-share-passphrase").value = "quorum-pass-3";
    row3.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[2].code)};
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "浏览器冒烟测试 · v5 quorum secret"',
    "v5 quorum decryption with non-passkey shares only",
    120000
  );
  const v5QuorumNoPasskeyStatus = await cdp.evaluate('document.getElementById("quorumDecryptStatus").textContent');
  if (
    !/v5 quorum packet decrypted/.test(v5QuorumNoPasskeyStatus) ||
    !/2 share row\(s\) submitted/.test(v5QuorumNoPasskeyStatus) ||
    !/0 passkey PRF verified/.test(v5QuorumNoPasskeyStatus)
  ) {
    throw new Error("v5 quorum non-passkey-only decrypt status was unexpected: " + v5QuorumNoPasskeyStatus);
  }

  // Only the passkey row (1 of 2 required) must be rejected after acquiring its PRF.
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row1 = byIndex.get("1");
    [...row1.querySelectorAll(".quorum-share-color")].forEach((input, index) => {
      input.value = ["#FF0033", "#00C853", "#2979FF"][index];
    });
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    const row2 = byIndex.get("2");
    row2.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row2.querySelector(".quorum-share-card").value = "";
    const row3 = byIndex.get("3");
    row3.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row3.querySelector(".quorum-share-passphrase").value = "";
    row3.querySelector(".quorum-share-card").value = "";
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "danger" && /Not enough valid human shares/.test(document.getElementById("quorumDecryptStatus").textContent)',
    "v5 quorum insufficient share rejection",
    120000
  );
  const v5QuorumInsufficient = await cdp.evaluate(`(() => ({
    status: document.getElementById("quorumDecryptStatus").textContent,
    output: document.getElementById("quorumDecryptOutput").value
  }))()`);
  if (v5QuorumInsufficient.output !== "" || !/2 of 3 required/.test(v5QuorumInsufficient.status)) {
    throw new Error("v5 quorum insufficient shares were not rejected cleanly: " + JSON.stringify(v5QuorumInsufficient));
  }

  // The generic decrypt panel must route v5 quorum packets (including passkey shares) to the Human Wall panel.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("decrypt");
    smoke.setValue("decryptInput", smoke.v5QuorumJson);
  })()`);
  await sleep(350);
  const v5QuorumRouteNote = await cdp.evaluate(`(() => ({
    rowHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
    noteHidden: document.getElementById("passkeyDecryptNote").classList.contains("hidden"),
    note: document.getElementById("passkeyDecryptNote").textContent
  }))()`);
  if (
    !v5QuorumRouteNote.rowHidden || v5QuorumRouteNote.noteHidden ||
    !/v5 multi-human quorum packet/.test(v5QuorumRouteNote.note) ||
    !/Human Wall/.test(v5QuorumRouteNote.note) ||
    !/使用 Passkey PRF 验证并解密/.test(v5QuorumRouteNote.note) ||
    /--credential-file/.test(v5QuorumRouteNote.note)
  ) {
    throw new Error("v5 quorum decrypt-panel note was not updated: " + JSON.stringify(v5QuorumRouteNote).slice(0, 600));
  }
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    '(() => { const s = document.getElementById("decryptStatus"); const t = s.textContent; return s.dataset.tone === "danger" && /v5 multi-human quorum packet/.test(t) && /quorum decrypt section/.test(t) && /使用 Passkey PRF 验证并解密/.test(t); })()',
    "v5 quorum packet routed from decrypt panel",
    30000
  );
  const v5QuorumRouted = await cdp.evaluate(`(() => ({
    rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
    meta: document.getElementById("quorumDecryptMeta").textContent,
    passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
    passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
    quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled
  }))()`);
  if (
    v5QuorumRouted.rows !== 3 ||
    !/Parsed v5 human-wall quorum packet/.test(v5QuorumRouted.meta) ||
    v5QuorumRouted.passkeyBtnHidden || v5QuorumRouted.passkeyBtnDisabled ||
    v5QuorumRouted.quorumBtnDisabled
  ) {
    throw new Error("v5 quorum packet was not routed into the Human Wall decrypt panel: " + JSON.stringify(v5QuorumRouted));
  }

  // v5 quorum packet without any passkey share: ordinary human-share decrypt works unchanged (no Passkey button).
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    const other = ["#112233", "#445566", "#778899"];
    window.__smoke.v5QuorumNoPasskeyJson = JSON.stringify(await core.encryptQuorumPacketV5("v5 quorum no-passkey secret", "V5 Quorum No Passkey 2 of 2", [
      { label: "Alice", colors, passphrase: "qpass-a", cardCode: ${JSON.stringify(cards[0].code)} },
      { label: "Bob", colors: other, passphrase: "", cardCode: ${JSON.stringify(cards[1].code)} }
    ], { threshold: 2, kdf: "pbkdf2", iterations: 600000 }), null, 2);
    const smoke = window.__smoke;
    smoke.clickTab("human");
    smoke.setValue("quorumDecryptSource", smoke.v5QuorumNoPasskeyJson);
    document.getElementById("quorumParseBtn").click();
  })()`);
  const v5QuorumNoPasskeyUi = await cdp.evaluate(`(() => ({
    rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
    meta: document.getElementById("quorumDecryptMeta").textContent,
    metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
    passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
    passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
    passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
    quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled
  }))()`);
  if (
    v5QuorumNoPasskeyUi.rows !== 2 ||
    v5QuorumNoPasskeyUi.metaTone !== "success" ||
    !/Parsed v5 human-wall quorum packet/.test(v5QuorumNoPasskeyUi.meta) ||
    !/no passkey shares/.test(v5QuorumNoPasskeyUi.meta) ||
    !v5QuorumNoPasskeyUi.passkeyBtnHidden || !v5QuorumNoPasskeyUi.passkeyBtnDisabled ||
    !v5QuorumNoPasskeyUi.passkeyNoteHidden ||
    v5QuorumNoPasskeyUi.quorumBtnDisabled
  ) {
    throw new Error("v5 quorum without passkey UI was unexpected: " + JSON.stringify(v5QuorumNoPasskeyUi));
  }
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const setColors = (row, colors) => {
      [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => { input.value = colors[index]; });
    };
    const row1 = byIndex.get("1");
    const row2 = byIndex.get("2");
    setColors(row1, ["#FF0033", "#00C853", "#2979FF"]);
    row1.querySelector(".quorum-share-passphrase").value = "qpass-a";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    setColors(row2, ["#112233", "#445566", "#778899"]);
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    document.getElementById("quorumDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "v5 quorum no-passkey secret"',
    "v5 quorum without passkeys decryption",
    120000
  );
  const v5QuorumNoPasskeyOk = await cdp.evaluate('document.getElementById("quorumDecryptStatus").textContent');
  if (
    !/v5 quorum packet decrypted/.test(v5QuorumNoPasskeyOk) ||
    !/2 share row\(s\) submitted/.test(v5QuorumNoPasskeyOk) ||
    !/0 passkey PRF verified/.test(v5QuorumNoPasskeyOk)
  ) {
    throw new Error("v5 quorum without passkeys produced an unexpected status: " + v5QuorumNoPasskeyOk);
  }

  // v5 quorum passkey bound to another origin must fail with explicit origin guidance in the quorum panel.
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    const other = ["#112233", "#445566", "#778899"];
    window.__smoke.v5QuorumForeignJson = JSON.stringify(await core.encryptQuorumPacketV5("foreign quorum secret", "V5 Quorum Foreign Origin", [
      {
        label: "Alice", colors, passphrase: "qpass-a", cardCode: ${JSON.stringify(cards[0].code)},
        passkey: {
          credentialId: ${JSON.stringify(foreignCredentialId)},
          salt: ${JSON.stringify(foreignSalt)},
          rpId: "example.test",
          prf: ${JSON.stringify(foreignPrf)}
        }
      },
      { label: "Bob", colors: other, passphrase: "", cardCode: ${JSON.stringify(cards[1].code)} }
    ], { threshold: 2, kdf: "pbkdf2", iterations: 600000 }), null, 2);
    const smoke = window.__smoke;
    smoke.setValue("quorumDecryptSource", smoke.v5QuorumForeignJson);
    document.getElementById("quorumParseBtn").click();
  })()`);
  const v5QuorumForeignUi = await cdp.evaluate(`(() => {
    const row1 = document.querySelector('#quorumDecryptRows [data-share-index="1"]');
    const note = row1.querySelector(".quorum-share-passkey-note");
    return {
      rowNote: note ? note.textContent : "",
      rowNoteDanger: !!note && note.classList.contains("is-danger"),
      globalNoteDanger: document.getElementById("quorumPasskeyDecryptNote").classList.contains("is-danger"),
      meta: document.getElementById("quorumDecryptMeta").textContent
    };
  })()`);
  if (
    !v5QuorumForeignUi.rowNoteDanger || !v5QuorumForeignUi.globalNoteDanger ||
    !/example\.test/.test(v5QuorumForeignUi.rowNote) ||
    !/localhost/.test(v5QuorumForeignUi.rowNote) ||
    !/passkey PRF required for 1 share/.test(v5QuorumForeignUi.meta)
  ) {
    throw new Error("v5 quorum origin mismatch note was not shown: " + JSON.stringify(v5QuorumForeignUi).slice(0, 600));
  }
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const setColors = (row, colors) => {
      [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => { input.value = colors[index]; });
    };
    const row1 = byIndex.get("1");
    setColors(row1, ["#FF0033", "#00C853", "#2979FF"]);
    row1.querySelector(".quorum-share-passphrase").value = "qpass-a";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    const row2 = byIndex.get("2");
    setColors(row2, ["#112233", "#445566", "#778899"]);
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "danger" && /Passkey origin mismatch/.test(document.getElementById("quorumDecryptStatus").textContent) && document.getElementById("quorumDecryptStatus").textContent.includes("example.test") && document.getElementById("quorumDecryptStatus").textContent.includes("localhost")',
    "v5 quorum passkey origin mismatch rejection",
    30000
  );
  const v5QuorumReplacementUi = await cdp.evaluate(`(() => {
    const packet = JSON.parse(window.__smoke.v5QuorumForeignJson);
    packet.gate.shares[0].label = "Replaced Alice";
    packet.gate.shares[0].passkey.credentialId = "cmVwbGFjZWQtY3JlZGVudGlhbC0wMQ";
    packet.gate.shares[0].passkey.rpId = "replaced.example.test";
    window.__smoke.setValue("quorumDecryptSource", JSON.stringify(packet, null, 2));
    document.getElementById("quorumParseBtn").click();
    const row1 = document.querySelector('#quorumDecryptRows [data-share-index="1"]');
    const note = row1 ? row1.querySelector(".quorum-share-passkey-note") : null;
    return {
      label: row1 ? row1.querySelector("strong").textContent : "",
      note: note ? note.textContent : "",
      meta: document.getElementById("quorumDecryptMeta").textContent
    };
  })()`);
  if (
    !/Replaced Alice/.test(v5QuorumReplacementUi.label) ||
    !/cmVwbGFjZWQtY3JlZGVudGlhbC0wMQ/.test(v5QuorumReplacementUi.note) ||
    !/replaced\.example\.test/.test(v5QuorumReplacementUi.note) ||
    !/Replaced Alice/.test(v5QuorumReplacementUi.meta)
  ) {
    throw new Error(
      "v5 quorum replacement packet did not re-render stale rows: " +
        JSON.stringify(v5QuorumReplacementUi).slice(0, 600)
    );
  }
  transcript.push("v5 quorum replacement packet reusing packetId/version/total re-rendered labels and passkey metadata OK");
  transcript.push("v5 k-of-n quorum (2 of 3, Argon2id, passkey on Alice only): real WebAuthn PRF encrypt OK; JSON/HTML v5 exports valid; Passkey-button decrypt with shares 1+2 OK; card-only shares 2+3 decrypt with 0 PRFs OK; insufficient shares rejected; neutral prompt on normal decrypt button OK; decrypt panel routes v5 quorum packets; v5 quorum without passkey uses normal decrypt OK; quorum origin mismatch rejected");

  // --- v7 Prism Policy: OR of threshold clauses with real WebAuthn PRF (4 humans, 2 clauses).
  // The active Prism Card stays cleared: policy encryption must use each participant's manual card code only.
  const v7CredCountBefore = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  const v7Setup = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    document.getElementById("cardClearBtn").click();
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length < 4) {
      document.getElementById("quorumAddParticipantBtn").click();
    }
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length > 4) {
      const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
      rows[rows.length - 1].querySelector(".quorum-remove-participant").click();
    }
    const prism = await import("./shared/prism-card.js");
    const card4 = await prism.generatePrismCard({ label: "Smoke Card 4" });
    smoke.v7Card4 = card4;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "");
    smoke.setValue("quorumTitle", "Smoke v7 Policy");
    smoke.setValue("quorumPlain", "浏览器冒烟测试 · v7 policy secret");
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    const specs = [
      { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", card: ${JSON.stringify(cards[0].code)}, passkey: true },
      { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", card: ${JSON.stringify(cards[1].code)}, passkey: false },
      { label: "Carol", colors: ["#102030", "#405060", "#708090"], passphrase: "quorum-pass-3", card: ${JSON.stringify(cards[2].code)}, passkey: false },
      { label: "Dave", colors: ["#AA3355", "#33AA77", "#3366CC"], passphrase: "quorum-pass-4", card: card4.code, passkey: false }
    ];
    rows.forEach((row, index) => {
      const spec = specs[index];
      row.querySelector(".quorum-label").value = spec.label;
      [...row.querySelectorAll(".quorum-color")].forEach((input, colorIndex) => {
        input.value = spec.colors[colorIndex];
      });
      row.querySelector(".quorum-passphrase").value = spec.passphrase;
      row.querySelector(".quorum-card-code").value = spec.card;
      const box = row.querySelector(".quorum-participant-passkey");
      box.checked = spec.passkey;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    });
    smoke.setValue("quorumThreshold", "2");
    // Invalid policy first: 4 complete humans but the policy never references human 4.
    // Validation must fail before any WebAuthn ceremony and must not enable downloads.
    smoke.setValue("policyText", JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [
        { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] }
      ]
    }, null, 2));
    document.getElementById("policyRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      rowCount: rows.length,
      passkeyBoxes: rows.map((row) => row.querySelector(".quorum-participant-passkey").checked),
      thresholdMax: document.getElementById("quorumThreshold").max,
      cardActive: document.getElementById("cardActiveInfo").textContent,
      clearDisabled: document.getElementById("cardClearBtn").disabled,
      invalidTone: document.getElementById("policyStatus").dataset.tone,
      invalidText: document.getElementById("policyStatus").textContent,
      invalidOutput: document.getElementById("policyOutput").value,
      invalidDownloadsDisabled: document.getElementById("policyDownloadJsonBtn").disabled &&
        document.getElementById("policyDownloadHtmlBtn").disabled,
      runDisabled: document.getElementById("policyRunBtn").disabled
    };
  })()`);
  if (
    v7Setup.rowCount !== 4 ||
    JSON.stringify(v7Setup.passkeyBoxes) !== JSON.stringify([true, false, false, false]) ||
    v7Setup.thresholdMax !== "4" ||
    !/尚未载入|cleared|No active/i.test(v7Setup.cardActive) ||
    !v7Setup.clearDisabled ||
    v7Setup.invalidTone !== "danger" ||
    !/生成失败/.test(v7Setup.invalidText) || !/missing index 4/.test(v7Setup.invalidText) ||
    v7Setup.invalidOutput !== "" ||
    !v7Setup.invalidDownloadsDisabled ||
    v7Setup.runDisabled
  ) {
    throw new Error("v7 invalid policy did not fail early/cleanly: " + JSON.stringify(v7Setup).slice(0, 800));
  }
  const v7CredCountAfterInvalid = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v7CredCountAfterInvalid !== v7CredCountBefore) {
    throw new Error("Invalid v7 policy triggered a WebAuthn passkey creation (" + v7CredCountBefore + " -> " + v7CredCountAfterInvalid + ")");
  }

  // Duplicate Prism Card across a threshold>1 clause must also fail before any WebAuthn prompt.
  const v7DupSetup = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    rows[1].querySelector(".quorum-card-code").value = ${JSON.stringify(cards[0].code)};
    smoke.setValue("policyText", JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [
        { id: "pair", threshold: 2, members: [1, 2] },
        { id: "rest", threshold: 2, members: [3, 4] }
      ]
    }, null, 2));
    document.getElementById("policyRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const result = {
      tone: document.getElementById("policyStatus").dataset.tone,
      text: document.getElementById("policyStatus").textContent,
      output: document.getElementById("policyOutput").value,
      downloadsDisabled: document.getElementById("policyDownloadJsonBtn").disabled &&
        document.getElementById("policyDownloadHtmlBtn").disabled
    };
    rows[1].querySelector(".quorum-card-code").value = ${JSON.stringify(cards[1].code)};
    return result;
  })()`);
  if (
    v7DupSetup.tone !== "danger" ||
    !/same Prism Card secret/.test(v7DupSetup.text) ||
    v7DupSetup.output !== "" ||
    !v7DupSetup.downloadsDisabled
  ) {
    throw new Error("v7 duplicate-card policy did not fail before encryption: " + JSON.stringify(v7DupSetup).slice(0, 600));
  }
  const v7CredCountAfterDuplicate = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v7CredCountAfterDuplicate !== v7CredCountAfterInvalid) {
    throw new Error("v7 duplicate-card policy triggered a WebAuthn passkey creation (" + v7CredCountAfterInvalid + " -> " + v7CredCountAfterDuplicate + ")");
  }

  // Template button builds a single-clause policy for the current complete participants and threshold k.
  const v7Template = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const beforeOutput = document.getElementById("policyOutput").value;
    smoke.setValue("quorumThreshold", "2");
    document.getElementById("policyTemplateBtn").click();
    return {
      parsed: JSON.parse(document.getElementById("policyText").value),
      pretty: document.getElementById("policyText").value.includes("\\n"),
      outputUnchanged: document.getElementById("policyOutput").value === beforeOutput,
      downloadsDisabled: document.getElementById("policyDownloadJsonBtn").disabled &&
        document.getElementById("policyDownloadHtmlBtn").disabled,
      status: document.getElementById("policyStatus").textContent
    };
  })()`);
  if (
    JSON.stringify(v7Template.parsed) !== JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "quorum", label: "Quorum", threshold: 2, members: [1, 2, 3, 4] }]
    }) ||
    !v7Template.pretty ||
    !v7Template.outputUnchanged ||
    !v7Template.downloadsDisabled ||
    !/模板/.test(v7Template.status) || !/未加密/.test(v7Template.status)
  ) {
    throw new Error("v7 policy template generation failed: " + JSON.stringify(v7Template).slice(0, 600));
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("policyText", JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [
        { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] },
        { id: "chair-legal", label: "Chair + Legal", threshold: 2, members: [1, 4] }
      ]
    }, null, 2));
    document.getElementById("policyRunBtn").click();
  })()`);
  await expectSuccess("policyStatus", "v7 policy encryption with real WebAuthn PRF", 300000);
  const v7CredCountAfterEncrypt = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v7CredCountAfterEncrypt !== v7CredCountBefore + 1) {
    throw new Error("v7 policy encryption should create exactly one passkey credential (checked participant only): " +
      v7CredCountBefore + " -> " + v7CredCountAfterEncrypt);
  }
  const v7Info = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const serialized = document.getElementById("policyOutput").value;
    const packet = JSON.parse(serialized);
    smoke.v7PolicyJson = serialized;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      packet,
      serialized,
      status: document.getElementById("policyStatus").textContent,
      rows: rows.length,
      labels: rows.map((row) => row.querySelector("strong").textContent),
      shareIndexes: rows.map((row) => row.dataset.shareIndex),
      shareMeta: rows.map((row) => row.querySelector(".share-head-meta").textContent),
      shareNotes: rows.map((row) => {
        const note = row.querySelector(".quorum-share-passkey-note");
        return note ? note.textContent : "";
      }),
      passkeyRowFlags: rows.map((row) => row.dataset.passkeyRequired),
      passkeyRowClasses: rows.map((row) => row.classList.contains("quorum-passkey-share")),
      rowFieldsOk: rows.every((row) =>
        row.querySelectorAll(".quorum-share-color").length === 3 &&
        !!row.querySelector(".quorum-share-passphrase") &&
        !!row.querySelector(".quorum-share-card") &&
        !!row.querySelector(".quorum-fill-current-card")
      ),
      decryptMeta: document.getElementById("quorumDecryptMeta").textContent,
      quorumDecryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
      passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      passkeyNote: document.getElementById("quorumPasskeyDecryptNote").textContent,
      jsonDisabled: document.getElementById("policyDownloadJsonBtn").disabled,
      htmlDisabled: document.getElementById("policyDownloadHtmlBtn").disabled,
      cardActive: document.getElementById("cardActiveInfo").textContent
    };
  })()`);
  const v7Packet = v7Info.packet;
  const v7Clauses = v7Packet.policy && v7Packet.policy.clauses ? v7Packet.policy.clauses : [];
  const v7Passkey = v7Packet.humans && v7Packet.humans[0] ? v7Packet.humans[0].passkey : null;
  if (
    v7Packet.version !== "tri-color-cipher/v7" ||
    !/^[0-9a-f]{16}$/.test(v7Packet.policyId || "") ||
    v7Packet.title !== "Smoke v7 Policy" ||
    v7Packet.policy.schema !== "prism-policy/v1" ||
    v7Packet.humans.length !== 4 ||
    JSON.stringify(v7Packet.humans.map((human) => human.label)) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    !v7Packet.humans.every((human) => human.kdf && human.kdf.name === "argon2id") ||
    JSON.stringify(v7Packet.humans.map((human) => human.hasPassphrase)) !== JSON.stringify([true, false, true, true]) ||
    v7Packet.humans[0].passkey === null || v7Packet.humans[1].passkey !== null ||
    v7Packet.humans[2].passkey !== null || v7Packet.humans[3].passkey !== null ||
    !v7Passkey ||
    Object.keys(v7Passkey).sort().join(",") !== "credentialId,rpId,salt" ||
    !/^[A-Za-z0-9_-]{8,1366}$/.test(v7Passkey.credentialId || "") ||
    v7Passkey.rpId !== "localhost" ||
    v7Passkey.salt.length !== 44 ||
    v7Clauses.length !== 2 ||
    JSON.stringify(v7Clauses.map((clause) => clause.id)) !== JSON.stringify(["board", "chair-legal"]) ||
    JSON.stringify(v7Clauses.map((clause) => clause.label)) !== JSON.stringify(["Board", "Chair + Legal"]) ||
    JSON.stringify(v7Clauses.map((clause) => clause.threshold)) !== JSON.stringify([2, 2]) ||
    JSON.stringify(v7Clauses.map((clause) => clause.members.map((member) => member.index))) !== JSON.stringify([[1, 2, 3], [1, 4]]) ||
    !v7Clauses.every((clause) => clause.members.every((member) => atob(member.wrapIv).length === 12 && atob(member.wrappedShare).length === 48)) ||
    v7Info.serialized.includes("浏览器冒烟测试 · v7 policy secret") ||
    v7Info.serialized.includes("quorum-pass-1") ||
    v7Info.serialized.includes(cards[0].code) ||
    /"prf"/.test(v7Info.serialized) ||
    !/v7/.test(v7Info.status) || !v7Info.status.includes(v7Packet.policyId) ||
    !/2 clauses/.test(v7Info.status) || !/Board 2-of-3/.test(v7Info.status) ||
    !/Chair \+ Legal 2-of-2/.test(v7Info.status) ||
    !/4 humans/.test(v7Info.status) || !/Argon2id/.test(v7Info.status) ||
    !/passkey PRF required for 1 share \(Alice\)/.test(v7Info.status) ||
    !/rpId localhost/.test(v7Info.status) ||
    v7Info.rows !== 4 ||
    JSON.stringify(v7Info.labels) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    JSON.stringify(v7Info.shareIndexes) !== JSON.stringify(["1", "2", "3", "4"]) ||
    !/Human 1 \/ 4/.test(v7Info.shareMeta[0]) || !/需要口令/.test(v7Info.shareMeta[0]) || !/需要 Passkey PRF/.test(v7Info.shareMeta[0]) ||
    !/Human 2 \/ 4/.test(v7Info.shareMeta[1]) || !/无需口令/.test(v7Info.shareMeta[1]) || !/无需 Passkey/.test(v7Info.shareMeta[1]) ||
    !/Human 4 \/ 4/.test(v7Info.shareMeta[3]) || !/需要口令/.test(v7Info.shareMeta[3]) ||
    !v7Info.rowFieldsOk ||
    !v7Info.shareNotes[0].includes(v7Passkey.credentialId) || !/localhost/.test(v7Info.shareNotes[0]) ||
    v7Info.shareNotes[1] !== "" || v7Info.shareNotes[2] !== "" || v7Info.shareNotes[3] !== "" ||
    JSON.stringify(v7Info.passkeyRowFlags) !== JSON.stringify(["true", "false", "false", "false"]) ||
    JSON.stringify(v7Info.passkeyRowClasses) !== JSON.stringify([true, false, false, false]) ||
    !/Parsed v7 Prism Policy packet/.test(v7Info.decryptMeta) ||
    !/any one clause unlocks/.test(v7Info.decryptMeta) ||
    !/Board \(board\): 2 of 3 humans \[Alice, Bob, Carol\]/.test(v7Info.decryptMeta) ||
    !/Chair \+ Legal \(chair-legal\): 2 of 2 humans \[Alice, Dave\]/.test(v7Info.decryptMeta) ||
    !/passkey PRF required for 1 share \(Alice\)/.test(v7Info.decryptMeta) ||
    v7Info.quorumDecryptDisabled || v7Info.passkeyBtnHidden || v7Info.passkeyBtnDisabled ||
    v7Info.passkeyNoteHidden ||
    !/v7 Prism Policy 含 Passkey 份额/.test(v7Info.passkeyNote) ||
    !/Alice/.test(v7Info.passkeyNote) || !/localhost/.test(v7Info.passkeyNote) ||
    v7Info.jsonDisabled || v7Info.htmlDisabled ||
    !/尚未载入/.test(v7Info.cardActive)
  ) {
    throw new Error("Unexpected v7 policy packet/UI state: " + JSON.stringify(v7Info).slice(0, 1400));
  }

  await cdp.evaluate('document.getElementById("policyDownloadJsonBtn").click()');
  const v7JsonDownload = await cdp.evaluate(`(async () => ({
    name: window.__smoke.lastDownload ? window.__smoke.lastDownload.name : "",
    matches: (await window.__smoke.lastBlob.text()) === document.getElementById("policyOutput").value,
    status: document.getElementById("policyStatus").textContent
  }))()`);
  if (
    !v7JsonDownload.name.endsWith(".json") || !v7JsonDownload.matches ||
    !/v7 Prism Policy packet JSON downloaded/.test(v7JsonDownload.status)
  ) {
    throw new Error("v7 policy JSON download failed: " + JSON.stringify(v7JsonDownload).slice(0, 400));
  }

  await cdp.evaluate('document.getElementById("policyDownloadHtmlBtn").click()');
  const v7HtmlDownload = await cdp.evaluate(`(async () => {
    const html = await window.__smoke.lastBlob.text();
    return {
      name: window.__smoke.lastDownload ? window.__smoke.lastDownload.name : "",
      hasBanner: html.includes("PrismSeal Export Page · Prism Policy v7"),
      hasBoardClause: html.includes("Board (board): 2 of 3 humans — Alice, Bob, Carol"),
      hasChairLegalClause: html.includes("Chair + Legal (chair-legal): 2 of 2 humans — Alice, Dave"),
      shareRows: (html.match(/data-share-index=/g) || []).length,
      passkeyTrueRows: (html.match(/data-passkey="true"/g) || []).length,
      passkeyFalseRows: (html.match(/data-passkey="false"/g) || []).length,
      hasPrfInput: html.includes('class="share-prf"') && html.includes("Passkey PRF output for Alice"),
      hasCredential: html.includes(${JSON.stringify(v7Passkey.credentialId)}),
      hasPlain: html.includes("浏览器冒烟测试 · v7 policy secret"),
      hasCardCode: [${JSON.stringify(cards[0].code)}, ${JSON.stringify(cards[1].code)}, ${JSON.stringify(cards[2].code)}, window.__smoke.v7Card4.code].some((code) => html.includes(code)),
      hasPassphrase: html.includes("quorum-pass-1") || html.includes("quorum-pass-3") || html.includes("quorum-pass-4"),
      status: document.getElementById("policyStatus").textContent
    };
  })()`);
  if (
    !v7HtmlDownload.name.endsWith(".html") ||
    !v7HtmlDownload.hasBanner ||
    !v7HtmlDownload.hasBoardClause ||
    !v7HtmlDownload.hasChairLegalClause ||
    v7HtmlDownload.shareRows !== 4 ||
    v7HtmlDownload.passkeyTrueRows !== 1 ||
    v7HtmlDownload.passkeyFalseRows !== 3 ||
    !v7HtmlDownload.hasPrfInput ||
    !v7HtmlDownload.hasCredential ||
    v7HtmlDownload.hasPlain ||
    v7HtmlDownload.hasCardCode ||
    v7HtmlDownload.hasPassphrase ||
    !/v7 Prism Policy HTML page exported/.test(v7HtmlDownload.status) ||
    !/1 passkey share\(s\)/.test(v7HtmlDownload.status) ||
    !/WebAuthn/.test(v7HtmlDownload.status) || !/origin-bound/.test(v7HtmlDownload.status) ||
    !/manually/.test(v7HtmlDownload.status) || !/PRF/.test(v7HtmlDownload.status)
  ) {
    throw new Error("v7 policy HTML export is invalid: " + JSON.stringify(v7HtmlDownload).slice(0, 900));
  }

  // Fill human 1 (passkey) + human 2 (card-only): board 2-of-3 is satisfied.
  const v7Fill = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const setColors = (row, colors) => {
      [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => { input.value = colors[index]; });
    };
    const row1 = byIndex.get("1");
    const row2 = byIndex.get("2");
    setColors(row1, ["#FF0033", "#00C853", "#2979FF"]);
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    setColors(row2, ["#112233", "#445566", "#778899"]);
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    return { rows: rows.length };
  })()`);
  if (v7Fill.rows !== 4) {
    throw new Error("v7 policy decrypt rows were not rendered: " + JSON.stringify(v7Fill));
  }
  const v7Neutral = await cdp.evaluate(`(async () => {
    document.getElementById("quorumDecryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      output: document.getElementById("quorumDecryptOutput").value
    };
  })()`);
  if (
    v7Neutral.tone !== "" ||
    !/Passkey verification available/.test(v7Neutral.text) ||
    !/v7 Prism Policy packet/.test(v7Neutral.text) ||
    !/使用 Passkey PRF 验证并解密/.test(v7Neutral.text) ||
    !/Nothing was decrypted/.test(v7Neutral.text) ||
    v7Neutral.output !== ""
  ) {
    throw new Error("v7 policy normal decrypt did not prompt for the passkey button: " + JSON.stringify(v7Neutral).slice(0, 600));
  }
  await cdp.evaluate('document.getElementById("quorumPasskeyDecryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "浏览器冒烟测试 · v7 policy secret"',
    "v7 policy decryption with passkey + non-passkey humans",
    180000
  );
  const v7DecryptOk = await cdp.evaluate(`(() => ({
    status: document.getElementById("quorumDecryptStatus").textContent,
    output: document.getElementById("quorumDecryptOutput").value,
    quorumDisabled: document.getElementById("quorumDecryptBtn").disabled,
    passkeyDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled
  }))()`);
  if (
    !/Policy clause satisfied\. v7 Prism Policy packet decrypted/.test(v7DecryptOk.status) ||
    !/4 humans; 2 clauses/.test(v7DecryptOk.status) ||
    !/2 share rows submitted/.test(v7DecryptOk.status) ||
    !/1 passkey PRF verified/.test(v7DecryptOk.status) ||
    v7DecryptOk.quorumDisabled || v7DecryptOk.passkeyDisabled
  ) {
    throw new Error("Unexpected v7 policy decrypt status/controls: " + JSON.stringify(v7DecryptOk).slice(0, 700));
  }

  // Only card-only humans 2 + 3 (board 2-of-3): the passkey button must acquire zero PRFs.
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row1 = byIndex.get("1");
    row1.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row1.querySelector(".quorum-share-passphrase").value = "";
    row1.querySelector(".quorum-share-card").value = "";
    const row3 = byIndex.get("3");
    ["#102030", "#405060", "#708090"].forEach((color, index) => {
      row3.querySelectorAll(".quorum-share-color")[index].value = color;
    });
    row3.querySelector(".quorum-share-passphrase").value = "quorum-pass-3";
    row3.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[2].code)};
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "浏览器冒烟测试 · v7 policy secret"',
    "v7 policy decryption with non-passkey humans only (0 PRFs)",
    120000
  );
  const v7NoPrfStatus = await cdp.evaluate('document.getElementById("quorumDecryptStatus").textContent');
  if (
    !/v7 Prism Policy packet decrypted/.test(v7NoPrfStatus) ||
    !/2 share rows submitted/.test(v7NoPrfStatus) ||
    !/0 passkey PRF verified/.test(v7NoPrfStatus)
  ) {
    throw new Error("v7 policy non-passkey decrypt status was unexpected: " + v7NoPrfStatus);
  }

  // Only human 2 (card-only) is filled: no clause can be satisfied.
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row3 = byIndex.get("3");
    row3.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row3.querySelector(".quorum-share-passphrase").value = "";
    row3.querySelector(".quorum-share-card").value = "";
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "danger" && /Not enough valid human shares to satisfy any policy clause/.test(document.getElementById("quorumDecryptStatus").textContent) && document.getElementById("quorumDecryptOutput").value === ""',
    "v7 policy insufficient clause rejection",
    60000
  );

  // A v7 policy without any passkey human is created through the UI (template + run) and decrypts with the normal button.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length > 2) {
      const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
      rows[rows.length - 1].querySelector(".quorum-remove-participant").click();
    }
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    rows.forEach((row) => {
      const box = row.querySelector(".quorum-participant-passkey");
      box.checked = false;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    });
    smoke.setValue("quorumThreshold", "2");
    smoke.setValue("quorumTitle", "Smoke v7 Policy No Passkey");
    smoke.setValue("quorumPlain", "浏览器冒烟测试 · v7 policy no-passkey secret");
    document.getElementById("policyTemplateBtn").click();
    smoke.v7TemplateSmall = {
      parsed: JSON.parse(document.getElementById("policyText").value),
      status: document.getElementById("policyStatus").textContent
    };
    document.getElementById("policyRunBtn").click();
  })()`);
  await expectSuccess("policyStatus", "v7 policy encryption without passkey", 180000);
  const v7NoPasskeyInfo = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const serialized = document.getElementById("policyOutput").value;
    const packet = JSON.parse(serialized);
    smoke.v7NoPasskeyJson = serialized;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      packet,
      serialized,
      status: document.getElementById("policyStatus").textContent,
      template: smoke.v7TemplateSmall,
      rows: rows.length,
      shareMeta: rows.map((row) => row.querySelector(".share-head-meta").textContent),
      decryptMeta: document.getElementById("quorumDecryptMeta").textContent,
      passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled
    };
  })()`);
  if (
    JSON.stringify(v7NoPasskeyInfo.template.parsed) !== JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "quorum", label: "Quorum", threshold: 2, members: [1, 2] }]
    }) ||
    !/模板/.test(v7NoPasskeyInfo.template.status) || !/未加密/.test(v7NoPasskeyInfo.template.status) ||
    v7NoPasskeyInfo.packet.version !== "tri-color-cipher/v7" ||
    v7NoPasskeyInfo.packet.humans.length !== 2 ||
    !v7NoPasskeyInfo.packet.humans.every((human) => human.passkey === null) ||
    v7NoPasskeyInfo.packet.policy.clauses.length !== 1 ||
    v7NoPasskeyInfo.packet.policy.clauses[0].id !== "quorum" ||
    v7NoPasskeyInfo.packet.policy.clauses[0].threshold !== 2 ||
    JSON.stringify(v7NoPasskeyInfo.packet.policy.clauses[0].members.map((member) => member.index)) !== JSON.stringify([1, 2]) ||
    v7NoPasskeyInfo.serialized.includes("浏览器冒烟测试 · v7 policy no-passkey secret") ||
    !/v7/.test(v7NoPasskeyInfo.status) || !/1 clause/.test(v7NoPasskeyInfo.status) ||
    !/2 humans/.test(v7NoPasskeyInfo.status) || !/no passkey shares \(0\)/.test(v7NoPasskeyInfo.status) ||
    !/Argon2id/.test(v7NoPasskeyInfo.status) ||
    v7NoPasskeyInfo.rows !== 2 ||
    !/Human 2 \/ 2 · 无需口令 · 无需 Passkey/.test(v7NoPasskeyInfo.shareMeta[1]) ||
    !/Parsed v7 Prism Policy packet/.test(v7NoPasskeyInfo.decryptMeta) ||
    !/no passkey shares/.test(v7NoPasskeyInfo.decryptMeta) ||
    !v7NoPasskeyInfo.passkeyBtnHidden || !v7NoPasskeyInfo.passkeyNoteHidden ||
    v7NoPasskeyInfo.quorumBtnDisabled
  ) {
    throw new Error("Unexpected v7 no-passkey policy state: " + JSON.stringify(v7NoPasskeyInfo).slice(0, 1000));
  }
  await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const setColors = (row, colors) => {
      [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => { input.value = colors[index]; });
    };
    const row1 = byIndex.get("1");
    const row2 = byIndex.get("2");
    setColors(row1, ["#FF0033", "#00C853", "#2979FF"]);
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    setColors(row2, ["#112233", "#445566", "#778899"]);
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    document.getElementById("quorumDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "浏览器冒烟测试 · v7 policy no-passkey secret"',
    "v7 policy without passkey decryption",
    120000
  );
  const v7NoPasskeyDecryptStatus = await cdp.evaluate('document.getElementById("quorumDecryptStatus").textContent');
  if (
    !/Policy clause satisfied\. v7 Prism Policy packet decrypted/.test(v7NoPasskeyDecryptStatus) ||
    !/2 humans; 1 clause/.test(v7NoPasskeyDecryptStatus) ||
    !/2 share rows submitted/.test(v7NoPasskeyDecryptStatus) ||
    !/0 passkey PRF verified/.test(v7NoPasskeyDecryptStatus)
  ) {
    throw new Error("v7 no-passkey policy decrypt status was unexpected: " + v7NoPasskeyDecryptStatus);
  }

  // The generic Decrypt panel must route every v7 policy packet (including passkey and single-human packets) to Human Wall.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("decrypt");
    smoke.setValue("decryptInput", smoke.v7PolicyJson);
  })()`);
  await sleep(350);
  const v7RouteNote = await cdp.evaluate(`(() => ({
    rowHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
    noteHidden: document.getElementById("passkeyDecryptNote").classList.contains("hidden"),
    note: document.getElementById("passkeyDecryptNote").textContent
  }))()`);
  if (
    !v7RouteNote.rowHidden || v7RouteNote.noteHidden ||
    !/v7 Prism Policy packet/.test(v7RouteNote.note) ||
    !/Human Wall/.test(v7RouteNote.note) ||
    !/any one satisfied clause unlocks/.test(v7RouteNote.note) ||
    !/使用 Passkey PRF 验证并解密/.test(v7RouteNote.note)
  ) {
    throw new Error("v7 policy decrypt-panel note was not updated: " + JSON.stringify(v7RouteNote).slice(0, 700));
  }
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    '(() => { const s = document.getElementById("decryptStatus"); const t = s.textContent; return s.dataset.tone === "danger" && /v7 Prism Policy packet/.test(t) && /quorum decrypt section/.test(t) && /使用 Passkey PRF 验证并解密/.test(t); })()',
    "v7 policy packet routed from decrypt panel",
    30000
  );
  const v7Routed = await cdp.evaluate(`(() => ({
    rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
    meta: document.getElementById("quorumDecryptMeta").textContent,
    shareLabel: document.querySelector('#quorumDecryptRows [data-share-index="1"] strong').textContent,
    passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
    passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
    quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled
  }))()`);
  if (
    v7Routed.rows !== 4 || v7Routed.shareLabel !== "Alice" ||
    !/Parsed v7 Prism Policy packet/.test(v7Routed.meta) ||
    v7Routed.passkeyBtnHidden || v7Routed.passkeyBtnDisabled || v7Routed.quorumBtnDisabled
  ) {
    throw new Error("v7 policy packet was not routed into the Human Wall decrypt panel: " + JSON.stringify(v7Routed).slice(0, 700));
  }

  // Single-human v7 policy packet (also routed to Human Wall and decrypted with the normal button).
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    window.__smoke.v7SingleHumanJson = JSON.stringify(await core.encryptPolicyPacket("v7 single human secret", "V7 Single Human Policy", [
      { label: "Solo", colors, passphrase: "solo-pass-1", cardCode: ${JSON.stringify(cards[0].code)} }
    ], {
      schema: "prism-policy/v1",
      clauses: [{ id: "solo", label: "Solo Clause", threshold: 1, members: [1] }]
    }, { kdf: "pbkdf2", iterations: 600000 }), null, 2);
    const smoke = window.__smoke;
    smoke.setValue("decryptInput", smoke.v7SingleHumanJson);
  })()`);
  await sleep(350);
  const v7SingleNote = await cdp.evaluate(`(() => ({
    rowHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
    note: document.getElementById("passkeyDecryptNote").textContent
  }))()`);
  if (
    !v7SingleNote.rowHidden ||
    !/v7 Prism Policy packet \(1 human, 1 clause/.test(v7SingleNote.note) ||
    !/no passkey shares/.test(v7SingleNote.note) ||
    !/用人类份额解密/.test(v7SingleNote.note)
  ) {
    throw new Error("single-human v7 policy note was unexpected: " + JSON.stringify(v7SingleNote).slice(0, 600));
  }
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    '(() => { const s = document.getElementById("decryptStatus"); const t = s.textContent; return s.dataset.tone === "danger" && /v7 Prism Policy packet/.test(t) && /quorum decrypt section/.test(t) && /用人类份额解密/.test(t); })()',
    "single-human v7 policy routed from decrypt panel",
    30000
  );
  const v7SingleRouted = await cdp.evaluate(`(() => ({
    rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
    meta: document.getElementById("quorumDecryptMeta").textContent,
    passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
    quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled
  }))()`);
  if (
    v7SingleRouted.rows !== 1 ||
    !/Parsed v7 Prism Policy packet/.test(v7SingleRouted.meta) ||
    !/Solo Clause \(solo\): 1 of 1 humans \[Solo\]/.test(v7SingleRouted.meta) ||
    !v7SingleRouted.passkeyBtnHidden || v7SingleRouted.quorumBtnDisabled
  ) {
    throw new Error("single-human v7 policy was not routed correctly: " + JSON.stringify(v7SingleRouted).slice(0, 700));
  }
  await cdp.evaluate(`(() => {
    const row = document.querySelector('#quorumDecryptRows [data-share-index="1"]');
    [...row.querySelectorAll(".quorum-share-color")].forEach((input, index) => {
      input.value = ["#FF0033", "#00C853", "#2979FF"][index];
    });
    row.querySelector(".quorum-share-passphrase").value = "solo-pass-1";
    row.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    document.getElementById("quorumDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("quorumDecryptStatus").dataset.tone === "success" && document.getElementById("quorumDecryptOutput").value === "v7 single human secret" && /1 human; 1 clause/.test(document.getElementById("quorumDecryptStatus").textContent)',
    "single-human v7 policy decryption",
    60000
  );

  // A replacement v7 packet reusing packetId/policyId/version must re-render stale row labels and passkey metadata.
  const v7Replacement = await cdp.evaluate(`(() => {
    const packet = JSON.parse(window.__smoke.v7PolicyJson);
    packet.humans[0].label = "Replaced Alice";
    packet.humans[0].passkey.credentialId = "cmVwbGFjZWQtY3JlZGVudGlhbC0wMQ";
    packet.humans[0].passkey.rpId = "replaced.example.test";
    packet.policy.clauses[0].label = "Board Renamed";
    const smoke = window.__smoke;
    smoke.clickTab("human");
    smoke.setValue("quorumDecryptSource", JSON.stringify(packet, null, 2));
    document.getElementById("quorumParseBtn").click();
    const row1 = document.querySelector('#quorumDecryptRows [data-share-index="1"]');
    const note = row1 ? row1.querySelector(".quorum-share-passkey-note") : null;
    return {
      rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
      label: row1 ? row1.querySelector("strong").textContent : "",
      note: note ? note.textContent : "",
      noteDanger: !!note && note.classList.contains("is-danger"),
      meta: document.getElementById("quorumDecryptMeta").textContent
    };
  })()`);
  if (
    v7Replacement.rows !== 4 ||
    !/Replaced Alice/.test(v7Replacement.label) ||
    !/cmVwbGFjZWQtY3JlZGVudGlhbC0wMQ/.test(v7Replacement.note) ||
    !/replaced\.example\.test/.test(v7Replacement.note) ||
    !v7Replacement.noteDanger ||
    !/Board Renamed \(board\): 2 of 3 humans \[Replaced Alice, Bob, Carol\]/.test(v7Replacement.meta) ||
    !/Replaced Alice/.test(v7Replacement.meta)
  ) {
    throw new Error("v7 policy replacement packet did not re-render stale rows: " + JSON.stringify(v7Replacement).slice(0, 700));
  }
  transcript.push("v7 Prism Policy composer: default policy + template button OK; invalid policy (missing human 4) and duplicate Prism Card in a threshold>1 clause rejected before WebAuthn with downloads still disabled and no credential created; 4-human 2-clause policy (board 2-of-3 OR chair-legal 2-of-2, passkey only on Alice) encrypted with real WebAuthn PRF (+1 credential only), no active Prism Card required; JSON + HTML downloads valid");
  transcript.push("v7 Prism Policy decrypt: 4 human rows + clause metadata OK; normal button neutral prompt OK; passkey button with humans 1+2 OK; card-only humans 2+3 decrypt with 0 PRFs OK; insufficient clause rejected; UI no-passkey v7 policy decrypts with normal button OK; decrypt panel routes passkey and single-human v7 packets to Human Wall; replacement v7 packet re-renders stale labels/passkey metadata/clause labels OK");

  // --- v8 Prism Policy Stream: streaming .pseal file with OR threshold clauses + real WebAuthn PRF.
  // Reuse the 4-human v7 policy setup (board 2-of-3 OR chair-legal 2-of-2, passkey only on Alice).
  // Chrome's virtual authenticator keeps at most 3 resident credentials; clear the earlier v5/v7
  // credentials before v8 encryption so exactly one fresh passkey (Alice) can be created.
  await cdp.send("WebAuthn.clearCredentials", { authenticatorId: virtualAuthenticator.authenticatorId });
  const v8CredCountBefore = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v8CredCountBefore !== 0) {
    throw new Error("Expected the virtual authenticator credentials to be cleared before v8 tests, got " + v8CredCountBefore);
  }
  const v8GetWrapped = await cdp.evaluate("Boolean(window.__smoke.credentialGetWrapped)");
  if (!v8GetWrapped) {
    throw new Error("navigator.credentials.get wrapper for counting PRF requests was not installed");
  }
  const v8Setup = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    document.getElementById("cardClearBtn").click();
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length < 4) {
      document.getElementById("quorumAddParticipantBtn").click();
    }
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length > 4) {
      const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
      rows[rows.length - 1].querySelector(".quorum-remove-participant").click();
    }
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "");
    smoke.setValue("quorumTitle", "Smoke v8 Policy Stream Title");
    smoke.setValue("quorumPlain", "浏览器冒烟测试 · v8 textarea stays unused by file encryption");
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    const specs = [
      { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", card: ${JSON.stringify(cards[0].code)}, passkey: true },
      { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", card: ${JSON.stringify(cards[1].code)}, passkey: false },
      { label: "Carol", colors: ["#102030", "#405060", "#708090"], passphrase: "quorum-pass-3", card: ${JSON.stringify(cards[2].code)}, passkey: false },
      { label: "Dave", colors: ["#AA3355", "#33AA77", "#3366CC"], passphrase: "quorum-pass-4", card: smoke.v7Card4.code, passkey: false }
    ];
    rows.forEach((row, index) => {
      const spec = specs[index];
      row.querySelector(".quorum-label").value = spec.label;
      [...row.querySelectorAll(".quorum-color")].forEach((input, colorIndex) => { input.value = spec.colors[colorIndex]; });
      row.querySelector(".quorum-passphrase").value = spec.passphrase;
      row.querySelector(".quorum-card-code").value = spec.card;
      const box = row.querySelector(".quorum-participant-passkey");
      box.checked = spec.passkey;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    });
    smoke.setValue("quorumThreshold", "2");
    const total = 2 * 1024 * 1024 + 333;
    const original = new Uint8Array(total);
    for (let i = 0; i < total; i += 1) {
      original[i] = (i * 31 + ((i >> 8) * 7) + 11) & 255;
    }
    const marker = new TextEncoder().encode("v8-stream-secret-marker-0123456789");
    original.set(marker, 0);
    original.set(marker, 1024 * 1024 + 17);
    original.set(marker, total - marker.length);
    smoke.v8Original = original;
    const file = new File([original], "smoke-v8-file-密.bin", { type: "application/octet-stream" });
    smoke.v8EncSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.v8EncSliceSizes.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("policyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    // Invalid policy (human 4 unreferenced) must fail before WebAuthn and emit no download.
    smoke.setValue("policyText", JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [{ id: "board", label: "Board", threshold: 2, members: [1, 2, 3] }]
    }, null, 2));
    smoke.v8BlobCount = smoke.blobs.length;
    smoke.passkeyGetBeforeInvalid = smoke.passkeyGetCount;
    smoke.lastDownload = null;
    document.getElementById("policyFileRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      rowCount: rows.length,
      passkeyBoxes: rows.map((row) => row.querySelector(".quorum-participant-passkey").checked),
      cardActive: document.getElementById("cardActiveInfo").textContent,
      invalidTone: document.getElementById("policyFileStatus").dataset.tone,
      invalidText: document.getElementById("policyFileStatus").textContent,
      fileRunDisabled: document.getElementById("policyFileRunBtn").disabled,
      blobCount: smoke.blobs.length,
      baselineBlobCount: smoke.v8BlobCount,
      lastDownload: smoke.lastDownload,
      getBefore: smoke.passkeyGetBeforeInvalid,
      getAfter: smoke.passkeyGetCount
    };
  })()`);
  const v8CredCountAfterInvalid = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    v8Setup.rowCount !== 4 ||
    JSON.stringify(v8Setup.passkeyBoxes) !== JSON.stringify([true, false, false, false]) ||
    !/尚未载入|cleared|No active/i.test(v8Setup.cardActive) ||
    v8Setup.invalidTone !== "danger" ||
    !/v8 文件加密失败/.test(v8Setup.invalidText) || !/missing index 4/.test(v8Setup.invalidText) ||
    v8Setup.fileRunDisabled ||
    v8Setup.blobCount !== v8Setup.baselineBlobCount ||
    v8Setup.lastDownload !== null ||
    v8Setup.getAfter !== v8Setup.getBefore ||
    v8CredCountAfterInvalid !== v8CredCountBefore
  ) {
    throw new Error("v8 invalid policy did not fail before WebAuthn/download: " + JSON.stringify(v8Setup).slice(0, 800));
  }

  // Duplicate Prism Card across a threshold>1 clause must also fail before any WebAuthn prompt.
  const v8DupSetup = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    rows[1].querySelector(".quorum-card-code").value = ${JSON.stringify(cards[0].code)};
    smoke.setValue("policyText", JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [
        { id: "pair", threshold: 2, members: [1, 2] },
        { id: "rest", threshold: 2, members: [3, 4] }
      ]
    }, null, 2));
    smoke.lastDownload = null;
    document.getElementById("policyFileRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const result = {
      tone: document.getElementById("policyFileStatus").dataset.tone,
      text: document.getElementById("policyFileStatus").textContent,
      blobCount: smoke.blobs.length,
      baselineBlobCount: smoke.v8BlobCount,
      lastDownload: smoke.lastDownload,
      fileRunDisabled: document.getElementById("policyFileRunBtn").disabled,
      getCount: smoke.passkeyGetCount
    };
    rows[1].querySelector(".quorum-card-code").value = ${JSON.stringify(cards[1].code)};
    return result;
  })()`);
  const v8CredCountAfterDuplicate = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    v8DupSetup.tone !== "danger" ||
    !/same Prism Card secret/.test(v8DupSetup.text) ||
    v8DupSetup.blobCount !== v8DupSetup.baselineBlobCount ||
    v8DupSetup.lastDownload !== null ||
    v8DupSetup.fileRunDisabled ||
    v8DupSetup.getCount !== v8Setup.getAfter ||
    v8CredCountAfterDuplicate !== v8CredCountBefore
  ) {
    throw new Error("v8 duplicate-card policy did not fail before WebAuthn/download: " + JSON.stringify(v8DupSetup).slice(0, 700));
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("policyText", JSON.stringify({
      schema: "prism-policy/v1",
      clauses: [
        { id: "board", label: "Board", threshold: 2, members: [1, 2, 3] },
        { id: "chair-legal", label: "Chair + Legal", threshold: 2, members: [1, 4] }
      ]
    }, null, 2));
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v8BlobCountBeforeEncrypt = smoke.blobs.length;
    smoke.v8GetBeforeEncrypt = smoke.passkeyGetCount;
    document.getElementById("policyFileRunBtn").click();
  })()`);
  await expectSuccess("policyFileStatus", "v8 policy file encryption with real WebAuthn PRF", 300000);
  const v8CredCountAfterEncrypt = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v8CredCountAfterEncrypt !== v8CredCountBefore + 1) {
    throw new Error("v8 policy file encryption should create exactly one passkey credential (Alice only): " +
      v8CredCountBefore + " -> " + v8CredCountAfterEncrypt);
  }
  const v8Info = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const core = await import("./shared/tri-color-core.js");
    const container = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    smoke.v8Container = container;
    smoke.v8Digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", smoke.v8Original)));
    const parsed = core.parseFileHeaderV8(container);
    const header = parsed.header;
    const headerLength = parsed.headerLength;
    const headerText = new TextDecoder().decode(container.slice(16 + 4, headerLength));
    let offset = headerLength;
    const metaLength = new DataView(container.buffer, container.byteOffset + offset, 4).getUint32(0, false);
    const metaCipher = container.slice(offset + 4, offset + 4 + Math.min(metaLength, 300));
    offset += 4 + metaLength;
    const dataRecordLengths = [];
    let totalPlainBytes = 0;
    while (offset < container.length) {
      const recordLength = new DataView(container.buffer, container.byteOffset + offset, 4).getUint32(0, false);
      dataRecordLengths.push(recordLength);
      totalPlainBytes += recordLength - 16;
      offset += 4 + recordLength;
    }
    const findBytes = (haystack, needle) => {
      outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
        for (let j = 0; j < needle.length; j += 1) {
          if (haystack[i + j] !== needle[j]) continue outer;
        }
        return true;
      }
      return false;
    };
    const encoder = new TextEncoder();
    const containerText = new TextDecoder("latin1").decode(container);
    return {
      status: document.getElementById("policyFileStatus").textContent,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      magic: new TextDecoder().decode(container.slice(0, 16)),
      containerSize: container.length,
      headerLength,
      header,
      headerText,
      metaLength,
      metaLooksPlain: new TextDecoder().decode(metaCipher).includes("filename"),
      dataRecordLengths,
      totalPlainBytes,
      sliceSizes: smoke.v8EncSliceSizes.slice(),
      digest: smoke.v8Digest,
      containsMarker: findBytes(container, encoder.encode("v8-stream-secret-marker-0123456789")),
      containsFilename: findBytes(container, encoder.encode("smoke-v8-file-")),
      containsPassphrase: findBytes(container, encoder.encode("quorum-pass-1")),
      containsCard0: findBytes(container, encoder.encode(${JSON.stringify(cards[0].code)})),
      containsCard1: findBytes(container, encoder.encode(${JSON.stringify(cards[1].code)})),
      containsPrfField: containerText.includes('"prf"'),
      headerHasTitle: Object.prototype.hasOwnProperty.call(header, "title"),
      headerHasFilename: Object.prototype.hasOwnProperty.call(header, "filename"),
      headerHasMime: Object.prototype.hasOwnProperty.call(header, "mimeType"),
      headerHasSecretText: headerText.includes("smoke-v8") || headerText.includes("v8-stream-secret-marker") ||
        headerText.includes("quorum-pass-1") || headerText.includes("Smoke v8 Policy Stream Title"),
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeEncrypt,
      getDelta: smoke.passkeyGetCount - smoke.v8GetBeforeEncrypt,
      fileRunDisabled: document.getElementById("policyFileRunBtn").disabled,
      policyRunDisabled: document.getElementById("policyRunBtn").disabled,
      cardActive: document.getElementById("cardActiveInfo").textContent
    };
  })()`);
  const v8Header = v8Info.header;
  const v8Clauses = v8Header && v8Header.policy ? v8Header.policy.clauses : [];
  const v8AlicePasskey = v8Header && v8Header.humans && v8Header.humans[0] ? v8Header.humans[0].passkey : null;
  const v8ExpectedPlainBytes = 2 * 1024 * 1024 + 333;
  if (
    v8Info.magic !== "PRISMSEALFILEv8\n" ||
    v8Info.downloadName !== "smoke-v8-file-密.bin.pseal" ||
    v8Header.version !== "tri-color-file/v8" ||
    !/^[0-9a-f]{16}$/.test(v8Header.policyId || "") ||
    !/^[0-9a-f]{16}$/.test(v8Header.fileId || "") ||
    v8Header.chunkSize !== 1048576 ||
    v8Header.humans.length !== 4 ||
    JSON.stringify(v8Header.humans.map((human) => human.label)) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    !v8Header.humans.every((human) => human.kdf && human.kdf.name === "argon2id") ||
    JSON.stringify(v8Header.humans.map((human) => human.hasPassphrase)) !== JSON.stringify([true, false, true, true]) ||
    v8Header.humans[0].passkey === null || v8Header.humans[1].passkey !== null ||
    v8Header.humans[2].passkey !== null || v8Header.humans[3].passkey !== null ||
    !v8AlicePasskey ||
    Object.keys(v8AlicePasskey).sort().join(",") !== "credentialId,rpId,salt" ||
    !/^[A-Za-z0-9_-]{8,1366}$/.test(v8AlicePasskey.credentialId || "") ||
    v8AlicePasskey.rpId !== "localhost" || v8AlicePasskey.salt.length !== 44 ||
    v8Clauses.length !== 2 ||
    JSON.stringify(v8Clauses.map((clause) => clause.id)) !== JSON.stringify(["board", "chair-legal"]) ||
    JSON.stringify(v8Clauses.map((clause) => clause.label)) !== JSON.stringify(["Board", "Chair + Legal"]) ||
    JSON.stringify(v8Clauses.map((clause) => clause.threshold)) !== JSON.stringify([2, 2]) ||
    JSON.stringify(v8Clauses.map((clause) => clause.members.map((member) => member.index))) !== JSON.stringify([[1, 2, 3], [1, 4]]) ||
    !v8Clauses.every((clause) => clause.members.every((member) => atob(member.wrapIv).length === 12 && atob(member.wrappedShare).length === 48)) ||
    !(v8Info.headerLength > 20 && v8Info.headerLength <= 16 + 4 + 64 * 1024) ||
    JSON.stringify(v8Info.sliceSizes) !== JSON.stringify([1048576, 1048576, 333]) ||
    JSON.stringify(v8Info.dataRecordLengths) !== JSON.stringify([1048592, 1048592, 349]) ||
    v8Info.totalPlainBytes !== v8ExpectedPlainBytes ||
    v8Info.containerSize !== v8Info.headerLength + 4 + v8Info.metaLength + (4 + 1048592) * 2 + (4 + 349) ||
    !(v8Info.metaLength >= 16 && v8Info.metaLength <= 16 * 1024 + 16) ||
    v8Info.metaLooksPlain ||
    v8Info.containsMarker || v8Info.containsFilename || v8Info.containsPassphrase ||
    v8Info.containsCard0 || v8Info.containsCard1 || v8Info.containsPrfField ||
    v8Info.headerHasTitle || v8Info.headerHasFilename || v8Info.headerHasMime ||
    v8Info.headerHasSecretText ||
    v8Info.blobDelta !== 1 || v8Info.getDelta !== 1 ||
    !/v8 Prism Policy stream file generated/.test(v8Info.status) ||
    !v8Info.status.includes(v8Header.policyId) ||
    !/2 clauses/.test(v8Info.status) || !/Board 2-of-3/.test(v8Info.status) ||
    !/Chair \+ Legal 2-of-2/.test(v8Info.status) ||
    !/4 humans/.test(v8Info.status) || !/3 chunks/.test(v8Info.status) ||
    !/Argon2id/.test(v8Info.status) ||
    !/passkey PRF required for 1 share \(Alice\)/.test(v8Info.status) ||
    !/rpId localhost/.test(v8Info.status) ||
    !/metadata encrypted/.test(v8Info.status) ||
    !/public header/.test(v8Info.status) || !/no filename or title/.test(v8Info.status) ||
    !v8Info.status.includes("smoke-v8-file-密.bin.pseal") ||
    !/no JSON\/HTML export/.test(v8Info.status) ||
    v8Info.status.includes("quorum-pass-1") || v8Info.status.includes(cards[0].code) ||
    v8Info.fileRunDisabled || v8Info.policyRunDisabled ||
    !/尚未载入/.test(v8Info.cardActive)
  ) {
    throw new Error("Unexpected v8 policy file encryption state: " + JSON.stringify(v8Info).slice(0, 1600));
  }
  transcript.push("v8 Prism Policy Stream encrypt: invalid policy (human 4 unreferenced) and duplicate Prism Card in threshold>1 clause rejected before WebAuthn with 0 PRFs / 0 credentials / no download; 4-human 2-clause policy (board 2-of-3 OR chair-legal 2-of-2, passkey only on Alice) streamed a 2 MiB + 333 B file in 3 chunks via File.slice with real WebAuthn PRF (+1 credential only), no active Prism Card required; PRISMSEALFILEv8 magic, 64 KiB-bounded header without filename/title/MIME, encrypted metadata, no plaintext/filename/card/passphrase/prf in container OK");

  // Import the v8 .pseal into the Human Wall decrypt section (reads only a bounded header prefix).
  const v8Import = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    smoke.v8File = new File([smoke.v8Container], "smoke-v8-file-密.bin.pseal", {
      type: "application/octet-stream",
      lastModified: 1700000000000
    });
    smoke.v8DecSlices = [];
    const rawSlice = smoke.v8File.slice.bind(smoke.v8File);
    smoke.v8File.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? smoke.v8File.size : end;
      smoke.v8DecSlices.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(smoke.v8File);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      statusTone: document.getElementById("quorumDecryptStatus").dataset.tone,
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      sourceValue: document.getElementById("quorumDecryptSource").value,
      rows: rows.length,
      labels: rows.map((row) => row.querySelector("strong").textContent),
      shareIndexes: rows.map((row) => row.dataset.shareIndex),
      shareMeta: rows.map((row) => row.querySelector(".share-head-meta").textContent),
      shareNotes: rows.map((row) => {
        const note = row.querySelector(".quorum-share-passkey-note");
        return note ? note.textContent : "";
      }),
      passkeyRowFlags: rows.map((row) => row.dataset.passkeyRequired),
      passkeyRowClasses: rows.map((row) => row.classList.contains("quorum-passkey-share")),
      rowFieldsOk: rows.every((row) =>
        row.querySelectorAll(".quorum-share-color").length === 3 &&
        !!row.querySelector(".quorum-share-passphrase") &&
        !!row.querySelector(".quorum-share-card") &&
        !!row.querySelector(".quorum-fill-current-card")
      ),
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
      passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      passkeyNote: document.getElementById("quorumPasskeyDecryptNote").textContent,
      decSlices: smoke.v8DecSlices.slice()
    };
  })()`);
  if (
    v8Import.metaTone !== "success" ||
    !/Parsed v8 Prism Policy file/.test(v8Import.meta) ||
    !/any one clause unlocks \(OR semantics\)/.test(v8Import.meta) ||
    !/filename \(local\): smoke-v8-file-密\.bin\.pseal/.test(v8Import.meta) ||
    !v8Import.meta.includes(v8Header.policyId) ||
    !/2 clauses/.test(v8Import.meta) || !/Board 2-of-3/.test(v8Import.meta) ||
    !/Chair \+ Legal 2-of-2/.test(v8Import.meta) ||
    !/4 humans/.test(v8Import.meta) ||
    !/Board \(board\): 2 of 3 humans \[Alice, Bob, Carol\]/.test(v8Import.meta) ||
    !/Chair \+ Legal \(chair-legal\): 2 of 2 humans \[Alice, Dave\]/.test(v8Import.meta) ||
    !/passkey PRF required for 1 share \(Alice\)/.test(v8Import.meta) ||
    !/public header/.test(v8Import.meta) || !/metadata encrypted/.test(v8Import.meta) ||
    /· title:/.test(v8Import.meta) || v8Import.meta.includes("Smoke v8 Policy Stream Title") ||
    v8Import.statusTone !== "" ||
    !/v8 Prism Policy file parsed/.test(v8Import.status) ||
    !/使用 Passkey PRF 验证并解密/.test(v8Import.status) ||
    !/0 PRFs/.test(v8Import.status) ||
    v8Import.output !== "" || v8Import.sourceValue !== "" ||
    v8Import.rows !== 4 ||
    JSON.stringify(v8Import.labels) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    JSON.stringify(v8Import.shareIndexes) !== JSON.stringify(["1", "2", "3", "4"]) ||
    !/Human 1 \/ 4/.test(v8Import.shareMeta[0]) || !/需要口令/.test(v8Import.shareMeta[0]) || !/需要 Passkey PRF/.test(v8Import.shareMeta[0]) ||
    !/Human 2 \/ 4/.test(v8Import.shareMeta[1]) || !/无需口令/.test(v8Import.shareMeta[1]) || !/无需 Passkey/.test(v8Import.shareMeta[1]) ||
    !/Human 4 \/ 4/.test(v8Import.shareMeta[3]) || !/需要口令/.test(v8Import.shareMeta[3]) ||
    !v8Import.rowFieldsOk ||
    !v8Import.shareNotes[0].includes(v8AlicePasskey.credentialId) || !/localhost/.test(v8Import.shareNotes[0]) ||
    v8Import.shareNotes[1] !== "" || v8Import.shareNotes[2] !== "" || v8Import.shareNotes[3] !== "" ||
    JSON.stringify(v8Import.passkeyRowFlags) !== JSON.stringify(["true", "false", "false", "false"]) ||
    JSON.stringify(v8Import.passkeyRowClasses) !== JSON.stringify([true, false, false, false]) ||
    v8Import.decryptDisabled || v8Import.passkeyBtnHidden || v8Import.passkeyBtnDisabled ||
    v8Import.passkeyNoteHidden ||
    !/v8 Prism Policy 文件 含 Passkey 份额/.test(v8Import.passkeyNote) ||
    !/Alice/.test(v8Import.passkeyNote) || !/localhost/.test(v8Import.passkeyNote) ||
    !/任意一个条款满足即可解密/.test(v8Import.passkeyNote) ||
    JSON.stringify(v8Import.decSlices) !== JSON.stringify([65556])
  ) {
    throw new Error("Unexpected v8 policy file import/UI state: " + JSON.stringify(v8Import).slice(0, 1500));
  }

  // Clicking parse with the v8 file loaded must keep it active and keep typed share rows.
  const v8Keep = await cdp.evaluate(`(async () => {
    const row1 = document.querySelector('#quorumDecryptRows [data-share-index="1"]');
    row1.querySelectorAll(".quorum-share-color").forEach((input, index) => {
      input.value = ["#FF0033", "#00C853", "#2979FF"][index];
    });
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    document.getElementById("quorumParseBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      rows: rows.length,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      keptRow1Color: rows[0].querySelector(".quorum-share-color").value,
      keptRow1Card: rows[0].querySelector(".quorum-share-card").value,
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled
    };
  })()`);
  if (
    v8Keep.rows !== 4 ||
    !/Parsed v8 Prism Policy file/.test(v8Keep.meta) ||
    v8Keep.keptRow1Color !== "#FF0033" ||
    v8Keep.keptRow1Card !== cards[0].code ||
    v8Keep.passkeyBtnDisabled
  ) {
    throw new Error("v8 policy file parse button did not keep the loaded file/rows: " + JSON.stringify(v8Keep).slice(0, 600));
  }

  // Fill Bob too; the normal button must only show the neutral passkey prompt and not decrypt.
  const v8Neutral = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const row2 = document.querySelector('#quorumDecryptRows [data-share-index="2"]');
    row2.querySelectorAll(".quorum-share-color").forEach((input, index) => {
      input.value = ["#112233", "#445566", "#778899"][index];
    });
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    smoke.v8BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastDownload = null;
    smoke.v8GetBeforeNeutral = smoke.passkeyGetCount;
    document.getElementById("quorumDecryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      blobCount: smoke.blobs.length,
      baselineBlobCount: smoke.v8BlobCountBeforeDecrypt,
      lastDownload: smoke.lastDownload,
      getBefore: smoke.v8GetBeforeNeutral,
      getAfter: smoke.passkeyGetCount
    };
  })()`);
  if (
    v8Neutral.tone !== "" ||
    !/Passkey verification available/.test(v8Neutral.text) ||
    !/v8 Prism Policy file/.test(v8Neutral.text) ||
    !/使用 Passkey PRF 验证并解密/.test(v8Neutral.text) ||
    !/Nothing was decrypted/.test(v8Neutral.text) ||
    v8Neutral.output !== "" ||
    v8Neutral.blobCount !== v8Neutral.baselineBlobCount ||
    v8Neutral.lastDownload !== null ||
    v8Neutral.getAfter !== v8Neutral.getBefore
  ) {
    throw new Error("v8 policy file normal decrypt did not show the neutral passkey prompt: " + JSON.stringify(v8Neutral).slice(0, 700));
  }

  // Alice (passkey) + Bob (card-only): board 2-of-3 satisfied; exactly one PRF assertion for Alice.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.v8DecSlices.length = 0;
    smoke.v8BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v8GetBeforePasskey = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    '(() => { const s = document.getElementById("quorumDecryptStatus"); return s.dataset.tone === "success" && /v8 Prism Policy file decrypted/.test(s.textContent); })()',
    "v8 policy file decryption with Alice passkey + Bob",
    180000
  );
  const v8DecryptInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return {
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      mimeType: smoke.lastBlob ? smoke.lastBlob.type : "",
      plainSize: bytes.length,
      digest,
      sliceSizes: smoke.v8DecSlices.slice(),
      getDelta: smoke.passkeyGetCount - smoke.v8GetBeforePasskey,
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeDecrypt,
      quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled,
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled
    };
  })()`);
  const v8CredCountAfterDecrypt = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    !/Policy clause satisfied\. v8 Prism Policy file decrypted/.test(v8DecryptInfo.status) ||
    !v8DecryptInfo.status.includes(v8Header.policyId) ||
    !/2 clauses/.test(v8DecryptInfo.status) || !/4 humans/.test(v8DecryptInfo.status) ||
    !/3 chunk\(s\)/.test(v8DecryptInfo.status) ||
    !v8DecryptInfo.status.includes(String(v8ExpectedPlainBytes) + " bytes") ||
    !/2 share row\(s\) submitted/.test(v8DecryptInfo.status) ||
    !/1 passkey PRF verified/.test(v8DecryptInfo.status) ||
    !v8DecryptInfo.status.includes("downloaded smoke-v8-file-密.bin") ||
    v8DecryptInfo.output !== "" ||
    v8DecryptInfo.downloadName !== "smoke-v8-file-密.bin" ||
    v8DecryptInfo.mimeType !== "application/octet-stream" ||
    v8DecryptInfo.plainSize !== v8ExpectedPlainBytes ||
    JSON.stringify(v8DecryptInfo.digest) !== JSON.stringify(v8Info.digest) ||
    v8DecryptInfo.getDelta !== 1 ||
    v8DecryptInfo.blobDelta !== 1 ||
    v8CredCountAfterDecrypt !== v8CredCountBefore + 1 ||
    v8DecryptInfo.quorumBtnDisabled || v8DecryptInfo.passkeyBtnDisabled ||
    v8DecryptInfo.sliceSizes.length < 7 ||
    Math.max(...v8DecryptInfo.sliceSizes) > 1048576 + 20
  ) {
    throw new Error("Unexpected v8 policy file decryption (Alice + Bob): " + JSON.stringify(v8DecryptInfo).slice(0, 1100));
  }

  // Card-only humans 2 + 3 (board 2-of-3): passkey button must acquire zero PRFs.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row1 = byIndex.get("1");
    row1.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row1.querySelector(".quorum-share-passphrase").value = "";
    row1.querySelector(".quorum-share-card").value = "";
    const row3 = byIndex.get("3");
    ["#102030", "#405060", "#708090"].forEach((color, index) => {
      row3.querySelectorAll(".quorum-share-color")[index].value = color;
    });
    row3.querySelector(".quorum-share-passphrase").value = "quorum-pass-3";
    row3.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[2].code)};
    smoke.v8DecSlices.length = 0;
    smoke.v8BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v8GetBeforeCardOnly = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    '(() => { const s = document.getElementById("quorumDecryptStatus"); return s.dataset.tone === "success" && /v8 Prism Policy file decrypted/.test(s.textContent) && /0 passkey PRF verified/.test(s.textContent); })()',
    "v8 policy file decryption with card-only humans 2+3 (0 PRFs)",
    120000
  );
  const v8NoPrf = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return {
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      plainSize: bytes.length,
      digest,
      getDelta: smoke.passkeyGetCount - smoke.v8GetBeforeCardOnly,
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeDecrypt
    };
  })()`);
  const v8CredCountAfterNoPrf = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    !/2 share row\(s\) submitted/.test(v8NoPrf.status) ||
    !/0 passkey PRF verified/.test(v8NoPrf.status) ||
    v8NoPrf.output !== "" ||
    v8NoPrf.downloadName !== "smoke-v8-file-密.bin" ||
    v8NoPrf.plainSize !== v8ExpectedPlainBytes ||
    JSON.stringify(v8NoPrf.digest) !== JSON.stringify(v8Info.digest) ||
    v8NoPrf.getDelta !== 0 ||
    v8NoPrf.blobDelta !== 1 ||
    v8CredCountAfterNoPrf !== v8CredCountBefore + 1
  ) {
    throw new Error("Unexpected v8 0-PRF card-only decryption: " + JSON.stringify(v8NoPrf).slice(0, 1000));
  }

  // Bob (board only) + Dave (chair-legal only) satisfy no clause: rejected with the core message, no download.
  const v8Insufficient = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row3 = byIndex.get("3");
    row3.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row3.querySelector(".quorum-share-passphrase").value = "";
    row3.querySelector(".quorum-share-card").value = "";
    const row4 = byIndex.get("4");
    ["#AA3355", "#33AA77", "#3366CC"].forEach((color, index) => {
      row4.querySelectorAll(".quorum-share-color")[index].value = color;
    });
    row4.querySelector(".quorum-share-passphrase").value = "quorum-pass-4";
    row4.querySelector(".quorum-share-card").value = smoke.v7Card4.code;
    smoke.v8BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastDownload = null;
    smoke.v8GetBeforeInsufficient = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 60000) {
      const s = document.getElementById("quorumDecryptStatus");
      if (s.dataset.tone === "danger") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeDecrypt,
      lastDownload: smoke.lastDownload,
      getDelta: smoke.passkeyGetCount - smoke.v8GetBeforeInsufficient
    };
  })()`);
  if (
    v8Insufficient.tone !== "danger" ||
    !/Decrypt failed: Not enough valid human shares to satisfy any policy clause for this v8 file\./.test(v8Insufficient.text) ||
    v8Insufficient.output !== "" ||
    v8Insufficient.blobDelta !== 0 ||
    v8Insufficient.lastDownload !== null ||
    v8Insufficient.getDelta !== 0
  ) {
    throw new Error("Unexpected v8 insufficient-clause rejection: " + JSON.stringify(v8Insufficient).slice(0, 800));
  }

  // Replacement v8 file (same header/policyId, new name/mtime) re-renders fresh rows and metadata.
  const v8Replacement = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const row2 = document.querySelector('#quorumDecryptRows [data-share-index="2"]');
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    const replacement = new File([smoke.v8Container], "smoke-v8-replaced.pseal", {
      type: "application/octet-stream",
      lastModified: 1700000001234
    });
    const dt = new DataTransfer();
    dt.items.add(replacement);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      rows: rows.length,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      staleRow2Card: rows[1] ? rows[1].querySelector(".quorum-share-card").value : "missing",
      rowLabels: rows.map((row) => row.querySelector("strong").textContent),
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value
    };
  })()`);
  if (
    v8Replacement.rows !== 4 ||
    !/filename \(local\): smoke-v8-replaced\.pseal/.test(v8Replacement.meta) ||
    v8Replacement.staleRow2Card !== "" ||
    JSON.stringify(v8Replacement.rowLabels) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    !/v8 Prism Policy file parsed/.test(v8Replacement.status) ||
    v8Replacement.output !== ""
  ) {
    throw new Error("v8 replacement file did not re-render fresh rows: " + JSON.stringify(v8Replacement).slice(0, 800));
  }

  // Non-v8 file and malformed v8 header must clear rows/buttons and surface clear errors.
  const v8BadInputs = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const input = document.getElementById("quorumPolicyFileInput");
    const importFile = async (file) => {
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      return {
        metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
        meta: document.getElementById("quorumDecryptMeta").textContent,
        rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
        decryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
        passkeyHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
        passkeyDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
        output: document.getElementById("quorumDecryptOutput").value
      };
    };
    const plain = await importFile(new File([new TextEncoder().encode("not a v8 policy stream")], "plain.txt", { type: "text/plain" }));
    const malformedBytes = new Uint8Array(16 + 4 + 2);
    malformedBytes.set(new TextEncoder().encode("PRISMSEALFILEv8\\n"), 0);
    new DataView(malformedBytes.buffer).setUint32(16, 2, false);
    malformedBytes.set([123, 125], 20);
    const malformed = await importFile(new File([malformedBytes], "broken-v8.pseal", { type: "application/octet-stream" }));
    return { plain, malformed };
  })()`);
  const badPlain = v8BadInputs.plain;
  const badHeader = v8BadInputs.malformed;
  if (
    badPlain.metaTone !== "danger" ||
    !/Not a v8 Prism Policy \.pseal file/.test(badPlain.meta) ||
    !/PRISMSEALFILEv8/.test(badPlain.meta) ||
    badPlain.rows !== 0 || !badPlain.decryptDisabled ||
    !badPlain.passkeyHidden || !badPlain.passkeyDisabled || badPlain.output !== "" ||
    badHeader.metaTone !== "danger" ||
    !/v8 Prism Policy header parse failed/.test(badHeader.meta) ||
    !/Unsupported or invalid tri-color file container/.test(badHeader.meta) ||
    badHeader.rows !== 0 || !badHeader.decryptDisabled ||
    !badHeader.passkeyHidden || !badHeader.passkeyDisabled || badHeader.output !== ""
  ) {
    throw new Error("v8 bad input handling failed: " + JSON.stringify(v8BadInputs).slice(0, 900));
  }

  // Loading a valid v8 file clears the textarea; pasting v7 packet JSON then clears the v8 state and renders v7 rows.
  const v8Reimport = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const file = new File([smoke.v8Container], "smoke-v8-file-密.bin.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const result = {
      metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
      sourceValue: document.getElementById("quorumDecryptSource").value,
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled
    };
    smoke.setValue("quorumDecryptSource", smoke.v7PolicyJson);
    return result;
  })()`);
  if (
    v8Reimport.metaTone !== "success" ||
    !/Parsed v8 Prism Policy file/.test(v8Reimport.meta) ||
    v8Reimport.rows !== 4 || v8Reimport.sourceValue !== "" || v8Reimport.decryptDisabled
  ) {
    throw new Error("v8 re-import did not clear the textarea/render rows: " + JSON.stringify(v8Reimport).slice(0, 700));
  }
  await cdp.waitFor(
    '(() => { const m = document.getElementById("quorumDecryptMeta"); return m.dataset.tone === "success" && /Parsed v7 Prism Policy packet/.test(m.textContent) && document.querySelectorAll("#quorumDecryptRows [data-share-index]").length === 4; })()',
    "v7 packet JSON replaces the loaded v8 file state",
    15000
  );
  const v8ToV7 = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      meta: document.getElementById("quorumDecryptMeta").textContent,
      rows: rows.length,
      labels: rows.map((row) => row.querySelector("strong").textContent),
      status: document.getElementById("quorumDecryptStatus").textContent,
      passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyNote: document.getElementById("quorumPasskeyDecryptNote").textContent
    };
  })()`);
  if (
    !/Parsed v7 Prism Policy packet/.test(v8ToV7.meta) ||
    !/title: Smoke v7 Policy/.test(v8ToV7.meta) ||
    /Parsed v8 Prism Policy file/.test(v8ToV7.meta) ||
    v8ToV7.rows !== 4 ||
    JSON.stringify(v8ToV7.labels) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    !/Packet parsed/.test(v8ToV7.status) ||
    v8ToV7.passkeyBtnHidden ||
    !/v7 Prism Policy 含 Passkey 份额/.test(v8ToV7.passkeyNote)
  ) {
    throw new Error("v7 packet JSON did not replace the v8 file state cleanly: " + JSON.stringify(v8ToV7).slice(0, 900));
  }

  // A v8 file with no passkey humans decrypts with the normal button (no neutral prompt, no WebAuthn).
  const v8NoPasskey = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const core = await import("./shared/tri-color-core.js");
    const container = await core.encryptPolicyFileBytes(
      new TextEncoder().encode("v8 no-passkey policy file secret"),
      "v8-nopasskey.txt",
      "text/plain",
      [
        { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", cardCode: ${JSON.stringify(cards[0].code)} },
        { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", cardCode: ${JSON.stringify(cards[1].code)} }
      ],
      { schema: "prism-policy/v1", clauses: [{ id: "pair", label: "Pair", threshold: 2, members: [1, 2] }] },
      { kdf: "pbkdf2", iterations: 600000 }
    );
    smoke.v8NoPasskeyContainer = container;
    const file = new File([container], "v8-nopasskey.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const importedRows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const imported = {
      meta: document.getElementById("quorumDecryptMeta").textContent,
      rows: importedRows.length,
      passkeyHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
      status: document.getElementById("quorumDecryptStatus").textContent
    };
    const fill = (row, colors, passphrase, card) => {
      row.querySelectorAll(".quorum-share-color").forEach((inputEl, index) => { inputEl.value = colors[index]; });
      row.querySelector(".quorum-share-passphrase").value = passphrase;
      row.querySelector(".quorum-share-card").value = card;
    };
    fill(importedRows[0], ["#FF0033", "#00C853", "#2979FF"], "quorum-pass-1", ${JSON.stringify(cards[0].code)});
    fill(importedRows[1], ["#112233", "#445566", "#778899"], "", ${JSON.stringify(cards[1].code)});
    smoke.v8BlobCountBeforeNoPasskey = smoke.blobs.length;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v8GetBeforeNoPasskey = smoke.passkeyGetCount;
    document.getElementById("quorumDecryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 60000) {
      const s = document.getElementById("quorumDecryptStatus");
      if (s.dataset.tone === "success" || s.dataset.tone === "danger") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const statusNode = document.getElementById("quorumDecryptStatus");
    const downloaded = smoke.lastBlob ? await smoke.lastBlob.text() : "";
    return {
      imported,
      statusTone: statusNode.dataset.tone,
      status: statusNode.textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      downloaded,
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeNoPasskey,
      getDelta: smoke.passkeyGetCount - smoke.v8GetBeforeNoPasskey
    };
  })()`);
  if (
    v8NoPasskey.imported.rows !== 2 ||
    !/Parsed v8 Prism Policy file/.test(v8NoPasskey.imported.meta) ||
    !/no passkey shares/.test(v8NoPasskey.imported.meta) ||
    !v8NoPasskey.imported.passkeyHidden || !v8NoPasskey.imported.passkeyNoteHidden ||
    v8NoPasskey.imported.decryptDisabled ||
    !/用人类份额解密/.test(v8NoPasskey.imported.status) ||
    v8NoPasskey.statusTone !== "success" ||
    !/Policy clause satisfied\. v8 Prism Policy file decrypted/.test(v8NoPasskey.status) ||
    !/2 humans/.test(v8NoPasskey.status) || !/1 clause/.test(v8NoPasskey.status) ||
    !/0 passkey PRF verified/.test(v8NoPasskey.status) ||
    v8NoPasskey.output !== "" ||
    v8NoPasskey.downloadName !== "v8-nopasskey.txt" ||
    v8NoPasskey.downloaded !== "v8 no-passkey policy file secret" ||
    v8NoPasskey.blobDelta !== 1 || v8NoPasskey.getDelta !== 0
  ) {
    throw new Error("v8 no-passkey policy file normal decrypt failed: " + JSON.stringify(v8NoPasskey).slice(0, 1000));
  }

  // File panel must explicitly redirect v6 .pseal files to the Human Wall decrypt section (no decrypt/download).
  const v6FilePanel = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("file");
    const file = new File([new TextEncoder().encode("PRISMSEALFILEv6\\n")], "fake-v6.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.v8BlobCountBeforeV6Panel = smoke.blobs.length;
    smoke.lastDownload = null;
    document.getElementById("fileDecryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const s = document.getElementById("fileStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeV6Panel,
      lastDownload: smoke.lastDownload
    };
  })()`);
  if (
    v6FilePanel.tone !== "danger" ||
    !/v6 Quorum Stream and v8 Prism Policy streaming files are decrypted in the Human Wall/.test(v6FilePanel.text) ||
    !/导入 v6 阈值流 \/ v8 策略流 \.pseal 文件/.test(v6FilePanel.text) ||
    !/File panel handles v3\/v5 single-share files/.test(v6FilePanel.text) ||
    v6FilePanel.blobDelta !== 0 ||
    v6FilePanel.lastDownload !== null
  ) {
    throw new Error("File panel v6 rejection changed: " + JSON.stringify(v6FilePanel).slice(0, 700));
  }

  // File panel must explicitly redirect v8 .pseal files to the Human Wall decrypt section (no decrypt/download).
  const v8FilePanel = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("file");
    smoke.setChecked("fileHumanGate", false);
    const file = new File([smoke.v8Container], "smoke-v8-file-密.bin.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.v8BlobCountBeforeFilePanel = smoke.blobs.length;
    smoke.lastDownload = null;
    document.getElementById("fileDecryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const s = document.getElementById("fileStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      blobDelta: smoke.blobs.length - smoke.v8BlobCountBeforeFilePanel,
      lastDownload: smoke.lastDownload
    };
  })()`);
  if (
    v8FilePanel.tone !== "danger" ||
    !/v8 Prism Policy streaming files are decrypted in the Human Wall/.test(v8FilePanel.text) ||
    !/导入 v6 阈值流 \/ v8 策略流 \.pseal 文件/.test(v8FilePanel.text) ||
    !/File panel handles v3\/v5 single-share files/.test(v8FilePanel.text) ||
    v8FilePanel.blobDelta !== 0 ||
    v8FilePanel.lastDownload !== null
  ) {
    throw new Error("File panel v8 redirect message was unexpected: " + JSON.stringify(v8FilePanel).slice(0, 700));
  }
  await cdp.evaluate('window.__smoke.clickTab("human")');
  transcript.push("v8 Prism Policy Stream decrypt: .pseal import read only a 65,556-byte header prefix and rendered 4 human rows + clause/passkey metadata (no title shown); parse button kept the loaded file/rows; normal button neutral prompt OK; passkey button with Alice + Bob matched original bytes (3 chunks, 2,097,485 bytes, 1 PRF assertion) OK; card-only Bob + Carol decrypted with 0 new PRF requests OK; Bob + Dave (no satisfied clause) rejected with the core v8 message and no download; replacement file re-rendered fresh rows/metadata; non-v8 and malformed v8 headers cleared rows/buttons with clear errors; v7 packet JSON clears the v8 state and routes back to packet logic; v8 no-passkey policy file decrypts with the normal button (0 WebAuthn); File panel redirects both v6 and v8 .pseal files to Human Wall OK");

  // --- v6 Quorum Stream: k-of-n streaming .pseal file with real WebAuthn PRF.
  // Chrome's virtual authenticator keeps at most 3 resident credentials; clear the earlier v8/v7/v5
  // credentials so exactly one fresh passkey (Alice) can be created for the v6 file.
  await cdp.send("WebAuthn.clearCredentials", { authenticatorId: virtualAuthenticator.authenticatorId });
  const v6CredCountBefore = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v6CredCountBefore !== 0) {
    throw new Error("Expected the virtual authenticator credentials to be cleared before v6 tests, got " + v6CredCountBefore);
  }
  const v6Setup = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    document.getElementById("cardClearBtn").click();
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length < 4) {
      document.getElementById("quorumAddParticipantBtn").click();
    }
    while (document.querySelectorAll("#quorumParticipants .quorum-participant-row").length > 4) {
      const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
      rows[rows.length - 1].querySelector(".quorum-remove-participant").click();
    }
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "");
    smoke.setValue("quorumTitle", "Smoke v6 Quorum Stream Title");
    smoke.setValue("quorumPlain", "浏览器冒烟测试 · v6 textarea stays unused by file encryption");
    const rows = [...document.querySelectorAll("#quorumParticipants .quorum-participant-row")];
    const specs = [
      { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", card: ${JSON.stringify(cards[0].code)}, passkey: true },
      { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", card: ${JSON.stringify(cards[1].code)}, passkey: false },
      { label: "Carol", colors: ["#102030", "#405060", "#708090"], passphrase: "quorum-pass-3", card: ${JSON.stringify(cards[2].code)}, passkey: false },
      { label: "Dave", colors: ["#AA3355", "#33AA77", "#3366CC"], passphrase: "quorum-pass-4", card: smoke.v7Card4.code, passkey: false }
    ];
    const applySpec = (row, spec) => {
      row.querySelector(".quorum-label").value = spec.label;
      [...row.querySelectorAll(".quorum-color")].forEach((input, colorIndex) => { input.value = spec.colors[colorIndex]; });
      row.querySelector(".quorum-passphrase").value = spec.passphrase;
      row.querySelector(".quorum-card-code").value = spec.card;
      const box = row.querySelector(".quorum-participant-passkey");
      box.checked = spec.passkey;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const clearRow = (row) => {
      row.querySelector(".quorum-label").value = "";
      row.querySelectorAll(".quorum-color").forEach((input) => { input.value = ""; });
      row.querySelector(".quorum-passphrase").value = "";
      row.querySelector(".quorum-card-code").value = "";
      const box = row.querySelector(".quorum-participant-passkey");
      box.checked = false;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    };
    rows.forEach((row, index) => applySpec(row, specs[index]));
    smoke.setValue("quorumThreshold", "2");
    const total = 2 * 1024 * 1024 + 333;
    const original = new Uint8Array(total);
    for (let i = 0; i < total; i += 1) {
      original[i] = (i * 37 + ((i >> 8) * 11) + 5) & 255;
    }
    const marker = new TextEncoder().encode("v6-stream-secret-marker-0123456789");
    original.set(marker, 0);
    original.set(marker, 1024 * 1024 + 23);
    original.set(marker, total - marker.length);
    smoke.v6Original = original;
    const file = new File([original], "smoke-v6-file-密.bin", { type: "application/octet-stream" });
    smoke.v6EncSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.v6EncSliceSizes.push(e - s);
      return rawSlice(start, end, type);
    };
    smoke.v6EncryptFile = file;
    const fileInput = document.getElementById("quorumFileInput");
    // Missing file must be rejected before WebAuthn.
    fileInput.value = "";
    smoke.v6BlobBaseline = smoke.blobs.length;
    smoke.lastDownload = null;
    smoke.passkeyGetBeforeInvalid = smoke.passkeyGetCount;
    document.getElementById("quorumFileRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const missing = {
      tone: document.getElementById("quorumFileStatus").dataset.tone,
      text: document.getElementById("quorumFileStatus").textContent,
      blobCount: smoke.blobs.length,
      baselineBlobCount: smoke.v6BlobBaseline,
      lastDownload: smoke.lastDownload,
      getBefore: smoke.passkeyGetBeforeInvalid,
      getCount: smoke.passkeyGetCount
    };
    const dt = new DataTransfer();
    dt.items.add(file);
    fileInput.files = dt.files;
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    // Duplicate Prism Card in threshold > 1 must fail before any WebAuthn prompt / download.
    rows[1].querySelector(".quorum-card-code").value = ${JSON.stringify(cards[0].code)};
    smoke.lastDownload = null;
    const blobsBeforeDup = smoke.blobs.length;
    document.getElementById("quorumFileRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const duplicate = {
      tone: document.getElementById("quorumFileStatus").dataset.tone,
      text: document.getElementById("quorumFileStatus").textContent,
      blobCount: smoke.blobs.length,
      baselineBlobCount: blobsBeforeDup,
      lastDownload: smoke.lastDownload,
      getCount: smoke.passkeyGetCount,
      runDisabled: document.getElementById("quorumFileRunBtn").disabled,
      quorumRunDisabled: document.getElementById("quorumRunBtn").disabled
    };
    applySpec(rows[1], specs[1]);
    // Fewer than 2 complete participants must fail before WebAuthn.
    clearRow(rows[1]);
    clearRow(rows[2]);
    clearRow(rows[3]);
    smoke.lastDownload = null;
    const blobsBeforeFew = smoke.blobs.length;
    document.getElementById("quorumFileRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const tooFew = {
      tone: document.getElementById("quorumFileStatus").dataset.tone,
      text: document.getElementById("quorumFileStatus").textContent,
      blobCount: smoke.blobs.length,
      baselineBlobCount: blobsBeforeFew,
      lastDownload: smoke.lastDownload,
      getCount: smoke.passkeyGetCount
    };
    // Threshold greater than the complete participant count must also fail before WebAuthn.
    applySpec(rows[1], specs[1]);
    smoke.setValue("quorumThreshold", "4");
    smoke.lastDownload = null;
    const blobsBeforeThreshold = smoke.blobs.length;
    document.getElementById("quorumFileRunBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const thresholdOutOfRange = {
      tone: document.getElementById("quorumFileStatus").dataset.tone,
      text: document.getElementById("quorumFileStatus").textContent,
      blobCount: smoke.blobs.length,
      baselineBlobCount: blobsBeforeThreshold,
      lastDownload: smoke.lastDownload,
      getCount: smoke.passkeyGetCount
    };
    applySpec(rows[2], specs[2]);
    applySpec(rows[3], specs[3]);
    smoke.setValue("quorumThreshold", "2");
    return {
      rowCount: rows.length,
      passkeyBoxes: rows.map((row) => row.querySelector(".quorum-participant-passkey").checked),
      threshold: document.getElementById("quorumThreshold").value,
      thresholdMax: document.getElementById("quorumThreshold").max,
      cardActive: document.getElementById("cardActiveInfo").textContent,
      missing,
      duplicate,
      tooFew,
      thresholdOutOfRange
    };
  })()`);
  const v6CredCountAfterInvalid = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    v6Setup.rowCount !== 4 ||
    JSON.stringify(v6Setup.passkeyBoxes) !== JSON.stringify([true, false, false, false]) ||
    v6Setup.threshold !== "2" || v6Setup.thresholdMax !== "4" ||
    !/尚未载入|cleared|No active/i.test(v6Setup.cardActive) ||
    v6Setup.missing.tone !== "danger" || !/v6 文件加密失败/.test(v6Setup.missing.text) ||
    !/Choose a file to encrypt as a v6 Quorum Stream first/.test(v6Setup.missing.text) ||
    v6Setup.missing.blobCount !== v6Setup.missing.baselineBlobCount || v6Setup.missing.lastDownload !== null ||
    v6Setup.missing.getCount !== v6Setup.missing.getBefore ||
    v6Setup.duplicate.tone !== "danger" || !/v6 文件加密失败/.test(v6Setup.duplicate.text) ||
    !/same Prism Card secret/.test(v6Setup.duplicate.text) ||
    v6Setup.duplicate.blobCount !== v6Setup.duplicate.baselineBlobCount || v6Setup.duplicate.lastDownload !== null ||
    v6Setup.duplicate.runDisabled || v6Setup.duplicate.quorumRunDisabled ||
    v6Setup.duplicate.getCount !== v6Setup.missing.getBefore ||
    v6Setup.tooFew.tone !== "danger" || !/v6 文件加密失败/.test(v6Setup.tooFew.text) ||
    !/needs at least 2 complete participants/.test(v6Setup.tooFew.text) ||
    v6Setup.tooFew.blobCount !== v6Setup.tooFew.baselineBlobCount || v6Setup.tooFew.lastDownload !== null ||
    v6Setup.tooFew.getCount !== v6Setup.missing.getBefore ||
    v6Setup.thresholdOutOfRange.tone !== "danger" || !/v6 文件加密失败/.test(v6Setup.thresholdOutOfRange.text) ||
    !/Threshold must be an integer between 1 and 2/.test(v6Setup.thresholdOutOfRange.text) ||
    v6Setup.thresholdOutOfRange.blobCount !== v6Setup.thresholdOutOfRange.baselineBlobCount ||
    v6Setup.thresholdOutOfRange.lastDownload !== null ||
    v6Setup.thresholdOutOfRange.getCount !== v6Setup.missing.getBefore ||
    v6CredCountAfterInvalid !== v6CredCountBefore
  ) {
    throw new Error("v6 invalid setups did not fail before WebAuthn/download: " + JSON.stringify(v6Setup).slice(0, 1400));
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v6BlobCountBeforeEncrypt = smoke.blobs.length;
    smoke.v6GetBeforeEncrypt = smoke.passkeyGetCount;
    document.getElementById("quorumFileRunBtn").click();
    window.__v6BusyDuring = {
      quorumRun: document.getElementById("quorumRunBtn").disabled,
      quorumFileRun: document.getElementById("quorumFileRunBtn").disabled,
      policyTemplate: document.getElementById("policyTemplateBtn").disabled,
      policyRun: document.getElementById("policyRunBtn").disabled,
      policyFileRun: document.getElementById("policyFileRunBtn").disabled,
      addParticipant: document.getElementById("quorumAddParticipantBtn").disabled
    };
  })()`);
  await expectSuccess("quorumFileStatus", "v6 quorum file encryption with real WebAuthn PRF", 300000);
  const v6CredCountAfterEncrypt = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (v6CredCountAfterEncrypt !== v6CredCountBefore + 1) {
    throw new Error("v6 quorum file encryption should create exactly one passkey credential (Alice only): " +
      v6CredCountBefore + " -> " + v6CredCountAfterEncrypt);
  }
  const v6Info = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const core = await import("./shared/tri-color-core.js");
    const container = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    smoke.v6Container = container;
    smoke.v6Digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", smoke.v6Original)));
    const parsed = core.parseFileHeaderV6(container);
    const header = parsed.header;
    const headerLength = parsed.headerLength;
    const headerText = new TextDecoder().decode(container.slice(20, headerLength));
    let offset = headerLength;
    const metaLength = new DataView(container.buffer, container.byteOffset + offset, 4).getUint32(0, false);
    const metaCipher = container.slice(offset + 4, offset + 4 + Math.min(metaLength, 300));
    offset += 4 + metaLength;
    const dataRecordLengths = [];
    let totalPlainBytes = 0;
    while (offset < container.length) {
      const recordLength = new DataView(container.buffer, container.byteOffset + offset, 4).getUint32(0, false);
      dataRecordLengths.push(recordLength);
      totalPlainBytes += recordLength - 16;
      offset += 4 + recordLength;
    }
    const findBytes = (haystack, needle) => {
      outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
        for (let j = 0; j < needle.length; j += 1) {
          if (haystack[i + j] !== needle[j]) continue outer;
        }
        return true;
      }
      return false;
    };
    const encoder = new TextEncoder();
    const containerText = new TextDecoder("latin1").decode(container);
    return {
      status: document.getElementById("quorumFileStatus").textContent,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      magic: new TextDecoder().decode(container.slice(0, 16)),
      containerSize: container.length,
      headerLength,
      header,
      headerTopLevelKeys: Object.keys(header).sort(),
      headerText,
      metaLength,
      metaLooksPlain: new TextDecoder().decode(metaCipher).includes("filename"),
      dataRecordLengths,
      totalPlainBytes,
      sliceSizes: smoke.v6EncSliceSizes.slice(),
      digest: smoke.v6Digest,
      containsMarker: findBytes(container, encoder.encode("v6-stream-secret-marker-0123456789")),
      containsFilename: findBytes(container, encoder.encode("smoke-v6-file-")),
      containsTitle: findBytes(container, encoder.encode("Smoke v6 Quorum Stream Title")),
      containsPlainMarker: findBytes(container, encoder.encode("v6 textarea stays unused")),
      containsPassphrase: findBytes(container, encoder.encode("quorum-pass-1")),
      containsCard0: findBytes(container, encoder.encode(${JSON.stringify(cards[0].code)})),
      containsCard1: findBytes(container, encoder.encode(${JSON.stringify(cards[1].code)})),
      containsPrfField: containerText.includes('"prf"'),
      headerHasPolicyId: Object.prototype.hasOwnProperty.call(header, "policyId"),
      headerHasTitle: Object.prototype.hasOwnProperty.call(header, "title"),
      headerHasFilename: Object.prototype.hasOwnProperty.call(header, "filename"),
      headerHasMime: Object.prototype.hasOwnProperty.call(header, "mimeType"),
      headerHasSecretText: headerText.includes("smoke-v6") || headerText.includes("v6-stream-secret-marker") ||
        headerText.includes("quorum-pass-1") || headerText.includes("Smoke v6 Quorum Stream Title") ||
        headerText.includes("v6 textarea stays unused"),
      blobDelta: smoke.blobs.length - smoke.v6BlobCountBeforeEncrypt,
      getDelta: smoke.passkeyGetCount - smoke.v6GetBeforeEncrypt,
      fileRunDisabled: document.getElementById("quorumFileRunBtn").disabled,
      quorumRunDisabled: document.getElementById("quorumRunBtn").disabled,
      policyRunDisabled: document.getElementById("policyRunBtn").disabled,
      policyTemplateDisabled: document.getElementById("policyTemplateBtn").disabled,
      policyFileRunDisabled: document.getElementById("policyFileRunBtn").disabled,
      addDisabled: document.getElementById("quorumAddParticipantBtn").disabled,
      busyDuring: window.__v6BusyDuring,
      cardActive: document.getElementById("cardActiveInfo").textContent
    };
  })()`);
  const v6Header = v6Info.header;
  const v6Gate = v6Header && v6Header.gate;
  const v6Shares = v6Gate && Array.isArray(v6Gate.shares) ? v6Gate.shares : [];
  const v6AlicePasskey = v6Shares[0] ? v6Shares[0].passkey : null;
  const v6ExpectedPlainBytes = 2 * 1024 * 1024 + 333;
  const v6ExpectedContainerSize = v6Info.headerLength + 4 + v6Info.metaLength + (4 + 1048592) * 2 + (4 + 349);
  if (
    v6Info.magic !== "PRISMSEALFILEv6\n" ||
    v6Info.downloadName !== "smoke-v6-file-密.bin.pseal" ||
    v6Header.version !== "tri-color-file/v6" ||
    !/^[0-9a-f]{16}$/.test(v6Header.fileId || "") ||
    v6Header.chunkSize !== 1048576 ||
    JSON.stringify(v6Info.headerTopLevelKeys) !== JSON.stringify(["chunkSize", "darkTone", "fileId", "gate", "iv", "lightTone", "mixedColor", "packetSalt", "version"]) ||
    v6Info.headerHasPolicyId || v6Info.headerHasTitle || v6Info.headerHasFilename || v6Info.headerHasMime ||
    v6Gate.schema !== "prism-seal-human-gate/v2" ||
    v6Gate.threshold !== 2 || v6Gate.total !== 4 ||
    v6Shares.length !== 4 ||
    JSON.stringify(v6Shares.map((share) => share.index)) !== JSON.stringify([1, 2, 3, 4]) ||
    JSON.stringify(v6Shares.map((share) => share.label)) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    !v6Shares.every((share) => share.kdf && share.kdf.name === "argon2id") ||
    JSON.stringify(v6Shares.map((share) => share.hasPassphrase)) !== JSON.stringify([true, false, true, true]) ||
    v6AlicePasskey === null || v6Shares[1].passkey !== null || v6Shares[2].passkey !== null || v6Shares[3].passkey !== null ||
    !v6AlicePasskey ||
    Object.keys(v6AlicePasskey).sort().join(",") !== "credentialId,rpId,salt" ||
    !/^[A-Za-z0-9_-]{8,1366}$/.test(v6AlicePasskey.credentialId || "") ||
    v6AlicePasskey.rpId !== "localhost" || v6AlicePasskey.salt.length !== 44 ||
    !v6Shares.every((share) => atob(share.wrapIv).length === 12 && atob(share.wrappedShare).length === 48) ||
    !(v6Info.headerLength > 20 && v6Info.headerLength <= 16 + 4 + 64 * 1024) ||
    JSON.stringify(v6Info.sliceSizes) !== JSON.stringify([1048576, 1048576, 333]) ||
    JSON.stringify(v6Info.dataRecordLengths) !== JSON.stringify([1048592, 1048592, 349]) ||
    v6Info.totalPlainBytes !== v6ExpectedPlainBytes ||
    v6Info.containerSize !== v6ExpectedContainerSize ||
    !(v6Info.metaLength >= 16 && v6Info.metaLength <= 16 * 1024 + 16) ||
    v6Info.metaLooksPlain ||
    v6Info.containsMarker || v6Info.containsFilename || v6Info.containsTitle || v6Info.containsPlainMarker ||
    v6Info.containsPassphrase || v6Info.containsCard0 || v6Info.containsCard1 || v6Info.containsPrfField ||
    v6Info.headerHasSecretText ||
    v6Info.blobDelta !== 1 || v6Info.getDelta !== 1 ||
    !/v6 Quorum Stream file generated/.test(v6Info.status) ||
    !/2 of 4 shares required/.test(v6Info.status) ||
    !/Alice, Bob, Carol, Dave/.test(v6Info.status) ||
    !/3 chunks/.test(v6Info.status) || !/2\.00 MB/.test(v6Info.status) ||
    !v6Info.status.includes(v6Info.containerSize + " bytes container") ||
    !/Argon2id/.test(v6Info.status) ||
    !/passkey PRF required for 1 share \(Alice\)/.test(v6Info.status) ||
    !/rpId localhost/.test(v6Info.status) ||
    !/metadata encrypted/.test(v6Info.status) ||
    !/public header JSON \(\d+ bytes, ≤64 KiB\) contains no filename, title or MIME/.test(v6Info.status) ||
    !v6Info.status.includes("smoke-v6-file-密.bin.pseal") ||
    !/no active Prism Card required/.test(v6Info.status) ||
    !/no JSON\/HTML export/.test(v6Info.status) ||
    v6Info.status.includes("quorum-pass-1") || v6Info.status.includes("Smoke v6 Quorum Stream Title") ||
    v6Info.status.includes(cards[0].code) ||
    v6Info.fileRunDisabled || v6Info.quorumRunDisabled || v6Info.policyRunDisabled ||
    v6Info.policyTemplateDisabled || v6Info.policyFileRunDisabled || v6Info.addDisabled ||
    !v6Info.busyDuring || !v6Info.busyDuring.quorumRun || !v6Info.busyDuring.quorumFileRun ||
    !v6Info.busyDuring.policyTemplate || !v6Info.busyDuring.policyRun ||
    !v6Info.busyDuring.policyFileRun || !v6Info.busyDuring.addParticipant ||
    !/尚未载入/.test(v6Info.cardActive)
  ) {
    throw new Error("Unexpected v6 quorum file encryption state: " + JSON.stringify(v6Info).slice(0, 1800));
  }
  transcript.push("v6 Quorum Stream encrypt: missing file, duplicate Prism Card in threshold>1, fewer than 2 complete participants and threshold>count rejected before WebAuthn with 0 PRFs / 0 credentials / no download; 4-human 2-of-4 streamed a 2 MiB + 333 B file in 3 chunks via File.slice with real WebAuthn PRF (+1 credential only on Alice), no active Prism Card required, all quorum/policy buttons disabled while busy and restored; PRISMSEALFILEv6 magic, 64 KiB-bounded public header (gate/shares/passkey descriptors only, no filename/title/MIME/policyId), encrypted metadata, no plaintext/filename/title/card/passphrase/prf in container OK");

  // Import the v6 .pseal into the Human Wall decrypt section (reads only a bounded 65,556-byte header prefix).
  const v6Import = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    smoke.clickTab("human");
    smoke.v6File = new File([smoke.v6Container], "smoke-v6-file-密.bin.pseal", {
      type: "application/octet-stream",
      lastModified: 1700000000000
    });
    smoke.v6DecSlices = [];
    const rawSlice = smoke.v6File.slice.bind(smoke.v6File);
    smoke.v6File.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? smoke.v6File.size : end;
      smoke.v6DecSlices.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(smoke.v6File);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      statusTone: document.getElementById("quorumDecryptStatus").dataset.tone,
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      sourceValue: document.getElementById("quorumDecryptSource").value,
      rows: rows.length,
      labels: rows.map((row) => row.querySelector("strong").textContent),
      shareIndexes: rows.map((row) => row.dataset.shareIndex),
      shareMeta: rows.map((row) => row.querySelector(".share-head-meta").textContent),
      shareNotes: rows.map((row) => {
        const note = row.querySelector(".quorum-share-passkey-note");
        return note ? note.textContent : "";
      }),
      passkeyRowFlags: rows.map((row) => row.dataset.passkeyRequired),
      passkeyRowClasses: rows.map((row) => row.classList.contains("quorum-passkey-share")),
      rowFieldsOk: rows.every((row) =>
        row.querySelectorAll(".quorum-share-color").length === 3 &&
        !!row.querySelector(".quorum-share-passphrase") &&
        !!row.querySelector(".quorum-share-card") &&
        !!row.querySelector(".quorum-fill-current-card")
      ),
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
      passkeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      passkeyNote: document.getElementById("quorumPasskeyDecryptNote").textContent,
      decSlices: smoke.v6DecSlices.slice()
    };
  })()`);
  if (
    v6Import.metaTone !== "success" ||
    !/Parsed v6 Quorum Stream file/.test(v6Import.meta) ||
    !/2 of 4 shares required/.test(v6Import.meta) ||
    !/filename \(local\): smoke-v6-file-密\.bin\.pseal/.test(v6Import.meta) ||
    !v6Import.meta.includes(v6Header.fileId) ||
    !/labels: Alice, Bob, Carol, Dave/.test(v6Import.meta) ||
    !/passkey PRF required for 1 share \(Alice\)/.test(v6Import.meta) ||
    !/public header/.test(v6Import.meta) || !/metadata encrypted/.test(v6Import.meta) ||
    !/title, filename and MIME stay inside the container, not in the public header/.test(v6Import.meta) ||
    /· title:/.test(v6Import.meta) || v6Import.meta.includes("Smoke v6 Quorum Stream Title") ||
    v6Import.statusTone !== "" ||
    !/v6 Quorum Stream file parsed/.test(v6Import.status) ||
    !/使用 Passkey PRF 验证并解密/.test(v6Import.status) ||
    !/0 PRFs/.test(v6Import.status) ||
    v6Import.output !== "" || v6Import.sourceValue !== "" ||
    v6Import.rows !== 4 ||
    JSON.stringify(v6Import.labels) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    JSON.stringify(v6Import.shareIndexes) !== JSON.stringify(["1", "2", "3", "4"]) ||
    !/份额 1 \/ 4/.test(v6Import.shareMeta[0]) || !/需要口令/.test(v6Import.shareMeta[0]) || !/需要 Passkey PRF/.test(v6Import.shareMeta[0]) ||
    !/份额 2 \/ 4/.test(v6Import.shareMeta[1]) || !/无需口令/.test(v6Import.shareMeta[1]) || !/无需 Passkey/.test(v6Import.shareMeta[1]) ||
    !/份额 4 \/ 4/.test(v6Import.shareMeta[3]) || !/需要口令/.test(v6Import.shareMeta[3]) ||
    !v6Import.rowFieldsOk ||
    !v6Import.shareNotes[0].includes(v6AlicePasskey.credentialId) || !/localhost/.test(v6Import.shareNotes[0]) ||
    v6Import.shareNotes[1] !== "" || v6Import.shareNotes[2] !== "" || v6Import.shareNotes[3] !== "" ||
    JSON.stringify(v6Import.passkeyRowFlags) !== JSON.stringify(["true", "false", "false", "false"]) ||
    JSON.stringify(v6Import.passkeyRowClasses) !== JSON.stringify([true, false, false, false]) ||
    v6Import.decryptDisabled || v6Import.passkeyBtnHidden || v6Import.passkeyBtnDisabled ||
    v6Import.passkeyNoteHidden ||
    !/v6 阈值文件 含 Passkey 份额/.test(v6Import.passkeyNote) ||
    !/Alice/.test(v6Import.passkeyNote) || !/localhost/.test(v6Import.passkeyNote) ||
    !/任意 k 份有效份额即可解密/.test(v6Import.passkeyNote) ||
    JSON.stringify(v6Import.decSlices) !== JSON.stringify([65556])
  ) {
    throw new Error("Unexpected v6 quorum file import/UI state: " + JSON.stringify(v6Import).slice(0, 1600));
  }

  // Clicking parse with the v6 file loaded must keep it active and keep typed share rows.
  const v6Keep = await cdp.evaluate(`(async () => {
    const row1 = document.querySelector('#quorumDecryptRows [data-share-index="1"]');
    row1.querySelectorAll(".quorum-share-color").forEach((input, index) => {
      input.value = ["#FF0033", "#00C853", "#2979FF"][index];
    });
    row1.querySelector(".quorum-share-passphrase").value = "quorum-pass-1";
    row1.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[0].code)};
    document.getElementById("quorumParseBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      rows: rows.length,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      keptRow1Color: rows[0].querySelector(".quorum-share-color").value,
      keptRow1Card: rows[0].querySelector(".quorum-share-card").value,
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled
    };
  })()`);
  if (
    v6Keep.rows !== 4 ||
    !/Parsed v6 Quorum Stream file/.test(v6Keep.meta) ||
    v6Keep.keptRow1Color !== "#FF0033" ||
    v6Keep.keptRow1Card !== cards[0].code ||
    v6Keep.passkeyBtnDisabled
  ) {
    throw new Error("v6 quorum file parse button did not keep the loaded file/rows: " + JSON.stringify(v6Keep).slice(0, 600));
  }

  // Fill Bob too; the normal button must only show the neutral passkey prompt and not decrypt.
  const v6Neutral = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const row2 = document.querySelector('#quorumDecryptRows [data-share-index="2"]');
    row2.querySelectorAll(".quorum-share-color").forEach((input, index) => {
      input.value = ["#112233", "#445566", "#778899"][index];
    });
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    smoke.v6BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastDownload = null;
    smoke.v6GetBeforeNeutral = smoke.passkeyGetCount;
    document.getElementById("quorumDecryptBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      blobCount: smoke.blobs.length,
      baselineBlobCount: smoke.v6BlobCountBeforeDecrypt,
      lastDownload: smoke.lastDownload,
      getBefore: smoke.v6GetBeforeNeutral,
      getAfter: smoke.passkeyGetCount
    };
  })()`);
  if (
    v6Neutral.tone !== "" ||
    !/Passkey verification available/.test(v6Neutral.text) ||
    !/v6 quorum file/.test(v6Neutral.text) ||
    !/使用 Passkey PRF 验证并解密/.test(v6Neutral.text) ||
    !/Nothing was decrypted/.test(v6Neutral.text) ||
    v6Neutral.output !== "" ||
    v6Neutral.blobCount !== v6Neutral.baselineBlobCount ||
    v6Neutral.lastDownload !== null ||
    v6Neutral.getAfter !== v6Neutral.getBefore
  ) {
    throw new Error("v6 quorum file normal decrypt did not show the neutral passkey prompt: " + JSON.stringify(v6Neutral).slice(0, 700));
  }

  // Alice (passkey) + Bob (card-only): threshold 2 of 4 satisfied; exactly one PRF assertion for Alice.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.v6DecSlices.length = 0;
    smoke.v6BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v6GetBeforePasskey = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    '(() => { const s = document.getElementById("quorumDecryptStatus"); return s.dataset.tone === "success" && /v6 quorum file decrypted/.test(s.textContent); })()',
    "v6 quorum file decryption with Alice passkey + Bob",
    180000
  );
  const v6DecryptInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return {
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      mimeType: smoke.lastBlob ? smoke.lastBlob.type : "",
      plainSize: bytes.length,
      digest,
      sliceSizes: smoke.v6DecSlices.slice(),
      getDelta: smoke.passkeyGetCount - smoke.v6GetBeforePasskey,
      blobDelta: smoke.blobs.length - smoke.v6BlobCountBeforeDecrypt,
      quorumBtnDisabled: document.getElementById("quorumDecryptBtn").disabled,
      passkeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled
    };
  })()`);
  const v6CredCountAfterDecrypt = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    !/Human gate cleared\. v6 quorum file decrypted/.test(v6DecryptInfo.status) ||
    !/2 of 4 required/.test(v6DecryptInfo.status) ||
    !/3 chunk\(s\)/.test(v6DecryptInfo.status) ||
    !v6DecryptInfo.status.includes(String(v6ExpectedPlainBytes) + " bytes") ||
    !/2 share row\(s\) submitted/.test(v6DecryptInfo.status) ||
    !/1 passkey PRF verified/.test(v6DecryptInfo.status) ||
    !v6DecryptInfo.status.includes("downloaded smoke-v6-file-密.bin") ||
    v6DecryptInfo.output !== "" ||
    v6DecryptInfo.downloadName !== "smoke-v6-file-密.bin" ||
    v6DecryptInfo.mimeType !== "application/octet-stream" ||
    v6DecryptInfo.plainSize !== v6ExpectedPlainBytes ||
    JSON.stringify(v6DecryptInfo.digest) !== JSON.stringify(v6Info.digest) ||
    v6DecryptInfo.getDelta !== 1 ||
    v6DecryptInfo.blobDelta !== 1 ||
    v6CredCountAfterDecrypt !== v6CredCountBefore + 1 ||
    v6DecryptInfo.quorumBtnDisabled || v6DecryptInfo.passkeyBtnDisabled ||
    v6DecryptInfo.sliceSizes.length < 7 ||
    Math.max(...v6DecryptInfo.sliceSizes) > 1048576 + 20
  ) {
    throw new Error("Unexpected v6 quorum file decryption (Alice + Bob): " + JSON.stringify(v6DecryptInfo).slice(0, 1200));
  }

  // Card-only humans 2 + 3: the passkey button must acquire zero PRFs.
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row1 = byIndex.get("1");
    row1.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row1.querySelector(".quorum-share-passphrase").value = "";
    row1.querySelector(".quorum-share-card").value = "";
    const row3 = byIndex.get("3");
    ["#102030", "#405060", "#708090"].forEach((color, index) => {
      row3.querySelectorAll(".quorum-share-color")[index].value = color;
    });
    row3.querySelector(".quorum-share-passphrase").value = "quorum-pass-3";
    row3.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[2].code)};
    smoke.v6DecSlices.length = 0;
    smoke.v6BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v6GetBeforeCardOnly = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    '(() => { const s = document.getElementById("quorumDecryptStatus"); return s.dataset.tone === "success" && /v6 quorum file decrypted/.test(s.textContent) && /0 passkey PRF verified/.test(s.textContent); })()',
    "v6 quorum file decryption with card-only humans 2+3 (0 PRFs)",
    120000
  );
  const v6NoPrf = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return {
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      plainSize: bytes.length,
      digest,
      getDelta: smoke.passkeyGetCount - smoke.v6GetBeforeCardOnly,
      blobDelta: smoke.blobs.length - smoke.v6BlobCountBeforeDecrypt
    };
  })()`);
  const v6CredCountAfterNoPrf = ((await cdp.send("WebAuthn.getCredentials", {
    authenticatorId: virtualAuthenticator.authenticatorId
  })).credentials || []).length;
  if (
    !/2 share row\(s\) submitted/.test(v6NoPrf.status) ||
    !/0 passkey PRF verified/.test(v6NoPrf.status) ||
    v6NoPrf.output !== "" ||
    v6NoPrf.downloadName !== "smoke-v6-file-密.bin" ||
    v6NoPrf.plainSize !== v6ExpectedPlainBytes ||
    JSON.stringify(v6NoPrf.digest) !== JSON.stringify(v6Info.digest) ||
    v6NoPrf.getDelta !== 0 ||
    v6NoPrf.blobDelta !== 1 ||
    v6CredCountAfterNoPrf !== v6CredCountBefore + 1
  ) {
    throw new Error("Unexpected v6 0-PRF card-only decryption: " + JSON.stringify(v6NoPrf).slice(0, 1000));
  }

  // A single share is below the 2-of-4 threshold: rejected with the exact v6 core message, no download.
  const v6Insufficient = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const byIndex = new Map(rows.map((row) => [row.dataset.shareIndex, row]));
    const row3 = byIndex.get("3");
    row3.querySelectorAll(".quorum-share-color").forEach((input) => { input.value = ""; });
    row3.querySelector(".quorum-share-passphrase").value = "";
    row3.querySelector(".quorum-share-card").value = "";
    smoke.v6BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastDownload = null;
    smoke.v6GetBeforeInsufficient = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 60000) {
      const s = document.getElementById("quorumDecryptStatus");
      if (s.dataset.tone === "danger") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      blobDelta: smoke.blobs.length - smoke.v6BlobCountBeforeDecrypt,
      lastDownload: smoke.lastDownload,
      getDelta: smoke.passkeyGetCount - smoke.v6GetBeforeInsufficient
    };
  })()`);
  if (
    v6Insufficient.tone !== "danger" ||
    !/Decrypt failed: Not enough valid human shares to decrypt this v6 file \(2 of 4 required\)\./.test(v6Insufficient.text) ||
    v6Insufficient.output !== "" ||
    v6Insufficient.blobDelta !== 0 ||
    v6Insufficient.lastDownload !== null ||
    v6Insufficient.getDelta !== 0
  ) {
    throw new Error("Unexpected v6 insufficient-share rejection: " + JSON.stringify(v6Insufficient).slice(0, 800));
  }

  // Missing Prism Card on the only submitted v6 share surfaces the exact core error (no WebAuthn).
  const v6MissingCard = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const row2 = document.querySelector('#quorumDecryptRows [data-share-index="2"]');
    row2.querySelector(".quorum-share-card").value = "";
    smoke.v6BlobCountBeforeDecrypt = smoke.blobs.length;
    smoke.lastDownload = null;
    smoke.v6GetBeforeMissingCard = smoke.passkeyGetCount;
    document.getElementById("quorumPasskeyDecryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 60000) {
      const s = document.getElementById("quorumDecryptStatus");
      if (s.dataset.tone === "danger") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const s = document.getElementById("quorumDecryptStatus");
    return {
      tone: s.dataset.tone,
      text: s.textContent,
      blobDelta: smoke.blobs.length - smoke.v6BlobCountBeforeDecrypt,
      lastDownload: smoke.lastDownload,
      getDelta: smoke.passkeyGetCount - smoke.v6GetBeforeMissingCard
    };
  })()`);
  if (
    v6MissingCard.tone !== "danger" ||
    !/Decrypt failed: A Prism Card is required for each human share of this v6 file\./.test(v6MissingCard.text) ||
    v6MissingCard.blobDelta !== 0 || v6MissingCard.lastDownload !== null || v6MissingCard.getDelta !== 0
  ) {
    throw new Error("Unexpected v6 missing-card rejection: " + JSON.stringify(v6MissingCard).slice(0, 800));
  }

  // Replacement v6 file (same header/fileId, new name/mtime) re-renders fresh rows and metadata.
  const v6Replacement = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const row2 = document.querySelector('#quorumDecryptRows [data-share-index="2"]');
    row2.querySelector(".quorum-share-card").value = ${JSON.stringify(cards[1].code)};
    const replacement = new File([smoke.v6Container], "smoke-v6-replaced.pseal", {
      type: "application/octet-stream",
      lastModified: 1700000001234
    });
    const dt = new DataTransfer();
    dt.items.add(replacement);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const rows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    return {
      rows: rows.length,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      staleRow2Card: rows[1] ? rows[1].querySelector(".quorum-share-card").value : "missing",
      rowLabels: rows.map((row) => row.querySelector("strong").textContent),
      status: document.getElementById("quorumDecryptStatus").textContent,
      output: document.getElementById("quorumDecryptOutput").value
    };
  })()`);
  if (
    v6Replacement.rows !== 4 ||
    !/filename \(local\): smoke-v6-replaced\.pseal/.test(v6Replacement.meta) ||
    v6Replacement.staleRow2Card !== "" ||
    JSON.stringify(v6Replacement.rowLabels) !== JSON.stringify(["Alice", "Bob", "Carol", "Dave"]) ||
    !/v6 Quorum Stream file parsed/.test(v6Replacement.status) ||
    v6Replacement.output !== ""
  ) {
    throw new Error("v6 replacement file did not re-render fresh rows: " + JSON.stringify(v6Replacement).slice(0, 800));
  }

  // Non-v6/v8 files and malformed v6 headers must clear rows/buttons and surface clear errors.
  const v6BadInputs = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const input = document.getElementById("quorumPolicyFileInput");
    const importFile = async (file) => {
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      return {
        metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
        meta: document.getElementById("quorumDecryptMeta").textContent,
        rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
        decryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
        passkeyHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
        passkeyDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
        output: document.getElementById("quorumDecryptOutput").value
      };
    };
    const plain = await importFile(new File([new TextEncoder().encode("not a v6 or v8 stream")], "plain.txt", { type: "text/plain" }));
    const malformedBytes = new Uint8Array(16 + 4 + 2);
    malformedBytes.set(new TextEncoder().encode("PRISMSEALFILEv6\\n"), 0);
    new DataView(malformedBytes.buffer).setUint32(16, 2, false);
    malformedBytes.set([123, 125], 20);
    const malformed = await importFile(new File([malformedBytes], "broken-v6.pseal", { type: "application/octet-stream" }));
    return { plain, malformed };
  })()`);
  if (
    v6BadInputs.plain.metaTone !== "danger" ||
    !/Not a v6\/v8 Human Wall \.pseal file/.test(v6BadInputs.plain.meta) ||
    !/PRISMSEALFILEv6\/PRISMSEALFILEv8/.test(v6BadInputs.plain.meta) ||
    v6BadInputs.plain.rows !== 0 || !v6BadInputs.plain.decryptDisabled ||
    !v6BadInputs.plain.passkeyHidden || !v6BadInputs.plain.passkeyDisabled || v6BadInputs.plain.output !== "" ||
    v6BadInputs.malformed.metaTone !== "danger" ||
    !/v6 quorum file header parse failed/.test(v6BadInputs.malformed.meta) ||
    !/Unsupported or invalid tri-color file container/.test(v6BadInputs.malformed.meta) ||
    v6BadInputs.malformed.rows !== 0 || !v6BadInputs.malformed.decryptDisabled ||
    !v6BadInputs.malformed.passkeyHidden || !v6BadInputs.malformed.passkeyDisabled ||
    v6BadInputs.malformed.output !== ""
  ) {
    throw new Error("v6 bad input handling failed: " + JSON.stringify(v6BadInputs).slice(0, 900));
  }

  // Re-import v6, then paste v7 packet JSON (clears the v6 file state), then import v8 (still works after v6).
  const v6Reimport = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const file = new File([smoke.v6Container], "smoke-v6-reimport.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const result = {
      metaTone: document.getElementById("quorumDecryptMeta").dataset.tone,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
      sourceValue: document.getElementById("quorumDecryptSource").value,
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled
    };
    smoke.setValue("quorumDecryptSource", smoke.v7PolicyJson);
    return result;
  })()`);
  if (
    v6Reimport.metaTone !== "success" ||
    !/Parsed v6 Quorum Stream file/.test(v6Reimport.meta) ||
    v6Reimport.rows !== 4 || v6Reimport.sourceValue !== "" || v6Reimport.decryptDisabled
  ) {
    throw new Error("v6 re-import did not clear the textarea/render rows: " + JSON.stringify(v6Reimport).slice(0, 700));
  }
  await cdp.waitFor(
    '(() => { const m = document.getElementById("quorumDecryptMeta"); return m.dataset.tone === "success" && /Parsed v7 Prism Policy packet/.test(m.textContent) && document.querySelectorAll("#quorumDecryptRows [data-share-index]").length === 4; })()',
    "v7 packet JSON replaces the loaded v6 file state",
    15000
  );
  const v6ToV8 = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const before = {
      meta: document.getElementById("quorumDecryptMeta").textContent,
      rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length
    };
    const dt = new DataTransfer();
    dt.items.add(new File([smoke.v8Container], "smoke-v8-after-v6.pseal", {
      type: "application/octet-stream",
      lastModified: 1700000002222
    }));
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    return {
      before,
      meta: document.getElementById("quorumDecryptMeta").textContent,
      status: document.getElementById("quorumDecryptStatus").textContent,
      rows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
      sourceValue: document.getElementById("quorumDecryptSource").value,
      passkeyNote: document.getElementById("quorumPasskeyDecryptNote").textContent,
      passkeyHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled
    };
  })()`);
  if (
    !/Parsed v7 Prism Policy packet/.test(v6ToV8.before.meta) ||
    v6ToV8.before.rows !== 4 ||
    !/Parsed v8 Prism Policy file/.test(v6ToV8.meta) ||
    /Parsed v6 Quorum Stream file/.test(v6ToV8.meta) ||
    !/filename \(local\): smoke-v8-after-v6\.pseal/.test(v6ToV8.meta) ||
    v6ToV8.rows !== 4 || v6ToV8.sourceValue !== "" || v6ToV8.decryptDisabled ||
    v6ToV8.passkeyHidden ||
    !/v8 Prism Policy 文件 含 Passkey 份额/.test(v6ToV8.passkeyNote)
  ) {
    throw new Error("v8 file after v6 state did not load cleanly: " + JSON.stringify(v6ToV8).slice(0, 900));
  }

  // A v6 file with no passkey shares decrypts with the normal button (no neutral prompt, no WebAuthn).
  const v6NoPasskey = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const core = await import("./shared/tri-color-core.js");
    const container = await core.encryptQuorumFileBytes(
      new TextEncoder().encode("v6 no-passkey quorum file secret"),
      "v6-nopasskey.txt",
      "text/plain",
      [
        { label: "Alice", colors: ["#FF0033", "#00C853", "#2979FF"], passphrase: "quorum-pass-1", cardCode: ${JSON.stringify(cards[0].code)} },
        { label: "Bob", colors: ["#112233", "#445566", "#778899"], passphrase: "", cardCode: ${JSON.stringify(cards[1].code)} }
      ],
      { threshold: 2, kdf: "pbkdf2", iterations: 600000 }
    );
    smoke.v6NoPasskeyContainer = container;
    const file = new File([container], "v6-nopasskey.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("quorumPolicyFileInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 400));
    const importedRows = [...document.querySelectorAll("#quorumDecryptRows [data-share-index]")];
    const imported = {
      meta: document.getElementById("quorumDecryptMeta").textContent,
      rows: importedRows.length,
      passkeyHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
      passkeyNoteHidden: document.getElementById("quorumPasskeyDecryptNote").classList.contains("hidden"),
      decryptDisabled: document.getElementById("quorumDecryptBtn").disabled,
      status: document.getElementById("quorumDecryptStatus").textContent
    };
    const fill = (row, colors, passphrase, card) => {
      row.querySelectorAll(".quorum-share-color").forEach((inputEl, index) => { inputEl.value = colors[index]; });
      row.querySelector(".quorum-share-passphrase").value = passphrase;
      row.querySelector(".quorum-share-card").value = card;
    };
    fill(importedRows[0], ["#FF0033", "#00C853", "#2979FF"], "quorum-pass-1", ${JSON.stringify(cards[0].code)});
    fill(importedRows[1], ["#112233", "#445566", "#778899"], "", ${JSON.stringify(cards[1].code)});
    smoke.v6BlobCountBeforeNoPasskey = smoke.blobs.length;
    smoke.lastBlob = null;
    smoke.lastDownload = null;
    smoke.v6GetBeforeNoPasskey = smoke.passkeyGetCount;
    document.getElementById("quorumDecryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 60000) {
      const s = document.getElementById("quorumDecryptStatus");
      if (s.dataset.tone === "success" || s.dataset.tone === "danger") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const statusNode = document.getElementById("quorumDecryptStatus");
    const downloaded = smoke.lastBlob ? await smoke.lastBlob.text() : "";
    return {
      imported,
      statusTone: statusNode.dataset.tone,
      status: statusNode.textContent,
      output: document.getElementById("quorumDecryptOutput").value,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : "",
      downloaded,
      blobDelta: smoke.blobs.length - smoke.v6BlobCountBeforeNoPasskey,
      getDelta: smoke.passkeyGetCount - smoke.v6GetBeforeNoPasskey
    };
  })()`);
  if (
    v6NoPasskey.imported.rows !== 2 ||
    !/Parsed v6 Quorum Stream file/.test(v6NoPasskey.imported.meta) ||
    !/no passkey shares/.test(v6NoPasskey.imported.meta) ||
    !v6NoPasskey.imported.passkeyHidden || !v6NoPasskey.imported.passkeyNoteHidden ||
    v6NoPasskey.imported.decryptDisabled ||
    !/用人类份额解密/.test(v6NoPasskey.imported.status) ||
    v6NoPasskey.statusTone !== "success" ||
    !/Human gate cleared\. v6 quorum file decrypted/.test(v6NoPasskey.status) ||
    !/2 of 2 required/.test(v6NoPasskey.status) || !/1 chunk\(s\)/.test(v6NoPasskey.status) ||
    !/2 share row\(s\) submitted/.test(v6NoPasskey.status) ||
    !/0 passkey PRF verified/.test(v6NoPasskey.status) ||
    v6NoPasskey.output !== "" ||
    v6NoPasskey.downloadName !== "v6-nopasskey.txt" ||
    v6NoPasskey.downloaded !== "v6 no-passkey quorum file secret" ||
    v6NoPasskey.blobDelta !== 1 || v6NoPasskey.getDelta !== 0
  ) {
    throw new Error("v6 no-passkey quorum file normal decrypt failed: " + JSON.stringify(v6NoPasskey).slice(0, 1000));
  }
  transcript.push("v6 Quorum Stream decrypt: .pseal import read only a 65,556-byte header prefix and rendered 4 share rows + v6 threshold/fileId/passkey metadata (no title shown); parse button kept the loaded file/rows; normal button neutral prompt OK; passkey button with Alice + Bob matched original bytes (3 chunks, 2,097,485 bytes, 1 PRF assertion) OK; card-only Bob + Carol decrypted with 0 new PRF requests OK; single share rejected with the exact v6 core insufficient-shares message and no download; missing Prism Card surfaced the exact v6 core error; replacement file re-rendered fresh rows/metadata; non-v6/v8 and malformed v6 headers cleared rows/buttons with clear errors; v7 packet JSON clears the v6 state; v8 file still loads after v6; v6 no-passkey file decrypts with the normal button (0 WebAuthn) OK");

  // Chrome's virtual authenticator keeps at most 3 resident credentials. The earlier v5/v7/v8
  // tests filled those slots, so clear them before the v5 file test registers a fresh passkey.
  await cdp.send("WebAuthn.clearCredentials", { authenticatorId: virtualAuthenticator.authenticatorId });

  // --- v5 streaming file with Prism Card + real WebAuthn PRF passkey.
  const fileGateUi = await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("file");
    smoke.setChecked("fileHumanGate", false);
    const passkeyDisabledOff = document.getElementById("filePasskeyGate").disabled;
    const passkeyCheckedOff = document.getElementById("filePasskeyGate").checked;
    const rowDisabledOff = document.getElementById("filePasskeyRow").classList.contains("is-disabled");
    smoke.setChecked("fileHumanGate", true);
    return {
      passkeyDisabledOff,
      passkeyCheckedOff,
      rowDisabledOff,
      passkeyDisabledOn: document.getElementById("filePasskeyGate").disabled,
      humanChecked: document.getElementById("fileHumanGate").checked,
      passkeyChecked: document.getElementById("filePasskeyGate").checked
    };
  })()`);
  if (
    !fileGateUi.passkeyDisabledOff || fileGateUi.passkeyCheckedOff || !fileGateUi.rowDisabledOff ||
    fileGateUi.passkeyDisabledOn || !fileGateUi.humanChecked || fileGateUi.passkeyChecked
  ) {
    throw new Error("v5 file human-gate controls did not toggle as expected: " + JSON.stringify(fileGateUi));
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("keyKdf", "argon2id");
    smoke.setValue("keyPassphrase", "v5-file-pass");
    smoke.setValue("keyHexA", "#FF0033");
    smoke.setValue("keyHexB", "#00C853");
    smoke.setValue("keyHexC", "#2979FF");
    smoke.clickTab("file");
    const total = 2 * 1024 * 1024 + 333;
    const original = new Uint8Array(total);
    for (let i = 0; i < total; i += 1) {
      original[i] = (i * 17 + ((i >> 8) * 5)) & 255;
    }
    smoke.v5Original = original;
    const file = new File([original], "smoke-v5-file-密.bin", { type: "application/octet-stream" });
    smoke.v5EncSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.v5EncSliceSizes.push(e - s);
      return rawSlice(start, end, type);
    };
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("filePlainInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    // Missing Prism Card must be rejected before any WebAuthn ceremony starts.
    document.getElementById("cardClearBtn").click();
    document.getElementById("fileEncryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("fileStatus").dataset.tone === "danger" && /human-gated files require an active Prism Card/.test(document.getElementById("fileStatus").textContent)',
    "v5 file encryption missing Prism Card rejection",
    30000
  );
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(cards[0].code)});
    document.getElementById("cardImportBtn").click();
  })()`);
  await expectSuccess("cardStatus", "restore Prism Card for v5 file test", 30000);
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.clickTab("file");
    smoke.setChecked("fileHumanGate", true);
    smoke.setChecked("filePasskeyGate", true);
    smoke.lastBlob = null;
    document.getElementById("fileEncryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "v5 passkey file encryption", 180000);
  const v5FileEncInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const container = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    smoke.v5Container = container;
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", smoke.v5Original)));
    const magicBytes = new TextEncoder().encode("PRISMSEALFILEv5\\n");
    const magic = new TextDecoder().decode(container.slice(0, magicBytes.length));
    const headerLen = new DataView(container.buffer, container.byteOffset + magicBytes.length, 4).getUint32(0, false);
    const header = JSON.parse(new TextDecoder().decode(container.slice(magicBytes.length + 4, magicBytes.length + 4 + headerLen)));
    return {
      magic,
      containerSize: container.length,
      sliceSizes: smoke.v5EncSliceSizes.slice(),
      status: document.getElementById("fileStatus").textContent,
      digest,
      header,
      passkeyDownloadVisible: !document.getElementById("filePasskeyActions").classList.contains("hidden"),
      passkeyDownloadDisabled: document.getElementById("filePasskeyDownloadBtn").disabled
    };
  })()`);
  const v5FileShare = v5FileEncInfo.header.gate.shares[0];
  if (
    v5FileEncInfo.magic !== "PRISMSEALFILEv5\n" ||
    v5FileEncInfo.header.version !== "tri-color-file/v5" ||
    v5FileEncInfo.header.gate.schema !== "prism-seal-human-gate/v2" ||
    v5FileEncInfo.header.gate.threshold !== 1 ||
    v5FileEncInfo.header.gate.total !== 1 ||
    v5FileEncInfo.header.gate.shares.length !== 1 ||
    !v5FileShare.passkey || v5FileShare.passkey.rpId !== "localhost" ||
    v5FileShare.kdf.name !== "argon2id" || v5FileShare.hasPassphrase !== true ||
    JSON.stringify(v5FileEncInfo.sliceSizes) !== JSON.stringify([1048576, 1048576, 333]) ||
    !/v5 streaming container/.test(v5FileEncInfo.status) ||
    !/3 chunk\(s\)/.test(v5FileEncInfo.status) ||
    !v5FileEncInfo.status.includes("smoke-v5-file-密.bin.pseal") ||
    !v5FileEncInfo.status.includes(cards[0].id) ||
    !/passkey PRF verified/.test(v5FileEncInfo.status) ||
    !v5FileEncInfo.passkeyDownloadVisible || v5FileEncInfo.passkeyDownloadDisabled
  ) {
    throw new Error("Unexpected v5 file encryption: " + JSON.stringify(v5FileEncInfo).slice(0, 900));
  }

  await cdp.evaluate('document.getElementById("filePasskeyDownloadBtn").click()');
  const v5FilePasskeyFile = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const parsed = JSON.parse(await smoke.lastBlob.text());
    return {
      parsed,
      name: smoke.lastDownload ? smoke.lastDownload.name : "",
      status: document.getElementById("fileStatus").textContent,
      saltBytes: atob(parsed.salt).length,
      prfBytes: atob(parsed.prf).length,
      containerContainsPrf: new TextDecoder("latin1").decode(smoke.v5Container).includes(parsed.prf)
    };
  })()`);
  if (
    !v5FilePasskeyFile.name.endsWith(".json") ||
    Object.keys(v5FilePasskeyFile.parsed).sort().join(",") !== "credentialId,prf,rpId,salt" ||
    v5FilePasskeyFile.parsed.credentialId !== v5FileShare.passkey.credentialId ||
    v5FilePasskeyFile.parsed.salt !== v5FileShare.passkey.salt ||
    v5FilePasskeyFile.parsed.rpId !== "localhost" ||
    v5FilePasskeyFile.saltBytes !== 32 || v5FilePasskeyFile.prfBytes !== 32 ||
    v5FilePasskeyFile.containerContainsPrf ||
    !/WARNING/.test(v5FilePasskeyFile.status) || !/PRF secret/.test(v5FilePasskeyFile.status)
  ) {
    throw new Error("v5 file passkey JSON download invalid: " + JSON.stringify(v5FilePasskeyFile).slice(0, 600));
  }

  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([smoke.v5Container], "smoke-v5-file-密.bin.pseal", { type: "application/octet-stream" });
    smoke.v5DecSliceSizes = [];
    const rawSlice = file.slice.bind(file);
    file.slice = function (start, end, type) {
      const s = start || 0;
      const e = end === undefined ? file.size : end;
      smoke.v5DecSliceSizes.push(e - s);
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
  await expectSuccess("fileStatus", "v5 passkey file decryption", 180000);
  const v5FileDecInfo = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    return {
      plainSize: bytes.length,
      digest,
      sliceSizes: smoke.v5DecSliceSizes.slice(),
      status: document.getElementById("fileStatus").textContent,
      downloadName: smoke.lastDownload ? smoke.lastDownload.name : ""
    };
  })()`);
  if (
    v5FileDecInfo.plainSize !== 2 * 1024 * 1024 + 333 ||
    JSON.stringify(v5FileDecInfo.digest) !== JSON.stringify(v5FileEncInfo.digest) ||
    v5FileDecInfo.sliceSizes.length < 7 ||
    Math.max(...v5FileDecInfo.sliceSizes) > 1048576 + 20 ||
    !/v5 streaming/.test(v5FileDecInfo.status) ||
    !/3 chunk\(s\)/.test(v5FileDecInfo.status) ||
    !/passkey PRF verified/.test(v5FileDecInfo.status) ||
    !v5FileDecInfo.status.includes("Decrypted smoke-v5-file-密.bin") ||
    v5FileDecInfo.downloadName !== "smoke-v5-file-密.bin"
  ) {
    throw new Error("Unexpected v5 file decryption: " + JSON.stringify(v5FileDecInfo).slice(0, 700));
  }

  // Missing Prism Card on v5 file decrypt fails before WebAuthn.
  await cdp.evaluate(`(() => {
    document.getElementById("cardClearBtn").click();
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("fileStatus").dataset.tone === "danger" && /A Prism Card is required to decrypt this v5 file/.test(document.getElementById("fileStatus").textContent)',
    "v5 file decryption missing Prism Card rejection",
    30000
  );
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    smoke.setValue("cardCodeInput", ${JSON.stringify(cards[0].code)});
    document.getElementById("cardImportBtn").click();
  })()`);
  await expectSuccess("cardStatus", "restore Prism Card for v5 file error tests", 30000);

  // v5 file whose passkey belongs to another origin must fail with clear guidance.
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = ["#FF0033", "#00C853", "#2979FF"];
    const foreign = await core.encryptFileBytes(new TextEncoder().encode("foreign v5 file"), "foreign.txt", "text/plain", colors, {
      version: "v5",
      cardCode: ${JSON.stringify(cards[0].code)},
      passphrase: "v5-file-pass",
      kdf: "pbkdf2",
      iterations: 600000,
      passkey: {
        credentialId: ${JSON.stringify(foreignCredentialId)},
        salt: ${JSON.stringify(foreignSalt)},
        rpId: "example.test",
        prf: ${JSON.stringify(foreignPrf)}
      }
    });
    const file = new File([foreign], "foreign-v5.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("fileStatus").dataset.tone === "danger" && /Passkey origin mismatch/.test(document.getElementById("fileStatus").textContent) && document.getElementById("fileStatus").textContent.includes("example.test") && document.getElementById("fileStatus").textContent.includes("localhost")',
    "v5 file passkey origin mismatch rejection",
    60000
  );

  // Unchecking the v5 human gate restores the v3 default file path and hides the passkey export.
  await cdp.evaluate(`(() => {
    window.__smoke.setChecked("fileHumanGate", false);
  })()`);
  const fileGateOff = await cdp.evaluate(`(() => ({
    passkeyDisabled: document.getElementById("filePasskeyGate").disabled,
    passkeyChecked: document.getElementById("filePasskeyGate").checked,
    humanChecked: document.getElementById("fileHumanGate").checked,
    rowDisabled: document.getElementById("filePasskeyRow").classList.contains("is-disabled")
  }))()`);
  if (!fileGateOff.passkeyDisabled || fileGateOff.passkeyChecked || fileGateOff.humanChecked || !fileGateOff.rowDisabled) {
    throw new Error("v5 file gates were not reset cleanly: " + JSON.stringify(fileGateOff));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([new TextEncoder().encode("v3 still default after v5 toggles")], "after-v5-v3.txt", { type: "text/plain" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("filePlainInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileEncryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "v3 file encryption after v5 toggles", 120000);
  const afterV5Enc = await cdp.evaluate(`(async () => {
    const smoke = window.__smoke;
    const bytes = new Uint8Array(await smoke.lastBlob.arrayBuffer());
    smoke.afterV5Container = bytes;
    return {
      magic: new TextDecoder().decode(bytes.slice(0, 16)),
      status: document.getElementById("fileStatus").textContent,
      passkeyDownloadHidden: document.getElementById("filePasskeyActions").classList.contains("hidden")
    };
  })()`);
  if (
    afterV5Enc.magic !== "PRISMSEALFILEv3\n" ||
    !/v3 streaming container/.test(afterV5Enc.status) ||
    !afterV5Enc.passkeyDownloadHidden
  ) {
    throw new Error("v3 file encryption was not restored after unchecking the v5 gate: " + JSON.stringify(afterV5Enc).slice(0, 400));
  }
  await cdp.evaluate(`(() => {
    const smoke = window.__smoke;
    const file = new File([smoke.afterV5Container], "after-v5-v3.txt.pseal", { type: "application/octet-stream" });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    smoke.lastBlob = null;
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await expectSuccess("fileStatus", "v3 file decryption after v5 toggles", 120000);
  const afterV5Dec = await cdp.evaluate(`(async () => ({
    text: await window.__smoke.lastBlob.text(),
    status: document.getElementById("fileStatus").textContent
  }))()`);
  if (afterV5Dec.text !== "v3 still default after v5 toggles" || !/v3 streaming/.test(afterV5Dec.status)) {
    throw new Error("v3 file decryption after v5 toggles failed: " + JSON.stringify(afterV5Dec).slice(0, 400));
  }
  transcript.push("v5 file passkey encrypt/decrypt OK (real WebAuthn PRF; PRISMSEALFILEv5; 2 MiB + 333 B in 3 chunks; passkey JSON export; missing Prism Card and origin mismatch rejected); v3 default restored when v5 gate is unchecked");

  // --- Camera scan in headless (no camera): must surface a danger status and reset controls cleanly.
  await cdp.evaluate(`(async () => {
    window.__smoke.clickTab("human");
    document.getElementById("cardScanBtn").click();
    await new Promise((resolve) => setTimeout(resolve, 600));
  })()`);
  await cdp.waitFor(
    '(() => { const s = document.getElementById("cardScanStatus"); return s.dataset.tone === "danger" || s.dataset.tone === "success"; })()',
    "camera scan status in headless browser",
    15000
  );
  const scanInfo = await cdp.evaluate(`(() => ({
    tone: document.getElementById("cardScanStatus").dataset.tone,
    text: document.getElementById("cardScanStatus").textContent,
    scanBtnDisabled: document.getElementById("cardScanBtn").disabled,
    stopBtnDisabled: document.getElementById("cardScanStopBtn").disabled,
    videoHidden: document.getElementById("cardVideo").classList.contains("hidden")
  }))()`);
  if (scanInfo.tone === "success") {
    await cdp.evaluate('document.getElementById("cardScanStopBtn").click()');
  } else if (
    !/Camera unavailable|not supported|jsQR/.test(scanInfo.text) ||
    scanInfo.scanBtnDisabled ||
    !scanInfo.stopBtnDisabled ||
    !scanInfo.videoHidden
  ) {
    throw new Error("Camera scan failure was not handled cleanly: " + JSON.stringify(scanInfo));
  }
  transcript.push("camera scan without a camera handled cleanly (danger status, controls reset, no unhandled rejection)");

  // Optional documentation screenshot: SMOKE_SCREENSHOT=1 writes docs/assets/prismseal-workbench.png
  // (or SMOKE_SCREENSHOT_PATH overrides the target) from a clean reset state at 1440px wide:
  // hero + how-to + the upper workbench (key dock and the default single-mode panel).
  if (process.env.SMOKE_SCREENSHOT === "1" || process.env.SMOKE_SCREENSHOT_PATH) {
    const targetPath = process.env.SMOKE_SCREENSHOT_PATH
      ? path.resolve(rootDir, process.env.SMOKE_SCREENSHOT_PATH)
      : path.join(rootDir, "docs", "assets", "prismseal-workbench.png");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false
    });
    await cdp.evaluate(`(() => {
      const smoke = window.__smoke;
      smoke.clickTab("single");
      const clearCardBtn = document.getElementById("cardClearBtn");
      if (!clearCardBtn.disabled) {
        clearCardBtn.click();
      }
      smoke.setChecked("singleHumanGate", false);
      smoke.setChecked("fileHumanGate", false);
      document.getElementById("singlePasskeyActions").classList.add("hidden");
      document.getElementById("filePasskeyActions").classList.add("hidden");
      smoke.setValue("keyPassphrase", "");
      smoke.setValue("keyKdf", "argon2id");
      smoke.setValue("keyHexA", "#FF0033");
      smoke.setValue("keyHexB", "#00C853");
      smoke.setValue("keyHexC", "#2979FF");
      smoke.setValue("singleTitle", "PrismSeal 单条密文");
      smoke.setValue("singlePlain", "");
      document.getElementById("singlePacketOutput").value = "";
      const singleStatus = document.getElementById("singleStatus");
      singleStatus.textContent = "尚未生成单条密文包。";
      singleStatus.dataset.tone = "";
      const decryptOutput = document.getElementById("decryptOutput");
      decryptOutput.textContent = "";
      decryptOutput.classList.add("hidden");
      document.getElementById("decryptStatus").textContent = "尚未解密。";
      document.getElementById("decryptStatus").dataset.tone = "";
      document.querySelectorAll("details[open]").forEach((details) => { details.open = false; });
      window.scrollTo(0, 0);
    })()`);
    await sleep(1200);
    const shotClip = await cdp.evaluate(`(() => {
      const singlePanel = document.querySelector('.mode-panel[data-panel="single"]');
      const keyPanel = document.querySelector(".key-panel");
      const singleBottom = singlePanel.getBoundingClientRect().bottom + window.scrollY;
      const keyBottom = keyPanel.getBoundingClientRect().bottom + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const height = Math.max(1960, Math.min(2600, Math.round(Math.max(singleBottom, keyBottom) + 52)));
      return { x: 0, y: 0, width: 1440, height, docHeight };
    })()`);
    const shot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: {
        x: shotClip.x,
        y: shotClip.y,
        width: shotClip.width,
        height: Math.max(1, Math.min(shotClip.height, shotClip.docHeight - shotClip.y)),
        scale: 1
      }
    }, 60000);
    const bytes = Buffer.from(shot.data, "base64");
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, bytes);
    transcript.push(
      "screenshot saved " + path.relative(rootDir, targetPath) + " (" + bytes.length + " bytes, " +
      shotClip.width + "x" + Math.min(shotClip.height, shotClip.docHeight) + " css px)"
    );
  }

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
        rotateOutputStart: document.getElementById("rotateOutput").value.slice(0, 80),
        passkeyDecryptRowHidden: document.getElementById("passkeyDecryptRow").classList.contains("hidden"),
        passkeyDecryptNote: document.getElementById("passkeyDecryptNote").textContent.slice(0, 240),
        passkeyDecryptStatusTone: document.getElementById("decryptStatus").dataset.tone,
        filePasskeyGateDisabled: document.getElementById("filePasskeyGate").disabled,
        quorumStatus: document.getElementById("quorumStatus").textContent.slice(0, 260),
        quorumStatusTone: document.getElementById("quorumStatus").dataset.tone,
        quorumDecryptStatus: document.getElementById("quorumDecryptStatus").textContent.slice(0, 260),
        quorumDecryptTone: document.getElementById("quorumDecryptStatus").dataset.tone,
        quorumDecryptMeta: document.getElementById("quorumDecryptMeta").textContent.slice(0, 260),
        quorumDecryptRows: document.querySelectorAll("#quorumDecryptRows [data-share-index]").length,
        quorumPasskeyBtnHidden: document.getElementById("quorumPasskeyDecryptBtn").classList.contains("hidden"),
        quorumPasskeyBtnDisabled: document.getElementById("quorumPasskeyDecryptBtn").disabled,
        quorumDecryptBtnDisabled: document.getElementById("quorumDecryptBtn").disabled,
        policyStatus: document.getElementById("policyStatus").textContent.slice(0, 300),
        policyStatusTone: document.getElementById("policyStatus").dataset.tone,
        policyOutputStart: document.getElementById("policyOutput").value.slice(0, 80),
        policyDownloadJsonDisabled: document.getElementById("policyDownloadJsonBtn").disabled,
        policyDownloadHtmlDisabled: document.getElementById("policyDownloadHtmlBtn").disabled,
        policyTextStart: document.getElementById("policyText").value.slice(0, 120),
        policyRunDisabled: document.getElementById("policyRunBtn").disabled,
        policyTemplateDisabled: document.getElementById("policyTemplateBtn").disabled,
        policyFileStatus: document.getElementById("policyFileStatus").textContent.slice(0, 260),
        policyFileStatusTone: document.getElementById("policyFileStatus").dataset.tone,
        policyFileRunDisabled: document.getElementById("policyFileRunBtn").disabled,
        quorumDecryptSource: document.getElementById("quorumDecryptSource").value.slice(0, 120)
      })`);
      console.error("Diagnostic:", JSON.stringify(diagnostic));
    } catch (diagnosticError) {
      console.error("Diagnostic unavailable:", diagnosticError.message);
    }
    console.error("Page errors:", JSON.stringify(cdp.pageErrors.slice(0, 8)));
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
