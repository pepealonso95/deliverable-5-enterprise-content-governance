import { runBrandCheckerAgent } from "../agents/brand-checker";
import { runChannelAdapterAgent } from "../agents/channel-adapter";
import { runContentGeneratorAgent } from "../agents/content-generator";
import { runCriticReviewerAgent } from "../agents/critic-reviewer";
import { runEditorAgent } from "../agents/editor";
import { runKeywordResearcherAgent } from "../agents/keyword-researcher";
import { runRiskClassifierAgent } from "../agents/risk-classifier";
import { runTopicPrioritizerAgent } from "../agents/topic-prioritizer";
import { appendEvent } from "../lib/audit";
import { enqueueApproval, requiredRolesFor } from "../lib/approvals";
import { runAndPersistCompliance, summarizeCompliance } from "../lib/compliance";
import {
  getLatestFeedbackLearnings,
  initDb,
  savePipelineOutput,
  saveRun,
} from "../lib/db";
import type {
  ApprovalQueueRow,
  ContentGenerationResult,
  Draft,
  PipelineContext,
  PipelineOptions,
  PipelineResult,
  ProgressEvent,
  ValidatedTopic,
} from "../lib/types";

const SEED_TOPICS = [
  "GitHub Actions CI/CD automation",
  "GitHub Copilot AI coding assistant",
  "open source contribution workflow",
  "code review best practices",
  "GitHub security vulnerability scanning",
  "developer productivity tools",
  "Git branching strategies",
  "GitHub Pages static site deployment",
  "software development collaboration",
  "DevOps automation pipelines",
];

function progress(
  onProgress: ((event: ProgressEvent) => void) | undefined,
  event: Omit<ProgressEvent, "timestamp">
): void {
  onProgress?.({ ...event, timestamp: new Date().toISOString() });
}

async function buildContext(runId: string, runDate: string): Promise<PipelineContext> {
  let feedbackContext = "";
  try {
    const learnings = await getLatestFeedbackLearnings(3);
    feedbackContext = learnings
      .flatMap((learning) => [
        learning.improvement_notes,
        ...(learning.approved_patterns ?? []).map((pattern) => `What worked: ${pattern}`),
        ...(learning.rejected_patterns ?? []).map((pattern) => `What to avoid: ${pattern}`),
      ])
      .filter(Boolean)
      .join("\n");
  } catch {
    feedbackContext = "";
  }

  return { runId, date: runDate, seedTopics: SEED_TOPICS, feedbackContext };
}

