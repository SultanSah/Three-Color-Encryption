import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const skillDir = path.join(rootDir, "skills", "three-color-encryption-agent");
const skillPath = path.join(skillDir, "SKILL.md");
const openAiPath = path.join(skillDir, "agents", "openai.yaml");
const referencePath = path.join(skillDir, "references", "cli-workflows.md");

for (const filePath of [skillPath, openAiPath, referencePath]) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing skill file: ${path.relative(rootDir, filePath)}`);
  }
}

const skillMarkdown = fs.readFileSync(skillPath, "utf8");
const frontmatterMatch = skillMarkdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
if (!frontmatterMatch) {
  throw new Error("SKILL.md must start with YAML frontmatter.");
}

const frontmatter = frontmatterMatch[1];
const nameMatch = frontmatter.match(/^name:\s*(.+)$/m);
const descriptionMatch = frontmatter.match(/^description:\s*(.+)$/m);

if (!nameMatch) {
  throw new Error("Skill frontmatter must contain a name field.");
}

if (!descriptionMatch) {
  throw new Error("Skill frontmatter must contain a description field.");
}

const skillName = nameMatch[1].trim();
const description = descriptionMatch[1].trim();

if (skillName !== "three-color-encryption-agent") {
  throw new Error(`Unexpected skill name: ${skillName}`);
}

if (description.length < 80) {
  throw new Error("Skill description is too short to be a useful trigger.");
}

const openAiYaml = fs.readFileSync(openAiPath, "utf8");
const displayNameMatch = openAiYaml.match(/display_name:\s*"([^"]+)"/);
const shortDescriptionMatch = openAiYaml.match(/short_description:\s*"([^"]+)"/);
const defaultPromptMatch = openAiYaml.match(/default_prompt:\s*"([^"]+)"/);

if (!displayNameMatch) {
  throw new Error("agents/openai.yaml must define interface.display_name.");
}

if (!shortDescriptionMatch) {
  throw new Error("agents/openai.yaml must define interface.short_description.");
}

if (!defaultPromptMatch) {
  throw new Error("agents/openai.yaml must define interface.default_prompt.");
}

const shortDescription = shortDescriptionMatch[1];
if (shortDescription.length < 25 || shortDescription.length > 64) {
  throw new Error("interface.short_description must be 25-64 characters.");
}

if (!defaultPromptMatch[1].includes("$three-color-encryption-agent")) {
  throw new Error("interface.default_prompt must mention $three-color-encryption-agent.");
}

console.log("Skill validation passed.");
