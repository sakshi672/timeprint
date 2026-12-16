# Foundation implementation and feasibility status

December 12, 2026. Tauri remains provisional. This is an implementation status record, not a completed native feasibility audit.

**December 13 update:** the snapshot bridge below has been superseded by [database version 2](0003-native-storage.md), with relational tables, migration, WAL, an outbox and stale-write protection. [Classification/correction decisions and new domain contracts](0002-corrections-and-classification.md) address the next checklist items. Current checks: 75 TypeScript tests, nine native tests, four browser workflow tests, type checks, Clippy and the Windows debug build pass. One real foreground/idle observation passed; continuous capture and the full OS lifecycle matrix remain unverified. The sections below preserve the December 12 baseline.

## Implemented scope

The first slice provides strict versioned TypeScript contracts, a shared deterministic accounting engine, a Next.js manual-only preview, a Vite desktop frontend, and a Tauri SQLite snapshot bridge. There are no cloud accounts, ingestion endpoints, automatic collectors, billing or hosted exports.

The browser preview temporarily stores records in localStorage, explicitly labelled in the UI. This supports review of the manual workflow before cloud/native delivery. It is a deliberate development scope change from the eventual authenticated web dashboard. Do not treat browser persistence as the planned production sync store.

The native bridge accepts manual-only records and stores a bounded validated snapshot at the fixed application data path. This is an interim persistence implementation; event-level migrations, consent/outbox transactions, crash checkpoints and retention workers remain TP-006 work. Capture and sync cannot be enabled through this bridge. Local deletion uses SQLite secure_delete, but makes no forensic-erasure guarantee for device backups or filesystem snapshots.

## Environment evidence and open gates

- Node 22.14.0 and npm 10.9.2 are available.
- Rust 1.100.1 is installed in the ignored workspace `.tools` directory. The existing Visual Studio 2022 C++ Build Tools were detected. System PATH was not changed. The native shell compiles and its Rust contract-boundary test passes; actual capture lifecycle and installer verification remain open.
- The Windows probe defaults to no observation and supports an explicit single observation. It has not been run against real activity. It reads no window titles/content, stores nothing and uploads nothing.
- Sampling every five seconds and a five-minute idle threshold remain experiment proposals. No battery/CPU/support-matrix claim has been established.
- JavaScript and Rust dependencies are locked in pnpm-lock.yaml and Cargo.lock. CI definitions exist, but no remote CI run is claimed.

## Verification evidence

- Strict TypeScript checks pass, including unused-symbol checks and browser-test types.
- 31 unit tests pass, covering schemas, privacy field rejection, conservation, retry deduplication, input ordering, overlaps/conflicts, correction precedence/suppression, effective mappings, planned/estimated/secondary separation, local midnight, DST days/weeks, elapsed/future time, rounding and CSV field selection.
- Four Microsoft Edge workflow checks pass across 1440px desktop and 390px mobile layouts: manual log, reload persistence, correction replay, download, deletion/reload, invalid ranges, Escape and focus restoration. Both screenshots were inspected.
- Next.js production and Vite desktop frontend builds pass.
- The native Rust shared-fixture/privacy-boundary test passes. `cargo clippy -- -D warnings` passes. Tauri's debug build produces `apps/desktop/src-tauri/target/debug/timeprint.exe`; installer bundling remains disabled. No claim is made that native UI persistence, OS lifecycle or an installer has passed end-to-end testing.
- The patched JavaScript dependency audit reports no known vulnerabilities. This does not constitute a Rust dependency audit.

The browser workflow tests use the production server, one worker and a 90-second full-workflow timeout. The initial development-server run exceeded the default 30-second budget while the first native build was compiling; the production rerun passed without arbitrary sleeps.

TP-001 remains open. Independent TypeScript/UI work proceeded while native prerequisites were unavailable; this does not waive the native release gate.

## Task status at the December 12 baseline

| Task               | Status      | Remaining work                                                                                                                                             |
| ------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TP-001             | In progress | Toolchain and native compile verified; permitted capture probe, lifecycle tests, installer and performance evidence remain                                 |
| TP-002             | In progress | Workspace, locked dependencies, frontend builds and CI exist; clean-machine installation and full native delivery remain                                   |
| TP-003             | In progress | TS schemas and Rust shared-fixture boundary test pass; full sync/command protocol parity remains                                                           |
| TP-004             | In progress | Responsive manual UI exists; broad accessibility audit, budgets/reports navigation and native states remain                                                |
| TP-005             | In progress | Daily/weekly accounting, coverage, DST, correction, secondary totals and rounding pass fixtures; scale profiling and broader source policy fixtures remain |
| TP-006             | In progress | Validated SQLite snapshot bridge exists; native execution and event/outbox migrations remain                                                               |
| TP-008             | In progress | Manual entries, categories and local corrections exist; app mappings, split/merge controls remain                                                          |
| TP-009             | In progress | Manual statement, JSON/CSV backup and deletion exist; native/capture reconstruction remains                                                                |
| TP-007, TP-010–022 | Not started | See coding backlog                                                                                                                                         |

## Next implementation gate

Finish the opt-in Windows capture experiment and lifecycle/performance scenarios before implementing continuous tracking. Continue testing with synthetic records until explicit capture consent exists. For native commands, `scripts/native.ps1` supports `test`, `check`, `build`, and `dev`, using the isolated workspace toolchain when available. See [official Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
