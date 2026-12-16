# TimePrint coding tasks

Implementation has started. See [foundation status](decisions/0001-foundation-status.md) for verified progress and remaining gates. The acceptance criteria below remain the definition of completion; scaffolding alone does not complete a task.

Priority: P0 is required for trusted beta operation; P1 completes the beta product loop; P2 is deferred. Estimates are relative: S is roughly 0.5–1 engineering day, M 2–3 days, L 4–5 days. Re-estimate after feasibility; packaging and native behaviour have the highest uncertainty.

## Dependency map

```mermaid
flowchart TD
    A[001 Windows experiment] --> B[002 Workspace]
    B --> C[003 Contracts]
    B --> D[004 UI foundations]
    C --> E[005 Accounting engine]
    C --> F[006 Storage and consent]
    F --> G[007 Collector]
    E --> H[008 Manual logs and rules]
    G --> I[009 Local statement]
    H --> I
    C --> J[010 Database and auth]
    J --> K[011 Ingestion and projections]
    E --> K
    I --> L[012 Desktop sync]
    K --> L
    K --> M[013 Correction commands]
    L --> N[014 Web statement]
    M --> O[015 Timeline editing]
    N --> O
    O --> P[016 Budgets]
    P --> Q[017 Reports and review]
    Q --> R[018 Receipt]
    L --> S[019 Privacy lifecycle]
    M --> S
    R --> T[020 Accessibility and reliability]
    S --> T
    T --> U[021 Packaging and release]
    U --> V[022 Beta validation]
```

The task descriptions below are authoritative for full dependencies, including UI and privacy requirements omitted from the simplified diagram.

## Foundation

### TP-001 Validate Windows capture and delivery — P0 / M

Dependencies: none. Area: disposable native experiment and `docs/decisions/`.

- Observe app identity and idle state without reading window titles/content; test null handles, process exit, session lock, suspend/resume and clock changes.
- Build a minimal Tauri Windows package; measure CPU/memory/event volume and document toolchain/support matrix.
- Done when synthetic/manual evidence supports the chosen shell, sampling/idle defaults, resource budgets, and packaging approach in a decision record. No cloud upload or production tracking by default.

### TP-002 Scaffold workspace and checks — P0 / M

Dependencies: TP-001. Area: root tooling, `apps/`, `packages/`, CI.

- Create web and desktop shells, shared package boundaries, pinned runtimes, lockfile, environment examples and ignored secrets/local data.
- Add formatting, lint, type checks, unit checks, Rust checks, web build, and Windows compile CI jobs. Use synthetic fixtures only.
- Done when a clean checkout builds the shells with documented commands, no credentials are required for static checks, and README setup instructions have been verified.

### TP-003 Define contracts and invariants — P0 / M

Dependencies: TP-002. Area: `packages/contracts`, synthetic fixtures.

- Define versioned events, evidence labels, consent, device registration, commands, revision conflicts, acknowledgements, and error codes.
- Specify half-open UTC intervals, IANA reporting zone, stable IDs, limits, integer durations, and unknown/conflict semantics. Include Rust/TypeScript compatibility fixtures.
- Done when invalid intervals/ownership fields/schema versions fail validation and both runtimes agree on accepted fixtures. Preserve privacy exclusions in the schema itself.

### TP-004 Build accessible visual foundations — P1 / M

Dependencies: TP-002. Area: `packages/ui`, both app shells.

- Implement vision palette, category tokens, tabular numerals, responsive navigation, date controls, chart text equivalents, source badges, empty/error states, and quick-log entry point.
- Done when desktop and narrow-screen shells support keyboard use and scalable text; charts have labels beyond colour. No fictional figures presented as real capture.

## Local statement

### TP-005 Implement deterministic accounting — P0 / L

Dependencies: TP-003. Area: `packages/timeline`.

- Implement clipping/splitting, interval union, primary attribution, conflict/unknown blocks, correction precedence, adjacent merge, and daily/weekly aggregation.
- Separate classified/observed coverage, planned data, secondary activity, elapsed Today and future time. Include effective rule revisions and reproducible outputs.
- Done when property/fixture tests prove conservation, input-order invariance, overlap counted once, 23/25-hour days, cross-midnight blocks, integer/display totals, and explicit correction precedence.

### TP-006 Implement local store and consent — P0 / M

Dependencies: TP-003. Area: desktop Rust/SQLite bridge.

- Migrate SQLite schemas for events, consent, app allowlist, capture state, checkpoints and outbox. Restrict native commands and local file permissions.
- Keep capture disabled until opt-in; separate cloud-sync consent. Add account partitioning primitives and configurable retention metadata.
- Done when restart preserves committed data, event/outbox writes are atomic, unapproved app identifiers never persist, and renderer commands cannot read arbitrary files or execute arbitrary SQL.

