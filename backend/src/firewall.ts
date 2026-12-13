import type { Request, RequestHandler } from "express";

type FirewallEvent = { time: string; type: string; ip: string; path: string; details: string };

const events: FirewallEvent[] = [];
const blockedUntil = new Map<string, number>();
const authFailures = new Map<string, { count: number; firstAt: number }>();

function clientIp(req: Request): string {
  const forwarded = req.header("x-forwarded-for");
  return (forwarded ? forwarded.split(",")[0].trim() : req.ip) || "unknown";
}

function recordEvent(req: Request, type: string, details: string) {
  events.unshift({ time: new Date().toISOString(), type, ip: clientIp(req), path: req.originalUrl, details });
  if (events.length > 500) events.pop();
}

export const applicationFirewall: RequestHandler = (req, res, next) => {
  const ip = clientIp(req);
  const allowedMethods = (process.env.FIREWALL_ALLOWED_METHODS || "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS")
    .split(",").map((value) => value.trim().toUpperCase()).filter(Boolean);
  if (!allowedMethods.includes(req.method)) {
    recordEvent(req, "method-blocked", `HTTP method ${req.method} is not allowed`);
    return res.status(403).json({ error: "Forbidden by application firewall", code: "FIREWALL_METHOD" });
  }

  const until = blockedUntil.get(ip);
  if (until && until > Date.now()) {
    recordEvent(req, "ip-blocked", "Request from temporarily blocked IP");
    return res.status(403).json({ error: "Request blocked by application firewall", code: "FIREWALL_IP_BLOCKED" });
  }
  if (until) blockedUntil.delete(ip);

  const blockedIps = (process.env.FIREWALL_BLOCKED_IPS || "").split(",").map((value) => value.trim()).filter(Boolean);
  const allowlistIps = (process.env.FIREWALL_ALLOWLIST_IPS || "").split(",").map((value) => value.trim()).filter(Boolean);
  if (blockedIps.includes(ip) || (allowlistIps.length > 0 && !allowlistIps.includes(ip))) {
    recordEvent(req, "ip-denied", "IP address denied by firewall policy");
    return res.status(403).json({ error: "Request blocked by application firewall", code: "FIREWALL_IP_DENIED" });
  }

  const haystack = JSON.stringify({ query: req.query, body: req.body || {}, url: req.originalUrl, ua: req.get("user-agent") || "" });
  const suspicious = [
    /<script\b/i,
    /javascript:/i,
    /(?:union\s+(?:all\s+)?select|(?:\bor\b|\band\b)\s+\d+\s*=)/i,
    /\b(?:\.\.[/\\]|(?:%2e){1,2}(?:%2f|\/))/i,
    /[$]["]?(?:where|ne|gt|gte|lt|lte|in|nin|regex|exists)\b/i,
    /\bwget\b|\bcurl\b/i,
    /(?:sqlmap|acunetix|nikto)/i
  ];
  const matched = suspicious.find((pattern) => pattern.test(haystack));
  if (matched) {
    recordEvent(req, "payload-blocked", "Suspicious request pattern detected");
    return res.status(403).json({ error: "Forbidden by application firewall", code: "FIREWALL_PAYLOAD" });
  }
  next();
};

export function recordAuthFailure(req: Request) {
  const ip = clientIp(req);
  const now = Date.now();
  const windowMs = Number(process.env.FIREWALL_AUTH_WINDOW_MS || 900_000);
  const existing = authFailures.get(ip);
  const state = !existing || now - existing.firstAt > windowMs ? { count: 1, firstAt: now } : { count: existing.count + 1, firstAt: existing.firstAt };
  authFailures.set(ip, state);
  recordEvent(req, "auth-failure", `Authentication failure count: ${state.count}`);
  const threshold = Number(process.env.FIREWALL_AUTH_FAILURE_THRESHOLD || 5);
  if (state.count >= threshold) {
    blockedUntil.set(ip, now + windowMs);
    recordEvent(req, "ip-temporary-block", `IP temporarily blocked after ${state.count} authentication failures`);
  }
}

export function getFirewallStatus() {
  return {
    mode: process.env.FIREWALL_MODE || "block",
    blockedIps: (process.env.FIREWALL_BLOCKED_IPS || "").split(",").map((value) => value.trim()).filter(Boolean),
    temporarilyBlocked: blockedUntil.size,
    authFailures: authFailures.size,
    eventCount: events.length
  };
}

export function getFirewallEvents(limit = 50) {
  return events.slice(0, Math.max(1, Math.min(limit, 500)));
}
