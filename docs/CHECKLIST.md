# TimePrint checklist

Baseline: December 12, 2026. Derived from the TimePrint Product Vision, [coding tasks](CODING_TASKS.md), [implementation status](decisions/0001-foundation-status.md) and a code review of the current repository.

## A. Modify existing code

### `packages/timeline` (accounting engine)

- [x] Replace the per-segment `events.filter()` with a sweep over sorted events; current cost is O(segments × events) and will not scale to captured data
- [x] Pre-filter corrections to the selected day instead of scanning all corrections ever made
- [x] Parse/validate events once per `resolveWeek`, not once per day (7×)
- [x] Flag a conflict (or "needs review") when manual entries overlap observed activity, instead of silently preferring confirmed; vision says prompt to pick or split
- [x] Make `secondaryTotals` respect suppression (reclassification intentionally keeps secondary lanes)
- [x] Add "context-aware suggestion" and "generic app category" precedence levels, or document them as deferred
- [x] Add a performance test: one week of 5-second samples resolves within a set budget

### `packages/contracts`

- [x] Add schemas: `TimeBudget`, `Review`, `Report` / `ShareExport`, `SourceConnection`
- [x] Add `confidence` to events (in vision, missing in schema)
- [x] Decide split vs relabel semantics for corrections (needed for split/merge)

### `apps/desktop/src-tauri/src/main.rs`

- [x] Replace single-row JSON blob with normalised tables (events, corrections, rules, categories, consent) and migrations (TP-006)
- [x] Add an outbox table for sync retries
- [x] Enable WAL and batched writes for capture-rate inserts
- [x] Relax manual-only validation once consent exists: accept `desktop` / `observed` events for allowlisted apps
- [x] Allow mapping rules (currently rejected)
- [x] Bring Rust validation to parity with TS schemas (timezone, category refs, allowlist)

### `packages/ui/src/index.tsx`

- [ ] Split the 786-line file into screens: Today, Timeline, Categories, Privacy, Budget, Reports
- [ ] Add Budget, Reports and Settings to the nav (match vision left rail)
- [ ] Timeline block split, merge and drag-to-resize
- [ ] Source badges, confidence indicators, secondary activity lane
- [ ] CSV export option for the corrected timeline (not just original rows)
- [ ] Align category colours with vision palette (lavender = Sleep; UI uses it for Rest)
- [ ] Screen-reader chart summaries and accessibility audit (TP-004)

### Repo housekeeping

- [x] Confirm `.gitignore` excludes `.tools/` and `test-results/`
- [ ] Get a real remote CI run passing
- [ ] Rust dependency audit (`cargo audit`)

## B. Left to build

### Phase 0 — Feasibility (TP-001 to TP-004)

- [ ] Run Windows probe on real use: app switching, lock, sleep, fast-user-switching, full-screen apps
- [ ] Measure CPU / memory / battery at 5 s sampling; set budgets
- [ ] Document Windows support matrix
- [ ] Record final Tauri decision
- [ ] Clean-machine install test

### Phase 1 — Local statement (TP-005 to TP-009)

- [ ] TP-007 Windows collector in Rust: foreground app + idle, coalescing samples into intervals before storage
- [ ] Lock / sleep / crash handling that closes intervals without inventing activity
- [ ] Tray companion: tracking state, category, elapsed time, pause, quick log, project switch
- [ ] Consent flow and app allowlist editor
- [ ] App → category mapping rules UI with change preview
- [ ] Optional focus timer
- [ ] Offline-day reconstruction test

### Phase 2 — Account and sync (TP-010 to TP-013)

- [ ] Supabase project, schema, row-level security
- [ ] Two-account isolation tests (reads, writes, exports, reports)
- [ ] Idempotent ingestion endpoint with per-event acknowledgements
- [ ] Versioned daily projections
- [ ] Opt-in desktop sync, device revocation, stale-device blocking
- [ ] Correction command API with revision conflicts

### Phase 3 — Review (TP-014 to TP-018)

- [ ] Account-backed Today statement
- [ ] Timeline review screen
- [ ] Weekly budgets: targets / optional limits, paired bars, remaining hours
- [ ] Weekly / monthly reports with coverage; weekly reflection and next-week planning
- [ ] LifeReceipt: pick categories, private preview, image download (9:16 and square)

### Phase 4 — Beta (TP-019 to TP-022)

- [ ] Privacy centre: pause, disconnect, retention, export / delete across cloud
- [ ] Full end-to-end, reliability, DST and idempotency suites
- [ ] Signed Windows installer, clean uninstall, data-location docs
- [ ] Support / rollback runbook; diagnostics without personal payloads
- [ ] Beta instrumentation for the north-star metric; 20 interviews, 30–50 testers

### Deferred (TP-101 to TP-110)

- [ ] Browser extension
- [ ] Android usage-access feasibility
- [ ] iOS entitlement research
- [ ] Calendar adapter
- [ ] Health adapters
- [ ] Plus billing
- [ ] Monthly / annual Wrapped
- [ ] macOS collector
- [ ] Aggregate-derived summaries
- [ ] Sharing / challenges

## Progress log

- 2026-12-12: Engine rewritten as a single sweep (`RESOLVER_VERSION` 2). Week of 5 s samples: 87 s → under 1 s; 60 s samples: 4.7 s → under 0.1 s. Timezone validation is now cached in contracts. New `needsReview` block flag and `reviewMs` total for manual entries that override differing captured activity; shown in the timeline UI. Secondary time is removed under suppression. 35 tests pass; equivalence with the old resolver checked on 3,000 random days.

## Next up

1. Remaining Phase 0 probe scenarios: app switching, lock, sleep, fast-user-switching and full-screen apps (single foreground/idle observation passed on December 13)
2. TP-007 collector with sample coalescing
3. Remaining section A items: UI screens/navigation, split/merge controls, source/confidence display and corrected-timeline export

## December 13 implementation evidence

- Completed 11 additional section A checkboxes. The Windows one-shot foreground/idle probe passed; the full Phase 0 scenario checkbox remains open. No continuous tracking was enabled.
- [Classification and correction decision](decisions/0002-corrections-and-classification.md): context suggestions and a generic app catalog are explicitly deferred; split/relabel/merge semantics are defined. This does not mark the split/merge UI complete.
- [Native storage decision](decisions/0003-native-storage.md): database version 2 normalises records, migrates valid legacy snapshots atomically, enables WAL and batches writes. Outbox entries are account-unbound and cannot be transmitted; sync transport/account binding remain unimplemented.
- Rust and TypeScript share 33 workspace acceptance cases. Native validation includes current consent, allowlisted app/rule references, confidence, timezones and duplicate-ID checks. A native revision clock also prevents stale-window writes and deletion replay.
- Verification: 75 TypeScript tests, nine native tests and four desktop/mobile browser workflow tests pass. Native coverage includes migration/restart, failed-write rollback, outbox idempotency, deletion/WAL cleanup, stale-window conflicts and 2,000-record batched timestamp storage. Type checks, Clippy with warnings denied, formatting and the Windows debug build pass. The initial sandboxed browser runner stalled during shutdown; the replacement run with the required Windows permissions exited cleanly.