### TP-007 Implement Windows collector and tray — P0 / L

Dependencies: TP-001, TP-006.

- Implement capture state machine, app transitions, idle buffering, checkpoint recovery, pause/resume, source health, and tray tracking indicator.
- Use bounded intervals and monotonic checks; do not bridge crashes/sleep or clock jumps as activity.
- Done when Windows scenario checks cover idle threshold boundaries, lock, sleep, restart, app exclusion, manual pause and inaccessible processes; resource measurements meet TP-001 budgets.

### TP-008 Add manual logs, categories and app rules — P0 / M

Dependencies: TP-005, TP-006, TP-004.

- Add start/end or duration quick log, optional category, category editor, exact app mapping and effective-date preview.
- Explain overlaps without double counting. An uncategorised log is valid; user decisions override mappings.
- Done when manual-only use works with capture denied, invalid ranges show actionable errors, IDs survive restart, and rule changes produce the expected historical/prospective result.

### TP-009 Deliver local statement and portability — P0 / M

Dependencies: TP-004–008.

- Connect filtered SQLite events to the shared resolver; show daily statement, source health, elapsed coverage, unknowns, and recent sessions.
- Provide local JSON/CSV export, local data deletion, and explicit local-only status without requiring account creation.
- Done when a synthetic offline day is reconstructed correctly after restart, export matches underlying durations, and local deletion remains deleted after reopening.

## Cloud and review

### TP-010 Implement database, accounts and isolation — P0 / L

Dependencies: TP-003.

- Add migrations for owner-scoped entities/constraints and RLS; implement web login/session handling and device registration.
- Establish desktop auth callback/PKCE handling and credential-store integration. Keep privileged credentials out of shipped clients.
- Done when two-user integration tests reject cross-owner reads, writes, references, functions and derived-report access, and unauthenticated requests cannot access private data.

### TP-011 Implement ingestion and versioned projections — P0 / L

Dependencies: TP-005, TP-010.

- Add bounded ingestion, per-event acknowledgements, consent/device validation, immutable event-ID semantics, day invalidation and projection compare-and-swap.
- Return revision/freshness and structured failures; enforce mutation transaction boundaries and same-owner provenance.
- Done when duplicate/lost-ack/reordered batches converge, altered duplicate payloads fail, concurrent updates cannot commit stale totals, and failed projection work is visibly stale/retryable.

### TP-012 Implement opt-in desktop sync — P0 / L

Dependencies: TP-009–011.

- Send permitted outbox events with stable IDs, backoff/jitter and queue limits. Pull rules/corrections before reconciling previews.
- Add explicit local-history import, account switching, sign-out, consent revocation and device-generation reset handling.
- Done when reconnecting after offline capture produces no duplicates, account A data never enters account B, denied sync uploads nothing, and revoked/deleted queues cannot replay.

### TP-013 Implement correction command API — P0 / M

Dependencies: TP-011.

- Implement edit category, boundary edit, split, merge, suppression/delete and undo as idempotent commands with expected revisions.
- Preserve provenance and replayable user intent; atomically invalidate daily and weekly results.
- Done when correction retries apply once, stale edits produce a recoverable conflict, invalid merges fail, and suppressed blocks stay absent through ingestion/rebuild.

### TP-014 Build responsive Today statement — P1 / M

Dependencies: TP-004, TP-011, TP-012.

- Build authenticated date navigation, category totals, exact hours, source/coverage indicators, drill-down and quick manual entry through validated commands.
- Show stale, offline, missing-source and empty states with honest totals; do not require automatic capture.
- Done when mobile/desktop E2E demonstrates both a synced account and manual-only account, including source failure and elapsed-day reporting.

### TP-015 Build timeline review and corrections — P0 / L

Dependencies: TP-013, TP-014.

- Build chronological blocks, provenance/evidence details, edit/split/merge/delete controls, review of conflicts, and undo.
- Require online web edits in beta; preserve unsaved form input when a revision conflict occurs, then reload before explicit retry.
- Done when a user correction changes daily and weekly totals once, keyboard users can complete edits, and refresh/rebuild preserves suppression and confirmed labels.

### TP-016 Implement weekly time budgets — P1 / M

Dependencies: TP-015.

- Add optional category targets/ranges and upper limits, actual/target variance, remaining elapsed/calendar capacity distinctions, and effective-week edits.
- Avoid counting overlapping parent/child goals or secondary activities twice. Use neutral language for every category.
- Done when budget adjustments preserve prior weeks, totals use the correct local week boundaries, and DST weeks use their actual duration.

