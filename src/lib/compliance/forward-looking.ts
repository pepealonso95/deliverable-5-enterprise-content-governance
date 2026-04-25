import { resultFromFindings, type CheckerResult, type ComplianceFinding } from "./types";

const REG_FD_TERMS = [
  "guidance",
  "outlook",
  "forecast",
  "earnings",
  "revenue",
  "margin",
  "10-k",
  "10-q",
  "msft",
  "satya nadella",
  "amy hood",
];

export function run(content: string): CheckerResult {
  const lower = content.toLowerCase();
  const findings: ComplianceFinding[] = REG_FD_TERMS.filter((term) =>
    lower.includes(term)
  ).map((term) => ({
    code: "REG_FD_REVIEW",
    severity: "warn",
    message: `Forward-looking or market-disclosure term requires CELA review: ${term}`,
    evidence: term,
  }));
  return { checker: "forward-looking", result: resultFromFindings(findings), findings };
}
