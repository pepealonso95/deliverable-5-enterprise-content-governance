import { NextRequest, NextResponse } from "next/server";
import { verifyAuditChain } from "../../../../src/lib/audit";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ runId: string }> }
): Promise<NextResponse> {
  try {
    const { runId } = await params;
    const result = await verifyAuditChain(runId);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