### TP-017 Implement reports and weekly reflection — P1 / M

Dependencies: TP-016.

- Add daily/weekly breakdowns, equivalent-coverage comparisons, source quality, a short optional reflection and next-week adjustment.
- Instrument the review loop only with consented event names/opaque IDs; exclude content, categories, apps and notes from analytics payloads.
- Done when charts match statement totals, insufficient coverage is disclosed, and the north-star query counts each qualifying user once per week.

### TP-018 Implement LifeReceipt preview and download — P1 / M

Dependencies: TP-017.

- Build aggregate-only preview with explicit category selection, optional date, total/coverage explanation, and one image format. Render/download on the client without public hosting.
- If categories are hidden, label the displayed subtotal; never imply selected hours account for a whole day. Test receipt output, not just the input controls.
- Done when export contains only selected aggregates and no raw app names, notes, source IDs or hidden dates; zero-selection and partially covered days are handled honestly.

## Release work

### TP-019 Complete privacy and data lifecycle — P0 / L

Dependencies: TP-012, TP-013; local subset begins in TP-009.

- Deliver source/sync permissions, pause/disconnect, JSON/CSV account export, retention preferences, scoped history deletion and account deletion.
- Implement revocation/tombstones before purge, stale-device reset, scheduled retention work, backup-expiry disclosure and content-free diagnostics.
- Done when signed-out/deleted/revoked clients cannot restore data, exports enforce ownership, local/cloud deletion status is visible, and retained summaries clearly identify expired detailed provenance.

### TP-020 Complete end-to-end and reliability verification — P0 / L

Dependencies: TP-015–019.

- Exercise the whole capture/log → statement → correction → budget → reflection → receipt workflow, manual-only mode, DST, offline recovery, and privacy lifecycle.
- Audit keyboard navigation, contrast, text scaling and chart summaries; profile sustained native capture and large bounded histories.
- Done when critical scenarios pass across the declared Windows/browser matrix, accounting/isolation suites pass, diagnostics contain no activity content, and remaining issues are triaged against release gates.

### TP-021 Package beta and document operations — P0 / M

Dependencies: TP-020.

- Produce the chosen signed/disclosed beta distribution, test install/uninstall, document data locations and limitations, and rehearse migration backup/restore and release rollback.
- Document supported setup commands, environment variables, CI checks, packaging, retention jobs, and recovery from ingestion/projection failures.
- Done when a clean tester machine can install and complete onboarding, cloud secrets remain server-side, and rollback does not discard corrections or duplicate events.

### TP-022 Enable and evaluate closed beta — P1 / M plus observation window

Dependencies: TP-021. Non-coding interview/recruitment work begins in phase 0.

- Add consented activation/cohort reporting and a repeatable weekly validation report using the roadmap definitions.
- Record tester feedback, capture trust issues and willingness-to-pay interviews; wait for complete 14-day windows before claiming retention.
- Done when 30–50 invited testers have a supported release, metric denominators and sample sizes are visible, and a proceed/narrow/pivot decision is recorded. Do not ship billing merely to satisfy an interview target.

## Deferred backlog

| ID | Task | Gate before scheduling |
| --- | --- | --- |
| TP-101 | Browser extension with approved domains, visibility/idle and desktop overlap | Native capture stable; browser permissions/privacy experiment |
| TP-102 | Android usage-access feasibility and background testing | Beta value validated; policy and device matrix checked |
| TP-103 | iOS entitlement and permitted-use investigation | Separate research outcome; no raw tracking promise |
| TP-104 | Calendar plans and confirmed attendance | Planned/actual semantics and scoped token deletion |
| TP-105 | Health sleep/workout adapters | Provider approval, explicit consent, timestamp/conflict fixtures |
| TP-106 | Plus billing and entitlement model | Retention and price/value evidence; free portability preserved |
| TP-107 | Monthly/annual Wrapped and custom reports | Coverage-aware data history, export privacy and retention semantics |
| TP-108 | macOS collector | Windows reliability and native permission experiment |
| TP-109 | Optional aggregate-derived summaries | Explicit opt-in, deterministic source aggregates, no sensitive inference |
| TP-110 | Optional sharing/challenges | Private value proven; preview, consent and deletion design |

## First coding slice

Start TP-001, then TP-002 and TP-003. Build the resolver fixtures before connecting real user activity. The first demonstration should be a truthful local statement for one synthetic day, followed by an explicitly permitted Windows capture session. Progress to cloud work only after local accounting and pause/exclusion behaviour are credible.

For every implementation task, include its acceptance evidence, updated setup/decision documentation where relevant, and any remaining limits. Task completion means the behaviour is verified, not merely that files were added.
