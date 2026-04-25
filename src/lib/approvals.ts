import { createHmac } from "node:crypto";
import {
  createApprovalQueueItem,
  getApprovalDecisions,
  getApprovalQueueItem,
  saveApprovalDecision,
  setApprovalQueueStatus,
} from "./db";
import { appendEvent } from "./audit";
import type {
  ApprovalDecision,
  ApprovalQueueRow,
  EnterpriseRole,
  RiskLevel,
} from "./types";

export function requiredRolesFor(riskLevel: RiskLevel): EnterpriseRole[] {
  if (riskLevel === "restricted") return ["brand", "legal", "vp", "corpcomms"];
  if (riskLevel === "high") return ["brand", "legal", "vp"];
  if (riskLevel === "medium") return ["brand", "legal"];
  return ["brand"];
}

export async function enqueueApproval(input: {
  runId: string;
  topic: string;
  contentType: string;
  riskLevel: RiskLevel;
  requiredRoles: EnterpriseRole[];
  actorId?: string;
}): Promise<ApprovalQueueRow> {
  const row = await createApprovalQueueItem(input);
  await appendEvent({
    runId: input.runId,
    eventType: "approval_enqueued",
    actorType: "automation",
    actorId: input.actorId ?? "approval-system",
    payload: {
      queueId: row.id,
      topic: row.topic,
      contentType: row.content_type,
      riskLevel: row.risk_level,
      requiredRoles: row.required_roles,
    },
  });
  return row;
}

export function signDecision(input: {
  queueId: number;
  role: EnterpriseRole;
  deciderEmail: string;
  decision: ApprovalDecision;
  decidedAt: string;
}): string {
  const key = process.env.APPROVAL_SIGNING_KEY;
  if (!key) throw new Error("APPROVAL_SIGNING_KEY environment variable is required");
  return createHmac("sha256", key)
    .update(
      `${input.queueId}|${input.role}|${input.deciderEmail}|${input.decision}|${input.decidedAt}`
    )
    .digest("hex");
}

export async function decideApproval(input: {
  queueId: number;
  role: EnterpriseRole;
  deciderEmail: string;
  decision: ApprovalDecision;
  comment: string | null;
}): Promise<{ queue: ApprovalQueueRow; resolved: boolean }> {
  const queue = await getApprovalQueueItem(input.queueId);
  if (!queue) throw new Error(`Approval queue item ${input.queueId} not found`);
  if (queue.status !== "pending") throw new Error(`Queue item is already ${queue.status}`);
  if (!queue.required_roles.includes(input.role)) {
    throw new Error(`${input.role} is not required for this queue item`);
  }

  const decidedAt = new Date().toISOString();
  const hmacSignature = signDecision({ ...input, decidedAt });
  await saveApprovalDecision({ ...input, hmacSignature, decidedAt });

  await appendEvent({
    runId: queue.run_id,
    eventType: `${input.role}_decision`,
    actorType: "human",
    actorId: input.deciderEmail,
    payload: {
      queueId: input.queueId,
      topic: queue.topic,
      decision: input.decision,
      comment: input.comment,
      hmacSignature,
    },
  });

  if (input.decision === "reject") {
    const rejected = await setApprovalQueueStatus(input.queueId, "rejected");
    return { queue: rejected, resolved: true };
  }

  const decisions = await getApprovalDecisions(input.queueId);
  const approvedRoles = new Set(
    decisions.filter((row) => row.decision === "approve").map((row) => row.role)
  );
  const allApproved = queue.required_roles.every((role) => approvedRoles.has(role));
  if (!allApproved) return { queue, resolved: false };

  const approved = await setApprovalQueueStatus(input.queueId, "approved");
  await appendEvent({
    runId: queue.run_id,
    eventType: "approval_completed",
    actorType: "automation",
    actorId: "approval-system",
    payload: { queueId: queue.id, topic: queue.topic, requiredRoles: queue.required_roles },
  });
  return { queue: approved, resolved: true };
}
