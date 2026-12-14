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

let productionApiBaseFound = false;
for (const filename of readdirSync(assetsOutput).filter((name) => name.endsWith(".js"))) {
  const filePath = resolve(assetsOutput, filename);
  const contents = readFileSync(filePath, "utf8");
  if (contents.includes("https://secure-code-ai-backend.onrender.com/api")) {
    productionApiBaseFound = true;
  }
  if (/https?:\/\/localhost:500[01]/.test(contents)) {
    throw new Error(`Local API URL remains in production asset: ${filename}`);
  }
}

if (!productionApiBaseFound) {
  throw new Error("Production API base URL is missing from frontend assets.");
}

console.log("Prepared frontend for production API deployment.");
