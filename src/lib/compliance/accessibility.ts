import { resultFromFindings, type CheckerResult, type ComplianceFinding } from "./types";

const IMAGE_WITHOUT_ALT = /!\[\]\([^)]+\)/g;
const RAW_URL = /(^|\s)https?:\/\/\S+/g;

export function run(content: string): CheckerResult {
  const findings: ComplianceFinding[] = [];
  if (IMAGE_WITHOUT_ALT.test(content)) {
    findings.push({
      code: "IMAGE_ALT_MISSING",
      severity: "fail",
      message: "Markdown image is missing alt text.",
    });
  }
  const urls = content.match(RAW_URL) ?? [];
  if (urls.length > 0) {
    findings.push({
      code: "RAW_URL_LINK_TEXT",
      severity: "warn",
      message: "Raw URLs should use descriptive link text for accessibility.",
      evidence: urls[0]?.trim() ?? "",
    });
  }
  return { checker: "accessibility", result: resultFromFindings(findings), findings };
}
