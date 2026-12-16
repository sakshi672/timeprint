# TimePrint — Project Master Document

**Last updated:** 2026-12-16 · **Current milestone:** Phase 0 (feasibility and foundation), not yet exited · **Next task:** finish TP-001 (Windows capture probe scenarios and resource measurements)

This is the single entry point for resuming TimePrint. It consolidates the product vision, the repository's planning documents, the decision records, the code as it exists on disk, and the results from the December 2026 sessions. Where sources disagreed, the latest verified state wins and the conflict is listed in [Appendix A](#appendix-a-documentation-audit).

Verification labels used throughout:

- **Verified (code):** confirmed by reading the source on 2026-12-16.
- **Verified (run):** confirmed by running it in a recorded session.
- **Reported:** written in a repository document but not re-run during this audit.
- **Unverified:** claimed somewhere with no supporting artifact.

---

## 1. Project vision

Source: _TimePrint Product Vision, December 2026_ (a .docx kept outside the repository; the README says it is deliberately not copied in). This section is the repository's only summary of it.

### Problem statement

| Problem                                  | TimePrint response                                           |
| ---------------------------------------- | ------------------------------------------------------------ |
| Screen time is fragmented across devices | One unified, deduplicated personal timeline                  |
| Calendars show plans, not reality        | Separate scheduled, observed and confirmed activity          |
| People have competing priorities         | Weekly time budgets compared with reality                    |
| Manual time tracking becomes tedious     | Opt-in automatic capture plus quick corrections              |
| Offline time is invisible                | Manual entries, routines and honest "unclassified" intervals |
| Progress is hard to see                  | Daily, weekly, monthly and annual statements                 |

### Product vision

"Know where your life goes." A personal **time statement**, like a bank statement for time. It combines opt-in desktop/browser activity, calendar context, wearable records and quick manual logs into one transparent 24-hour timeline. It mixes Strava-style personal analytics, a time budget, and Spotify Wrapped-style storytelling.

Core loop: **Capture → Understand → Adjust → Reflect.**

Mission: help people understand and intentionally allocate finite time across work, learning, rest, relationships and experiences. Rest and entertainment are never treated as waste. TimePrint measures allocation, not a person's worth.

### Target audience

- **Initial (closed beta):** Windows users building projects after work, and self-directed learners.
- **Vision's wider initial set:** students, creators, people seeking work-life balance.
- **Later:** general consumers, freelancers, families (optional shared challenges with consent).

### USP

A cross-device **life** statement, not a work timesheet. It combines priorities with honest coverage: unknown time is shown, never invented. It is privacy-first: no titles, URLs, keystrokes or screenshots, local-first, private by default. It is useful without social features. Positioning: not employee surveillance, billing software, a screen blocker or a habit tracker.

Competitors to re-verify before launch: RescueTime, ActivityWatch, Rize (automatic insights); Toggl Track (time tracking); Apple Screen Time and Android Digital Wellbeing (device usage); Reclaim and Sunsama (planning). The vision explicitly does not claim an uncontested market.

### Final intended capabilities

Today statement · editable timeline (edit/split/merge, source badges, secondary lane) · weekly time budgets · custom categories and app/site mapping rules · desktop, browser and supported phone capture · offline capture (timer, manual blocks, widget/voice, routine confirmation) · calendar and health integration · insights and trends · focus timer · weekly reviews · LifeReceipt (shareable daily/weekly receipt) · Wrapped (monthly, seasonal, annual) · privacy centre (permissions, pause, export, delete, local filtering, sync controls).

### Long-term scope and business model (hypotheses)

- **Platforms:** Windows + web first → browser extension and Android feasibility → mobile companion, calendar/health → macOS, Wrapped → iOS only after entitlement/policy validation → year 2: planning suggestions, approved integrations, and shared infrastructure with the user's other products, SideQuest and Finish.
- **Free vs Plus:** tracking, export and the basic annual recap stay free. Plus adds advanced rules, history, comparisons, templates, cinematic exports and AI suggestions.
- **Pricing to test:** ₹149–249/month, ₹999–1,799/year (India), localised elsewhere. Illustrative revenue at 2% conversion × ₹199/month: 10k MAU → ₹39,800/month; 1 lakh → ₹3.98 lakh; 10 lakh → ₹39.8 lakh; 50 lakh → ₹1.99 crore. These are gross figures, not a forecast.
- **North star:** weekly users who open their weekly statement and then save a correction, reflection or priority adjustment in that week. Exact metric definitions are in `docs/ROADMAP.md`.

---

## 2. Current project status

### Stage

**Phase 0 (feasibility and foundation) is not complete.** Much Phase 1 groundwork exists (accounting engine, local storage, manual logging), but the gate for automatic capture, the TP-001 Windows experiment, is still open. No automatic tracking exists yet.

### What has been accomplished

