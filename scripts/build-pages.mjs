import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const cnamePath = path.join(rootDir, "CNAME");
const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
const sharedSourceDir = path.join(rootDir, "shared");
const sharedTargetDir = path.join(distDir, "shared");
const vendorSourceDir = path.join(rootDir, "vendor");
const vendorTargetDir = path.join(distDir, "vendor");

const staticFiles = [
  "index.html",
  "style.css",
  "app.js",
  "404.html",
  "favicon.svg",
  "manifest.webmanifest",
  "robots.txt"
];

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

for (const file of staticFiles) {
  fs.copyFileSync(path.join(rootDir, file), path.join(distDir, file));
}

fs.mkdirSync(sharedTargetDir, { recursive: true });
for (const entry of fs.readdirSync(sharedSourceDir)) {
  fs.copyFileSync(path.join(sharedSourceDir, entry), path.join(sharedTargetDir, entry));
}

if (fs.existsSync(vendorSourceDir)) {
  fs.cpSync(vendorSourceDir, vendorTargetDir, { recursive: true });
}

const assetsSourceDir = path.join(rootDir, "assets");
const assetsTargetDir = path.join(distDir, "assets");

fs.mkdirSync(assetsTargetDir, { recursive: true });
for (const entry of fs.readdirSync(assetsSourceDir)) {
  fs.copyFileSync(path.join(assetsSourceDir, entry), path.join(assetsTargetDir, entry));
}

fs.writeFileSync(path.join(distDir, ".nojekyll"), "PrismSeal Pages artifact\n", "utf8");
if (fs.existsSync(cnamePath)) {
  fs.copyFileSync(cnamePath, path.join(distDir, "CNAME"));
}
fs.writeFileSync(
  path.join(distDir, "version.json"),
  JSON.stringify(
    {
      name: packageJson.name,
      version: packageJson.version,
      builtAt: new Date().toISOString()
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log("Built static site into dist/");
