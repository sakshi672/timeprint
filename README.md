# TimePrint

Know where your life goes.

TimePrint is a personal time statement: understand how your hours are spent, compare reality with your priorities, and make intentional choices across work, learning, rest, relationships, and experiences.

**Status: early development.** A manual-only browser preview, desktop frontend, shared contracts and timeline engine are implemented. A Tauri SQLite bridge is under verification. Automatic capture, cloud sync, accounts and an installer are not ready. See [implementation status](docs/decisions/0001-foundation-status.md).

## Product loop

1. **Capture:** collect activity from sources you explicitly enable, or log time manually.
2. **Understand:** review a unified timeline, its sources, and what remains unclassified.
3. **Adjust:** correct activity and set realistic weekly priorities.
4. **Reflect:** review your week and optionally export an aggregate LifeReceipt.

TimePrint measures allocation, not personal worth. Rest and entertainment are valid categories. Private use must be useful without sharing.

## First release

The closed beta will serve Windows users who want to understand their time beyond a work timesheet, starting with professionals building projects after work and self-directed learners.

| Surface                  | Planned functionality                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Windows companion        | Opt-in foreground app capture, idle detection, app allowlist, visible tracking state, pause, local storage, quick log |
| Responsive web dashboard | Today statement, editable timeline, categories and app mappings, weekly budgets, reports and reflection               |
| Trust controls           | Source distinctions, unclassified time, deduplication, export/delete, revocable sync                                  |
| LifeReceipt              | User-selected aggregate categories, private preview, downloadable image                                               |

Browser tracking is a follow-up experiment. Android, iOS, macOS, calendar/health integrations, billing, AI suggestions, social challenges, and annual Wrapped are outside the first release.

## Product rules

- Count each instant once in primary totals. Keep secondary activity separate.
- Distinguish observed, planned, estimated, and confirmed activity.
- Show gaps honestly; lack of input does not prove sleep or wasted time.
- User corrections take precedence over automatic classification.
- Use the actual local day length, including daylight-saving changes.
- Collect only approved sources. Do not collect screenshots, keystroke contents, messages, document contents, full URLs, or window titles in the MVP.
- Keep tracking and data portability useful without a paid subscription.

## Technical direction

Implemented: a Tauri shell with normalised SQLite storage, a React/TypeScript desktop UI, a Next.js browser preview, shared domain contracts and a deterministic timeline engine. The Windows collector, Supabase Auth/PostgreSQL and cloud sync remain planned behind their feasibility and privacy gates.

The current manual-only UI works without an account. Cloud sync will be a separate opt-in action, and the production cloud dashboard will require an account. See [architecture](docs/ARCHITECTURE.md) for boundaries and tradeoffs.

## Planning documents

| Document                             | Purpose                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------- |
| [Roadmap](docs/ROADMAP.md)           | Delivery phases, release gates, validation, and deferred scope             |
| [Architecture](docs/ARCHITECTURE.md) | Components, data contracts, time accounting, privacy, sync, and decisions  |
| [Coding tasks](docs/CODING_TASKS.md) | Ordered, dependency-linked implementation backlog with acceptance criteria |

The baseline is the supplied **TimePrint Product Vision, December 2026**. These plans narrow the first release and make engineering choices explicit. Pricing, schedules, and validation targets remain hypotheses. The source document is not copied into this repository.

## Development setup

Use Node **22.14.0** and pnpm **10.11.0**. No credentials or environment variables are needed for the manual-only preview.

```powershell
npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm install --frozen-lockfile
npm.cmd exec --yes --package=pnpm@10.11.0 -- pnpm dev
```

Open `http://127.0.0.1:3000`. Entries remain in this browser; export a JSON backup before clearing browser data. The preview has no cloud account or automatic capture. Use one editing tab at a time. Choose a past day to try manual logging, timeline corrections and undo.

With pnpm on PATH, the available commands are:

| Command             | Purpose                                                                         |
| ------------------- | ------------------------------------------------------------------------------- |
| `pnpm dev`          | Next.js manual-only browser preview                                             |
| `pnpm dev:desktop`  | Vite desktop frontend at port 1420, using browser storage outside Tauri         |
| `pnpm typecheck`    | Strict TypeScript checks                                                        |
| `pnpm test`         | Contract and accounting tests with synthetic fixtures                           |
| `pnpm format:check` | Formatting check                                                                |
| `pnpm build`        | Production web and desktop frontend builds                                      |
| `pnpm test:e2e`     | Build web and run desktop/mobile workflow checks using installed Microsoft Edge |
| `pnpm desktop`      | Native development shell; requires Rust, C++ Build Tools and WebView2           |

For native development, follow [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Rust is pinned to 1.100.1. If using this workspace's isolated toolchain, run `./scripts/native.ps1 -Task test`, `-Task check`, `-Task build`, or `-Task dev`; the helper sets PATH for that process only. The bridge uses a fixed per-user application-data SQLite database with relational tables, atomic legacy migration, WAL, an outbox and revision-checked writes. It accepts consent-scoped observations and app mappings, but no continuous collector or sync sender is enabled. See [native storage](docs/decisions/0003-native-storage.md). Installer bundling is disabled until feasibility and packaging checks pass. Rust dependencies are pinned by Cargo.lock.

The web preview's JSON export contains original manual events, categories and correction history. CSV exports original event rows rather than the corrected timeline. Delete local data in Privacy to clear the active local store; external backups and downloaded exports are separate copies.

The architecture document includes future cloud endpoints and planned components. Those contracts are not implemented services. Existing code lives in `apps/web`, `apps/desktop`, `packages/contracts`, `packages/timeline`, and `packages/ui`.

## Success

The primary product measure is users who review their weekly statement and make a meaningful correction, reflection, or priority adjustment. Capture reliability, coverage, trust, and retention matter more than total tracked hours.