| Area                                                                                                                                                                                                        | State                     | Evidence                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------- |
| Planning: README, architecture, 22-task backlog, roadmap, 3 decision records                                                                                                                                | Done                      | `docs/`                                                        |
| pnpm monorepo: web, desktop, contracts, timeline, ui, test-fixtures                                                                                                                                         | Done                      | Verified (code)                                                |
| Shared Zod contracts: events, corrections, rules, consent, device, ingestion batch, acknowledgements, commands, revision conflicts, budgets, reviews, reports, share exports, source connections, workspace | Done as schemas only      | Verified (code), `packages/contracts/src/index.ts`             |
| Deterministic accounting engine, `RESOLVER_VERSION` 2 (single sweep)                                                                                                                                        | Done                      | Verified (run) 2026-12-12                                      |
| Manual-only browser preview (Next.js, localStorage)                                                                                                                                                         | Working                   | Reported: 4 Playwright checks pass; last run `passed`          |
| Desktop Tauri shell with SQLite database v2 (tables, migration, WAL, outbox, revision clock)                                                                                                                | Working, manual data only | Verified (code); Reported: 9 Rust tests pass                   |
| Rust ↔ TypeScript validation parity via 33 shared workspace cases                                                                                                                                          | Done                      | Verified (code): `packages/test-fixtures/workspace-cases.json` |
| Windows foreground/idle probe                                                                                                                                                                               | One real observation only | Reported (2026-12-13); no saved output                         |

### What is functional today

- `pnpm dev` runs a browser preview with manual logging, an optional category, a Today statement with coverage, timeline rows, relabel and clear (suppress) corrections with undo, a category editor, JSON/CSV export and local deletion. Data stays in browser localStorage.
- `pnpm desktop` or `scripts/native.ps1 -Task dev` runs the same UI in Tauri, with data in SQLite at `app_local_data_dir()/timeprint.db` (on Windows normally `%LOCALAPPDATA%\app.timeprint.desktop\timeprint.db`).
- The engine produces correct day and week statements, including DST, coverage, conflicts, needs-review flags, secondary time and display rounding.

### Partially implemented

- **TP-001 Windows feasibility:** the probe script exists and one observation ran. Scenarios, resource measurements, the support matrix, the Tauri decision and a clean install are all outstanding.
- **TP-004 UI foundations:** responsive manual UI exists. Navigation, source badges, chart text summaries, the accessibility audit and the palette are outstanding.
- **TP-006 local store:** relational storage is done. But every save still sends the **whole workspace** over IPC and rewrites rules and corrections (see §5), and there are no checkpoints or retention metadata.
- **TP-008:** manual logs and categories exist. App-rule UI and split/merge UI are missing.
- **TP-009:** local statement and export exist. Capture reconstruction is missing, and CSV exports original rows, not the corrected timeline.
- **Outbox:** rows are queued as `awaiting_import` but can never be sent (by design, until accounts exist).

### Not started

TP-007 Windows collector and tray; consent/allowlist UI; all cloud work (TP-010 to TP-013: Supabase, auth, ingestion, sync, command API); web review features (TP-014 to TP-018: account-backed Today, timeline review, budgets UI, reports/reflection, LifeReceipt); release work (TP-019 to TP-022); and all deferred items (TP-101 to TP-110).

### Distance from the vision

- **Closed beta (Windows + web):** the planned path is 5 gated phases (0–4). Phase 0 is partly done; the non-capture parts of Phase 1 are about half done; Phases 2–4 are untouched. A rough judgement (not a measurement): **about 15–20% of closed-beta scope**. The roadmap's original estimate was 8–12 engineering weeks to beta for one full-time engineer.
- **Full vision** (multi-platform, integrations, Wrapped, Plus): a small fraction. The key product promise, automatic capture, does not exist yet.

### MVP readiness

**Not MVP-ready.** The vision's MVP is "Windows collector + browser + manual logging" with budget, reports and LifeReceipt. Today only manual logging and the statement work. Nothing is packaged (`bundle.active: false`), and no remote CI run has happened.

---

## 3. Technical architecture

### Latest architecture

Implemented today:

```text
React UI (packages/ui)
 ├─ in Next.js browser preview ── browserStorage → localStorage ("timeprint.workspace.v1")
 └─ in Tauri desktop ── createNativeStorage → IPC (load/save/clear_workspace)
                                          └─ Rust Store → SQLite v2 (WAL, FULL sync, outbox)
Both call packages/timeline (resolveStatement / resolveWeek) on the full workspace in memory.
```

Planned target (from `docs/ARCHITECTURE.md`, still current): Windows collector → consent/allowlist filter → desktop SQLite + outbox → opt-in authenticated sync → Next.js ingestion/command API → Supabase PostgreSQL with RLS → shared timeline engine → versioned daily/weekly projections → responsive web dashboard; LifeReceipt rendered on the client. One web app and one database; no microservices or queue service until volumes justify them.

### Technology stack (pinned)

| Layer         | Choice                                                               | Version                               |
| ------------- | -------------------------------------------------------------------- | ------------------------------------- |
| Runtime       | Node / pnpm                                                          | 22.14.0 / 10.11.0                     |
| Language      | TypeScript (strict, no unused symbols)                               | 5.8.3                                 |
| Web           | Next.js, React                                                       | 16.5.1, 19.3.1                        |
| Desktop UI    | Vite                                                                 | 8.4.2                                 |
| Desktop shell | Tauri 2 (`@tauri-apps/api`/cli)                                      | 2.13.0 (provisional choice)           |
| Native        | Rust, rusqlite (bundled), serde, uuid, chrono, chrono-tz             | Rust 1.100.1; crates via `Cargo.lock` |
| Validation    | Zod                                                                  | 4.6.6                                 |
| Time          | `@js-temporal/polyfill`                                              | 0.5.1                                 |
| Tests         | Vitest, Playwright (installed Microsoft Edge)                        | 5.1.2, 1.65.2                         |
| Formatting    | Prettier (`printWidth` 100, trailing commas)                         | 3.5.3                                 |
| Planned       | Supabase Auth + PostgreSQL + RLS; RevenueCat (mobile billing, later) | —                                     |

