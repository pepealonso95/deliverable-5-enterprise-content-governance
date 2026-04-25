import { Pool } from "pg";
import type {
  ApprovalDecisionRow,
  ApprovalQueueRow,
  AuditEventRow,
  ComplianceCheckRow,
  ComplianceResult,
  DuePublicationItem,
  EnterpriseRole,
  PipelineRunRow,
  PipelineOutputRow,
  PublicationScheduleRow,
  ContentReviewRow,
  FeedbackLearningRow,
  PublicationStatus,
  RiskLevel,
  ReviewScores,
  UserRoleRow,
} from "./types";

let _pool: Pool | null = null;

export function getPool(): Pool {
  if (!_pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is required");
    }
    _pool = new Pool({ connectionString, ssl: { rejectUnauthorized: false } });
  }
  return _pool;
}

export async function initDb(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pipeline_runs (
      id               SERIAL PRIMARY KEY,
      run_id           TEXT         NOT NULL,
      run_date         DATE         NOT NULL,
      topics_processed INTEGER,
      drafts_passed    INTEGER,
      drafts_flagged   INTEGER,
      created_at       TIMESTAMPTZ  DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS pipeline_outputs (
      id               SERIAL PRIMARY KEY,
      run_id           TEXT    NOT NULL,
      topic            TEXT    NOT NULL,
      content_type     TEXT    NOT NULL,
      brand_score      INTEGER,
      review_scores    JSONB,
      blog_content     TEXT,
      twitter_thread   JSONB,
      linkedin_post    TEXT,
      newsletter_blurb TEXT,
      created_at       TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS content_reviews (
      id          SERIAL PRIMARY KEY,
      run_id      TEXT    NOT NULL,
      topic       TEXT    NOT NULL,
      approved    BOOLEAN NOT NULL,
      feedback    TEXT,
      reviewed_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS feedback_learnings (
      id                SERIAL PRIMARY KEY,
      run_id            TEXT    NOT NULL,
      approved_patterns TEXT[],
      rejected_patterns TEXT[],
      improvement_notes TEXT,
      created_at        TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      email    TEXT        NOT NULL,
      role     TEXT        NOT NULL,
      active   BOOLEAN     NOT NULL DEFAULT TRUE,
      added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (email, role)
    );

    CREATE TABLE IF NOT EXISTS approval_queue (
      id             SERIAL PRIMARY KEY,
      run_id         TEXT        NOT NULL,
      topic          TEXT        NOT NULL,
      content_type   TEXT        NOT NULL,
      risk_level     TEXT        NOT NULL,
      required_roles TEXT[]      NOT NULL,
      status         TEXT        NOT NULL DEFAULT 'pending',
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      due_by         TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '48 hours',
      resolved_at    TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS approval_decisions (
      id             SERIAL PRIMARY KEY,
      queue_id       INTEGER     NOT NULL REFERENCES approval_queue(id),
      role           TEXT        NOT NULL,
      decider_email  TEXT        NOT NULL,
      decision       TEXT        NOT NULL,
      comment        TEXT,
      hmac_signature TEXT        NOT NULL,
      decided_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id          SERIAL PRIMARY KEY,
      run_id      TEXT        NOT NULL,
      event_type  TEXT        NOT NULL,
      actor_type  TEXT        NOT NULL,
      actor_id    TEXT        NOT NULL,
      payload     JSONB       NOT NULL,
      prev_hash   TEXT        NOT NULL,
      self_hash   TEXT        NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS compliance_checks (
      id       SERIAL PRIMARY KEY,
      run_id   TEXT        NOT NULL,
      topic    TEXT        NOT NULL,
      checker  TEXT        NOT NULL,
      result   TEXT        NOT NULL,
      findings JSONB       NOT NULL,
      ran_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (run_id, topic, checker)
    );

    CREATE TABLE IF NOT EXISTS publication_schedule (
      id            SERIAL PRIMARY KEY,
      queue_id      INTEGER     NOT NULL UNIQUE REFERENCES approval_queue(id),
      scheduled_for TIMESTAMPTZ NOT NULL,
      channel       TEXT        NOT NULL,
      published_at  TIMESTAMPTZ,
      status        TEXT        NOT NULL DEFAULT 'scheduled'
    );
  `);
}

// ─── pipeline_runs ────────────────────────────────────────────────────────────

export async function saveRun(run: {
  runId: string;
  runDate: string;
  topicsProcessed: number;
  draftsPassed: number;
  draftsFlags: number;
}): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO pipeline_runs
       (run_id, run_date, topics_processed, drafts_passed, drafts_flagged)
     VALUES ($1, $2, $3, $4, $5)`,
    [run.runId, run.runDate, run.topicsProcessed, run.draftsPassed, run.draftsFlags]
  );
}

export async function getRecentRuns(limit = 10): Promise<PipelineRunRow[]> {
  const pool = getPool();
  const result = await pool.query<PipelineRunRow>(
    `SELECT * FROM pipeline_runs ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  return result.rows;
}

// ─── pipeline_outputs ─────────────────────────────────────────────────────────

export async function savePipelineOutput(output: {
  runId: string;
  topic: string;
  contentType: string;
  brandScore: number;
  reviewScores: ReviewScores | null;
  blogContent: string;
  twitterThread: string[];
  linkedinPost: string;
  newsletterBlurb: string;
}): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO pipeline_outputs
       (run_id, topic, content_type, brand_score, review_scores,
        blog_content, twitter_thread, linkedin_post, newsletter_blurb)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      output.runId,
      output.topic,
      output.contentType,
      output.brandScore,
      output.reviewScores ? JSON.stringify(output.reviewScores) : null,
      output.blogContent,
      JSON.stringify(output.twitterThread),
      output.linkedinPost,
      output.newsletterBlurb,
    ]
  );
}

export async function getPipelineOutputs(runId: string): Promise<PipelineOutputRow[]> {
  const pool = getPool();
  const result = await pool.query<PipelineOutputRow>(
    `SELECT * FROM pipeline_outputs WHERE run_id = $1 ORDER BY created_at ASC`,
    [runId]
  );
  return result.rows;
}

// ─── content_reviews ──────────────────────────────────────────────────────────

export async function saveContentReview(review: {
  runId: string;
  topic: string;
  approved: boolean;
  feedback: string | null;
}): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO content_reviews (run_id, topic, approved, feedback)
     VALUES ($1, $2, $3, $4)`,
    [review.runId, review.topic, review.approved, review.feedback]
  );
}

export async function getContentReviews(runId: string): Promise<ContentReviewRow[]> {
  const pool = getPool();
  const result = await pool.query<ContentReviewRow>(
    `SELECT * FROM content_reviews WHERE run_id = $1 ORDER BY reviewed_at ASC`,
    [runId]
  );
  return result.rows;
}

// ─── feedback_learnings ───────────────────────────────────────────────────────

export async function saveFeedbackLearning(learning: {
  runId: string;
  approvedPatterns: string[];
  rejectedPatterns: string[];
  improvementNotes: string;
}): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO feedback_learnings
       (run_id, approved_patterns, rejected_patterns, improvement_notes)
     VALUES ($1, $2, $3, $4)`,
    [
      learning.runId,
      learning.approvedPatterns,
      learning.rejectedPatterns,
      learning.improvementNotes,
    ]
  );
}

export async function getLatestFeedbackLearnings(limit = 3): Promise<FeedbackLearningRow[]> {
  const pool = getPool();
  const result = await pool.query<FeedbackLearningRow>(
    `SELECT * FROM feedback_learnings ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  return result.rows;
}

// ─── enterprise roles ────────────────────────────────────────────────────────

export async function getUserRoles(email: string): Promise<UserRoleRow[]> {
  const result = await getPool().query<UserRoleRow>(
    `SELECT * FROM user_roles WHERE email = $1 AND active = TRUE`,
    [email]
  );
  return result.rows;
}

// ─── approval queue ──────────────────────────────────────────────────────────

export async function createApprovalQueueItem(input: {
  runId: string;
  topic: string;
  contentType: string;
  riskLevel: RiskLevel;
  requiredRoles: EnterpriseRole[];
  dueBy?: string;
}): Promise<ApprovalQueueRow> {
  const result = await getPool().query<ApprovalQueueRow>(
    `INSERT INTO approval_queue
       (run_id, topic, content_type, risk_level, required_roles, due_by)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, NOW() + INTERVAL '48 hours'))
     RETURNING *`,
    [
      input.runId,
      input.topic,
      input.contentType,
      input.riskLevel,
      input.requiredRoles,
      input.dueBy ?? null,
    ]
  );
  return result.rows[0];
}

export async function getApprovalQueueItem(id: number): Promise<ApprovalQueueRow | null> {
  const result = await getPool().query<ApprovalQueueRow>(
    `SELECT * FROM approval_queue WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function getApprovalQueueForRole(role: EnterpriseRole): Promise<ApprovalQueueRow[]> {
  const result = await getPool().query<ApprovalQueueRow>(
    `SELECT *
       FROM approval_queue
      WHERE status = 'pending'
        AND $1 = ANY(required_roles)
      ORDER BY due_by ASC, created_at ASC`,
    [role]
  );
  return result.rows;
}

export async function getPendingApprovalItems(runId: string): Promise<ApprovalQueueRow[]> {
  const result = await getPool().query<ApprovalQueueRow>(
    `SELECT * FROM approval_queue WHERE run_id = $1 AND status = 'pending' ORDER BY created_at ASC`,
    [runId]
  );
  return result.rows;
}

export async function setApprovalQueueStatus(
  id: number,
  status: "approved" | "rejected" | "expired"
): Promise<ApprovalQueueRow> {
  const result = await getPool().query<ApprovalQueueRow>(
    `UPDATE approval_queue
        SET status = $2,
            resolved_at = NOW()
      WHERE id = $1
      RETURNING *`,
    [id, status]
  );
  return result.rows[0];
}

export async function saveApprovalDecision(input: {
  queueId: number;
  role: EnterpriseRole;
  deciderEmail: string;
  decision: "approve" | "reject";
  comment: string | null;
  hmacSignature: string;
  decidedAt: string;
}): Promise<ApprovalDecisionRow> {
  const result = await getPool().query<ApprovalDecisionRow>(
    `INSERT INTO approval_decisions
       (queue_id, role, decider_email, decision, comment, hmac_signature, decided_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      input.queueId,
      input.role,
      input.deciderEmail,
      input.decision,
      input.comment,
      input.hmacSignature,
      input.decidedAt,
    ]
  );
  return result.rows[0];
}

export async function getApprovalDecisions(queueId: number): Promise<ApprovalDecisionRow[]> {
  const result = await getPool().query<ApprovalDecisionRow>(
    `SELECT * FROM approval_decisions WHERE queue_id = $1 ORDER BY decided_at ASC`,
    [queueId]
  );
  return result.rows;
}

// ─── audit log ───────────────────────────────────────────────────────────────

export async function getLastAuditEvent(runId: string): Promise<AuditEventRow | null> {
  const result = await getPool().query<AuditEventRow>(
    `SELECT * FROM audit_log WHERE run_id = $1 ORDER BY id DESC LIMIT 1`,
    [runId]
  );
  return result.rows[0] ?? null;
}

export async function insertAuditEvent(input: {
  runId: string;
  eventType: string;
  actorType: "agent" | "automation" | "human";
  actorId: string;
  payload: Record<string, unknown>;
  prevHash: string;
  selfHash: string;
  createdAt: string;
}): Promise<AuditEventRow> {
  const result = await getPool().query<AuditEventRow>(
    `INSERT INTO audit_log
       (run_id, event_type, actor_type, actor_id, payload, prev_hash, self_hash, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      input.runId,
      input.eventType,
      input.actorType,
      input.actorId,
      JSON.stringify(input.payload),
      input.prevHash,
      input.selfHash,
      input.createdAt,
    ]
  );
  return result.rows[0];
}

export async function getAuditEvents(runId: string): Promise<AuditEventRow[]> {
  const result = await getPool().query<AuditEventRow>(
    `SELECT * FROM audit_log WHERE run_id = $1 ORDER BY id ASC`,
    [runId]
  );
  return result.rows;
}

// ─── compliance checks ───────────────────────────────────────────────────────

export async function saveComplianceCheck(input: {
  runId: string;
  topic: string;
  checker: string;
  result: ComplianceResult;
  findings: Record<string, unknown>;
}): Promise<ComplianceCheckRow> {
  const result = await getPool().query<ComplianceCheckRow>(
    `INSERT INTO compliance_checks (run_id, topic, checker, result, findings)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (run_id, topic, checker)
     DO UPDATE SET result = EXCLUDED.result, findings = EXCLUDED.findings, ran_at = NOW()
     RETURNING *`,
    [input.runId, input.topic, input.checker, input.result, JSON.stringify(input.findings)]
  );
  return result.rows[0];
}

export async function getComplianceChecks(runId: string, topic?: string): Promise<ComplianceCheckRow[]> {
  const params = topic ? [runId, topic] : [runId];
  const sql = topic
    ? `SELECT * FROM compliance_checks WHERE run_id = $1 AND topic = $2 ORDER BY ran_at ASC`
    : `SELECT * FROM compliance_checks WHERE run_id = $1 ORDER BY ran_at ASC`;
  const result = await getPool().query<ComplianceCheckRow>(sql, params);
  return result.rows;
}

// ─── publication schedule ────────────────────────────────────────────────────

export async function createPublicationSchedule(input: {
  queueId: number;
  scheduledFor: string;
  channel: string;
}): Promise<PublicationScheduleRow> {
  const result = await getPool().query<PublicationScheduleRow>(
    `INSERT INTO publication_schedule (queue_id, scheduled_for, channel)
     VALUES ($1, $2, $3)
     ON CONFLICT (queue_id)
     DO UPDATE SET scheduled_for = EXCLUDED.scheduled_for, channel = EXCLUDED.channel, status = 'scheduled', published_at = NULL
     RETURNING *`,
    [input.queueId, input.scheduledFor, input.channel]
  );
  return result.rows[0];
}

export async function getDuePublicationItems(): Promise<DuePublicationItem[]> {
  const result = await getPool().query<DuePublicationItem>(
    `SELECT ps.id, ps.queue_id, ps.scheduled_for, ps.channel, ps.published_at, ps.status,
            aq.run_id, aq.topic, aq.content_type, aq.risk_level, aq.required_roles,
            aq.status AS approval_status, aq.created_at, aq.due_by, aq.resolved_at
       FROM publication_schedule ps
       JOIN approval_queue aq ON aq.id = ps.queue_id
      WHERE ps.status = 'scheduled'
        AND ps.scheduled_for <= NOW()
        AND aq.status = 'approved'
      ORDER BY ps.scheduled_for ASC`
  );
  return result.rows;
}

export async function setPublicationStatus(
  id: number,
  status: PublicationStatus
): Promise<void> {
  await getPool().query(
    `UPDATE publication_schedule
        SET status = $2,
            published_at = CASE WHEN $2 = 'published' THEN NOW() ELSE published_at END
      WHERE id = $1`,
    [id, status]
  );
}
