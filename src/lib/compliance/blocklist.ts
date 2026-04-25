import { resultFromFindings, type CheckerResult, type ComplianceFinding } from "./types";

const BLOCKED_TERMS = ["guaranteed", "risk-free", "unhackable", "best-in-class", "game-changing"];

export function run(content: string): CheckerResult {
  const lower = content.toLowerCase();
  const findings: ComplianceFinding[] = BLOCKED_TERMS.filter((term) =>
    lower.includes(term)
  ).map((term) => ({
    code: "BLOCKED_TERM",
    severity: "fail",
    message: `Blocked marketing claim found: ${term}`,
    evidence: term,
  }));
  return { checker: "blocklist", result: resultFromFindings(findings), findings };
}