### Codebase structure

```text
apps/
  web/                    Next.js app; app/page.tsx renders <TimePrintApp/>. AGENTS.md is auto-written by next dev.
  desktop/
    src/main.tsx          Chooses native vs browser storage
    src/storage.ts        Revision-checked native storage adapter
    src-tauri/src/
      main.rs             Module wiring only
      app.rs              3 IPC commands; opens DB in app_local_data_dir
      store.rs            SQLite store: open/migrate (v1→v2), snapshot, save, clear, outbox
      schema.sql          v2 schema (store_clock, app_state, consent, allowed_apps,
                          categories, events, corrections, rules, outbox)
      validation.rs       Workspace validation (parity with TS contracts)
      store_tests.rs      9 native tests
    src-tauri/capabilities, permissions/   Only the 3 workspace commands; no fs/shell/network plugins
packages/
  contracts/src/index.ts  All schemas (+ contracts, domain, native-storage tests)
  timeline/src/index.ts   Resolver, week aggregation, display rounding, CSV export
  ui/src/index.tsx        Entire UI in one ~789-line component file; styles.css
  test-fixtures/          manual-event.json, workspace-cases.json (33 cases, generated)
scripts/
  native.ps1              Uses the isolated .tools Rust toolchain; -Task test|check|build|dev
  windows-feasibility.ps1 One-shot foreground app + idle probe (-ObserveOnce)
  generate-workspace-fixtures.mjs  Regenerates workspace-cases.json
tests/e2e/statement.spec.ts  Playwright workflow (desktop 1440px + mobile 390px)
docs/                     Supporting docs (see §10)
.github/workflows/checks.yml  TS checks + build + e2e; native cargo test + clippy (never run remotely)
.tools/                   Isolated Rust toolchain (git-ignored)
```

### Important modules and algorithms

**Accounting engine (`packages/timeline`):**

- Half-open UTC intervals in integer ms. Each local day is computed in an IANA zone with Temporal, so DST days are 23 or 25 h.
- `prepare()` validates and deduplicates once. A changed payload under the same ID throws. Events and corrections are sorted, and rules are grouped by app.
- `resolvePrepared()` binary-searches the intervals that can reach the day (≤ `MAX_INTERVAL_MS` = 7 days), splits at every event, correction and rule boundary, then sweeps once with active sets.
- Per slice, precedence is: newest user correction → confirmed entry → exact app rule effective at that time → the event's own category → unclassified. Equal top candidates with different categories become **conflict** (counted as unclassified).
- `needsReview`: a confirmed entry overrides observed activity with a different category. `reviewMs` totals it.
- Planned events never count. Estimated events don't count as classified. Secondary events go in a separate lane, removed under suppression and kept under reclassification.
- Outputs: blocks (adjacent equivalent blocks merged), totals, elapsed vs future time, classified and observed coverage, secondary totals.
- `resolveWeek` uses 7 local dates, never a fixed 168 h. `displayMinutes` allocates rounding so labels add up to the total.

**Native store (`store.rs`):**

- Immediate transactions, foreign keys, `secure_delete`, WAL, `synchronous=FULL`.
- A persistent revision clock: every save or clear must quote the last loaded revision, so stale windows fail and deletes can't be resurrected.
- Event IDs are immutable. New non-manual events need current capture consent and an allowlisted `appId`.
- Outbox rows are created atomically with events while sync consent is on. They are ineligible for upload until bound to an account.

**Models / datasets:** none. No ML. Test data is synthetic only (`packages/test-fixtures`).

### Running the project

Windows PowerShell, from the repo root:

```powershell
npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm install --frozen-lockfile
npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm dev          # browser preview → http://127.0.0.1:3000
npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm check        # typecheck + unit tests + format check
npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm test:e2e     # builds web, runs Playwright with Edge
./scripts/native.ps1 -Task test    # cargo test (9 native tests)
./scripts/native.ps1 -Task check   # clippy -D warnings
./scripts/native.ps1 -Task dev     # Tauri dev shell
./scripts/native.ps1 -Task build   # debug exe, no installer
powershell -File scripts/windows-feasibility.ps1 -ObserveOnce   # one probe sample, prints app name + idle ms
```

Native prerequisites: Visual Studio 2022 C++ Build Tools, WebView2, and Rust 1.100.1. `native.ps1` uses `.tools/` if present, otherwise the system toolchain. No environment variables or secrets are needed.

---

## 4. Development and research history

### Timeline

| Date            | Milestone                                                                                                                                                                                                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dec 2026        | Product vision written (.docx). Proposes a 30-day MVP.                                                                                                                                                                                                                                                                  |
| 2026-12-12      | Repo planning docs written (README, ARCHITECTURE, CODING_TASKS TP-001–022/101–110, ROADMAP). The vision's 30-day MVP was re-scoped to an 8–12-week closed beta.                                                                                                                                                         |
| 2026-12-12      | Foundation: workspace, contracts, engine v1, manual browser preview, Tauri v1 snapshot bridge (single-row JSON blob), CI definitions. 31 unit tests and 4 e2e checks pass; Rust shared-fixture test and clippy pass; debug exe builds. Recorded in `docs/decisions/0001-foundation-status.md`.                          |
| 2026-12-12      | Code review produced the checklist (`docs/CHECKLIST.md`). Engine rewritten as a single sweep (v2); timezone validation cached; `needsReview` and secondary-suppression behaviour added. 35 tests pass.                                                                                                                  |
| 2026-12-13      | Native storage v2 (`0003-native-storage.md`). Classification/correction semantics decided (`0002-corrections-and-classification.md`). New domain schemas and confidence field. Shared 33-case parity corpus. Reported: 75 TS tests, 9 native tests, 4 e2e, clippy, debug build pass; one real probe observation passed. |
| 2026-12-14 → 16 | No code changes. Status review and this consolidation.                                                                                                                                                                                                                                                                  |

