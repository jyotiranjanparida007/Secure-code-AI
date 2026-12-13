import type { Request, Response, NextFunction } from "express";

export type FirewallEvent = {
  id: string;
  time: string;
  ip: string;
  method: string;
  path: string;
  rule: string;
  reason: string;
  action: "blocked" | "monitored";
};

const events: FirewallEvent[] = [];
const MAX_EVENTS = 500;
const blockedIps = new Map<string, number>();
const allowlist = new Set((process.env.FIREWALL_ALLOWLIST_IPS || "").split(",").map(v => v.trim()).filter(Boolean));
for (const ip of (process.env.FIREWALL_BLOCKED_IPS || "").split(",").map(v => v.trim()).filter(Boolean)) {
  blockedIps.set(ip, Number.MAX_SAFE_INTEGER);
}

const requestWindows = new Map<string, { count: number; resetAt: number }>();
const authFailures = new Map<string, { count: number; resetAt: number }>();

const mode = process.env.FIREWALL_MODE === "monitor" ? "monitor" : "blocking";
const windowMs = positiveNumber("FIREWALL_WINDOW_MS", 60_000);
const requestLimit = positiveNumber("FIREWALL_REQUEST_LIMIT", 120);
const authFailureLimit = positiveNumber("FIREWALL_AUTH_FAILURE_LIMIT", 5);
const blockDurationMs = positiveNumber("FIREWALL_BLOCK_DURATION_MS", 15 * 60_000);
const maxBodyBytes = positiveNumber("FIREWALL_MAX_BODY_BYTES", 1_048_576);
let totalBlockedRequests = 0;

