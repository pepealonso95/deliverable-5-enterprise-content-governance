import { NextRequest, NextResponse } from "next/server";
import { appendEvent } from "../../../../src/lib/audit";
import { getPipelineOutputs, setPublicationStatus } from "../../../../src/lib/db";
import { formatContentFile, slugify } from "../../../../src/lib/content-format";
import { getPublisherToken, pushToGitHub, withPublisherScope } from "../../../../src/lib/github";
import { getDuePublicationItems } from "../../../../src/lib/scheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get("x-cron-secret") !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const due = await getDuePublicationItems();
  const published: Array<{ queueId: number; topic: string }> = [];
  const failed: Array<{ queueId: number; topic: string; error: string }> = [];

  for (const item of due) {
    try {
      const outputs = await getPipelineOutputs(item.run_id);
      const output = outputs.find((row) => row.topic === item.topic);
      if (!output) throw new Error("No generated pipeline output found");

      const date = new Date(item.scheduled_for).toISOString().split("T")[0];
      const slug = slugify(item.topic);
      const filePath = `content/${date}/${slug}.md`;
      const content = formatContentFile(
        {
          topic: output.topic,
          channels: {
            blog: output.blog_content,
            twitter_thread: output.twitter_thread,
            linkedin: output.linkedin_post,
            developer_newsletter: output.newsletter_blurb,
          },
        },
        { date, type: output.content_type, brandScore: output.brand_score }
      );

      await withPublisherScope(getPublisherToken(), async () => {
        await pushToGitHub(filePath, content, `content: publish approved ${slug}`);
      });
      await setPublicationStatus(item.id, "published");
      await appendEvent({
        runId: item.run_id,
        eventType: "publication_completed",
        actorType: "automation",
        actorId: "publisher-cron",
        payload: { queueId: item.queue_id, topic: item.topic, filePath },
      });
      published.push({ queueId: item.queue_id, topic: item.topic });
    } catch (err) {
      await setPublicationStatus(item.id, "failed");
      const error = err instanceof Error ? err.message : String(err);
      await appendEvent({
        runId: item.run_id,
        eventType: "publication_failed",
        actorType: "automation",
        actorId: "publisher-cron",
        payload: { queueId: item.queue_id, topic: item.topic, error },
      });
      failed.push({ queueId: item.queue_id, topic: item.topic, error });
    }
  }

  return NextResponse.json({ ok: failed.length === 0, published, failed }, { status: 200 });
}

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    endpoint: "POST /api/cron/publisher",
    schedule: "*/5 * * * *",
    guardrail: "publishes only due approved schedule rows",
  });
}
