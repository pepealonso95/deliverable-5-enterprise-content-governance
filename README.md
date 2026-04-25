# Enterprise-Embedded Multi-Agent Content Marketing System

**Assignment 5 — Enterprise Agent Governance**

This project forks the Assignment 4 GitHub content-marketing pipeline and embeds it in a Microsoft-style enterprise governance model. Agents still research, draft, critique, edit, and adapt content, but deterministic compliance checks, role-scoped approvals, signed decisions, tamper-evident audit logs, and scheduled publisher controls prevent autonomous publication.

## Academic submission

→ [`deliverables/assignment-5.md`](deliverables/assignment-5.md)

## Enterprise controls

| Control | Implementation |
|---|---|
| Role-based approval | `user_roles`, approval inbox APIs |
| Deterministic compliance | Blocklist, PII, Reg FD, WCAG basics, Microsoft trademark checks |
| Signed decisions | HMAC over queue, role, decider, decision, timestamp |
| Auditability | Hash-chained `audit_log` rows plus `/api/audit/[runId]` |
| Separation of duties | Agents enqueue work; humans approve; scheduler windows; publisher cron writes GitHub |
| Publication guardrail | `/api/cron/publisher` is the only supported GitHub write path |

## Running locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Required environment variables: `OPENAI_API_KEY`, `DATABASE_URL`, `GITHUB_TOKEN`, `GITHUB_REPO`, `CRON_SECRET`, `NEXT_PUBLIC_CRON_SECRET`, and `APPROVAL_SIGNING_KEY`. `OPENAI_MODEL` defaults to `gpt-5.4-mini`; `GITHUB_BRANCH` defaults to `main`; `AUDIT_CHAIN_SEED` is optional for deterministic audit-chain genesis.

For local testing, seed roles after `initDb()` has run:

```sql
INSERT INTO user_roles (email, role) VALUES
('pepe@grux.io','editor'), ('pepe@grux.io','brand'), ('pepe@grux.io','legal'),
('pepe@grux.io','vp'), ('pepe@grux.io','corpcomms'), ('pepe@grux.io','scheduler'),
('pepe@grux.io','auditor'), ('pepe@grux.io','admin')
ON CONFLICT DO NOTHING;
```

In production, DB administrators should revoke `DELETE` and direct `UPDATE` privileges on `audit_log` and `approval_decisions`; the application treats both as append-only.

## API endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Enterprise pipeline dashboard |
| `GET` | `/api/pipeline/stream` | Starts a run and streams progress until `APPROVAL_PENDING` |
| `POST` | `/api/cron/daily` | Cron kickoff into governed approval flow |
| `GET` | `/api/approvals/[role]/queue` | Role-scoped approval inbox data |
| `POST` | `/api/approvals/items/[itemId]/decide` | HMAC-signed approval or rejection |
| `POST` | `/api/compliance/check` | Deterministic compliance runner |
| `POST` | `/api/publisher/schedule` | Schedule approved item for publication |
| `POST` | `/api/cron/publisher` | Publish due approved items to GitHub |
| `GET` | `/api/audit/[runId]` | Audit events and hash-chain integrity |
