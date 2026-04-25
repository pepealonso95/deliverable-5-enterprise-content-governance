import { NextRequest, NextResponse } from "next/server";
import { decideApproval } from "../../../../../../src/lib/approvals";
import { assertRole } from "../../../../../../src/lib/rbac";
import { generateApprovedContentForQueue } from "../../../../../../src/pipeline/enterprise-pipeline";
import type { ApprovalDecision, EnterpriseRole } from "../../../../../../src/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface DecisionBody {
  role: EnterpriseRole;
  deciderEmail: string;
  decision: ApprovalDecision;
  comment?: string | null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
): Promise<NextResponse> {
  let body: DecisionBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.role || !body.deciderEmail || !["approve", "reject"].includes(body.decision)) {
    return NextResponse.json(
      { error: "role, deciderEmail, and decision are required" },
      { status: 400 }
    );
  }

  const { itemId } = await params;
  const queueId = Number(itemId);
  if (!Number.isInteger(queueId)) {
    return NextResponse.json({ error: "Invalid queue item id" }, { status: 400 });
  }

  try {
    await assertRole(body.deciderEmail, body.role);
    const result = await decideApproval({
      queueId,
      role: body.role,
      deciderEmail: body.deciderEmail,
      decision: body.decision,
      comment: body.comment ?? null,
    });

    const finalApprovals =
      result.resolved &&
      result.queue.status === "approved" &&
      body.role === "editor" &&
      body.decision === "approve"
        ? await generateApprovedContentForQueue(result.queue)
        : [];

    return NextResponse.json({ ok: true, ...result, finalApprovals }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 }
    );
  }
}
