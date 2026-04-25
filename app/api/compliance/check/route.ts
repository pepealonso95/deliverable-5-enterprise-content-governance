import { NextRequest, NextResponse } from "next/server";
import { appendEvent } from "../../../../src/lib/audit";
import { runAndPersistCompliance } from "../../../../src/lib/compliance";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: { runId?: string; topic?: string; content?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.runId || !body.topic || !body.content) {
    return NextResponse.json({ error: "runId, topic, and content are required" }, { status: 400 });
  }

  try {
    const result = await runAndPersistCompliance({
      runId: body.runId,
      topic: body.topic,
      content: body.content,
    });
    await appendEvent({
      runId: body.runId,
      eventType: "manual_compliance_check",
      actorType: "automation",
      actorId: "api",
      payload: { topic: body.topic, summary: result.summary },
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