### Experiments and results

**Engine performance**, measured 2026-12-12 in a Linux sandbox (2 cores). Input: one synthetic week of uncoalesced desktop samples plus 500 corrections.

| Input                        | Old resolver: day / week | New resolver: day / week |
| ---------------------------- | ------------------------ | ------------------------ |
| 60 s samples (10,080 events) | 859 ms / 4,659 ms        | 109 ms / 93 ms           |
| 5 s samples (120,960 events) | 11,522 ms / 86,685 ms    | 799 ms / 854 ms          |

- **Root causes:** each slice re-scanned every event and every correction ever made (O(slices × events)), and every event was re-validated 7× per week. Separately, Zod parsing took 5.8 s per 121k events, of which **5.3 s** was `new Intl.DateTimeFormat` inside the timezone check. Fix: cache validated zones.
- **Equivalence:** the new resolver matched the old one on **3,000 random days** (mixed sources, evidence types, corrections, rules, secondary events, 3 timezones), except for the two intended changes.
- **Regression guard:** a test requires a 5 s-sample week to resolve in under 10 s (generous for CI).

**Windows probe:** one `-ObserveOnce` sample on the real machine succeeded (Reported 2026-12-13; output not saved). App switching, lock, sleep, fast user switching and full-screen apps have not been run. The 5 s sampling interval and 5 min idle threshold are still untested proposals.

**Browser e2e:** 4 Edge checks (desktop 1440px, mobile 390px): manual log, reload persistence, correction replay, download, delete and reload, invalid ranges, Escape and focus restoration. Last recorded run: passed (2026-12-13).

### What worked

- Shared, deterministic, pure-TypeScript accounting backed by property-style tests (conservation, order invariance).
- One generated fixture corpus shared by Rust and TypeScript, so both validators accept and reject the same data.
- A revision clock for native writes, which prevents stale overwrites and resurrected deletes.
- Being honest in the data model: unclassified, conflict, planned and estimated time are never folded into real totals.

### Failed or replaced approaches, and lessons

- **v1 single-row snapshot store** → replaced by relational v2. Lesson: a blob store can't support capture-rate writes or an outbox. Valid v1 data migrates automatically; invalid v1 data is preserved and left unmigrated.
- **Exhaustive per-slice resolver** → ~87 s per week at capture volume. Lesson: benchmark at realistic volume before wiring real data.
- **Constructing a formatter per validation call** → 90% of parse time. Lesson: profile validation, not just algorithms.
- **E2E on the dev server** went past the 30 s timeout while the first native build compiled. Production-server runs are reliable. A sandboxed browser runner stalled on shutdown (2026-12-13); a rerun with the required Windows permissions exited cleanly.
- **Ordering deviation:** TP-002 to TP-006 work went ahead before TP-001 finished, because native prerequisites weren't available at first. The docs state this does not waive the native gate.

### Key decisions and reasoning

| Decision                                                                                                                                                     | Reason                                                                                                           | Where              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------ |
| Windows + web first; iOS only after entitlement review                                                                                                       | Capture feasibility differs per platform; avoid promising tracking that platforms forbid                         | Vision, ROADMAP    |
| Tauri 2 + Rust (provisional) over Electron                                                                                                                   | Native Windows boundary, small runtime. If Phase 0 blocks it, write an ADR before switching; never maintain both | ARCHITECTURE       |
| Closed beta re-scoped to 8–12 weeks (vision said 30 days)                                                                                                    | The 30-day target fits only an internal prototype                                                                | ROADMAP            |
| Browser preview stores data in localStorage                                                                                                                  | Lets the manual workflow be reviewed before cloud exists; not the production store                               | 0001               |
| Precedence: correction > confirmed > exact rule > event category > unclassified. Context suggestions and an automatic app catalogue deferred; no AI guessing | Explainable attribution; app identity alone can't tell work from leisure                                         | 0002               |
| Raw events immutable. Split = two adjacent classify corrections committed as one group; merge needs contiguous blocks and a chosen category                  | Preserves evidence and provenance; enables undo                                                                  | 0002               |
| `confidence` (0–1) is metadata only; legacy records keep unknown confidence                                                                                  | Never overrides user intent; never fabricated                                                                    | 0002               |
| Outbox rows start `awaiting_import` without an account                                                                                                       | Anonymous history must never be assigned to a later account automatically                                        | 0003, ARCHITECTURE |
| Privacy: no titles, URLs, keystrokes, screenshots, content; app allowlist; pause; local-first                                                                | Trust is the product                                                                                             | Vision, README     |

---

## 5. Current challenges

### Blockers and unvalidated assumptions

- **[!] TP-007 collector is blocked by TP-001.** Lock/sleep/switching behaviour and resource costs are unknown.
- Unvalidated: the 5 s sampling and 5 min idle defaults; CPU, memory and battery overhead; Tauri packaging and signing; the Windows support matrix; whether users trust capture; whether weekly review changes decisions; willingness to pay (target: 5 users). None of the 20 planned interviews or 30–50 beta testers have happened.

