"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

interface AuditEvent {
  id: number;
  event_type: string;
  actor_type: string;
  actor_id: string;
  payload: Record<string, unknown>;
  self_hash: string;
  created_at: string;
}

export default function AuditPage() {
  const params = useParams();
  const runId = params.runId as string;
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [valid, setValid] = useState<boolean | null>(null);
  const [brokenAt, setBrokenAt] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/audit/${runId}`)
      .then((response) => response.json())
      .then((data) => {
        setEvents(data.events ?? []);
        setValid(data.valid ?? false);
        setBrokenAt(data.brokenAt ?? null);
      });
  }, [runId]);

  return (
    <main style={styles.page}>
      <a href="/" style={styles.link}>← Dashboard</a>
      <h1 style={styles.h1}>Audit trail</h1>
      <p style={styles.sub}>Run {runId}</p>
      <div style={{ ...styles.badge, borderColor: valid ? "#22c55e" : "#ef4444", color: valid ? "#22c55e" : "#ef4444" }}>
        {valid ? "Hash chain valid" : `Hash chain broken${brokenAt ? ` at event ${brokenAt}` : ""}`}
      </div>
      <div style={styles.timeline}>
        {events.map((event) => (
          <article key={event.id} style={styles.event}>
            <div style={styles.meta}>#{event.id} · {new Date(event.created_at).toLocaleString()} · {event.actor_type}:{event.actor_id}</div>
            <h2 style={styles.eventTitle}>{event.event_type}</h2>
            <pre style={styles.payload}>{JSON.stringify(event.payload, null, 2)}</pre>
            <code style={styles.hash}>{event.self_hash}</code>
          </article>
        ))}
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "#0f172a", color: "#e2e8f0", padding: 32, fontFamily: "Inter, ui-sans-serif, system-ui" },
  h1: { margin: "14px 0 6px", fontSize: 34 },
  sub: { color: "#94a3b8", marginBottom: 14 },
  badge: { display: "inline-block", border: "1px solid #334155", borderRadius: 999, padding: "6px 10px", marginBottom: 20, fontWeight: 700 },
  timeline: { display: "grid", gap: 14, maxWidth: 1000 },
  event: { background: "#111827", border: "1px solid #1f2937", borderRadius: 14, padding: 16 },
  meta: { color: "#64748b", fontSize: 12, marginBottom: 8 },
  eventTitle: { margin: "0 0 10px", fontSize: 20 },
  payload: { overflowX: "auto", background: "#020617", border: "1px solid #1e293b", borderRadius: 8, padding: 12, color: "#cbd5e1" },
  hash: { display: "block", color: "#64748b", marginTop: 10, wordBreak: "break-all" },
  link: { color: "#60a5fa", textDecoration: "none" },
};
