import { createHash } from "node:crypto";
import { getAuditEvents, getLastAuditEvent, insertAuditEvent } from "./db";
import type { ActorType, AuditEventRow } from "./types";

const GENESIS_HASH = "0".repeat(64);

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalize(item)}`).join(",")}}`;
}

export function computeAuditHash(input: {
  prevHash: string;
  eventType: string;
  actorType: ActorType;
  actorId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}): string {
  return createHash("sha256")
    .update(input.prevHash)
    .update(input.eventType)
    .update(input.actorType)
    .update(input.actorId)
    .update(canonicalize(input.payload))
    .update(input.createdAt)
    .digest("hex");
}

export async function appendEvent(input: {
  runId: string;
  eventType: string;
  actorType: ActorType;
  actorId: string;
  payload: Record<string, unknown>;
}): Promise<AuditEventRow> {
  const previous = await getLastAuditEvent(input.runId);
  const createdAt = new Date().toISOString();
  const prevHash = previous?.self_hash ?? process.env.AUDIT_CHAIN_SEED ?? GENESIS_HASH;
  const selfHash = computeAuditHash({ ...input, prevHash, createdAt });
  return insertAuditEvent({ ...input, prevHash, selfHash, createdAt });
}

export async function verifyAuditChain(runId: string): Promise<{
  valid: boolean;
  events: AuditEventRow[];
  brokenAt: number | null;
}> {
  const events = await getAuditEvents(runId);
  let previous = process.env.AUDIT_CHAIN_SEED ?? GENESIS_HASH;

  for (const event of events) {
    const expected = computeAuditHash({
      prevHash: previous,
      eventType: event.event_type,
      actorType: event.actor_type,
      actorId: event.actor_id,
      payload: event.payload,
      createdAt: new Date(event.created_at).toISOString(),
    });
    if (event.prev_hash !== previous || event.self_hash !== expected) {
      return { valid: false, events, brokenAt: event.id };
    }
    previous = event.self_hash;
  }

  return { valid: true, events, brokenAt: null };
}
