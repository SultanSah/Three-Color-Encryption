import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { webcrypto } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const indexPath = path.join(rootDir, "index.html");
const stylePath = path.join(rootDir, "style.css");
const appPath = path.join(rootDir, "app.js");
const cliPath = path.join(rootDir, "cli.js");
const corePath = path.join(rootDir, "shared", "tri-color-core.js");
const prismCardPath = path.join(rootDir, "shared", "prism-card.js");
const buildScriptPath = path.join(rootDir, "scripts", "build-pages.mjs");
const serveScriptPath = path.join(rootDir, "scripts", "serve.mjs");
const skillValidateScriptPath = path.join(rootDir, "scripts", "validate-skill.mjs");
const faviconPath = path.join(rootDir, "favicon.svg");
const manifestPath = path.join(rootDir, "manifest.webmanifest");
const robotsPath = path.join(rootDir, "robots.txt");
const notFoundPath = path.join(rootDir, "404.html");
const logoPath = path.join(rootDir, "assets", "logo.svg");
const socialPreviewPath = path.join(rootDir, "assets", "social-preview.svg");
const supportPath = path.join(rootDir, "SUPPORT.md");
const cnameExamplePath = path.join(rootDir, "CNAME.example");
const usageDocPath = path.join(rootDir, "docs", "USAGE.md");
const deploymentDocPath = path.join(rootDir, "docs", "DEPLOYMENT.md");
const faqDocPath = path.join(rootDir, "docs", "FAQ.md");
const cryptoDocPath = path.join(rootDir, "docs", "CRYPTOGRAPHY.md");
const schemaDocPath = path.join(rootDir, "docs", "SCHEMA.md");
const humanWallDocPath = path.join(rootDir, "docs", "HUMAN-WALL.md");
const skillPath = path.join(rootDir, "skills", "three-color-encryption-agent", "SKILL.md");
const openAiSkillPath = path.join(rootDir, "skills", "three-color-encryption-agent", "agents", "openai.yaml");
const skillReferencePath = path.join(rootDir, "skills", "three-color-encryption-agent", "references", "cli-workflows.md");
const thirdPartyNoticesPath = path.join(rootDir, "THIRD_PARTY_NOTICES.md");
const vendorArgon2Path = path.join(rootDir, "vendor", "noble-hashes", "argon2.js");
const vendorLicensePath = path.join(rootDir, "vendor", "noble-hashes", "LICENSE");
const qrGeneratorPath = path.join(rootDir, "vendor", "qrcode-generator", "qrcode.mjs");
const qrGeneratorLicensePath = path.join(rootDir, "vendor", "qrcode-generator", "LICENSE");
const jsQrPath = path.join(rootDir, "vendor", "jsqr", "jsQR.js");
const jsQrLicensePath = path.join(rootDir, "vendor", "jsqr", "LICENSE");
const argon2RuntimePath = path.join(rootDir, "shared", "argon2-runtime.js");
const releaseManifestScriptPath = path.join(rootDir, "scripts", "release-manifest.mjs");
const verifyReleaseScriptPath = path.join(rootDir, "scripts", "verify-release.mjs");
const packageReleaseScriptPath = path.join(rootDir, "scripts", "package-release.mjs");
const vendorScriptPath = path.join(rootDir, "scripts", "vendor-argon2.mjs");
const releaseWorkflowPath = path.join(rootDir, ".github", "workflows", "release.yml");
const releaseReadmePath = path.join(rootDir, "release", "README.md");
const releasePublicKeyPath = path.join(rootDir, "release", "public-key.pem");

