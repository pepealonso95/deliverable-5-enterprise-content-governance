import { resultFromFindings, type CheckerResult, type ComplianceFinding } from "./types";

const TRADEMARK_RULES = [
  { regex: /\bGithub\b/g, preferred: "GitHub" },
  { regex: /\bCoPilot\b/g, preferred: "Copilot" },
  { regex: /\bOpenAI's Github\b/g, preferred: "GitHub" },
  { regex: /\bMicroSoft\b/g, preferred: "Microsoft" },
];

export function run(content: string): CheckerResult {
  const findings: ComplianceFinding[] = [];
  for (const rule of TRADEMARK_RULES) {
    const matches = content.match(rule.regex) ?? [];
    for (const match of matches.slice(0, 5)) {
      findings.push({
        code: "TRADEMARK_STYLE",
        severity: "warn",
        message: `Use Microsoft-approved capitalization: ${rule.preferred}`,
        evidence: match,
      });
    }
  }
  return { checker: "trademark", result: resultFromFindings(findings), findings };
}
