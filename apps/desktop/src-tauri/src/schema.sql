CREATE TABLE store_clock (
    id INTEGER PRIMARY KEY CHECK(id=1),
    revision INTEGER NOT NULL CHECK(revision >= 0)
);
INSERT INTO store_clock(id,revision) VALUES(1,0);
CREATE TABLE app_state (
    id INTEGER PRIMARY KEY CHECK(id=1),
    device_id TEXT NOT NULL UNIQUE,
    schema_version INTEGER NOT NULL CHECK(schema_version=1)
);
CREATE TABLE consent (
    id INTEGER PRIMARY KEY REFERENCES app_state(id) ON DELETE CASCADE CHECK(id=1),
    capture INTEGER NOT NULL CHECK(capture IN (0,1)),
    sync INTEGER NOT NULL CHECK(sync IN (0,1)),
    revision INTEGER NOT NULL CHECK(revision >= 0)
);
CREATE TABLE allowed_apps (
    app_id TEXT PRIMARY KEY,
    ordinal INTEGER NOT NULL
);
CREATE TABLE categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    ordinal INTEGER NOT NULL
);
CREATE TABLE events (
    id TEXT PRIMARY KEY,
    device_id TEXT NOT NULL REFERENCES app_state(device_id),
    start TEXT NOT NULL,
    end TEXT NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL CHECK(end_ms > start_ms AND end_ms-start_ms <= 604800000),
    timezone TEXT NOT NULL,
    source TEXT NOT NULL CHECK(source IN ('manual','desktop','browser','calendar','health')),
    evidence TEXT NOT NULL CHECK(evidence IN ('observed','confirmed','planned','estimated')),
    category_id TEXT REFERENCES categories(id),
    app_id TEXT REFERENCES allowed_apps(app_id) DEFERRABLE INITIALLY DEFERRED,
    consent_revision INTEGER NOT NULL CHECK(consent_revision >= 0),
    confidence REAL CHECK(confidence >= 0 AND confidence <= 1),
    secondary INTEGER NOT NULL CHECK(secondary IN (0,1)),
    ordinal INTEGER NOT NULL
);
CREATE INDEX events_by_range ON events(start_ms, end_ms);
CREATE INDEX events_by_app ON events(app_id, start_ms);
CREATE TABLE corrections (
    id TEXT PRIMARY KEY,
    start TEXT NOT NULL,
    end TEXT NOT NULL,
    operation TEXT NOT NULL CHECK(operation IN ('classify','suppress')),
    category_id TEXT REFERENCES categories(id),
    revision INTEGER NOT NULL UNIQUE CHECK(revision > 0),
    ordinal INTEGER NOT NULL,
    CHECK(operation != 'suppress' OR category_id IS NULL)
);
CREATE TABLE rules (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL REFERENCES allowed_apps(app_id) DEFERRABLE INITIALLY DEFERRED,
    category_id TEXT NOT NULL REFERENCES categories(id),
    effective_from TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision > 0),
    ordinal INTEGER NOT NULL
);
CREATE INDEX rules_by_app ON rules(app_id, effective_from);
CREATE TABLE outbox (
    device_id TEXT NOT NULL REFERENCES app_state(device_id),
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    payload TEXT NOT NULL CHECK(json_valid(payload)),
    owner_id TEXT,
    device_generation INTEGER,
    state TEXT NOT NULL DEFAULT 'awaiting_import' CHECK(state IN ('awaiting_import','pending','acked')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
    next_attempt_ms INTEGER NOT NULL DEFAULT 0 CHECK(next_attempt_ms >= 0),
    PRIMARY KEY(device_id,event_id),
    CHECK((state='awaiting_import' AND owner_id IS NULL AND device_generation IS NULL)
       OR (state IN ('pending','acked') AND owner_id IS NOT NULL AND device_generation > 0))
);
CREATE INDEX outbox_due ON outbox(owner_id, device_generation, state, next_attempt_ms);
