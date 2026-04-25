import { NextRequest, NextResponse } from "next/server";
import { assertRole } from "../../../../src/lib/rbac";
import { schedulePublication } from "../../../../src/lib/scheduler";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: { queueId?: number; scheduledFor?: string; channel?: string; schedulerEmail?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.queueId || !body.scheduledFor || !body.channel || !body.schedulerEmail) {
    return NextResponse.json(
      { error: "queueId, scheduledFor, channel, and schedulerEmail are required" },
      { status: 400 }
    );
  }

  try {
    await assertRole(body.schedulerEmail, "scheduler");
    const schedule = await schedulePublication({
      queueId: body.queueId,
      scheduledFor: body.scheduledFor,
      channel: body.channel,
      actorId: body.schedulerEmail,
    });
    return NextResponse.json({ ok: true, schedule }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 400 }
    );
  }
}