export async function runEnterprisePipeline(
  options: PipelineOptions = {}
): Promise<PipelineResult> {
  const runId = options.runId ?? crypto.randomUUID();
  const runDate = new Date().toISOString().split("T")[0];
  await initDb();

  await appendEvent({
    runId,
    eventType: "run_start",
    actorType: "automation",
    actorId: "cron-or-dashboard",
    payload: { runDate },
  });

  const ctx = await buildContext(runId, runDate);
  await appendEvent({
    runId,
    eventType: "seed_loaded",
    actorType: "automation",
    actorId: "seed-loader",
    payload: { count: ctx.seedTopics.length, seeds: ctx.seedTopics },
  });

  progress(options.onProgress, {
    agent: "KeywordResearcher",
    status: "started",
    summary: `Researching ${SEED_TOPICS.length} seed topics…`,
  });
  const keywordResult = await runKeywordResearcherAgent(ctx);
  progress(options.onProgress, {
    agent: "KeywordResearcher",
    status: "completed",
    summary: `${keywordResult.keywords.length} keywords generated`,
    data: { count: keywordResult.keywords.length, topKeywords: keywordResult.keywords.slice(0, 5) },
  });
  await appendEvent({
    runId,
    eventType: "keyword_research_completed",
    actorType: "agent",
    actorId: "KeywordResearcher",
    payload: { keywordCount: keywordResult.keywords.length },
  });

  progress(options.onProgress, {
    agent: "TopicPrioritizer",
    status: "started",
    summary: "Selecting top topics…",
  });
  const topicResult = await runTopicPrioritizerAgent(ctx, keywordResult);
  progress(options.onProgress, {
    agent: "TopicPrioritizer",
    status: "completed",
    summary: `${topicResult.topics.length} topics selected`,
    data: { topics: topicResult.topics.map((topic) => ({ title: topic.title, type: topic.type, risk: topic.cannibalizationRisk })) },
  });
  await appendEvent({
    runId,
    eventType: "topic_prioritization_completed",
    actorType: "agent",
    actorId: "TopicPrioritizer",
    payload: { topics: topicResult.topics.map((topic) => topic.title) },
  });

  progress(options.onProgress, {
    agent: "BrandChecker",
    status: "started",
    summary: "Running advisory brand precheck…",
  });
  const brandResult = await runBrandCheckerAgent(ctx, topicResult);
  const candidateTopics = brandResult.validated.filter((topic) => topic.passed);
  progress(options.onProgress, {
    agent: "BrandChecker",
    status: "completed",
    summary: `${candidateTopics.length} topics eligible for governance review`,
    data: { validated: brandResult.validated.map((topic) => ({ title: topic.title, score: topic.brandScore, passed: topic.passed })) },
  });
  await appendEvent({
    runId,
    eventType: "brand_precheck_completed",
    actorType: "agent",
    actorId: "BrandChecker",
    payload: { candidateCount: candidateTopics.length },
  });

  if (candidateTopics.length === 0) {
    await saveRun({ runId, runDate, topicsProcessed: 0, draftsPassed: 0, draftsFlags: brandResult.validated.length });
    return { runId, runDate, topicsProcessed: 0, draftsPassed: 0, draftsFlags: brandResult.validated.length, assets: [], status: "APPROVAL_PENDING", approvalItems: [] };
  }

  progress(options.onProgress, {
    agent: "RiskClassifier",
    status: "started",
    summary: "Classifying enterprise risk…",
  });
  const riskResult = await runRiskClassifierAgent(ctx, candidateTopics);
  progress(options.onProgress, {
    agent: "RiskClassifier",
    status: "completed",
    summary: "Risk tags ready for approval routing",
    data: { topics: riskResult.risks.map((risk) => ({ title: risk.title, risk: risk.risk_level })) },
  });
  await appendEvent({
    runId,
    eventType: "risk_classified",
    actorType: "agent",
    actorId: "RiskClassifier",
    payload: { risks: riskResult.risks },
  });

  const approvalItems: ApprovalQueueRow[] = [];
  for (const topic of candidateTopics) {
    const risk = riskResult.risks.find((item) => item.title === topic.title);
    const compliance = await runAndPersistCompliance({
      runId,
      topic: topic.title,
      content: `${topic.title}\n${topic.notes}`,
    });
    await appendEvent({
      runId,
      eventType: "topic_compliance_completed",
      actorType: "automation",
      actorId: "compliance-runner",
      payload: { topic: topic.title, summary: compliance.summary, results: compliance.results },
    });
    if (compliance.summary === "fail") continue;

    approvalItems.push(
      await enqueueApproval({
        runId,
        topic: topic.title,
        contentType: topic.type,
        riskLevel: risk?.risk_level ?? "medium",
        requiredRoles: ["editor"],
      })
    );
  }

  await saveRun({
    runId,
    runDate,
    topicsProcessed: candidateTopics.length,
    draftsPassed: 0,
    draftsFlags: candidateTopics.length - approvalItems.length,
  });

  return {
    runId,
    runDate,
    topicsProcessed: candidateTopics.length,
    draftsPassed: 0,
    draftsFlags: candidateTopics.length - approvalItems.length,
    assets: [],
    status: "APPROVAL_PENDING",
    approvalItems,
  };
}

