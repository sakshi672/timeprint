# TimePrint roadmap

Planning baseline: December 12, 2026. Foundation work is in progress; see [implementation status](decisions/0001-foundation-status.md). Phases are sequential release gates, not calendar commitments.

## Delivery assumptions

Plan for one full-time engineer with part-time product/design feedback. Use an initial **8–12 week planning range** for a closed beta, then re-estimate after the Windows feasibility experiment. This is a working estimate, not a forecast.

The vision's 30-day MVP is a stretch target for a smaller internal prototype: Windows capture, local statement, manual logging, and a working accounting engine. Cloud sync, polished web workflows, and release hardening must pass their gates before beta access.

## Phases

| Phase | Indicative effort | Deliverable | Exit gate | Tasks |
| --- | --- | --- | --- | --- |
| 0: Feasibility and foundation | 1 week | Windows capture experiment, privacy boundaries, workspace, CI, contracts | App/idle capture works on target hardware; pause, lock, sleep and process failures handled; stack decision recorded | TP-001–004 |
| 1: Trustworthy local statement | 2–3 weeks | Durable capture, manual quick log, categories, deterministic accounting, basic desktop statement and local export | Offline day can be reconstructed; overlaps counted once; unknowns visible; crash/restart does not invent activity | TP-005–009 |
| 2: Account and sync | 2–3 weeks | Authenticated ingestion, tenant isolation, outbox retries, deletion protection, shared statement projection | Retry/reordering converges; cross-account reads/writes fail; revocation/deletion cannot replay queued data | TP-010–013 |
| 3: Web review and reflection | 2–3 weeks | Responsive Today, timeline correction, weekly budgets/reports, review, LifeReceipt | A tester can capture or manually log, correct, review a week, and export selected aggregates | TP-014–018 |
| 4: Closed beta readiness | 1–2 weeks | Privacy centre, retention, tested Windows package, accessibility, diagnostics, beta instrumentation | Release checklist passes; known limitations documented; no unresolved critical privacy or accounting defects | TP-019–022 |

The sum of these rough phase ranges is 8–12 weeks. Work can overlap where dependencies permit, but correctness and privacy gates cannot be skipped to meet a date.

## Beta scope boundaries

Ship one Windows installation per account as the supported capture configuration, while retaining device IDs and cross-device overlap fixtures in the data model. Restrict the beta to a documented Windows support matrix established in phase 0. The dashboard must work on desktop and mobile browsers; it does not collect mobile usage.

Local-only desktop users can capture, quick-log, view a basic statement, export, and delete local data. The richer review workflow is in the authenticated web dashboard. Offline web editing and cross-device live collaborative edits are deferred; show clear online requirements and revision conflicts.

If schedule pressure increases, defer LifeReceipt styling, optional timer controls, browser capture, and advanced comparison views. Preserve local export/delete, manual mode, pause, unknown coverage, correction correctness, and tenant isolation.

## Validation and release decision

Start 20 interviews during phase 0 and recruit 30–50 consenting beta testers before phase 4. Test the whole review loop, including whether capture reduces effort and whether reviewing changes a decision.

| Hypothesis | Proposed gate | Measurement definition |
| --- | --- | --- |
| First statement is understandable | 60% activation | Invited users who open a statement and classify or confirm at least one interval within seven days; report invite and signup denominators separately |
| Users return | 40% week-two return | Activated cohort with a statement/review visit on days 8–14 after activation; wait until every cohort member has the full observation window |
| Review creates value | 25% useful action | Activated users exporting a receipt or making a meaningful budget adjustment within 14 days; track correction/reflection separately |
| Some users will pay | Five willing to pay | Interview evidence for a concrete price/value proposition; stated interest is not paid conversion |
| Trust survives real use | Qualitative gate | No unresolved critical privacy defect; investigate unexplained capture and correction complaints before expanding |

North star: weekly unique users who open their weekly statement and then save a correction, reflection, or priority adjustment in that reporting week. Count each user once. Use minimal event metadata; do not upload activity labels or notes for product analytics.

Proceed when people trust capture and return for useful reviews. If offline coverage costs too much effort, test a narrower digital statement. If capture is unreliable, repair or narrow capture before adding sources.

## After beta

| Horizon | Candidate work | Prerequisite |
| --- | --- | --- |
| Months 2–3 from project start, if capacity permits | Browser reliability prototype; Android usage-access experiment | Core accounting stable; source consent and conflict handling proven |
| Months 4–6 | Mobile companion, calendar/health adapters, Plus pricing pilot | Beta retention evidence; provider/platform feasibility; data deletion across adapters |
| Months 7–12 | macOS, richer comparisons, monthly/annual Wrapped | Reliable additional collector; coverage-aware recap design; billing value established |
| Year 2 | Optional planning suggestions, approved integrations, shared challenges | Demonstrated private utility and explicit sharing controls |

These horizons come from the vision and are not additive promises alongside the beta estimate. Rebaseline them after beta. iOS automatic capture requires a separate entitlement and permitted-use investigation; do not advertise unrestricted app usage access. Android also requires its own permissions/background-behaviour validation.

## Release checklist

- Accounting, correction replay, DST, overlap, and idempotency suites pass.
- Capture never starts before consent; pause, lock, suspend, and exclusions have been tested on Windows.
- Export, deletion, retention, token revocation, and stale-device replay tests pass.
- Two-account isolation tests cover reads, writes, functions, exports, and derived reports.
- Mobile layout, keyboard navigation, contrast, and chart text summaries are usable.
- Beta package installs/uninstalls cleanly; signing/distribution choice, support matrix, data location, and limitations are documented.
- CPU, memory, disk growth, and event volume have measured budgets approved after the feasibility experiment.
- Support and rollback procedures exist; diagnostics contain no personal activity payloads.
