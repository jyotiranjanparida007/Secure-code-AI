import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = fileURLToPath(new URL(".", import.meta.url));
const distRoot = resolve(frontendRoot, "dist");
const assetsRoot = resolve(distRoot, "assets");
const configuredApiUrl = process.env.SECURECODE_API_BASE_URL?.trim() || "";
let apiBaseUrl = "";

if (configuredApiUrl) {
  const parsedUrl = new URL(configuredApiUrl);
  const localHosts = new Set(["localhost", "127.0.0.1"]);
  if (parsedUrl.protocol !== "https:" && !localHosts.has(parsedUrl.hostname)) {
    throw new Error("SECURECODE_API_BASE_URL must use HTTPS outside localhost.");
  }
  if (parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
    throw new Error("SECURECODE_API_BASE_URL must not contain credentials, a query, or a fragment.");
  }
  if (parsedUrl.pathname && parsedUrl.pathname !== "/api" && parsedUrl.pathname !== "/api/") {
    throw new Error("SECURECODE_API_BASE_URL must point to the API root (/api).");
  }
  apiBaseUrl = `${parsedUrl.origin}/api`;
}

const configPath = resolve(assetsRoot, "api-config.js");
writeFileSync(configPath, `window.__SECURECODE_API_BASE_URL__ = ${JSON.stringify(apiBaseUrl)};\n`);

const oldApiBase = 'ar = ["localhost", "127.0.0.1"].includes(window.location.hostname) ? `http://${window.location.hostname}:5001/api` : "/api"';
const brokenApiBase = '(window.__SECURECODE_API_BASE_URL__ || "/api").replace(/\\/$/, "")';
const newApiBase = `ar = ${brokenApiBase}`;
const oldLogout = 'onClick: () => s ? (l(""), localStorage.removeItem("securecode-token"), Pe("Signed out")) : w(!0)';
const newLogout = 'onClick: async () => { if (!s) { w(!0); return; } try { await Ke.post(ar + "/auth/logout", {}, { headers: { Authorization: `Bearer ${s}` } }); Pe("Signed out"); } catch { Pe("Signed out locally; server logout could not be confirmed."); } finally { l(""); localStorage.removeItem("securecode-token"); } }';
const oldAuthError = 'data?.error || "Authentication failed"';
const newAuthError = 'data?.error || (Ge.response ? `Authentication request failed (HTTP ${Ge.response.status})` : "Cannot reach the authentication service. Check the API URL or your connection.")';
let patchedBundleCount = 0;

for (const filename of readdirSync(assetsRoot).filter((name) => name.endsWith(".js") && name !== "api-config.js")) {
  const filePath = resolve(assetsRoot, filename);
  const original = readFileSync(filePath, "utf8");
  let updated = original;

  if (updated.includes(oldApiBase)) updated = updated.replace(oldApiBase, newApiBase);
  if (updated.includes(brokenApiBase)) updated = updated.replace(brokenApiBase, newApiBase);
  if (updated.includes(oldLogout)) updated = updated.replace(oldLogout, newLogout);
  if (updated.includes(oldAuthError)) updated = updated.replace(oldAuthError, newAuthError);

  if (
    updated.includes("window.__SECURECODE_API_BASE_URL__") &&
    updated.includes('"/auth/logout"') &&
    updated.includes("Cannot reach the authentication service.")
  ) {
    patchedBundleCount += 1;
    if (updated !== original) writeFileSync(filePath, updated);
  }
}

if (patchedBundleCount !== 1) {
  throw new Error(`Expected to configure exactly one frontend application bundle; found ${patchedBundleCount}.`);
}

const htmlPath = resolve(distRoot, "index.html");
const html = readFileSync(htmlPath, "utf8");
if (!html.includes('<script src="/assets/api-config.js"></script>')) {
  const updatedHtml = html.replace(
    '<script src="/assets/auth-session.js"></script>',
    '<script src="/assets/api-config.js"></script>\n<script src="/assets/auth-session.js"></script>'
  );
  if (updatedHtml === html) throw new Error("Could not locate the frontend script insertion point.");
  writeFileSync(htmlPath, updatedHtml);
}

console.log(`Frontend deployment configured${apiBaseUrl ? ` for ${apiBaseUrl}` : " to use same-origin /api"}.`);