export async function generateApprovedContentForQueue(
  queue: ApprovalQueueRow
): Promise<ApprovalQueueRow[]> {
  await initDb();
  const runDate = new Date().toISOString().split("T")[0];
  const ctx = await buildContext(queue.run_id, runDate);
  const topic: ValidatedTopic = {
    title: queue.topic,
    type: queue.content_type as ValidatedTopic["type"],
    brandScore: 8,
    passed: true,
    notes: "Approved by editorial governance gate.",
  };

  await appendEvent({
    runId: queue.run_id,
    eventType: "content_generation_started",
    actorType: "automation",
    actorId: "approval-resume",
    payload: { queueId: queue.id, topic: queue.topic },
  });

  let activeDrafts: ContentGenerationResult = await runContentGeneratorAgent(ctx, [topic]);
  let reviewResult = await runCriticReviewerAgent(ctx, activeDrafts);
  const failed = reviewResult.reviews.filter((review) => !review.passed);
  if (failed.length > 0 && failed[0].revisionInstructions) {
    const revisionMap = new Map([[queue.topic, failed[0].revisionInstructions]]);
    const revised = await runContentGeneratorAgent(ctx, [topic], revisionMap);
    const revisedByTopic = new Map<string, Draft>(revised.drafts.map((draft) => [draft.topic, draft]));
    activeDrafts = { drafts: activeDrafts.drafts.map((draft) => revisedByTopic.get(draft.topic) ?? draft) };
    reviewResult = await runCriticReviewerAgent(ctx, activeDrafts);
  }

  const passedDrafts: ContentGenerationResult = {
    drafts: activeDrafts.drafts.filter((draft) => reviewResult.reviews.find((review) => review.topic === draft.topic)?.passed !== false),
  };
  if (passedDrafts.drafts.length === 0) {
    await appendEvent({
      runId: queue.run_id,
      eventType: "content_generation_failed",
      actorType: "agent",
      actorId: "CriticReviewer",
      payload: { topic: queue.topic, reviews: reviewResult.reviews },
    });
    return [];
  }

  const editResult = await runEditorAgent(ctx, passedDrafts);
  const adaptResult = await runChannelAdapterAgent(ctx, editResult);
  const finalApprovals: ApprovalQueueRow[] = [];

  for (const content of adaptResult.adapted) {
    const reviewInfo = reviewResult.reviews.find((review) => review.topic === content.topic);
    await savePipelineOutput({
      runId: queue.run_id,
      topic: content.topic,
      contentType: queue.content_type,
      brandScore: topic.brandScore,
      reviewScores: reviewInfo?.scores ?? null,
      blogContent: content.channels.blog,
      twitterThread: content.channels.twitter_thread,
      linkedinPost: content.channels.linkedin,
      newsletterBlurb: content.channels.developer_newsletter,
    });

    const finalText = [
      content.channels.blog,
      content.channels.twitter_thread.join("\n"),
      content.channels.linkedin,
      content.channels.developer_newsletter,
    ].join("\n\n");
    const compliance = await runAndPersistCompliance({
      runId: queue.run_id,
      topic: content.topic,
      content: finalText,
    });
    await appendEvent({
      runId: queue.run_id,
      eventType: "final_compliance_completed",
      actorType: "automation",
      actorId: "compliance-runner",
      payload: { topic: content.topic, summary: compliance.summary, results: compliance.results },
    });
    if (summarizeCompliance(compliance.results) === "fail") continue;

    finalApprovals.push(
      await enqueueApproval({
        runId: queue.run_id,
        topic: content.topic,
        contentType: queue.content_type,
        riskLevel: queue.risk_level,
        requiredRoles: requiredRolesFor(queue.risk_level),
        actorId: "final-gate-router",
      })
    );
  }

  await appendEvent({
    runId: queue.run_id,
    eventType: "content_ready_for_final_approval",
    actorType: "automation",
    actorId: "enterprise-pipeline",
    payload: { sourceQueueId: queue.id, finalQueueIds: finalApprovals.map((item) => item.id) },
  });
  return finalApprovals;
}
