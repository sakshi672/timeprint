import { useEffect, useRef, useState, type FormEvent } from "react";
import { Temporal } from "@js-temporal/polyfill";
import { workspaceSchema, type Workspace } from "@timeprint/contracts";
import { csvExport, displayMinutes, localDate, resolveStatement } from "@timeprint/timeline";

export type StorageAdapter = {
  load(): Promise<unknown | null>;
  save(workspace: Workspace): Promise<void>;
  clear(): Promise<void>;
};
let browserSnapshot: string | null = null;
export const browserStorage: StorageAdapter = {
  async load() {
    const data = localStorage.getItem("timeprint.workspace.v1");
    browserSnapshot = data;
    return data ? JSON.parse(data) : null;
  },
  async save(workspace) {
    if (localStorage.getItem("timeprint.workspace.v1") !== browserSnapshot)
      throw new Error("Data changed in another tab. Reload before saving.");
    const data = JSON.stringify(workspace);
    localStorage.setItem("timeprint.workspace.v1", data);
    browserSnapshot = data;
  },
  async clear() {
    localStorage.removeItem("timeprint.workspace.v1");
    browserSnapshot = null;
  },
};

function newWorkspace(): Workspace {
  const palette = [
    ["Work", "#4e806b"],
    ["Projects", "#527aaa"],
    ["Learning", "#9580b5"],
    ["Rest", "#9c97c3"],
    ["Relationships", "#b88745"],
    ["Movement", "#78915a"],
  ];
  return {
    schemaVersion: 1,
    deviceId: crypto.randomUUID(),
    events: [],
    corrections: [],
    rules: [],
    consent: { capture: false, sync: false, allowedApps: [], revision: 0 },
    categories: palette.map(([name, color]) => ({ id: crypto.randomUUID(), name, color })),
  };
}
function message(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong";
}
function duration(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TimePrintApp({
  storage = browserStorage,
  native = false,
}: {
  storage?: StorageAdapter;
  native?: boolean;
}) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [timezone, setTimezone] = useState("UTC");
  const [date, setDate] = useState("");
  const [section, setSection] = useState("Overview");
  const [logging, setLogging] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const modalRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!logging) return;
    const previous = document.activeElement as HTMLElement | null;
    const modal = modalRef.current;
    modal?.querySelector<HTMLElement>("input")?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setLogging(false);
      }
      if (event.key !== "Tab" || !modal) return;
      const elements = [
        ...modal.querySelectorAll<HTMLElement>("button:not(:disabled), input, select"),
      ];
      const first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [logging]);
  useEffect(() => {
    let active = true;
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setTimezone(zone);
    setDate(localDate(Date.now(), zone));
    storage
      .load()
      .then((data) => {
        if (active) setWorkspace(data ? workspaceSchema.parse(data) : newWorkspace());
      })
      .catch(() => {
        if (active)
          setError(
            "Stored data could not be read. It has not been overwritten. Export or repair the stored file before continuing.",
          );
      });
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [storage]);

  async function commit(next: Workspace, success: string) {
    setBusy(true);
    setError("");
    try {
      const valid = workspaceSchema.parse(next);
      await storage.save(valid);
      setWorkspace(valid);
      setNotice(success);
      return true;
    } catch (cause) {
      setError(`Changes were not saved: ${message(cause)}`);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function quickLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspace) return;
    const data = new FormData(event.currentTarget);
    try {
      const from = Temporal.PlainDateTime.from(`${date}T${data.get("start")}`).toZonedDateTime(
        timezone,
        { disambiguation: "reject" },
      );
      const to = Temporal.PlainDateTime.from(`${date}T${data.get("end")}`).toZonedDateTime(
        timezone,
        { disambiguation: "reject" },
      );
      if (to.epochMilliseconds > now)
        throw new Error("Log elapsed time only. Choose an end time before now.");
      const saved = await commit(
        {
          ...workspace,
          events: [
            ...workspace.events,
            {
              schemaVersion: 1,
              id: crypto.randomUUID(),
              deviceId: workspace.deviceId,
              start: from.toInstant().toString(),
              end: to.toInstant().toString(),
              timezone,
              source: "manual",
              evidence: "confirmed",
              categoryId: String(data.get("category")) || null,
              consentRevision: 0,
              confidence: 1,
              secondary: false,
            },
          ],
        },
        "Time logged on this device.",
      );
      if (saved) setLogging(false);
    } catch (cause) {
      setError(message(cause));
    }
  }
  async function correct(
    event: FormEvent<HTMLFormElement>,
    start: number,
    end: number,
    suppress = false,
  ) {
    event.preventDefault();
    if (!workspace) return;
    const data = new FormData(event.currentTarget);
    const saved = await commit(
      {
        ...workspace,
        corrections: [
          ...workspace.corrections,
          {
            id: crypto.randomUUID(),
            start: new Date(start).toISOString(),
            end: new Date(end).toISOString(),
            operation: suppress ? "suppress" : "classify",
            categoryId: suppress ? null : String(data.get("category")) || null,
            revision: Math.max(0, ...workspace.corrections.map((value) => value.revision)) + 1,
          },
        ],
      },
      suppress ? "Interval cleared. It remains unclassified." : "Correction saved.",
    );
    if (saved) setEditing(null);
  }
  const time = (value: number) =>
    value === statement?.end
      ? "24:00"
      : new Intl.DateTimeFormat(undefined, {
          timeZone: timezone,
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(value);
  const statement =
    workspace && date
      ? resolveStatement({
          date,
          timezone,
          now,
          events: workspace.events,
          corrections: workspace.corrections,
          rules: workspace.rules,
        })
      : null;
  const minutes = displayMinutes(statement?.totals ?? {});
  const rows =
    workspace?.categories.map((category) => ({
      ...category,
      minutes: minutes[category.id] ?? 0,
    })) ?? [];
  rows.push({
    id: "unclassified",
    name: "Unclassified",
    color: "#d8d9d4",
    minutes: minutes.unclassified ?? 0,
  });

  return (
    <div className="app-shell">
      <aside className="sidebar" inert={logging}>
        <a className="wordmark" href="#main">
          timeprint<span>.</span>
        </a>
        <p className="tagline">A little perspective.</p>
        <nav aria-label="Main navigation">
          {["Overview", "Timeline", "Categories", "Privacy"].map((item) => (
            <button
              key={item}
              className={section === item ? "nav-item selected" : "nav-item"}
              aria-current={section === item ? "page" : undefined}
              onClick={() => setSection(item)}
            >
              <span aria-hidden="true">
                {{ Overview: "◷", Timeline: "≡", Categories: "◈", Privacy: "◇" }[item]}
              </span>
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="status-dot" />
          Manual mode
          <p>
            Your time, on your terms.
            <br />
            Automatic capture is off.
          </p>
        </div>
      </aside>
      <main id="main" inert={logging}>
        <header className="topbar">
          <span>YOUR PERSONAL TIME STATEMENT</span>
          <span className="local-badge">
            {native ? "Desktop · local only" : "Browser preview · local only"}
          </span>
        </header>
        <div className="page-heading">
          <div>
            <p className="eyebrow">MAKE ROOM FOR WHAT MATTERS</p>
            <h1>
              {section === "Overview"
                ? "Where your day goes."
                : section === "Timeline"
                  ? "The shape of your day."
                  : section === "Categories"
                    ? "Your life has many parts."
                    : "Your time is yours."}
            </h1>
            <p className="subheading">
              {section === "Privacy"
                ? "You choose what is recorded, kept, and shared."
                : "A clear view of your time. Space to choose what comes next."}
            </p>
          </div>
          {section !== "Privacy" && (
            <button
              className="primary"
              disabled={!workspace || busy}
              onClick={() => {
                setLogging(true);
                setError("");
              }}
            >
              + Quick log
            </button>
          )}
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <p className="notice" role="status">
          {notice}
        </p>
        {!workspace && !error && <p>Opening your local statement…</p>}
        {workspace && statement && (
          <>
            {(section === "Overview" || section === "Timeline") && (
              <>
                <div className="datebar">
                  <label>
                    Date{" "}
                    <input
                      aria-label="Statement date"
                      type="date"
                      value={date}
                      onChange={(event) => {
                        if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value))
                          setDate(event.target.value);
                      }}
                    />
                  </label>
                  <span>
                    {timezone} <span aria-hidden="true">·</span>{" "}
                    {Math.round(statement.classifiedCoverage * 100)}% classified
                  </span>
                </div>
                {section === "Overview" && (
                  <>
                    <div className="overview-grid">
                      <section className="card statement-card" aria-labelledby="statement-title">
                        <div className="card-header">
                          <h2 id="statement-title">Your time statement</h2>
                          <span className="small-label">
                            {date === localDate(now, timezone) ? "TODAY SO FAR" : "SELECTED DAY"}
                          </span>
                        </div>
                        <div className="hero-number">
                          {duration(Math.round(statement.classifiedMs / 60000))}
                          <span>classified with intention</span>
                        </div>
                        <div
                          className="time-bar"
                          role="img"
                          aria-label={
                            rows
                              .filter((row) => row.minutes)
                              .map((row) => `${row.name}: ${duration(row.minutes)}`)
                              .join(". ") || "No elapsed time"
                          }
                        >
                          {rows
                            .filter((row) => row.minutes)
                            .map((row) => (
                              <span
                                key={row.id}
                                style={{ background: row.color, flex: row.minutes }}
                              />
                            ))}
                        </div>
                        <div className="category-grid">
                          {rows.map((row) => (
                            <div key={row.id} className="category-line">
                              <span>
                                <i style={{ background: row.color }} />
                                {row.name}
                              </span>
                              <strong>{duration(row.minutes)}</strong>
                            </div>
                          ))}
                        </div>
                        <p className="card-footnote">
                          {duration(Math.round(statement.elapsedMs / 60000))} elapsed ·{" "}
                          {duration(Math.round(statement.futureMs / 60000))} ahead. Unclassified
                          time is simply time you haven’t labelled.
                        </p>
                      </section>
                      <section className="reflection-card">
                        <p className="eyebrow">A MOMENT TO NOTICE</p>
                        <h2>
                          Does your day reflect
                          <br />
                          what matters to you?
                        </h2>
                        <p>
                          Start small. Add a walk, a conversation, or a quiet hour. Every part of
                          life belongs here.
                        </p>
                        <button className="text-button" onClick={() => setLogging(true)}>
                          Make a little time visible <span aria-hidden="true">↗</span>
                        </button>
                        <div className="orbit" aria-hidden="true">
                          <div />
                        </div>
                      </section>
                    </div>
                    <div className="stats-grid">
                      <div className="stat">
                        <span>Classified coverage</span>
                        <strong>{Math.round(statement.classifiedCoverage * 100)}%</strong>
                        <p>Time with a confirmed or observed category</p>
                      </div>
                      <div className="stat">
                        <span>Automatic coverage</span>
                        <strong>{Math.round(statement.observedCoverage * 100)}%</strong>
                        <p>Capture is off. Manual logging stays available.</p>
                      </div>
                      <div className="stat">
                        <span>Your next step</span>
                        <strong className="stat-text">A small reflection</strong>
                        <p>Review an interval and give it a category.</p>
                      </div>
                    </div>
                  </>
                )}
                <section className="card timeline-card">
                  <div className="card-header">
                    <h2>{section === "Overview" ? "Your day, in moments" : "Timeline"}</h2>
                    {workspace.corrections.length > 0 && (
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={() =>
                          void commit(
                            { ...workspace, corrections: workspace.corrections.slice(0, -1) },
                            "Last correction undone.",
                          )
                        }
                      >
                        Undo last correction
                      </button>
                    )}
                  </div>
                  {workspace.events.length === 0 && (
                    <p className="empty-state">
                      Your statement starts with a moment.
                      <br />
                      <span>Quick-log something you made time for today.</span>
                    </p>
                  )}
                  <div className="timeline-list">
                    {statement.blocks.map((block) => {
                      const key = `${block.start}-${block.end}`;
                      const category = workspace.categories.find(
                        (value) => value.id === block.categoryId,
                      );
                      return (
                        <div className="timeline-row" key={key}>
                          <div className="interval">
                            {time(block.start)}—{time(block.end)}
                          </div>
                          <div className="timeline-detail">
                            <strong>{category?.name ?? "Unclassified"}</strong>
                            <span>
                              {block.conflict
                                ? "Conflicting sources · review"
                                : block.needsReview
                                  ? "Capture saw something else · review"
                                  : block.suppressed
                                    ? "Cleared by you"
                                    : block.evidence === "unknown"
                                      ? "Time not yet classified"
                                      : block.evidence}
                            </span>
                          </div>
                          <span className="interval-duration">
                            {duration(Math.round((block.end - block.start) / 60000))}
                          </span>
                          <button
                            className="text-button"
                            disabled={busy}
                            onClick={() => setEditing(editing === key ? null : key)}
                          >
                            Review
                            <span className="sr-only">
                              {" "}
                              {time(block.start)} to {time(block.end)}
                            </span>
                          </button>
                          {editing === key && (
                            <form
                              className="edit-form"
                              onSubmit={(event) => void correct(event, block.start, block.end)}
                            >
                              <label>
                                Category
                                <select name="category" defaultValue={block.categoryId ?? ""}>
                                  <option value="">Unclassified</option>
                                  {workspace.categories.map((value) => (
                                    <option key={value.id} value={value.id}>
                                      {value.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <button className="primary" disabled={busy}>
                                Save correction
                              </button>
                              <button
                                type="button"
                                className="secondary"
                                disabled={busy}
                                onClick={() => {
                                  const revision =
                                    Math.max(
                                      0,
                                      ...workspace.corrections.map((value) => value.revision),
                                    ) + 1;
                                  void commit(
                                    {
                                      ...workspace,
                                      corrections: [
                                        ...workspace.corrections,
                                        {
                                          id: crypto.randomUUID(),
                                          start: new Date(block.start).toISOString(),
                                          end: new Date(block.end).toISOString(),
                                          operation: "suppress",
                                          categoryId: null,
                                          revision,
                                        },
                                      ],
                                    },
                                    "Interval cleared.",
                                  ).then((saved) => {
                                    if (saved) setEditing(null);
                                  });
                                }}
                              >
                                Clear interval
                              </button>
                              <button
                                type="button"
                                className="text-button"
                                onClick={() => setEditing(null)}
                              >
                                Cancel
                              </button>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
            {section === "Categories" && (
              <section className="card">
                <h2>Your categories</h2>
                <p>Rest, entertainment, and relationships all belong in your statement.</p>
                <div className="category-grid">
                  {workspace.categories.map((category) => (
                    <div className="category-line" key={category.id}>
                      <span>
                        <i style={{ background: category.color }} />
                        {category.name}
                      </span>
                    </div>
                  ))}
                </div>
                <form
                  className="category-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = event.currentTarget;
                    const data = new FormData(form);
                    void commit(
                      {
                        ...workspace,
                        categories: [
                          ...workspace.categories,
                          {
                            id: crypto.randomUUID(),
                            name: String(data.get("name")).trim(),
                            color: String(data.get("color")),
                          },
                        ],
                      },
                      "Category added.",
                    ).then((saved) => {
                      if (saved) form.reset();
                    });
                  }}
                >
                  <label>
                    Name
                    <input name="name" required maxLength={60} />
                  </label>
                  <label>
                    Colour
                    <input type="color" name="color" defaultValue="#4e806b" />
                  </label>
                  <button className="primary" disabled={busy}>
                    Add category
                  </button>
                </form>
              </section>
            )}
            {section === "Privacy" && (
              <section className="card privacy-card">
                <h2>Private by default.</h2>
                <p>
                  {native
                    ? "Manual records are saved in a local SQLite database."
                    : "This development preview stores manual records in this browser. Browser data can be cleared by your browser; export a backup for anything you want to keep."}{" "}
                  Nothing is sent to a TimePrint server.
                </p>
                <dl>
                  <div>
                    <dt>Automatic capture</dt>
                    <dd>Off · native feasibility checks pending</dd>
                  </div>
                  <div>
                    <dt>Cloud sync</dt>
                    <dd>Off · not connected</dd>
                  </div>
                  <div>
                    <dt>Reporting timezone</dt>
                    <dd>{timezone}</dd>
                  </div>
                </dl>
                <p>
                  The local store relies on your operating system and browser protections. It is not
                  end-to-end encrypted.
                </p>
                <div className="button-row">
                  <button
                    className="secondary"
                    onClick={() =>
                      download(
                        "timeprint-backup.json",
                        JSON.stringify(workspace, null, 2),
                        "application/json",
                      )
                    }
                  >
                    Export JSON backup
                  </button>
                  <button
                    className="secondary"
                    onClick={() =>
                      download(
                        "timeprint-events.csv",
                        csvExport(workspace.events),
                        "text/csv;charset=utf-8",
                      )
                    }
                  >
                    Export event CSV
                  </button>
                  <button className="danger" onClick={() => setDeleting(true)}>
                    Delete local data
                  </button>
                </div>
                <p className="card-footnote">
                  JSON includes corrections and categories. CSV contains original event records; it
                  does not apply timeline corrections.
                </p>
                {deleting && (
                  <div className="delete-confirm">
                    <p>
                      Delete all manual records, categories, and corrections from this device? This
                      cannot be undone.
                    </p>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await storage.clear();
                          setWorkspace(newWorkspace());
                          setDeleting(false);
                          setNotice("Local data deleted.");
                        } catch (cause) {
                          setError(message(cause));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Delete permanently
                    </button>
                    <button className="text-button" onClick={() => setDeleting(false)}>
                      Keep my data
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        )}
        <footer>
          TIME IS FINITE. YOUR DEFINITION OF A GOOD DAY IS YOURS.
          <span>timeprint. / early development</span>
        </footer>
      </main>
      {logging && (
        <div className="modal-backdrop">
          <section
            ref={modalRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-log-title"
          >
            <div className="card-header">
              <h2 id="quick-log-title">Make time visible.</h2>
              <button
                aria-label="Close quick log"
                className="text-button"
                onClick={() => setLogging(false)}
              >
                Close
              </button>
            </div>
            <p>Log a moment for {date}. Category is optional.</p>
            <form onSubmit={(event) => void quickLog(event)}>
              <div className="form-times">
                <label>
                  Start
                  <input name="start" type="time" required />
                </label>
                <label>
                  End
                  <input name="end" type="time" required />
                </label>
              </div>
              <label>
                Category
                <select name="category">
                  <option value="">Decide later</option>
                  {workspace?.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="card-footnote">
                Overlapping time is counted once. For an interval crossing midnight, log each day
                separately.
              </p>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={busy}>
                {busy ? "Saving…" : "Save time"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
