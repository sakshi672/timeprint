# Native storage and compatibility

Implemented December 13, 2026. The native bridge retains the workspace JSON interchange format while storing typed relational rows in SQLite.

## Database version 2

The database contains events, categories, corrections, mapping rules, consent, allowed apps, workspace identity, a persistent revision clock and an outbox. Event and rule range indexes support future collector ingestion. Writes use one immediate transaction, batched prepared SQL, foreign keys, WAL and FULL synchronous mode. No SQL, file paths, network calls or arbitrary source reads are exposed through IPC.

On first open, version 1's single-row snapshot is validated and migrated transactionally, then the legacy table is removed. Invalid legacy data is preserved and the version is not advanced. Higher database versions are refused. Normal migrations do not add historical data to the upload queue. Back up before deployment; this version has no down-migration to the old binary's storage format.

Native load returns a consistent `{payload, revision}` snapshot. Save and delete require the last loaded revision and advance it in the same transaction as data changes. Deletion preserves the clock, so a stale window cannot recreate deleted records. Conflicts ask the user to reload; they do not silently overwrite newer state. UI corrections remain the mechanism for changing attribution: existing raw event IDs cannot be reused with different contents.

Deletion removes activity, consent, rules, categories and queued payloads and requests a truncating WAL checkpoint. A busy checkpoint is reported as pending cleanup rather than a completed erase. Operating-system snapshots, external backups and downloaded exports are not forensically erased.

## Consent and source validation

TypeScript and Rust consume the same checked-in workspace acceptance cases, covering legacy confidence, Unicode names, timezones, intervals, IDs, source metadata, references, rules and allowlists. Rust additionally bounds IPC payloads to 20 MB. New observations require enabled capture and the current consent revision. Desktop observations require an allowlisted app ID. Existing observations may remain when capture is paused. Consent settings cannot change without advancing their revision.

Rules may reference only existing categories and allowlisted apps. This implementation keeps historical app references in the allowlist; complete source disconnection/history-erasure controls remain future privacy work. No native continuous collector is started by these changes. Accepting a correctly scoped event through storage is not evidence that collection lifecycle behaviour has passed.

## Outbox boundary

New events created while sync consent is enabled are written atomically with outbox records. Records have immutable payloads, attempts, retry timing, owner/generation fields and constrained states. They start as `awaiting_import`, without an account or device generation, and are ineligible for transmission. Disabling sync cancels queued records. Re-saving an event does not duplicate its outbox entry.

There is no sender, authenticated account binding, retry scheduler or acknowledgement API yet. Explicit import and verified account/generation binding are prerequisites for moving a record to `pending`. Do not interpret local sync consent as authorisation to assign anonymous history to a later account.

## Verification scope

Native tests exercise file-backed restart/migration, preservation of invalid snapshots, current-consent enforcement, rule roundtrips, duplicate-safe queueing, a simulated outbox-write failure rolling back the event transaction, stale-window/deletion conflicts, WAL cleanup and batched integer-millisecond storage. The frontend adapter's wire revision handling and error conversion are also tested. Real Windows lock/sleep/fast-user-switching, native UI automation, performance/battery budgets and remote CI remain open.