function positiveNumber(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const rules = [
  { name: "SQL_INJECTION", reason: "SQL injection-like input detected", pattern: /(?:\bunion\s+(?:all\s+)?select\b|\bselect\b.{0,80}\bfrom\b|(?:['"]?\s*or\s+['"]?\d+['"]?\s*=\s*['"]?\d+)|;\s*(?:drop|delete|update|insert)\b|--\s)/i },
  { name: "XSS_ATTEMPT", reason: "Script or event-handler injection detected", pattern: /(?:<\s*script\b|javascript\s*:|(?:<[^>]*\s)on[a-z]+\s*=|<\s*(?:iframe|object|embed)\b|data:text\/html)/i },
  { name: "PATH_TRAVERSAL", reason: "Path traversal sequence detected", pattern: /(?:\.\.[/\\]|%2e%2e(?:%2f|%5c)|(?:^|[/\\])etc(?:[/\\]passwd|[/\\]shadow))/i },
  { name: "NOSQL_INJECTION", reason: "MongoDB operator injection detected", pattern: /(?:^|["'{,]\s*)\$?(?:where|ne|gt|gte|lt|lte|in|nin|regex|exists|elemMatch|expr)\s*(?=[:}\],])/i },
  { name: "MALICIOUS_PAYLOAD", reason: "Encoded or binary malicious payload detected", pattern: /(?:%(?:00|0d|0a)|(?:\b(?:curl|wget|nc)\b.{0,20}-[eo]\b)|(?:base64,{?))/i },
  { name: "SUSPICIOUS_PROTOCOL", reason: "Unexpected data or file protocol detected", pattern: /(?:\bfile:\/\/|\bphar:\/\/|\bgopher:\/\/)/i }
];

function ipFor(req: Request) {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function record(req: Request, rule: string, reason: string, action: "blocked" | "monitored" = "blocked") {
  const event: FirewallEvent = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    time: new Date().toISOString(),
    ip: ipFor(req),
    method: req.method,
    path: req.originalUrl.slice(0, 300),
    rule,
    reason,
    action
  };
  events.unshift(event);
  if (events.length > MAX_EVENTS) events.length = MAX_EVENTS;
  if (action === "blocked") totalBlockedRequests++;
  return event;
}

function inspectValue(value: unknown): { rule: string; reason: string } | null {
  if (typeof value === "string") {
    let decoded = value;
    try { decoded = decodeURIComponent(value); } catch { /* keep original */ }
    for (const rule of rules) {
      if (rule.pattern.test(decoded)) return { rule: rule.name, reason: rule.reason };
    }
  } else if (Array.isArray(value)) {
    for (const item of value) {
      const match = inspectValue(item);
      if (match) return match;
    }
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("$")) {
        return { rule: "NOSQL_INJECTION", reason: "MongoDB operator injection detected" };
      }
      if (["source", "code", "snippet", "patchText", "originalCode"].includes(key)) continue;
      const match = inspectValue(key) || inspectValue(item);
      if (match) return match;
    }
  }
  return null;
}

export function recordAuthFailure(req: Request) {
  const ip = ipFor(req);
  const now = Date.now();
  const current = authFailures.get(ip);
  const state = !current || current.resetAt <= now ? { count: 1, resetAt: now + windowMs } : { count: current.count + 1, resetAt: current.resetAt };
  authFailures.set(ip, state);
  record(req, "AUTH_FAILURE", "Repeated authentication failure detected", "monitored");
  if (state.count >= authFailureLimit) {
    blockedIps.set(ip, now + blockDurationMs);
    record(req, "TEMPORARY_IP_BLOCK", `IP temporarily blocked after ${authFailureLimit} authentication failures`, "blocked");
  }
}

export function applicationFirewall(req: Request, res: Response, next: NextFunction) {
  const ip = ipFor(req);
  if (allowlist.has(ip)) return next();

  const temporaryUntil = blockedIps.get(ip);
  if (temporaryUntil && temporaryUntil > Date.now()) {
    record(req, "IP_BLOCKLIST", "Request came from a blocked IP", "blocked");
    return res.status(403).json({ error: "Request blocked by application firewall", code: "FIREWALL_IP_BLOCKED" });
  }
  if (temporaryUntil) blockedIps.delete(ip);

  const allowedMethods = new Set((process.env.FIREWALL_ALLOWED_METHODS || "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS").split(",").map(v => v.trim().toUpperCase()).filter(Boolean));
  if (!allowedMethods.has(req.method.toUpperCase()) || req.method === "TRACE" || req.method === "TRACK") {
    record(req, "METHOD_NOT_ALLOWED", "HTTP method is not allowed", "blocked");
    return res.status(405).json({ error: "Method not allowed", code: "FIREWALL_METHOD_BLOCKED" });
  }

  const ua = String(req.headers["user-agent"] || "");
  if (!ua || /(?:sqlmap|nikto|acunetix|nmap|masscan|havij|nessus|hydra)/i.test(ua)) {
    record(req, "SUSPICIOUS_USER_AGENT", "Missing or suspicious user-agent", "blocked");
    if (mode === "blocking") return res.status(403).json({ error: "Request blocked by application firewall", code: "FIREWALL_UA_BLOCKED" });
  }

  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > maxBodyBytes) {
    record(req, "REQUEST_TOO_LARGE", "Request body exceeds configured firewall size limit", "blocked");
    return res.status(413).json({ error: "Request body too large", code: "FIREWALL_BODY_LIMIT" });
  }

  const now = Date.now();
  const requestState = requestWindows.get(ip);
  const current = !requestState || requestState.resetAt <= now
    ? { count: 1, resetAt: now + windowMs }
    : { count: requestState.count + 1, resetAt: requestState.resetAt };
  requestWindows.set(ip, current);
  if (current.count > requestLimit) {
    record(req, "REQUEST_FREQUENCY", "Request frequency exceeded configured threshold", "blocked");
    return res.status(429).json({ error: "Too many requests", code: "FIREWALL_RATE_LIMIT" });
  }

  const match = inspectValue(req.originalUrl) || inspectValue(req.query) || inspectValue(req.body);
  if (match) {
    record(req, match.rule, match.reason, "blocked");
    if (mode === "blocking") return res.status(403).json({ error: "Request blocked by application firewall", code: "FIREWALL_REQUEST_BLOCKED", rule: match.rule });
  }
  res.setHeader("X-Firewall", "SecureCode-AI");
  next();
}

export function getFirewallEvents(limit = 50) {
  return events.slice(0, Math.min(Math.max(limit, 1), 100));
}

export function getFirewallStatus() {
  const now = Date.now();
  const temporaryIps = [...blockedIps.entries()].filter(([, until]) => until > now).map(([ip]) => ip);
  return {
    enabled: true,
    mode,
    rules: rules.map(({ name, reason }) => ({ name, reason })),
    blockedIpCount: temporaryIps.length,
    blockedIps: temporaryIps,
    totalBlockedRequests,
    suspiciousRequestActivity: events.filter(e => e.action === "monitored" || e.rule.includes("SUSPICIOUS")).length,
    authFailureEvents: events.filter(e => e.rule === "AUTH_FAILURE" || e.rule === "TEMPORARY_IP_BLOCK").length,
    recentBlockedRequests: events.filter(e => e.action === "blocked").length,
    maxBodyBytes
  };
}
