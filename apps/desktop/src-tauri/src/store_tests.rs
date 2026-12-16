use crate::store::Store;
use crate::validation::parse_workspace;
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use std::path::PathBuf;

struct Database {
    directory: PathBuf,
    path: PathBuf,
}
impl Database {
    fn new() -> Self {
        let root = std::env::temp_dir().join(format!(
            "timeprint-store-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir(&root).unwrap();
        Self {
            path: root.join("test.db"),
            directory: root,
        }
    }
}
impl Drop for Database {
    fn drop(&mut self) {
        // Resolve and verify the precise test directory before recursive cleanup.
        if let (Ok(root), Ok(directory)) = (
            std::env::temp_dir().canonicalize(),
            self.directory.canonicalize(),
        ) {
            if directory.parent() == Some(root.as_path())
                && directory
                    .file_name()
                    .is_some_and(|name| name.to_string_lossy().starts_with("timeprint-store-test-"))
            {
                let _ = std::fs::remove_dir_all(directory);
            }
        }
    }
}
fn corpus() -> Value {
    serde_json::from_str(include_str!(
        "../../../../packages/test-fixtures/workspace-cases.json"
    ))
    .unwrap()
}
fn workspace() -> Value {
    corpus()["base"].clone()
}
fn patch(workspace: &mut Value, change: &Value) {
    let path = change["path"].as_array().unwrap();
    let mut cursor = workspace;
    for part in &path[..path.len() - 1] {
        cursor = if let Some(index) = part.as_u64() {
            &mut cursor[index as usize]
        } else {
            &mut cursor[part.as_str().unwrap()]
        };
    }
    let last = path.last().unwrap();
    if let Some(index) = last.as_u64() {
        cursor[index as usize] = change["value"].clone();
    } else {
        cursor[last.as_str().unwrap()] = change["value"].clone();
    }
}

#[test]
fn native_and_typescript_share_workspace_acceptance_cases() {
    let corpus = corpus();
    for case in corpus["cases"].as_array().unwrap() {
        let mut value = corpus["base"].clone();
        for change in case["patches"].as_array().unwrap() {
            patch(&mut value, change);
        }
        assert_eq!(
            parse_workspace(&value.to_string()).is_ok(),
            case["valid"].as_bool().unwrap(),
            "case {}",
            case["name"]
        );
    }
    for invalid in ["true", "null", "[]", "{}", "not json"] {
        assert!(parse_workspace(invalid).is_err());
    }
}

#[test]
fn snapshot_migrates_once_and_survives_restart() {
    let database = Database::new();
    let initial = workspace();
    {
        let connection = Connection::open(&database.path).unwrap();
        connection.execute_batch("CREATE TABLE workspace(id INTEGER PRIMARY KEY,payload TEXT NOT NULL); PRAGMA user_version=1;").unwrap();
        connection
            .execute(
                "INSERT INTO workspace VALUES(1,?1)",
                params![initial.to_string()],
            )
            .unwrap();
    }
    for _ in 0..2 {
        let store = Store::open(&database.path).unwrap();
        assert_eq!(
            serde_json::from_str::<Value>(&store.load().unwrap().unwrap()).unwrap(),
            initial
        );
    }
    let connection = Connection::open(&database.path).unwrap();
    assert_eq!(
        connection
            .query_row::<String, _, _>("PRAGMA journal_mode", [], |row| row.get(0))
            .unwrap(),
        "wal"
    );
    assert_eq!(
        connection
            .query_row::<i64, _, _>("PRAGMA user_version", [], |row| row.get(0))
            .unwrap(),
        2
    );
    assert_eq!(
        connection
            .query_row::<i64, _, _>(
                "SELECT count(*) FROM sqlite_master WHERE name='workspace'",
                [],
                |row| row.get(0)
            )
            .unwrap(),
        0
    );
    assert_eq!(
        connection
            .query_row::<i64, _, _>("SELECT count(*) FROM events", [], |row| row.get(0))
            .unwrap(),
        1
    );
}

#[test]
fn invalid_legacy_snapshot_is_preserved_and_not_marked_migrated() {
    let database = Database::new();
    {
        let connection = Connection::open(&database.path).unwrap();
        connection.execute_batch("CREATE TABLE workspace(id INTEGER PRIMARY KEY,payload TEXT); INSERT INTO workspace VALUES(1,'broken'); PRAGMA user_version=1;").unwrap();
    }
    assert!(Store::open(&database.path).is_err());
    let connection = Connection::open(&database.path).unwrap();
    assert_eq!(
        connection
            .query_row::<String, _, _>("SELECT payload FROM workspace", [], |row| row.get(0))
            .unwrap(),
        "broken"
    );
    assert_eq!(
        connection
            .query_row::<i64, _, _>("PRAGMA user_version", [], |row| row.get(0))
            .unwrap(),
        1
    );
}

#[test]
fn captured_records_and_rules_require_current_consent() {
    let database = Database::new();
    let mut store = Store::open(&database.path).unwrap();
    let mut value = workspace();
    store
        .save(&value.to_string(), store.revision().unwrap())
        .unwrap();
    let mut observed = value["events"][0].clone();
    observed["id"] = json!("00000000-0000-4000-8000-000000000009");
    observed["source"] = json!("desktop");
    observed["evidence"] = json!("observed");
    observed["appId"] = json!("editor.exe");
    observed["consentRevision"] = json!(1);
    observed["confidence"] = json!(0.6);
    value["events"].as_array_mut().unwrap().push(observed);
    assert!(store
        .save(&value.to_string(), store.revision().unwrap())
        .is_err());
    value["consent"] =
        json!({"capture":true,"sync":false,"revision":1,"allowedApps":["editor.exe"]});
    value["rules"] = json!([{"id":"00000000-0000-4000-8000-000000000008","appId":"editor.exe","categoryId":value["categories"][0]["id"],"effectiveFrom":"2026-12-11T00:00:00Z","revision":1}]);
    store
        .save(&value.to_string(), store.revision().unwrap())
        .unwrap();
    let loaded: Value = serde_json::from_str(&store.load().unwrap().unwrap()).unwrap();
    assert_eq!(loaded["events"].as_array().unwrap().len(), 2);
    assert_eq!(loaded["events"][1]["confidence"], json!(0.6));
    assert_eq!(loaded["rules"], value["rules"]);
    value["consent"]["capture"] = json!(false);
    assert!(store
        .save(&value.to_string(), store.revision().unwrap())
        .is_err()); // Consent change cannot reuse a revision.
    value["consent"]["revision"] = json!(2);
    store
        .save(&value.to_string(), store.revision().unwrap())
        .unwrap(); // Historical observations remain valid after pause.
    let mut new_event = value["events"][1].clone();
    new_event["id"] = json!("00000000-0000-4000-8000-000000000007");
    new_event["consentRevision"] = json!(2);
    value["events"].as_array_mut().unwrap().push(new_event);
    assert!(store
        .save(&value.to_string(), store.revision().unwrap())
        .is_err());
}

#[test]
fn batch_and_outbox_are_atomic_idempotent_and_survive_restart() {
    let database = Database::new();
    let mut value = workspace();
    value["consent"] = json!({"capture":false,"sync":true,"revision":1,"allowedApps":[]});
    value["events"][0]["confidence"] = json!(1);
    {
        let mut store = Store::open(&database.path).unwrap();
        store
            .save(&value.to_string(), store.revision().unwrap())
            .unwrap();
        store
            .save(&value.to_string(), store.revision().unwrap())
            .unwrap(); // Confidence REAL roundtrip must not conflict.
    }
    let connection = Connection::open(&database.path).unwrap();
    assert_eq!(
        connection
            .query_row::<i64, _, _>("SELECT count(*) FROM outbox", [], |row| row.get(0))
            .unwrap(),
        1
    );
    assert_eq!(
        connection
            .query_row::<i64, _, _>(
                "SELECT count(*) FROM outbox WHERE owner_id IS NULL AND state='awaiting_import'",
                [],
                |row| row.get(0)
            )
            .unwrap(),
        1
    );
    connection.execute_batch("CREATE TRIGGER test_disk_failure BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT,'simulated storage failure'); END;").unwrap();
    let mut next = value["events"][0].clone();
    next["id"] = json!("00000000-0000-4000-8000-000000000009");
    value["events"].as_array_mut().unwrap().push(next);
    let mut store = Store::open(&database.path).unwrap();
    assert!(store
        .save(&value.to_string(), store.revision().unwrap())
        .is_err());
    assert_eq!(
        connection
            .query_row::<i64, _, _>("SELECT count(*) FROM events", [], |row| row.get(0))
            .unwrap(),
        1
    );
    assert_eq!(
        connection
            .query_row::<i64, _, _>("SELECT count(*) FROM outbox", [], |row| row.get(0))
            .unwrap(),
        1
    );
    connection
        .execute_batch("DROP TRIGGER test_disk_failure;")
        .unwrap();
    value["consent"]["sync"] = json!(false);
    value["consent"]["revision"] = json!(2);
    value["events"].as_array_mut().unwrap().pop();
    store
        .save(&value.to_string(), store.revision().unwrap())
        .unwrap();
    assert_eq!(
        connection
            .query_row::<i64, _, _>("SELECT count(*) FROM outbox", [], |row| row.get(0))
            .unwrap(),
        0
    );
}

#[test]
fn deletion_clears_all_rows_and_wal_and_does_not_reappear_after_restart() {
    let database = Database::new();
    {
        let mut store = Store::open(&database.path).unwrap();
        store
            .save(&workspace().to_string(), store.revision().unwrap())
            .unwrap();
        store.clear(store.revision().unwrap()).unwrap();
        assert!(store.load().unwrap().is_none());
        let wal = PathBuf::from(format!("{}-wal", database.path.display()));
        assert!(!wal.exists() || wal.metadata().unwrap().len() == 0);
    }
    let store = Store::open(&database.path).unwrap();
    assert!(store.load().unwrap().is_none());
}

#[test]
fn future_database_versions_are_not_downgraded() {
    let database = Database::new();
    let connection = Connection::open(&database.path).unwrap();
    connection.pragma_update(None, "user_version", 99).unwrap();
    assert!(Store::open(&database.path).is_err());
    assert_eq!(
        connection
            .query_row::<i64, _, _>("PRAGMA user_version", [], |row| row.get(0))
            .unwrap(),
        99
    );
}

#[test]
fn stale_window_cannot_overwrite_new_data_or_resurrect_deleted_records() {
    let database = Database::new();
    let mut first = Store::open(&database.path).unwrap();
    let mut second = Store::open(&database.path).unwrap();
    let first_revision = first.snapshot().unwrap().revision;
    let second_revision = second.snapshot().unwrap().revision;
    let value = workspace();
    let written = first.save(&value.to_string(), first_revision).unwrap();
    assert!(second.save(&value.to_string(), second_revision).is_err());
    first.clear(written).unwrap();
    assert!(second.save(&value.to_string(), written).is_err());
    assert!(second.load().unwrap().is_none());
    assert!(second.snapshot().unwrap().revision > written);
}

#[test]
fn batched_observations_retain_integer_millisecond_boundaries() {
    let database = Database::new();
    let mut store = Store::open(&database.path).unwrap();
    let mut value = workspace();
    let event = value["events"][0].clone();
    value["events"] = json!((0..2000)
        .map(|index| {
            let mut event = event.clone();
            event["id"] = json!(format!("10000000-0000-4000-8000-{index:012}"));
            event["start"] = json!("2026-12-11T09:00:00.0009Z");
            event["end"] = json!("2026-12-11T09:00:00.0012Z");
            event
        })
        .collect::<Vec<_>>());
    store
        .save(&value.to_string(), store.revision().unwrap())
        .unwrap();
    let connection = Connection::open(&database.path).unwrap();
    assert_eq!(
        connection
            .query_row::<i64, _, _>(
                "SELECT count(*) FROM events WHERE end_ms-start_ms=1",
                [],
                |row| row.get(0)
            )
            .unwrap(),
        2000
    );
}
