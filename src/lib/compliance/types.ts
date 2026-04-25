import type { ComplianceResult } from "../types";

export interface ComplianceFinding {
  code: string;
  severity: "warn" | "fail";
  message: string;
  evidence?: string;
}

export interface CheckerResult {
  checker: string;
  result: ComplianceResult;
  findings: ComplianceFinding[];
}

export function resultFromFindings(findings: ComplianceFinding[]): ComplianceResult {
  if (findings.some((finding) => finding.severity === "fail")) return "fail";
  if (findings.length > 0) return "warn";
  return "pass";
}
