import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const frontendSource = resolve(backendRoot, "..", "frontend", "dist");
const frontendOutput = resolve(backendRoot, "dist", "public");
const assetsOutput = resolve(frontendOutput, "assets");

if (!existsSync(resolve(frontendSource, "index.html"))) {
  throw new Error(`Frontend production build not found: ${frontendSource}`);
}

cpSync(frontendSource, frontendOutput, { recursive: true, force: true });

for (const filename of readdirSync(assetsOutput).filter((name) => name.endsWith(".js"))) {
  const filePath = resolve(assetsOutput, filename);
  const contents = readFileSync(filePath, "utf8");
  const updated = contents.replace(/https?:\/\/localhost:500[01](\/api)?/g, "/api");
  if (updated !== contents) writeFileSync(filePath, updated);
  if (/https?:\/\/localhost:500[01]/.test(updated)) {
    throw new Error(`Local API URL remains in production asset: ${filename}`);
  }
}

console.log("Prepared frontend for same-origin production deployment.");
