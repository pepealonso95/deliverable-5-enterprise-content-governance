# Assignment 5 — Enterprise-Embedded Multi-Agent Content Marketing System

## 1. Enterprise Context

This design embeds the Project 4 GitHub content-marketing system inside Microsoft Corporation, using `github.blog` and related GitHub social channels as the publishing surface. The enterprise setting matters because GitHub is a Microsoft subsidiary and customer-facing content can intersect with SOX §404 internal controls, SEC Regulation FD, CELA legal review, Microsoft Brand Central, Secure Future Initiative expectations, GDPR/CCPA, and WCAG 2.1 AA commitments.

The expected operating volume is modest but material: three topics per business day, four channels per topic, and roughly 260 business days create about 3,000 channel items per year. Stakeholders are the Content Marketing Manager, Managing Editor, Brand Steward, CELA attorney, VP Developer Relations, Corporate Communications, Scheduler, and Internal Audit.

## 2. Full Process Map

| # | Step | Actor | Input | Output | Verification | Approval | Logging |
|---|---|---|---|---|---|---|---|
| 1 | Cron kickoff | Automation | Schedule and cron secret | Run ID | Secret header | None | `run_start` |
| 2 | Seed loader | Automation | Editor-managed seed list | Seed topics | Non-empty list | None | `seed_loaded` |
| 3 | Keyword research | Agent | Seed topics | Keyword set | JSON schema | None | `keyword_research_completed` |
| 4 | Topic prioritization | Agent | Keywords | Ranked topics | Score bounds | None | `topic_prioritization_completed` |
| 5 | Brand precheck | Agent | Topics | Brand scores | Advisory threshold | None | `brand_precheck_completed` |
| 6 | Risk classification | Agent | Validated topics | Risk levels | Deterministic tripwire override | None | `risk_classified` |
| 7 | Deterministic compliance | Automation | Topics | Check results | Blocklist/PII/Reg FD/trademark/WCAG | None; failures block | `topic_compliance_completed` |
| 8 | Editorial gate | Human | Topic queue | Approve/reject | Editor role | Editor | `editorial_decision` |
| 9 | Content generation | Agent | Approved topics | Drafts | Draft schema | None | `content_generated` |
| 10 | Critic review | Agent | Drafts | Scores/revisions | Two-cycle cap | None | `critic_review_completed` |
| 11 | Agent edit | Agent | Passing drafts | Edited drafts | Content present | None | `agent_edit_completed` |
| 12 | Channel adaptation | Agent | Edited drafts | Blog/social/newsletter | Channel schema | None | `channel_adaptation_completed` |
| 13 | Final compliance | Automation | Final content | Check results | Same deterministic suite | None; failures block | `final_compliance_completed` |
| 14 | Brand gate | Human | Final content | Approve/reject | Brand role | Brand Steward | `brand_decision` |
| 15 | Legal/CELA gate | Human | Medium+ content | Approve/reject | Legal role | CELA attorney | `legal_decision` |
| 16 | VP gate | Human | High/restricted content | Approve/reject | VP role | VP DevRel | `vp_decision` |
| 17 | CorpComms escalation | Human | Restricted/earnings-adjacent content | Approve/reject | CorpComms role | CorpComms | `corpcomms_decision` |
| 18 | Scheduler gate | Human + automation | Approved item | Publish window | Blackout calendar | Scheduler | `publication_scheduled` |
| 19 | Publisher cron | Automation | Due approved schedule | GitHub commit | Queue approved and due | None | `publication_completed` |
| 20 | Archive/report | Automation | Published item and decisions | Archive entry | Audit chain valid | None | `archive_completed` |
| 21 | Feedback learning | Agent | Human decisions | Improvement notes | Saved learning row | None | `feedback_learning_completed` |

## 3. Agent vs. Automation Boundaries

Agents are used where judgment, synthesis, and language quality matter: keyword research, topic ranking, advisory brand scoring, risk classification, draft generation, critique, editing, channel adaptation, and feedback synthesis. Their outputs are never final controls.

