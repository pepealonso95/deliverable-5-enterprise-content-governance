import { resultFromFindings, type CheckerResult, type ComplianceFinding } from "./types";

const PATTERNS = [
  { code: "EMAIL", regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { code: "PHONE", regex: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g },
  { code: "SSN", regex: /\b\d{3}-\d{2}-\d{4}\b/g },
];

export function run(content: string): CheckerResult {
  const findings: ComplianceFinding[] = [];
  for (const pattern of PATTERNS) {
    const matches = content.match(pattern.regex) ?? [];
    for (const match of matches.slice(0, 5)) {
      findings.push({
        code: `PII_${pattern.code}`,
        severity: "fail",
        message: `Potential personal data detected: ${pattern.code}`,
        evidence: match,
      });
    }
  }
  return { checker: "pii", result: resultFromFindings(findings), findings };
}
