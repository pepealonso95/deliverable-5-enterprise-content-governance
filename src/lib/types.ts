// ─── Shared pipeline context ────────────────────────────────────────────────

export interface PipelineContext {
  runId: string;
  date: string;
  seedTopics: string[];
  feedbackContext: string; // prior human feedback learnings, injected into prompts
}

// ─── Parallel research layer ─────────────────────────────────────────────────

export interface Keyword {
  term: string;
  intent: "informational" | "navigational" | "transactional";
  score: number;
  seed: string;
}

export interface KeywordResearchResult {
  keywords: Keyword[];
}

export interface Topic {
  title: string;
  type: "blog_post" | "tutorial" | "thought_leadership" | "product_announcement";
  cannibalizationRisk: "low" | "medium" | "high";
  rationale: string;
}

export interface TopicPrioritizationResult {
  topics: Topic[];
}

export interface ValidatedTopic {
  title: string;
  brandScore: number;
  passed: boolean;
  notes: string;
  type: "blog_post" | "tutorial" | "thought_leadership" | "product_announcement";
}

export interface BrandCheckResult {
  validated: ValidatedTopic[];
}

// ─── Sequential generation layer ─────────────────────────────────────────────

export interface Draft {
  topic: string;
  type: string;
  content: string;
  wordCount: number;
}

export interface ContentGenerationResult {
  drafts: Draft[];
}

export interface ReviewScores {
  accuracy: number;
  argument: number;
  seo: number;
  tone: number;
}

export interface Review {
  topic: string;
  scores: ReviewScores;
  passed: boolean;
  revisionInstructions?: string;
}

export interface CriticReviewResult {
  reviews: Review[];
}

export interface EditedDraft {
  topic: string;
  type: string;
  finalContent: string;
}

export interface EditResult {
  edited: EditedDraft[];
}

export interface ChannelContent {
  blog: string;
  twitter_thread: string[];
  linkedin: string;
  developer_newsletter: string;
}

export interface AdaptedContent {
  topic: string;
  channels: ChannelContent;
}

export interface ChannelAdaptResult {
  adapted: AdaptedContent[];
}

// ─── Pipeline run result ──────────────────────────────────────────────────────

export interface PipelineResult {
  runId: string;
  runDate: string;
  topicsProcessed: number;
  draftsPassed: number;
  draftsFlags: number;
  assets: AdaptedContent[];
  status?: "APPROVAL_PENDING" | "COMPLETED";
  approvalItems?: ApprovalQueueRow[];
}

// ─── Enterprise governance types ─────────────────────────────────────────────

export type EnterpriseRole =
  | "writer"
  | "editor"
  | "brand"
  | "legal"
  | "vp"
  | "corpcomms"
  | "scheduler"
  | "auditor"
  | "admin";

export type RiskLevel = "low" | "medium" | "high" | "restricted";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired";
export type ApprovalDecision = "approve" | "reject";
export type ActorType = "agent" | "automation" | "human";
export type ComplianceResult = "pass" | "fail" | "warn";
export type PublicationStatus = "scheduled" | "published" | "canceled" | "failed";

export interface UserRoleRow {
  email: string;
  role: EnterpriseRole;
  active: boolean;
  added_at: string;
}

export interface ApprovalQueueRow {
  id: number;
  run_id: string;
  topic: string;
  content_type: string;
  risk_level: RiskLevel;
  required_roles: EnterpriseRole[];
  status: ApprovalStatus;
  created_at: string;
  due_by: string;
  resolved_at: string | null;
}

export interface ApprovalDecisionRow {
  id: number;
  queue_id: number;
  role: EnterpriseRole;
  decider_email: string;
  decision: ApprovalDecision;
  comment: string | null;
  hmac_signature: string;
  decided_at: string;
}

export interface AuditEventRow {
  id: number;
  run_id: string;
  event_type: string;
  actor_type: ActorType;
  actor_id: string;
  payload: Record<string, unknown>;
  prev_hash: string;
  self_hash: string;
  created_at: string;
}

export interface ComplianceCheckRow {
  id: number;
  run_id: string;
  topic: string;
  checker: string;
  result: ComplianceResult;
  findings: Record<string, unknown>;
  ran_at: string;
}

export interface PublicationScheduleRow {
  id: number;
  queue_id: number;
  scheduled_for: string;
  channel: string;
  published_at: string | null;
  status: PublicationStatus;
}

export interface DuePublicationItem {
  id: number;
  queue_id: number;
  scheduled_for: string;
  channel: string;
  published_at: string | null;
  status: PublicationStatus;
  run_id: string;
  topic: string;
  content_type: string;
  risk_level: RiskLevel;
  required_roles: EnterpriseRole[];
  approval_status: ApprovalStatus;
}

// ─── Database rows ────────────────────────────────────────────────────────────

export interface PipelineRunRow {
  id: number;
  run_id: string;
  run_date: string;
  topics_processed: number;
  drafts_passed: number;
  drafts_flagged: number;
  created_at: string;
}

export interface PipelineOutputRow {
  id: number;
  run_id: string;
  topic: string;
  content_type: string;
  brand_score: number;
  review_scores: ReviewScores | null;
  blog_content: string;
  twitter_thread: string[];
  linkedin_post: string;
  newsletter_blurb: string;
  created_at: string;
}

export interface ContentReviewRow {
  id: number;
  run_id: string;
  topic: string;
  approved: boolean;
  feedback: string | null;
  reviewed_at: string;
}

export interface FeedbackLearningRow {
  id: number;
  run_id: string;
  approved_patterns: string[];
  rejected_patterns: string[];
  improvement_notes: string;
  created_at: string;
}

// ─── SSE progress events ──────────────────────────────────────────────────────

export interface ProgressEvent {
  agent: string;
  status: "started" | "completed" | "failed";
  summary: string;
  data?: unknown;
  timestamp: string;
}

// ─── Pipeline options ─────────────────────────────────────────────────────────

export interface PipelineOptions {
  runId?: string;           // caller-supplied runId; pipeline generates one if omitted
  onProgress?: (event: ProgressEvent) => void;
}
