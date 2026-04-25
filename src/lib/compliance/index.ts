import { saveComplianceCheck } from "../db";
import type { ComplianceResult } from "../types";
import type { CheckerResult } from "./types";
import * as accessibility from "./accessibility";
import * as blocklist from "./blocklist";
import * as forwardLooking from "./forward-looking";
import * as piiScanner from "./pii-scanner";
import * as trademark from "./trademark";

const CHECKERS = [blocklist, piiScanner, forwardLooking, accessibility, trademark];

export function runCompliance(content: string): CheckerResult[] {
  return CHECKERS.map((checker) => checker.run(content));
}

export function summarizeCompliance(results: CheckerResult[]): ComplianceResult {
  if (results.some((result) => result.result === "fail")) return "fail";
  if (results.some((result) => result.result === "warn")) return "warn";
  return "pass";
}

export async function runAndPersistCompliance(input: {
  runId: string;
  topic: string;
  content: string;
}): Promise<{ results: CheckerResult[]; summary: ComplianceResult }> {
  const results = runCompliance(input.content);
  for (const result of results) {
    await saveComplianceCheck({
      runId: input.runId,
      topic: input.topic,
      checker: result.checker,
      result: result.result,
      findings: { findings: result.findings },
    });
  }
  return { results, summary: summarizeCompliance(results) };
}