for (const filePath of [
  indexPath,
  stylePath,
  appPath,
  cliPath,
  corePath,
  prismCardPath,
  buildScriptPath,
  serveScriptPath,
  skillValidateScriptPath,
  faviconPath,
  manifestPath,
  robotsPath,
  notFoundPath,
  logoPath,
  socialPreviewPath,
  supportPath,
  cnameExamplePath,
  usageDocPath,
  deploymentDocPath,
  faqDocPath,
  cryptoDocPath,
  schemaDocPath,
  humanWallDocPath,
  skillPath,
  openAiSkillPath,
  skillReferencePath,
  thirdPartyNoticesPath,
  vendorArgon2Path,
  vendorLicensePath,
  qrGeneratorPath,
  qrGeneratorLicensePath,
  jsQrPath,
  jsQrLicensePath,
  argon2RuntimePath,
  releaseManifestScriptPath,
  verifyReleaseScriptPath,
  packageReleaseScriptPath,
  vendorScriptPath,
  releaseWorkflowPath,
  releaseReadmePath,
  releasePublicKeyPath
] ) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required file missing: ${path.relative(rootDir, filePath)}`);
  }
}

if (fs.readFileSync(releasePublicKeyPath, "utf8").includes("PRIVATE KEY")) {
  throw new Error("release/public-key.pem must contain only the public key");
}

for (const filePath of [
  appPath,
  cliPath,
  corePath,
  prismCardPath,
  buildScriptPath,
  serveScriptPath,
  skillValidateScriptPath,
  releaseManifestScriptPath,
  verifyReleaseScriptPath,
  packageReleaseScriptPath,
  vendorScriptPath
]) {
  execFileSync(process.execPath, ["--check", filePath], { stdio: "inherit" });
}

execFileSync(process.execPath, [skillValidateScriptPath], {
  cwd: rootDir,
  stdio: "inherit"
});

const html = fs.readFileSync(indexPath, "utf8");
if (!html.includes('<link rel="stylesheet" href="./style.css">')) {
  throw new Error("index.html must reference style.css");
}
if (!html.includes('<script type="module" src="./app.js"></script>')) {
  throw new Error("index.html must reference app.js as a module");
}
if (
  !html.includes('<script src="./vendor/jsqr/jsQR.js"></script>') ||
  html.indexOf('<script src="./vendor/jsqr/jsQR.js"></script>') >
    html.indexOf('<script type="module" src="./app.js"></script>')
) {
  throw new Error("index.html must load vendor/jsqr/jsQR.js before app.js");
}
if (!html.includes('<link rel="icon" href="./favicon.svg" type="image/svg+xml">')) {
  throw new Error("index.html must reference favicon.svg");
}
if (!html.includes('<link rel="manifest" href="./manifest.webmanifest">')) {
  throw new Error("index.html must reference manifest.webmanifest");
}

const core = await import(pathToFileURL(corePath).href + "?t=" + Date.now());

const {
  TRI_COLOR_BATCH_VERSION,
  TRI_COLOR_PACKET_VERSION,
  buildBatchZipBytes,
  buildExportPage,
  canonicalizeColors,
  decryptPacket,
  encryptBatchText,
  encryptPacket,
  parseBatchLines,
  buildTriSkeleton
} = core;

const colors = ["#FF0033", "#00C853", "#2979FF"];
const packet = await encryptPacket("single secret", "single demo", colors);
if (packet.version !== TRI_COLOR_PACKET_VERSION || packet.kdf?.name !== "argon2id") {
  throw new Error("Default v3 packet validation failed");
}
const decrypted = await decryptPacket(packet, ["#2979FF", "#FF0033", "#00C853"]);
if (decrypted !== "single secret") {
  throw new Error("Order-free decrypt validation failed");
}

let wrongKeyRejected = false;
try {
  await decryptPacket(packet, ["#FF0033", "#00C853", "#2979FE"]);
} catch {
  wrongKeyRejected = true;
}

if (!wrongKeyRejected) {
  throw new Error("Wrong-key rejection validation failed");
}

{
  const prismCard = await import(
    pathToFileURL(prismCardPath).href + "?t=" + Date.now()
  );
  const v4Card = await prismCard.generatePrismCard({ label: "Validate Card" });
  const v4Packet = await core.encryptPacket("v4 validate", "v4 demo", colors, {
    version: "v4",
    cardCode: v4Card.code,
    passphrase: "validate pass",
    kdf: "pbkdf2",
    iterations: 600000
  });
  const v4Plain = await core.decryptPacket(v4Packet, colors, {
    cardCode: v4Card.code,
    passphrase: "validate pass"
  });
  if (v4Plain !== "v4 validate") {
    throw new Error("v4 human gate validation failed");
  }
  const v4Html = core.buildExportPage(v4Packet);
  const v4Blocks = [
    ...v4Html.matchAll(
      /<script(?: id="tri-color-packet" type="application\/json")?>([\s\S]*?)<\/script>/g
    )
  ];
  if (v4Blocks.length !== 2) {
    throw new Error("v4 export page script validation failed");
  }
  new Function(v4Blocks[1][1]);

  const v5Passkey = {
    credentialId: Buffer.from("validate-v5-credential").toString("base64url"),
    salt: Buffer.alloc(32, 3).toString("base64"),
    rpId: "localhost",
    prf: Buffer.alloc(32, 4).toString("base64")
  };
  const v5Packet = await core.encryptPacket("v5 validate", "v5 demo", colors, {
    version: "v5",
    cardCode: v4Card.code,
    passphrase: "validate pass",
    kdf: "pbkdf2",
    iterations: 600000,
    passkey: v5Passkey
  });
  const v5Plain = await core.decryptPacket(v5Packet, colors, {
    cardCode: v4Card.code,
    passphrase: "validate pass",
    passkey: { prf: v5Passkey.prf, credentialId: v5Passkey.credentialId }
  });
  if (v5Plain !== "v5 validate") {
    throw new Error("v5 human gate validation failed");
  }
  let v5MissingPasskeyRejected = false;
  try {
    await core.decryptPacket(v5Packet, colors, {
      cardCode: v4Card.code,
      passphrase: "validate pass"
    });
  } catch {
    v5MissingPasskeyRejected = true;
  }
  if (!v5MissingPasskeyRejected) {
    throw new Error("v5 passkey requirement validation failed");
  }
  const v5Html = core.buildExportPage(v5Packet);
  const v5Blocks = [
    ...v5Html.matchAll(
      /<script(?: id="tri-color-packet" type="application\/json")?>([\s\S]*?)<\/script>/g
    )
  ];
  if (v5Blocks.length !== 2) {
    throw new Error("v5 export page script validation failed");
  }
  new Function(v5Blocks[1][1]);
  const v5File = await core.encryptFileBytes(
    new TextEncoder().encode("v5 file validate"),
    "validate.txt",
    "text/plain",
    colors,
    {
      version: "v5",
      cardCode: v4Card.code,
      passphrase: "validate pass",
      kdf: "pbkdf2",
      iterations: 600000,
      passkey: v5Passkey
    }
  );
  const v5FilePlain = await core.decryptFileBytes(v5File, colors, {
    cardCode: v4Card.code,
    passphrase: "validate pass",
    passkey: { prf: v5Passkey.prf }
  });
  if (
    v5FilePlain.header.version !== core.TRI_COLOR_FILE_VERSION_V5 ||
    new TextDecoder().decode(v5FilePlain.data) !== "v5 file validate"
  ) {
    throw new Error("v5 streaming file validation failed");
  }
  const v6ParticipantColors = ["#112233", "#445566", "#778899"];
  const v6SecondCard = await prismCard.generatePrismCard({ label: "Validate Card B" });
  const v6File = await core.encryptQuorumFileBytes(
    new TextEncoder().encode("v6 quorum file validate"),
    "validate-v6.txt",
    "text/plain",
    [
      {
        label: "Alice",
        colors,
        passphrase: "validate pass",
        cardCode: v4Card.code,
        passkey: v5Passkey
      },
      {
        label: "Bob",
        colors: v6ParticipantColors,
        passphrase: "",
        cardCode: v6SecondCard.code
      }
    ],
    {
      threshold: 2,
      kdf: "pbkdf2",
      iterations: 600000,
      chunkSize: 65536
    }
  );
  const v6FilePlain = await core.decryptFileBytes(v6File, null, {
    credentials: [
      {
        colors,
        passphrase: "validate pass",
        cardCode: v4Card.code,
        passkey: { prf: v5Passkey.prf, credentialId: v5Passkey.credentialId },
        shareIndex: 1
      },
      {
        colors: v6ParticipantColors,
        passphrase: "",
        cardCode: v6SecondCard.code,
        shareIndex: 2
      }
    ]
  });
  if (
    v6FilePlain.header.version !== core.TRI_COLOR_FILE_VERSION_V6 ||
    v6FilePlain.header.gate.threshold !== 2 ||
    v6FilePlain.header.gate.total !== 2 ||
    new TextDecoder().decode(v6FilePlain.data) !== "v6 quorum file validate"
  ) {
    throw new Error("v6 quorum streaming file validation failed");
  }
  const v7Policy = {
    schema: core.PRISM_POLICY_SCHEMA,
    clauses: [
      { id: "both", label: "Both humans", threshold: 2, members: [1, 2] },
      { id: "backup", label: "Backup human", threshold: 1, members: [2] }
    ]
  };
  const v7Packet = await core.encryptPolicyPacket(
    "v7 policy validate",
    "v7 policy demo",
    [
      {
        label: "Alice",
        colors,
        passphrase: "validate pass",
        cardCode: v4Card.code,
        passkey: v5Passkey
      },
      {
        label: "Bob",
        colors: v6ParticipantColors,
        passphrase: "",
        cardCode: v6SecondCard.code
      }
    ],
    v7Policy,
    { kdf: "pbkdf2", iterations: 600000 }
  );
  const v7Plain = await core.decryptPacket(v7Packet, null, {
    credentials: [
      {
        colors,
        passphrase: "validate pass",
        cardCode: v4Card.code,
        passkey: { prf: v5Passkey.prf, credentialId: v5Passkey.credentialId },
        shareIndex: 1
      },
      {
        colors: v6ParticipantColors,
        passphrase: "",
        cardCode: v6SecondCard.code,
        shareIndex: 2
      }
    ]
  });
  if (v7Plain !== "v7 policy validate") {
    throw new Error("v7 Prism Policy validation failed");
  }
  const v7BackupPlain = await core.decryptPacket(v7Packet, null, {
    credentials: [{
      colors: v6ParticipantColors,
      passphrase: "",
      cardCode: v6SecondCard.code,
      shareIndex: 2
    }]
  });
  if (v7BackupPlain !== "v7 policy validate") {
    throw new Error("v7 Prism Policy alternative clause validation failed");
  }
  const v7Html = core.buildExportPage(v7Packet);
  const v7Blocks = [
    ...v7Html.matchAll(
      /<script(?: id="tri-color-packet" type="application\/json")?>([\s\S]*?)<\/script>/g
    )
  ];
  if (v7Blocks.length !== 2) {
    throw new Error("v7 export page script validation failed");
  }
  new Function(v7Blocks[1][1]);
  const v8Policy = {
    schema: core.PRISM_POLICY_SCHEMA,
    clauses: [
      { id: "both", label: "Both humans", threshold: 2, members: [1, 2] },
      { id: "backup", label: "Backup human", threshold: 1, members: [2] }
    ]
  };
  const v8Container = await core.encryptPolicyFileBytes(
    new TextEncoder().encode("v8 policy stream validate"),
    "validate-v8.bin",
    "application/octet-stream",
    [
      {
        label: "Alice",
        colors,
        passphrase: "validate pass",
        cardCode: v4Card.code,
        passkey: v5Passkey
      },
      {
        label: "Bob",
        colors: v6ParticipantColors,
        passphrase: "",
        cardCode: v6SecondCard.code
      }
    ],
    v8Policy,
    { kdf: "pbkdf2", iterations: 600000, chunkSize: 65536 }
  );
  if (
    new TextDecoder().decode(v8Container.subarray(0, core.FILE_MAGIC_V8_TEXT.length)) !==
      core.FILE_MAGIC_V8_TEXT
  ) {
    throw new Error("v8 policy file magic validation failed");
  }
  const v8BobOnly = await core.decryptFileBytes(v8Container, null, {
    credentials: [{
      colors: v6ParticipantColors,
      passphrase: "",
      cardCode: v6SecondCard.code,
      shareIndex: 2
    }]
  });
  if (
    v8BobOnly.header.version !== core.TRI_COLOR_FILE_VERSION_V8 ||
    v8BobOnly.header.policy.clauses.length !== 2 ||
    v8BobOnly.header.policy.clauses[1].id !== "backup" ||
    !/^[0-9a-f]{16}$/.test(v8BobOnly.header.policyId) ||
    new TextDecoder().decode(v8BobOnly.data) !== "v8 policy stream validate"
  ) {
    throw new Error("v8 policy streaming file validation failed");
  }
  const v8Both = await core.decryptFileBytes(v8Container, null, {
    credentials: [
      {
        colors,
        passphrase: "validate pass",
        cardCode: v4Card.code,
        passkey: { prf: v5Passkey.prf, credentialId: v5Passkey.credentialId },
        shareIndex: 1
      },
      {
        colors: v6ParticipantColors,
        passphrase: "",
        cardCode: v6SecondCard.code,
        shareIndex: 2
      }
    ]
  });
  if (new TextDecoder().decode(v8Both.data) !== "v8 policy stream validate") {
    throw new Error("v8 policy streaming file threshold validation failed");
  }
}

const lines = parseBatchLines("First | One\nSecond line only");
if (lines.length !== 2 || lines[0].title !== "First" || lines[1].content !== "Second line only") {
  throw new Error("Batch line parsing validation failed");
}

const envelope = await encryptBatchText("One | payload 1\nTwo | payload 2", "Batch Demo", colors);
if (envelope.itemCount !== 2 || envelope.version !== TRI_COLOR_BATCH_VERSION) {
  throw new Error("Batch envelope validation failed");
}

const zipBytes = buildBatchZipBytes(envelope);
if (!(zipBytes instanceof Uint8Array) || zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4B) {
  throw new Error("Batch ZIP validation failed");
}

const exportedHtml = buildExportPage(packet);
const scriptBlocks = [
  ...exportedHtml.matchAll(
    /<script(?: id="tri-color-packet" type="application\/json")?>([\s\S]*?)<\/script>/g
  )
];
if (scriptBlocks.length !== 2) {
  throw new Error(`Unexpected exported script tag count: ${scriptBlocks.length}`);
}

new Function(scriptBlocks[1][1]);

{
  const handlers = new Map();
  function makeNode(id) {
    return {
      id,
      value: "",
      textContent: "",
      className: "",
      style: { display: "" },
      classList: {
        add(name) {
          this[name] = true;
        },
        remove(name) {
          delete this[name];
        }
      },
      addEventListener(event, handler) {
        handlers.set(id + ":" + event, handler);
      }
    };
  }

  const nodes = new Map();
  const documentStub = {
    getElementById(id) {
      if (!nodes.has(id)) {
        nodes.set(id, makeNode(id));
      }
      return nodes.get(id);
    }
  };

  documentStub.getElementById("tri-color-packet").textContent = scriptBlocks[0][1];
  documentStub.getElementById("colorOne").value = colors[2];
  documentStub.getElementById("colorTwo").value = colors[0];
  documentStub.getElementById("colorThree").value = colors[1];

  const standaloneContext = {
    document: documentStub,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    ArrayBuffer,
    DataView,
    Buffer,
    console,
    atob: (value) => Buffer.from(value, "base64").toString("binary"),
    setTimeout,
    clearTimeout
  };

  vm.createContext(standaloneContext);
  vm.runInContext(scriptBlocks[1][1], standaloneContext);
  await handlers.get("decryptButton:click")();

  if (documentStub.getElementById("outputBox").textContent !== "single secret") {
    throw new Error("Standalone export runtime validation failed");
  }
}

const triSkeleton = buildTriSkeleton(canonicalizeColors(colors));
if (!triSkeleton.includes("-")) {
  throw new Error("Tri skeleton validation failed");
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "three-color-encryption-"));

try {
  const packetFile = path.join(tempDir, "packet.json");
  const pageFile = path.join(tempDir, "packet.html");
  const encryptOutput = execFileSync(
    process.execPath,
    [
      cliPath,
      "encrypt",
      "--color", colors[0],
      "--color", colors[1],
      "--color", colors[2],
      "--title", "CLI Demo",
      "--text", "hello cli",
      "--out", packetFile,
      "--html-out", pageFile
    ],
    { cwd: rootDir, encoding: "utf8" }
  );

  const cliPacket = JSON.parse(encryptOutput);
  if (cliPacket.version !== TRI_COLOR_PACKET_VERSION) {
    throw new Error("CLI encrypt validation failed");
  }

  const decryptOutput = execFileSync(
    process.execPath,
    [
      cliPath,
      "decrypt",
      "--color", colors[2],
      "--color", colors[0],
      "--color", colors[1],
      "--input-file", packetFile
    ],
    { cwd: rootDir, encoding: "utf8" }
  );
  const cliDecrypt = JSON.parse(decryptOutput);
  if (cliDecrypt.kind !== "single" || cliDecrypt.results[0].content !== "hello cli") {
    throw new Error("CLI decrypt validation failed");
  }

  const batchInputFile = path.join(tempDir, "batch.txt");
  const batchOutputFile = path.join(tempDir, "batch.json");
  const batchPagesDir = path.join(tempDir, "pages");
  const batchZipFile = path.join(tempDir, "batch.zip");
  fs.writeFileSync(batchInputFile, "One | First\nTwo | Second\n", "utf8");

  const batchOutput = execFileSync(
    process.execPath,
    [
      cliPath,
      "batch",
      "--color", colors[0],
      "--color", colors[1],
      "--color", colors[2],
      "--input-file", batchInputFile,
      "--prefix", "Batch Demo",
      "--out", batchOutputFile,
      "--pages-dir", batchPagesDir,
      "--zip-out", batchZipFile
    ],
    { cwd: rootDir, encoding: "utf8" }
  );
  const cliEnvelope = JSON.parse(batchOutput);
  if (cliEnvelope.itemCount !== 2 || !fs.existsSync(batchZipFile)) {
    throw new Error("CLI batch validation failed");
  }

  const zipFileBytes = fs.readFileSync(batchZipFile);
  if (zipFileBytes[0] !== 0x50 || zipFileBytes[1] !== 0x4B) {
    throw new Error("CLI ZIP file validation failed");
  }

  if (!fs.existsSync(pageFile) || !fs.existsSync(batchOutputFile)) {
    throw new Error("CLI output file validation failed");
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

console.log("Validation passed.");
