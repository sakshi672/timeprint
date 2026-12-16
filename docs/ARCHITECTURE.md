# TimePrint architecture plan

Status: target architecture, December 12, 2026. A manual-only foundation is implemented; see [implementation status](decisions/0001-foundation-status.md) for the verified subset. Cloud and capture components below remain planned. Decisions optimise for a small team, a Windows-first beta, and deterministic time accounting.

## System shape

```mermaid
flowchart LR
    OS[Windows foreground and idle signals] --> Filter[Consent and local app filter]
    Filter --> Store[(Desktop SQLite and outbox)]
    Quick[Desktop quick log] --> Store
    Store --> Local[Local statement preview]
    Store -->|Opt-in authenticated sync| API[Next.js command and ingestion API]
    Web[Responsive dashboard] --> API
    Auth[Supabase Auth] --> API
    API --> Raw[(PostgreSQL events and corrections)]
    Raw --> Core[Shared deterministic timeline engine]
    Core --> Derived[(Versioned timeline and summaries)]
    Derived --> Web
    Web --> Export[Local receipt rendering and download]
```

Local capture and cloud sync are separate consent scopes. Only filtered, permitted event metadata may leave the device. The diagram shows logical boundaries; start with one web application and one database, without microservices or a separate queue service.

## Technology decisions

| Area | Proposed choice | Reason and constraint |
| --- | --- | --- |
| Workspace | pnpm workspace, TypeScript, one lockfile | Share contracts, UI tokens, and accounting logic; pin supported versions during scaffolding |
| Desktop | Tauri 2, Rust collector, React/Vite UI | Native Windows boundary and packaged UI; validate delivery/toolchain before committing |
| Local persistence | SQLite, accessed through Rust commands | Durable intervals, consent state, outbox and acknowledgements; no direct arbitrary SQL bridge |
| Dashboard/API | Next.js, React, TypeScript | One responsive UI and server deployment; bundle desktop assets independently |
| Accounts/database | Supabase Auth and PostgreSQL | Managed identity and relational constraints with row-level security |
| Accounting | Pure TypeScript package | Same deterministic resolver for desktop preview, server projections, and test fixtures |
| Validation | Shared runtime schemas, SQL constraints | Reject malformed or unowned events at every trust boundary |
| Checks | TypeScript unit/property tests, Rust tests, browser E2E, database integration tests | Match verification to accounting, OS, user workflow, and isolation risks |

