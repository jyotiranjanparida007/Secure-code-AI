export type FindingSeverity = "low" | "medium" | "high" | "critical";

export interface Finding {
  title: string;
  severity: FindingSeverity;
  line: number;
  description: string;
  recommendation: string;
  cwe: string;
}

type Rule = {
  pattern: RegExp;
  title: string;
  severity: FindingSeverity;
  description: string;
  recommendation: string;
  cwe: string;
};

const rules: Rule[] = [
  { pattern: /\beval\s*\(/i, title: "Dangerous eval usage", severity: "high", description: "Dynamic code execution may allow attacker-controlled code.", recommendation: "Avoid eval and use a safe parser or allowlisted operation.", cwe: "CWE-95" },
  { pattern: /\b(?:password|secret|api[_-]?key|token)\s*[:=]\s*[\"'][^\"']+[\"']/i, title: "Hardcoded credential", severity: "critical", description: "A credential or secret appears to be embedded in source code.", recommendation: "Load secrets from environment variables or a secret manager.", cwe: "CWE-798" },
  { pattern: /(?:innerHTML|outerHTML)\s*=/i, title: "Potential DOM XSS", severity: "high", description: "Direct HTML assignment can introduce cross-site scripting.", recommendation: "Use textContent or a trusted sanitization library.", cwe: "CWE-79" },
  { pattern: /\b(?:exec|execSync|spawn)\s*\([^)]*(?:req\.|process\.env)/i, title: "Potential command injection", severity: "critical", description: "User-controlled input may reach a system command.", recommendation: "Avoid shell execution and strictly validate allowlisted arguments.", cwe: "CWE-78" },
  { pattern: /(?:SELECT|INSERT|UPDATE|DELETE).*(?:\+.*(?:req|params|query)|\$\{)/i, title: "Potential SQL injection", severity: "critical", description: "Query text may be constructed from untrusted input.", recommendation: "Use parameterized queries or an ORM with bound parameters.", cwe: "CWE-89" },
  { pattern: /(?:nodeIntegration\s*[:=]\s*true|contextIsolation\s*[:=]\s*false)/i, title: "Unsafe desktop integration", severity: "high", description: "Desktop application isolation settings may expose privileged APIs.", recommendation: "Keep nodeIntegration disabled and contextIsolation enabled.", cwe: "CWE-942" },
  { pattern: /(?:http:\/\/|verifySsl\s*[:=]\s*false|rejectUnauthorized\s*[:=]\s*false)/i, title: "Insecure transport", severity: "medium", description: "The code uses plaintext transport or disables TLS verification.", recommendation: "Use HTTPS and verify certificates.", cwe: "CWE-319" }
];

export function scanSource(source: string): Finding[] {
  const lines = source.split(/\r?\n/);
  const findings: Finding[] = [];
  for (const rule of rules) {
    for (let index = 0; index < lines.length; index++) {
      if (rule.pattern.test(lines[index])) {
        findings.push({
          title: rule.title,
          severity: rule.severity,
          line: index + 1,
          description: rule.description,
          recommendation: rule.recommendation,
          cwe: rule.cwe
        });
      }
    }
  }
  return findings;
}
