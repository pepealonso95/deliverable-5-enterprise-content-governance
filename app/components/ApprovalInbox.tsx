"use client";

import { useEffect, useState } from "react";

interface QueueItem {
  id: number;
  run_id: string;
  topic: string;
  content_type: string;
  risk_level: string;
  required_roles: string[];
  status: string;
  due_by: string;
}

export default function ApprovalInbox({ role, title }: { role: string; title: string }) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [email, setEmail] = useState("pepe@grux.io");
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const response = await fetch(`/api/approvals/${role}/queue`);
    const data = await response.json();
    setItems(data.items ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const decide = async (item: QueueItem, decision: "approve" | "reject") => {
    setMessage(null);
    const response = await fetch(`/api/approvals/items/${item.id}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: role === "editorial" ? "editor" : role,
        deciderEmail: email,
        decision,
        comment,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setMessage(data.error ?? "Decision failed");
      return;
    }
    setComment("");
    setMessage(`Saved ${decision} for ${item.topic}`);
    await load();
  };

  return (
    <main style={styles.page}>
      <a href="/" style={styles.link}>← Dashboard</a>
      <h1 style={styles.h1}>{title}</h1>
      <p style={styles.sub}>Role-scoped enterprise approval queue. Decisions are HMAC-signed and audit logged.</p>
      <label style={styles.label}>
        Approver email
        <input value={email} onChange={(event) => setEmail(event.target.value)} style={styles.input} />
      </label>
      <label style={styles.label}>
        Comment
        <textarea value={comment} onChange={(event) => setComment(event.target.value)} style={styles.textarea} />
      </label>
      {message && <div style={styles.message}>{message}</div>}
      {loading ? (
        <p style={styles.muted}>Loading…</p>
      ) : items.length === 0 ? (
        <p style={styles.muted}>No pending items for this role.</p>
      ) : (
        <div style={styles.grid}>
          {items.map((item) => (
            <article key={item.id} style={styles.card}>
              <div style={styles.meta}>#{item.id} · run {item.run_id.slice(0, 8)} · due {new Date(item.due_by).toLocaleString()}</div>
              <h2 style={styles.topic}>{item.topic}</h2>
              <div style={styles.badges}>
                <span style={styles.badge}>{item.content_type.replace(/_/g, " ")}</span>
                <span style={{ ...styles.badge, borderColor: riskColor(item.risk_level), color: riskColor(item.risk_level) }}>{item.risk_level}</span>
                <span style={styles.badge}>requires {item.required_roles.join(", ")}</span>
              </div>
              <div style={styles.actions}>
                <button onClick={() => void decide(item, "approve")} style={styles.approve}>Approve</button>
                <button onClick={() => void decide(item, "reject")} style={styles.reject}>Reject</button>
                <a href={`/audit/${item.run_id}`} style={styles.link}>Audit →</a>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

function riskColor(risk: string) {
  if (risk === "restricted") return "#ef4444";
  if (risk === "high") return "#f97316";
  if (risk === "medium") return "#eab308";
  return "#22c55e";
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "#0f172a", color: "#e2e8f0", padding: 32, fontFamily: "Inter, ui-sans-serif, system-ui" },
  h1: { margin: "14px 0 6px", fontSize: 34 },
  sub: { color: "#94a3b8", marginBottom: 22 },
  label: { display: "block", color: "#94a3b8", fontSize: 13, marginBottom: 12 },
  input: { display: "block", marginTop: 6, width: 320, background: "#020617", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 8, padding: 10 },
  textarea: { display: "block", marginTop: 6, width: "min(700px, 100%)", background: "#020617", color: "#e2e8f0", border: "1px solid #334155", borderRadius: 8, padding: 10 },
  message: { background: "#172554", border: "1px solid #2563eb", borderRadius: 8, padding: 12, marginBottom: 16 },
  muted: { color: "#64748b" },
  grid: { display: "grid", gap: 16, maxWidth: 1000 },
  card: { background: "#111827", border: "1px solid #1f2937", borderRadius: 14, padding: 18 },
  meta: { color: "#64748b", fontSize: 12, marginBottom: 8 },
  topic: { margin: "0 0 12px", fontSize: 22 },
  badges: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  badge: { border: "1px solid #334155", color: "#cbd5e1", borderRadius: 999, padding: "4px 9px", fontSize: 12 },
  actions: { display: "flex", alignItems: "center", gap: 10 },
  approve: { background: "#16a34a", color: "white", border: 0, borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer" },
  reject: { background: "#dc2626", color: "white", border: 0, borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer" },
  link: { color: "#60a5fa", textDecoration: "none" },
};