Automation is used where repeatability and auditability matter: cron kickoff, seed loading, deterministic compliance, approval queue writes, HMAC signing, hash-chain audit logging, blackout enforcement, due-window detection, GitHub publishing, and archive/report stubs.

Humans own decisions with enterprise accountability: editorial fitness, brand approval, legal sign-off, VP approval for high-risk content, CorpComms escalation, and publication timing. Legal, CFO-equivalent materiality, and publication-date decisions are not delegated to agents because probabilistic systems cannot own regulatory accountability or market-disclosure timing.

## 4. Approvals, Verification, and Guardrails

Required approvers depend on risk. Low-risk items require Editorial and Brand. Medium-risk items add Legal. High-risk items add Legal and VP. Restricted items add Legal, VP, and CorpComms. Named executive references are automatically restricted; earnings-adjacent terms such as “guidance,” “outlook,” “10-K,” “10-Q,” and “MSFT” cannot be downgraded by an agent.

SLA windows are Editorial 48 hours, Brand 24 hours, Legal 72 hours, VP 48 hours, and CorpComms 24 hours. Alerts route to Microsoft Teams channels `#content-editorial`, `#brand-review`, `#cela-content-review`, and `#devrel-leadership`. If no action occurs, the queue escalates to backup approver, manager, and then VP after two SLA windows.

Every human decision is append-only and HMAC-signed. Every workflow transition writes a hash-chained audit event. Audit and approval records are retained for seven years to align with SOX §802-style evidence expectations.

## 5. Risk Mitigation Strategy

| Risk | Detection | Mitigation | Escalation | Override |
|---|---|---|---|---|
| Approval bypass | Schedule exists while queue is not approved | Publisher refuses | Internal Audit alert | Admin + justification only |
| Under-classified earnings topic | Tripwire terms and named executives | Upgrade to restricted | CorpComms + Legal | None |
| Schedule latency | Due time less than remaining SLA | T-12h warning | Scheduler manager | Re-window only |
| Inconsistent evidence | Audit hash mismatch | Mark run compromised | Internal Audit | Dual break-glass note |
| Escalation loop | Same role pinged more than 3 times | Route to manager | VP | None |
| Same-model leniency | Compliance discrepancy or low critique variance | Deterministic checks backstop | Managing Editor | Human rejection |

## 6. Control Flow Architecture

The system is an event-sourced state machine. `enterprise-pipeline.ts` orchestrates agent work but suspends at gates by writing `approval_queue` rows and returning `APPROVAL_PENDING`. State lives in Postgres, not in a long-running process. Human decisions resume the process by API event, schedules resume it by publisher cron, and audit events provide reconstruction evidence.

Agents cannot trigger downstream publication. The publisher cron is the only GitHub write path and publishes only when `approval_queue.status = 'approved'`, final compliance has passed, `publication_schedule.status = 'scheduled'`, and `scheduled_for <= now()`.

```
Cron → Research Agents → Risk + Compliance → Approval Queue
     → Human Decisions → Generation Agents → Final Compliance
     → Brand/Legal/VP/CorpComms → Scheduler → Publisher Cron → GitHub
```

## 7. What Must Never Be Left to an Agent

- Final publication decision, because enterprise accountability belongs to named humans.
- Legal/compliance sign-off, because Reg FD, privacy, and SOX exposure require deterministic checks and accountable counsel.
- Brand approval on customer-facing surfaces, because brand exceptions require stewardship.
- Blocklist, PII, trademark, and Reg FD checks, because legal exposure should not depend on probabilistic judgment.
- Publication time window, because market blackouts and launch calendars require deterministic enforcement.
- Emergency override, because bypassing controls requires Admin plus Internal Audit evidence.
- Any write to GitHub, because autonomous publishing is the central enterprise risk.
- Mutation of `audit_log` or `approval_decisions`, because evidence integrity depends on append-only records.
- Role assignment in `user_roles`, because separation of duties collapses if agents can grant authority.