The desktop loads packaged local assets, not a remotely hosted dashboard with native privileges. Restrict Tauri capabilities, commands, CSP, filesystem paths, and network destinations. [Tauri capability documentation](https://v2.tauri.app/security/capabilities/) describes capability boundaries; implementation must also check ownership and consent within commands.

If the phase-0 Rust/Tauri experiment blocks reliable capture or packaging, record an ADR comparing Electron before switching. Do not maintain both shells.

## Proposed repository layout

```text
apps/
  desktop/                 React/Vite interface and src-tauri Rust collector
  web/                     Next.js dashboard, authenticated command API
packages/
  contracts/               Versioned event, command, and response schemas
  timeline/                Interval resolver, rule evaluation, day/week aggregation
  ui/                      Tokens and reusable accessible display components
  test-fixtures/           Synthetic boundary, overlap, and privacy fixtures
supabase/
  migrations/              Tables, constraints, RLS, transactional RPCs
  tests/                   Tenant isolation and ingestion/deletion tests
docs/                      Plans and future decision records
```

Rust and TypeScript exchange versioned JSON DTOs; validate both sides and run contract fixtures across languages. Do not assume TypeScript types validate native input.

## Capture boundary

The Windows collector observes foreground process identity and session idle state. `GetForegroundWindow` can return null, and `GetLastInputInfo` is session-specific; handle those states rather than assuming uninterrupted activity. See Microsoft's [foreground API](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getforegroundwindow) and [idle API](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getlastinputinfo).

Start with a configurable five-second sample interval and five-minute idle threshold as experiment settings. Do not promise second-level precision. Store observed boundaries and sampling uncertainty; measure overhead before finalising defaults. Buffer idle candidates so inactivity beyond the threshold is excluded from the last input boundary, rather than committed as active time. Reading/video without input may therefore be unclassified until confirmed.

Capture state machine: disabled, active, idle, paused, locked, suspended, error. App changes close intervals. Pause/lock/suspend close active intervals and prevent new ones. Resume requires a fresh observation. Persist checkpoints so crashes leave a bounded unknown gap instead of extending the last activity across downtime. Use monotonic time for duration checks and UTC wall time for records; quarantine clock discontinuities rather than creating negative/huge intervals.

Keep process paths transient and persist only a minimal app identifier/display name approved by the user. Do not read titles, content, screenshots, or URLs. Unapproved apps produce no identifying activity payload. The statement may show an unknown gap but must not reveal the excluded app. Logs and crash diagnostics follow the same filter.

## Data model

All cloud-owned entities include `user_id`; derived rows and provenance links enforce same-owner relationships. Use owner-scoped unique constraints and composite foreign keys where applicable.

| Entity | Essential fields and responsibility |
| --- | --- |
| Profile | User ID, reporting IANA timezone, week start, retention preferences |
| Device | ID, owner, registration generation, revoked state, last source health |
| ConsentScope | Source, allowed app IDs, capture/sync permissions, revision, granted/revoked timestamps |
| SourceConnection | Device/source identity and status; future scoped integration token reference |
| ActivityEvent | Client event ID, source/device, UTC start/end, capture timezone, app ID if approved, evidence type, consent revision, schema version |
| Category / MappingRule | Owner, name/colour, exact app mapping, priority, revision, effective range |
| CorrectionEvent | Command ID, affected range, explicit category/split/remove operation, base revision, resulting revision, undo reference |
| TimelineBlock / provenance | Derived primary category, evidence type, ambiguity/conflict flag, source event references, resolver version |
| SecondaryActivity | Separate optional attribution; excluded from primary accounting; future UI expansion |
| TimeBudget | Category, week/effective date, target/range, reporting timezone; avoid parent/child double counting |
| Review | Week start, optional private reflection, adjustment references |
| DailySummary / WeeklySummary | Reporting zone, date/week, category durations, coverage, input revision and resolver version |
| DeletionTombstone | Owner/device generation or source cutoff preventing stale replay |

Raw events are append-only during their retention window, not permanent records: privacy deletion removes them. Corrections preserve history until deletion. Deleting an observed block creates a suppression correction so recomputation cannot restore it; erasing underlying source data is a separate privacy operation.

Use half-open intervals `[start, end)` and integer milliseconds. Reject `end <= start`, excessive payloads, unknown schema versions, invalid timezones, and implausible durations. Daily slices are derived; preserve original event boundaries. Manual local events have device-generated stable IDs and an evidence type distinct from automatic observation.

## Time accounting algorithm

1. Choose the user's reporting IANA timezone and compute the UTC boundaries of each requested local day. Keep capture timezone for provenance. A reporting-zone change explicitly rebuilds affected views.
2. Load permitted raw events, rule revisions, and corrections intersecting the range. Clip using day boundaries and split at every relevant event/correction boundary.
3. For each segment, apply explicit user corrections first, then explicit app/workspace mappings, later context suggestions, generic classifications, and finally unclassified.
4. Resolve source overlap deterministically. A more specific permitted browser observation may refine a desktop observation later. Different plausible primary categories produce a visible conflict and unclassified primary time until reviewed. A stable event-ID tie-break may choose provenance for equivalent candidates, but must not invent semantic certainty.
5. Emit exactly one primary block per segment, including unclassified gaps. Preserve evidence and source provenance. Optional secondary activity never contributes to primary totals.
6. Merge adjacent equivalent blocks and aggregate exact durations. Round for display only; use a consistent remainder allocation so displayed totals agree.

For a completed local day, primary categories plus unclassified equal the actual day duration (usually 24 hours; sometimes 23/25). For Today, show elapsed-day totals and future time separately; never present future time as missing capture. A current-week budget may use the full week's capacity, but actual/coverage metrics use only elapsed time.

Distinguish **classified coverage** (classified primary duration / elapsed duration) from **observed coverage** (union of permitted observed intervals / elapsed duration). Manual confirmation can improve classified coverage without improving automatic capture. A mapped app classification remains observed evidence, not user confirmation. Unknown, planned, estimated, and conflicted durations stay explicit. Planned calendar entries never contribute to actual totals unless confirmed by a later supported workflow.

Rule changes apply from an explicit effective time; a user can request historical reclassification. Corrections always override rules. Store input/rule/resolver revisions with projections so reproducible rebuilds and stale-state indicators are possible.

## Sync and command contracts

The following are planned API contracts, not implemented endpoints:

| Operation | Input | Behaviour |
| --- | --- | --- |
| `POST /api/ingest` | Version, registered device, consent revision, bounded batch of stable event IDs | Validate identity, ownership, device generation, consent, and intervals; transactionally insert once; return per-event acknowledgements |
| `POST /api/timeline/commands` | Stable command ID, date range, operation, expected revision | Apply atomically or return revision conflict; repeated command ID returns original outcome |
| `GET /api/statement` | Local date/range, reporting zone | Return blocks, coverage, source health, revision, and freshness |
| `PUT /api/budgets/:id` | Effective week, target/range, expected revision | Validate non-overlapping budget accounting and prevent lost updates |
| `POST /api/reviews` | Week, optional reflection, stable command ID | Store review with private content excluded from analytics |
| `GET /api/export` | Requested scope and format | Stream authorised JSON/CSV; receipt image is rendered from selected aggregates on the client |
| `POST /api/privacy/delete` | Data/source/account scope | Revoke upload generation first, clear projections/raw data and queue durable deletion work as required |

SQLite transactionally records accepted local events and outbox items. Retrying uses the same `(user_id, device_id, event_id)` key; payload changes under the same ID are rejected. Acknowledged entries leave the retry queue; local event retention follows settings. Use capped exponential backoff with jitter, bounded batches, and visible sync errors. A server commit followed by a lost acknowledgement must not duplicate time.

Run shared TypeScript projection logic in the web server. Serialize mutations per user through a revision compare-and-swap transaction: read inputs at revision N, calculate, then commit projection only if N is still current; retry otherwise. Insert idempotency records and mutation revisions transactionally. For beta, rebuild affected days synchronously with explicit request-size/date limits; surface failures and keep prior projections marked stale. Add durable jobs only when measured volumes require them.

Desktop preview is authoritative for unsynced local capture only and labelled accordingly; the cloud statement becomes authoritative for shared review. Pull server corrections, rules, and suppression records before reconciling previews. Web corrections require connectivity in beta. Stale edits return a conflict with fresh blocks; do not silently use last-write-wins. Local quick-log entries are append operations, with overlap resolved during projection.

Anonymous local history is never automatically assigned to the next signed-in account. Offer explicit import with scope preview; keep account queues separate. Sign-out stops uploads, removes credentials, and offers local-data removal. Revoked consent cancels affected unsent events; reconnect/import requires an explicit new grant.

## Privacy and reliability

- Use authenticated server access and RLS on every exposed user table, including summaries and provenance. Clients use publishable keys with user sessions; secret/service credentials stay server-side. Elevated jobs must constrain owners explicitly because privileged access can bypass RLS. See [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [API key guidance](https://supabase.com/docs/guides/getting-started/api-keys).
- Store desktop tokens in Windows credential storage; never in renderer local storage or diagnostic logs. Use an approved desktop auth flow with state/PKCE validation during implementation.
- Transport uses TLS; document managed database encryption and local protections accurately. SQLite is not automatically application-encrypted. Use per-user file permissions and disclose that local data relies on OS/disk protections unless encryption is explicitly implemented. Do not claim end-to-end encryption.
- Proposed defaults: raw observations retained for 30 days, derived daily totals until deletion, manual records/corrections until deletion, diagnostic metadata for seven days. Make these policies visible and configurable before beta. Expiring raw data freezes older summaries and marks detailed provenance unavailable; historical recalculation cannot reconstruct expired input. Retention changes must not silently destroy user-confirmed logs.
- Deletion records a tombstone/revokes the relevant upload generation before purging. Returning offline devices cannot resurrect deleted data; they must acknowledge purge/reset before new registration. Explain backup expiry windows in the privacy UI; do not promise instant backup erasure.
- Source disconnection stops future collection/upload; offer a separate explicit choice to erase history. Pause does not erase history.
- Receipts default to no selected categories until preview, and contain only selected aggregates. Export no raw apps, dates, notes, locations, or source identifiers unless deliberately requested in a data export. No public share URLs in beta.
- Health signals cover last observation, last successful sync, queue size, projection age, and error code. Never log full activity payloads, app labels, reflection text, or auth tokens. Product analytics is separately consented.

## Verification and decisions still needed

Meaningful automated checks must prove interval conservation, permutation/retry invariance, correction precedence, DST boundaries, suppression durability, deletion replay resistance, and cross-tenant isolation. Run native Windows scenarios for lock, sleep, restart, permission failure, clock shifts, and prolonged offline use. Browser E2E covers the review/export workflow and denied-capture manual mode.

Phase 0 must settle the Windows support matrix, measured resource budgets, auth callback flow, packaging/signing approach, and supported dependency versions. Before beta, settle hosting region/backups, privacy retention wording, and local-only limitations. Before expanding platforms, verify each API/entitlement against current official documentation; source availability does not prove activity meaning.

Future ADRs should record the selected decision, alternatives, measured evidence, and reversal cost. Start with desktop shell, accounting semantics, sync/correction revisions, and retention/deletion. No AI classifier, billing integration, mobile collector, or public sharing service is needed for the first release.
