import { NextRequest, NextResponse } from "next/server";
import { getApprovalQueueForRole } from "../../../../../src/lib/db";
import { roleFromPath } from "../../../../../src/lib/rbac";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ role: string }> }
): Promise<NextResponse> {
  try {
    const { role: roleParam } = await params;
    const role = roleFromPath(roleParam);
    const items = await getApprovalQueueForRole(role);
    return NextResponse.json({ role, items }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 }
    );
  }
}
