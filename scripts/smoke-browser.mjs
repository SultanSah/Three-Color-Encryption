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

  const interactiveCheck = await cdp.evaluate(`(() => {
    const tabs = [...document.querySelectorAll(".mode-tab")].map((el) => el.dataset.mode);
    const fileInputs = ["filePlainInput", "fileCipherInput"].every((id) => !!document.getElementById(id));
    const version = document.getElementById("batchVersionLabel").textContent;
    return { tabs, fileInputs, version };
  })()`);
  if (JSON.stringify(interactiveCheck.tabs) !== JSON.stringify(["single", "batch", "decrypt", "file"])) {
    throw new Error("Unexpected tabs: " + JSON.stringify(interactiveCheck.tabs));
  }
  if (!interactiveCheck.fileInputs) {
    throw new Error("File mode inputs are missing.");
  }
  if (interactiveCheck.version !== "tri-color-cipher-batch/v2") {
    throw new Error("Unexpected initial batch version: " + interactiveCheck.version);
  }
  transcript.push("tabs " + interactiveCheck.tabs.join(","));

  // Single encrypt + decrypt.
  const singlePacket = await cdp.evaluate(`(async () => {
    const setValue = (id, value) => {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setValue("singleTitle", "Smoke Single");
    setValue("singlePlain", "浏览器冒烟测试 · v2 secret");
    document.getElementById("singleEncryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 15000) {
      const out = document.getElementById("singlePacketOutput").value;
      if (out && document.getElementById("singleStatus").dataset.tone === "success") {
        return JSON.parse(out);
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error("single encrypt timeout: " + document.getElementById("singleStatus").textContent);
  })()`);
  if (singlePacket.version !== "tri-color-cipher/v2" || !/^[0-9a-f]{16}$/.test(singlePacket.packetId || "")) {
    throw new Error("Unexpected single packet: " + JSON.stringify(singlePacket).slice(0, 200));
  }
  await cdp.evaluate('document.getElementById("decryptBtn").click()');
  await cdp.waitFor(
    'document.getElementById("decryptOutput").textContent === "浏览器冒烟测试 · v2 secret" && !document.getElementById("decryptOutput").classList.contains("hidden")',
    "single decryption"
  );
  transcript.push("single v2 encrypt/decrypt OK");

  // Batch encrypt + decrypt.
  const batchEnvelope = await cdp.evaluate(`(async () => {
    document.querySelector('.mode-tab[data-mode="batch"]').click();
    const setValue = (id, value) => {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setValue("batchTitlePrefix", "Smoke Batch");
    setValue("batchLines", "One | first browser item\\nTwo | second browser item");
    document.getElementById("batchEncryptBtn").click();
    const started = Date.now();
    while (Date.now() - started < 20000) {
      const out = document.getElementById("batchPacketOutput").value;
      if (out && document.getElementById("batchStatus").dataset.tone === "success") {
        return JSON.parse(out);
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error("batch encrypt timeout: " + document.getElementById("batchStatus").textContent);
  })()`);
  if (batchEnvelope.version !== "tri-color-cipher-batch/v2" || batchEnvelope.itemCount !== 2) {
    throw new Error("Unexpected batch envelope");
  }
  await cdp.evaluate(`(() => {
    document.querySelector('.mode-tab[data-mode="decrypt"]').click();
    document.getElementById("loadLatestBatchBtn").click();
    document.getElementById("decryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("decryptOutput").textContent.includes("first browser item") && document.getElementById("decryptOutput").textContent.includes("second browser item")',
    "batch decryption"
  );
  transcript.push("batch v2 encrypt/decrypt OK");

  // File mode: encrypt then decrypt a .pseal container in-page.
  await cdp.evaluate(`(() => {
    document.querySelector('.mode-tab[data-mode="file"]').click();
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([0, 1, 2, 3, 65, 66, 67])], "smoke-数据.bin", { type: "application/octet-stream" }));
    const input = document.getElementById("filePlainInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("fileEncryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("fileStatus").dataset.tone === "success" && document.getElementById("fileStatus").textContent.includes("smoke-数据.bin")',
    "file encryption"
  );
  await cdp.evaluate(`(async () => {
    const core = await import("./shared/tri-color-core.js");
    const colors = [
      document.getElementById("keyHexA").value,
      document.getElementById("keyHexB").value,
      document.getElementById("keyHexC").value
    ];
    const container = await core.encryptFileBytes(new TextEncoder().encode("file smoke roundtrip"), "roundtrip.txt", "text/plain", colors);
    const dt = new DataTransfer();
    dt.items.add(new File([container], "roundtrip.txt.pseal", { type: "application/octet-stream" }));
    const input = document.getElementById("fileCipherInput");
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.getElementById("fileDecryptBtn").click();
  })()`);
  await cdp.waitFor(
    'document.getElementById("fileStatus").dataset.tone === "success" && document.getElementById("fileStatus").textContent.includes("Decrypted roundtrip.txt")',
    "file decryption"
  );
  transcript.push("file v2 encrypt/decrypt OK");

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
        decryptStatus: document.getElementById("decryptStatus").textContent,
        decryptTone: document.getElementById("decryptStatus").dataset.tone,
        decryptOutput: document.getElementById("decryptOutput").textContent.slice(0, 120),
        decryptHidden: document.getElementById("decryptOutput").classList.contains("hidden"),
        decryptInputStart: document.getElementById("decryptInput").value.slice(0, 80),
        pageErrors: ${JSON.stringify([])}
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
