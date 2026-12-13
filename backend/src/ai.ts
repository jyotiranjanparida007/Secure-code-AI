import type { Finding } from "./scanner.js";

export interface AiReview {
  summary: string;
  additionalFindings: Finding[];
}

export async function getAiReview(source: string, deterministicFindings: Finding[]): Promise<AiReview> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return {
      summary: "Deterministic security scan completed. Configure AI_API_KEY for an AI-assisted review.",
      additionalFindings: []
    };
  }

  const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: "Review source code for security vulnerabilities. Return JSON only with keys summary (string) and findings (array with title,severity,line,description,recommendation,cwe)." },
          { role: "user", content: `Existing deterministic findings: ${JSON.stringify(deterministicFindings)}\n\nSource:\n${source.slice(0, 40000)}` }
        ],
        response_format: { type: "json_object" }
      })
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || "{}") as { summary?: string; findings?: Finding[] };
    return {
      summary: typeof parsed.summary === "string" ? parsed.summary : "AI-assisted review completed.",
      additionalFindings: Array.isArray(parsed.findings) ? parsed.findings.filter(validFinding) : []
    };
  } catch {
    return { summary: "Deterministic security scan completed; AI review was unavailable.", additionalFindings: [] };
  }
}

function validFinding(finding: Finding): boolean {
  return typeof finding?.title === "string" &&
    ["low", "medium", "high", "critical"].includes(finding.severity) &&
    Number.isInteger(finding.line);
}

export function mergeFindings(primary: Finding[], additional: Finding[]): Finding[] {
  const seen = new Set<string>();
  return [...primary, ...additional].filter((finding) => {
    const key = `${finding.title}|${finding.line}|${finding.cwe}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function generateProjectCode(name: string, language: string): Promise<{ code: string; summary: string }> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return { code: "", summary: "AI project generation is unavailable because AI_API_KEY is not configured." };
  }
  try {
    const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const model = process.env.AI_MODEL || "gpt-4o-mini";
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: "Generate a small, safe starter project. Return JSON only with code and summary strings." },
          { role: "user", content: `Project name: ${name}\nLanguage: ${language}` }
        ],
        response_format: { type: "json_object" }
      })
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(data.choices?.[0]?.message?.content || "{}") as { code?: string; summary?: string };
    return { code: typeof parsed.code === "string" ? parsed.code : "", summary: typeof parsed.summary === "string" ? parsed.summary : "Project generated." };
  } catch {
    return { code: "", summary: "AI project generation was unavailable." };
  }
}

export async function proposeFix(source: string, finding: string): Promise<string> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return "// AI fix unavailable: configure AI_API_KEY in backend/.env";
  try {
    const baseUrl = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
    const model = process.env.AI_MODEL || "gpt-4o-mini";
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: "Return only a safe corrected version of the source code. Do not include markdown." },
          { role: "user", content: `Finding: ${finding}\n\nSource:\n${source.slice(0, 40000)}` }
        ]
      })
    });
    if (!response.ok) throw new Error(`AI provider returned ${response.status}`);
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content || "// AI returned no proposed fix.";
  } catch {
    return "// AI fix unavailable.";
  }
}
