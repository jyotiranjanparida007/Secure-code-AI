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

let rewrittenReferences = 0;
for (const filename of readdirSync(assetsOutput).filter((name) => name.endsWith(".js"))) {
  const filePath = resolve(assetsOutput, filename);
  const contents = readFileSync(filePath, "utf8");
  const updated = contents.replace(/http:\/\/localhost:5001/g, () => {
    rewrittenReferences += 1;
    return "";
  });
  if (updated !== contents) writeFileSync(filePath, updated);
}

if (rewrittenReferences !== 3) {
  throw new Error(`Expected to rewrite 3 local API references, found ${rewrittenReferences}.`);
}

console.log("Prepared frontend for same-origin production deployment.");
