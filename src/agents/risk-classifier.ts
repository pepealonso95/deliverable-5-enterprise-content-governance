import { callOpenAI, extractJson } from "../lib/openai";
import type { PipelineContext, RiskLevel, ValidatedTopic } from "../lib/types";

export interface TopicRisk {
  title: string;
  risk_level: RiskLevel;
  reasons: string[];
  earnings_adjacent: boolean;
  sfi_relevant: boolean;
}

export interface RiskClassificationResult {
  risks: TopicRisk[];
}

const SYSTEM_PROMPT = `You classify GitHub/Microsoft marketing topics for enterprise approval routing.
Return conservative risk labels:
- low: evergreen technical education with no customer/security/financial/legal implications
- medium: product capability, customer-impacting, or security-adjacent content
- high: named executives, market-sensitive strategy, major security, or broad claims
- restricted: earnings-adjacent, forward-looking, M&A, privacy incident, regulatory, or named executive content`;

const RESTRICTED_TERMS = [
  "msft",
  "earnings",
  "guidance",
  "outlook",
  "forecast",
  "revenue",
  "10-k",
  "10-q",
  "satya nadella",
  "amy hood",
];

function applyTripwires(topic: TopicRisk): TopicRisk {
  const lower = `${topic.title} ${topic.reasons.join(" ")}`.toLowerCase();
  const matched = RESTRICTED_TERMS.filter((term) => lower.includes(term));
  if (matched.length === 0) return topic;
  return {
    ...topic,
    risk_level: "restricted",
    earnings_adjacent: true,
    reasons: [...topic.reasons, `Restricted by deterministic tripwire: ${matched.join(", ")}`],
  };
}

export async function runRiskClassifierAgent(
  ctx: PipelineContext,
  topics: ValidatedTopic[]
): Promise<RiskClassificationResult> {
  const prompt = `Classify these candidate GitHub/Microsoft content topics for enterprise approval routing.

Run ID: ${ctx.runId}
Topics:
${JSON.stringify(topics, null, 2)}

Return ONLY valid JSON:
{
  "risks": [
    {
      "title": "exact input title",
      "risk_level": "low",
      "reasons": ["specific reason"],
      "earnings_adjacent": false,
      "sfi_relevant": false
    }
  ]
}`;

  const response = await callOpenAI(prompt, { systemPrompt: SYSTEM_PROMPT, maxTokens: 1200 });
  const result = extractJson<RiskClassificationResult>(response);
  if (!Array.isArray(result.risks)) {
    throw new Error("RiskClassifierAgent: response missing risks array");
  }

  return {
    risks: topics.map((topic) => {
      const raw = result.risks.find((risk) => risk.title === topic.title) ?? {
        title: topic.title,
        risk_level: "medium" as RiskLevel,
        reasons: ["Fallback medium risk because classifier omitted the topic."],
        earnings_adjacent: false,
        sfi_relevant: false,
      };
      return applyTripwires(raw);
    }),
  };
}