### Technical debt and limitations (verified in code)

1. **Whole-workspace saves.** `save_workspace` takes the entire workspace JSON (up to a 20 MB IPC cap). Each save deletes and re-inserts all rules and corrections, re-checks all events, and the UI resolves the whole workspace in memory. Fine for manual use; **unsuitable for a collector writing every few seconds**. The collector needs an append-only native command for observed intervals, plus loading by date range. (`docs/CHECKLIST.md` ticked "batched writes for capture-rate inserts"; that is only partly true. Writes are batched in one transaction, but not incremental.)
2. `packages/ui/src/index.tsx` is one ~789-line file; screens are not separated.
3. The browser preview is localStorage, single-tab, with no account. CSV exports original event rows, not the corrected timeline.
4. Correction contract supports only `classify`/`suppress`. Split/merge command groups, boundary edits, command IDs and undo references (in ARCHITECTURE's `CorrectionEvent`) are not implemented.
5. No checkpoints, capture state machine, retention metadata or source-health tracking in storage yet.
6. Default UI categories are Work, Projects, Learning, Rest, Relationships, Movement. The vision's palette assigns lavender to **Sleep**, and there is no Sleep, Social or Fitness category. The palette is not aligned.
7. The allowlist keeps historical app IDs. There is no source-disconnect or history-erase control yet.
8. SQLite isn't application-encrypted; it relies on OS/disk protection, which must be disclosed. Deletion makes no forensic-erasure guarantee for OS snapshots or backups.
9. CI has never run on GitHub. No Rust dependency audit (`cargo audit`). The JavaScript audit reported clean on 2026-12-12.
10. The project folder is **not a git repository**. History lives only in docs. `.bak` copies from the 2026-12-12 engine change remain: `packages/timeline/src/index.ts.bak`, `timeline.test.ts.bak`, `packages/contracts/src/index.ts.bak`, `packages/ui/src/index.tsx.bak`, `docs/CHECKLIST.md.bak`.

### Known bugs

No open functional bugs are recorded. The issues above are limitations and debt. The probe and native UI persistence have not been tested end-to-end on a real Windows lifecycle, so bugs there are expected but unknown.

### Research uncertainties

- Platform rules for iOS (DeviceActivity/FamilyControls entitlements) and Android (UsageStatsManager, vendor background limits) must be re-checked against current official docs before planning.
- Competitor details and pricing are unverified.
- Offline coverage cost: if manual logging is too much effort, the roadmap's fallback is a digital-only statement.

---

## 6. Complete development checklist

Legend: `[x]` done · `[~]` partial · `[ ]` not started · `[!]` blocked. P0 = needed for a trusted beta, P1 = completes the beta loop, P2 = deferred. Full acceptance criteria for each `TP-xxx` are in `docs/CODING_TASKS.md`; the criteria below are the minimum bar.

### 6.1 Completed milestones

- [x] Planning docs, backlog with acceptance criteria, roadmap with metric definitions
- [x] Monorepo, pinned toolchains, lockfiles, CI definitions (TP-002, partial: CI never run remotely)
- [x] Versioned contracts incl. budget/review/report/share/source schemas and confidence (TP-003 schemas)
- [x] Engine v2: conservation, DST, overlap-once, corrections, rules, conflict and needsReview, secondary lane, rounding, 5 s-week performance guard (TP-005 core)
- [x] Manual browser preview with correction undo, export, delete
- [x] Native SQLite v2: relational tables, v1→v2 migration, WAL, outbox, revision clock, consent enforcement (TP-006 core)
- [x] Rust/TS validation parity (33 shared cases)
- [x] Decisions recorded: 0001 status, 0002 classification/corrections, 0003 native storage

### 6.2 Immediate next steps

- [ ] **Re-establish a green baseline** — P0 · deps: none · run the §3 commands. Accept: `pnpm check`, `pnpm test:e2e`, `native.ps1 -Task test` and `-Task check` all pass; record the counts in the session log (§10).
- [ ] **Put the project under git** — P0 · deps: none · `git init`, first commit, push to a private GitHub repo. Accept: CI workflow `checks.yml` runs green remotely (also closes "remote CI").
- [ ] **Delete the `.bak` files** after the baseline passes — needs owner approval.
- [~] **TP-001 Windows feasibility** — P0 · deps: none · files: `scripts/windows-feasibility.ps1`, new `docs/decisions/0004-windows-capture-feasibility.md`. Accept:
  - Probe runs recorded for app switch, lock/unlock, sleep/resume, fast user switching, full-screen app, elevated/inaccessible process, null foreground window.
  - CPU and memory measured at 5 s sampling over ≥1 hour.
  - Windows support matrix written.
  - Tauri confirmed or Electron ADR written.
  - Clean-machine debug build runs.

### 6.3 Core functionality (local product)

- [!] **Append-only native ingestion command** — P0 · deps: TP-001 · files: `store.rs`, `app.rs`, `permissions/workspace.toml`, `capabilities/main.json`, `apps/desktop/src/storage.ts`. Accept: an observed interval can be written without sending the workspace; range-scoped load for a date; consent and allowlist enforced natively; existing revision rules kept; tests for 1 day of 5 s samples.
- [!] **TP-007 Windows collector and tray** — P0 · deps: TP-001 + the item above · files: new Rust module under `src-tauri/src/`. Accept:
  - State machine (disabled/active/idle/paused/locked/suspended/error) works.
  - Samples merge into intervals before storage; idle buffering excludes time past the threshold.
  - Checkpoints leave bounded unknown gaps after a crash.
  - Monotonic clock checks; no titles or paths persisted; unapproved apps leave no identifying payload.
  - Tray shows state, elapsed time, pause and quick log.
  - Scenario checks from TP-001 pass and resource budgets are met.
- [ ] **Consent flow and app allowlist editor** — P0 · deps: TP-007 · files: `packages/ui`. Accept: capture stays off until explicit opt-in; consent revision advances on each change; pause works.
- [~] **TP-008 rules, split/merge** — P0 · deps: 0002 decision, correction command group. Accept:
  - Exact app → category rules with effective-date preview.
  - Split = two classify corrections committed atomically; merge only for contiguous blocks, with a chosen category.
  - Group undo works; manual-only use works with capture denied.
- [~] **TP-009 local statement from captured data** — P0 · deps: TP-007. Accept: a synthetic offline day is reconstructed correctly after restart; export matches durations; deletion persists after reopening; CSV can export the corrected timeline.
- [ ] Optional focus timer — P1 · deps: TP-008.
- [~] **TP-004 UI foundations** — P1 · files: `packages/ui/src/`. Accept:
  - The file is split into screens (Today, Timeline, Categories, Privacy, then Budget, Reports, Settings).
  - Nav matches the vision's left rail; source badges, confidence and needsReview are visible; a secondary lane exists.
  - Palette aligned, including a Sleep category decision.
  - Chart text summaries, keyboard use and scalable text work.

### 6.4 Research and experimentation

- [~] TP-001 (above).
- [ ] Measure the merged event volume per real day, to confirm the engine budget at realistic size.
- [ ] Browser extension privacy/permission experiment (gate for TP-101).
- [ ] Android usage-access and background feasibility (TP-102); iOS entitlement investigation (TP-103), as separate research outcomes.
- [ ] 20 user interviews (start during Phase 0, per ROADMAP).

### 6.5 Accounts, sync and web review (Phases 2–3)

- [ ] **TP-010** Supabase schema, RLS, auth, device registration, desktop PKCE + Windows credential store — P0 · deps: TP-003. Accept: two-user tests reject cross-owner reads, writes, references, functions and derived reports.
- [ ] **TP-011** Ingestion and versioned projections — P0 · deps: TP-005, TP-010. Accept: duplicates, lost acknowledgements and reordering converge; changed payloads under the same ID fail; no stale projection commits.
- [ ] **TP-012** Opt-in desktop sync — P0 · deps: TP-009–011, outbox. Accept: explicit history import moves rows `awaiting_import → pending`; no duplicates after reconnecting; account A's data never reaches B; revoked queues never replay.
- [ ] **TP-013** Correction command API (edit, boundary, split, merge, suppress, undo; idempotent, revisioned) — P0 · deps: TP-011.
- [ ] **TP-014** Account-backed Today statement — P1 · deps: TP-004, 011, 012.
- [ ] **TP-015** Timeline review and corrections UI — P0 · deps: TP-013, 014.
- [ ] **TP-016** Weekly budgets UI (schema exists) — P1 · deps: TP-015. Accept: correct local-week boundaries, DST weeks, no double counting of parent/child goals.
- [ ] **TP-017** Reports and weekly reflection (schema exists) — P1 · deps: TP-016. Accept: charts match statement totals; insufficient coverage disclosed; north-star query counts each user once per week.
- [ ] **TP-018** LifeReceipt preview and download (schema exists) — P1 · deps: TP-017. Accept: only selected aggregates; nothing selected by default; hidden-category subtotal labelled.

### 6.6 Testing and validation

- [x] Engine unit, property and performance tests
- [x] Rust/TS parity corpus; native store tests
- [x] Browser workflow e2e (manual mode)
- [ ] Native Windows scenario suite: lock, sleep, restart, permission failure, clock shift, long offline period
- [ ] Two-account isolation suite (with TP-010)
- [ ] **TP-020** Full end-to-end, reliability and accessibility verification across the declared matrix — P0
- [ ] Rust dependency audit; first remote CI run

### 6.7 MVP completion (closed beta)

- [ ] **TP-019** Privacy lifecycle: source and sync permissions, disconnect, retention (proposed: raw 30 d, diagnostics 7 d), scoped and account deletion with tombstones — P0
- [ ] **TP-021** Signed beta package, install/uninstall, data-location and limitations docs, rollback rehearsal — P0 · deps: TP-020
- [ ] Release checklist in `docs/ROADMAP.md` fully passes

### 6.8 Product launch (beta → public)

- [ ] **TP-022** Recruit 30–50 testers; consented cohort reporting — P1 · deps: TP-021
- [ ] Validation gates: 60% activation · 40% week-two return · 25% useful action · 5 willing to pay · no unresolved critical privacy defect
- [ ] Proceed / narrow (digital-only statement) / pivot decision recorded as an ADR

### 6.9 Production readiness

- [ ] Hosting region, backups and incident/rollback runbook
- [ ] Content-free diagnostics and health signals (last observation, last sync, queue size, projection age)
- [ ] Privacy policy wording (retention, local-only limits, no end-to-end encryption claim)
- [ ] Code signing and update channel

### 6.10 Advanced and long-term (deferred; each has a gate in CODING_TASKS)

- [ ] TP-101 Browser extension · [ ] TP-102 Android · [ ] TP-103 iOS research · [ ] TP-104 Calendar · [ ] TP-105 Health/wearables
- [ ] TP-106 Plus billing · [ ] TP-107 Monthly/annual Wrapped · [ ] TP-108 macOS collector
- [ ] TP-109 Aggregate-derived AI summaries (opt-in) · [ ] TP-110 Sharing/challenges
- [ ] Mobile companion (React Native/Expo), quick-log widget and voice capture
- [ ] Integration with SideQuest and Finish (year 2)

---

## 7. Immediate next steps

**Exact stopping point (2026-12-16):** manual-only TimePrint works in the browser and in Tauri, with relational SQLite storage and a fast, verified accounting engine. Automatic capture does not exist. TP-001 has one successful probe sample and nothing else. Application code was last changed on 2026-12-13.

**Next task:** first re-run the green baseline (§6.2). Then **finish TP-001**: run the probe through every scenario, measure overhead, and write `docs/decisions/0004-windows-capture-feasibility.md`.

**Why this comes next:**

- Every capture task (append-only ingestion, TP-007, consent UI, TP-009 reconstruction) depends on knowing how Windows actually reports foreground and idle state across lock, sleep and session changes, and what sampling costs.
- Building the collector first risks a design that invents activity across sleep or drains battery, which breaks the product's core trust promise.
- The roadmap makes this an explicit gate.

**What success looks like:**

- A decision record containing a table of the scenarios with observed probe output.
- Measured CPU and memory at the chosen interval.
- Chosen sampling and idle defaults.
- The Windows support matrix.
- Tauri confirmed, or an Electron ADR.
- A note on null or inaccessible process handling.

**Do not attempt until TP-001 is done:** continuous capture or TP-007; the append-only ingestion command (its shape depends on TP-001); any cloud work (TP-010+); packaging or signing; browser or mobile collectors. Safe to do in parallel: UI refactor and screens (TP-004), split/merge UI against the existing correction model, git and CI setup, interviews.

---

## 8. Final product roadmap

| Milestone                               | Outcome                                                           | Contents                                                                                                      | Exit gate                                                                            |
| --------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **M0 Feasibility** (current)            | Know capture is possible and affordable                           | TP-001; git and CI green                                                                                      | ADR 0004; resource budgets set                                                       |
| **M1 Trustworthy local statement**      | A Windows user can capture, quick-log, correct and export locally | Append-only ingestion, TP-007 collector and tray, consent UI, TP-008 rules and split/merge, TP-009, TP-004 UI | Offline day reconstructed; overlaps counted once; crash/sleep never invents activity |
| **M2 Accounts and sync**                | Data safely reaches a private cloud account                       | TP-010–013                                                                                                    | Retry and reordering converge; cross-account isolation proven; deletion can't replay |
| **M3 Web review loop**                  | Full Capture → Understand → Adjust → Reflect loop                 | TP-014–018 (Today, timeline review, budgets, reports and reflection, LifeReceipt)                             | A tester logs, corrects, reviews a week and exports a receipt                        |
| **M4 Closed beta**                      | 30–50 testers on a signed Windows build                           | TP-019–022                                                                                                    | Release checklist passes; validation gates measured over full cohorts                |
| **M5 Expand sources** (months 2–6)      | Wider coverage                                                    | Browser extension, Android experiment, mobile companion, calendar/health, Plus pilot                          | Each source's own feasibility and consent gate                                       |
| **M6 Platform and story** (months 7–12) | Richer product                                                    | macOS, comparisons, monthly/annual Wrapped; iOS only if entitlements allow                                    | Reliable collector; coverage-aware recap design                                      |
| **M7 Year 2**                           | Personal time intelligence                                        | Opt-in planning suggestions, approved integrations, sharing, SideQuest/Finish links                           | Private value proven; explicit sharing controls                                      |

Re-baseline M5–M7 after beta, per ROADMAP. If capture is unreliable, fix or narrow capture before adding sources. If offline logging costs too much, test a digital-only statement.

---

## 9. Project resume prompt

Copy this, then attach `PROJECT_MASTER.md` and the repository:

```text
You are resuming development of TimePrint, a privacy-first personal "time statement" app
(Windows-first Tauri desktop + Next.js web, shared TypeScript accounting engine).

1. Read PROJECT_MASTER.md fully. It is the source of truth for status, decisions and next steps.
   Use docs/CODING_TASKS.md for full acceptance criteria, docs/ARCHITECTURE.md for target design,
   docs/ROADMAP.md for metric definitions and the release checklist, and docs/decisions/*.md for
   recorded decisions. If any of these conflict with PROJECT_MASTER.md, follow the master and
   report the conflict.
2. Do not trust status claims without checking: first run the baseline from §3
   (pnpm check, pnpm test:e2e, scripts/native.ps1 -Task test and -Task check) and report results.
   These run on Windows; if you cannot run them, ask me to run them and paste the output.
3. Continue from §7 "Immediate next steps". Do not start tasks listed there as
   "do not attempt until TP-001 is done".
4. Respect the product rules: count each instant once; never invent activity; unknown time stays
   visible; user corrections override automation; never collect window titles, URLs, keystrokes,
   screenshots or content; capture only after explicit consent; tracking and export stay free.
5. Work in small verified steps. For each task: state the acceptance criteria, implement, add tests,
   run checks, then update PROJECT_MASTER.md (§2 status, §6 checklist marks, §7 next step, §10 log)
   and add a docs/decisions/NNNN-*.md record for any significant decision.
6. Do not delete files without my approval. Do not change pinned versions without saying why.
   apps/web/AGENTS.md notes this Next.js version may differ from your training data; check
   node_modules/next/dist/docs before writing Next.js code.

Start by summarising what you understand the current state to be and which task you will do first.
```

---

## 10. Documentation maintenance

**Last updated:** 2026-12-16 · **Current milestone:** M0 / Phase 0 · **Last code change:** 2026-12-13

### Document map

| File                                       | Role from now on                                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROJECT_MASTER.md`                        | **Source of truth** for status, checklist, next steps and history                                                                                     |
| `README.md`                                | Public overview and setup. Keep short; link here for status                                                                                           |
| `docs/ARCHITECTURE.md`                     | **Retained**: detailed target design (capture boundary, data model, sync contracts, privacy). Its status line is outdated; this document overrides it |
| `docs/CODING_TASKS.md`                     | **Retained**: full acceptance criteria and dependency map per TP task. Status lives here, not there                                                   |
| `docs/ROADMAP.md`                          | **Retained**: phase gates, validation metric definitions, release checklist                                                                           |
| `docs/decisions/0001-foundation-status.md` | **Retained as historical evidence** (Dec 12 baseline + Dec 13 note). Its task-status table is superseded by §2/§6                                     |
| `docs/decisions/0002-…`, `0003-…`          | **Retained**: authoritative decision records                                                                                                          |
| `docs/CHECKLIST.md`                        | **Superseded** by §6. Keep as history or delete, with owner approval                                                                                  |
| `docs/CHECKLIST.md.bak` and other `*.bak`  | **Superseded**: delete after the baseline passes, with owner approval                                                                                 |
| `apps/web/AGENTS.md`                       | Auto-generated by Next.js; leave as is                                                                                                                |
| `test-results/`                            | Generated, git-ignored                                                                                                                                |
| Vision .docx (outside the repo)            | Original source. Recommended: keep a copy with the project (e.g. `docs/vision/`) so §1 can be re-checked                                              |

### After every significant session

1. Update the header lines (last updated, milestone, next task).
2. Update §2 (move items between functional / partial / not started) and tick §6, using `[~]` honestly.
3. Rewrite §7 for the new stopping point.
4. Add a row to the §4 timeline. Add any benchmark or experiment result with numbers, including failures.
5. Record decisions in a new `docs/decisions/NNNN-title.md` and link it in §4.
6. Move resolved items out of §5; add new debt.
7. Keep verification labels truthful: only mark Verified (run) if the check ran that session.
8. Don't copy long reports here. Link them.
9. Run `pnpm format:check`: Prettier checks Markdown too.

---

## Appendix A: Documentation audit

Findings from 2026-12-16, cross-checked against the code.

**Outdated**

- README "Status" paragraph says the SQLite bridge is "under verification". Storage v2 is implemented, and README's own "Technical direction" section (updated Dec 13) says so. The README contradicts itself; the Status paragraph should point here.
- `docs/ARCHITECTURE.md` status line ("December 12 … manual-only foundation") predates storage v2 and decision 0002.
- `0001-foundation-status.md` body says the probe "has not been run against real activity" and lists 31 tests; its Dec 13 header note supersedes both (one observation; 75 TS tests).
- `docs/CHECKLIST.md` progress log says 35 tests (now 75 reported).

**Contradictory or changed decisions**

- Vision: 30-day MVP. ROADMAP: 8–12-week beta, with 30 days only for an internal prototype. **ROADMAP wins.**
- Vision: "Tauri or Electron". Repo: Tauri, provisional until TP-001. **Repo wins.**
- Vision: web dashboard requires an account and Supabase. Current: an account-less localStorage preview. A deliberate interim scope change (0001); the target is unchanged.
- ARCHITECTURE precedence includes "context suggestions"; 0002 defers them. **0002 wins.**
- ARCHITECTURE `CorrectionEvent` lists split/remove operations, command IDs and undo references; contracts have only `classify`/`suppress`. 0002 defines split/merge as groups of classify corrections. **0002 wins**; the command-group API is not implemented.
- CODING_TASKS dependency map: TP-002 depends on TP-001, but TP-002–006 were built first. Documented in 0001; the native gate still applies.

**Completed items recorded more strongly than the code supports**

- `docs/CHECKLIST.md` "Enable WAL and batched writes for capture-rate inserts" is `[x]`. WAL and single-transaction batching exist, but every save is a whole-workspace rewrite. Marked `[~]` in §5/§6 and tracked as "append-only native ingestion".
- 0001/README: "One real foreground/idle observation passed" — no output saved. **Unverified**.
- 75 TS tests, 9 native tests, e2e pass, clippy and debug build pass — **Reported**. Test files contain 32 `it` blocks plus `it.each` expansions (33 corpus cases, 2 DST cases, contract cases), consistent with 75. Nine `#[test]` functions found. Not re-run during this audit.

**Duplicates**

- Product rules repeat across the vision, README and ARCHITECTURE. README keeps the public list; this document references them rather than restating all of them.
- Task status appeared in three places (0001 table, CHECKLIST, CODING_TASKS header). Now only in §6.

**Missing (now added here)**

- A summary of the vision inside the repository (§1).
- Engine benchmark numbers and the equivalence study (§4).
- The whole-workspace-save limitation (§5).
- The fact that the project is not under version control (§5, §6.2).
- A resume prompt and a maintenance procedure (§9, §10).
