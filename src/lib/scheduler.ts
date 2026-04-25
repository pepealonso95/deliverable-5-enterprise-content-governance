import { appendEvent } from "./audit";
import { createPublicationSchedule, getApprovalQueueItem, getDuePublicationItems } from "./db";
import type { PublicationScheduleRow } from "./types";

export const BLACKOUT_WINDOWS = [
  { label: "Microsoft Build launch week", start: "2026-05-18", end: "2026-05-25" },
  { label: "FY26 Q4 earnings blackout", start: "2026-07-15", end: "2026-07-31" },
  { label: "US Thanksgiving holiday", start: "2026-11-25", end: "2026-11-30" },
  { label: "Global year-end freeze", start: "2026-12-20", end: "2027-01-05" },
];

export function blackoutReason(whenISO: string): string | null {
  const when = new Date(whenISO).getTime();
  if (Number.isNaN(when)) return "Invalid publish timestamp";
  for (const window of BLACKOUT_WINDOWS) {
    const start = new Date(`${window.start}T00:00:00.000Z`).getTime();
    const end = new Date(`${window.end}T23:59:59.999Z`).getTime();
    if (when >= start && when <= end) return window.label;
  }
  return null;
}

export async function schedulePublication(input: {
  queueId: number;
  scheduledFor: string;
  channel: string;
  actorId: string;
}): Promise<PublicationScheduleRow> {
  const queue = await getApprovalQueueItem(input.queueId);
  if (!queue) throw new Error(`Approval queue item ${input.queueId} not found`);
  if (queue.status !== "approved") {
    throw new Error("Only approved items can be scheduled");
  }

  const reason = blackoutReason(input.scheduledFor);
  if (reason) throw new Error(`Publish window blocked: ${reason}`);

  const schedule = await createPublicationSchedule(input);
  await appendEvent({
    runId: queue.run_id,
    eventType: "publication_scheduled",
    actorType: "human",
    actorId: input.actorId,
    payload: {
      queueId: queue.id,
      topic: queue.topic,
      scheduledFor: schedule.scheduled_for,
      channel: schedule.channel,
    },
  });
  return schedule;
}

export { getDuePublicationItems };
