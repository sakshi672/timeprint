use crate::validation::{epoch_ms, parse_workspace};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

const VERSION: i64 = 2;
pub struct Store {
    connection: Connection,
}
#[derive(serde::Serialize)]
pub struct Snapshot {
    pub payload: Option<String>,
    pub revision: u64,
}

fn error(cause: impl std::fmt::Display) -> String {
    // Do not put record contents or SQL parameters in renderer-visible errors.
    format!("Local store operation failed: {cause}")
}

impl Store {
    pub fn open(path: &Path) -> Result<Self, String> {
        let mut connection = Connection::open(path).map_err(error)?;
        connection
            .busy_timeout(Duration::from_secs(5))
            .map_err(error)?;
        let version: i64 = connection
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .map_err(error)?;
        if version > VERSION {
            return Err("Database was created by a newer TimePrint version".into());
        }
        connection.execute_batch("PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;").map_err(error)?;
        if version < VERSION {
            let legacy: bool = connection.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace')", [], |row| row.get(0)).map_err(error)?;
            if version == 1 && !legacy {
                return Err("Legacy workspace table is missing".into());
            }
            let snapshot = if legacy {
                let payload: Option<String> = connection
                    .query_row("SELECT payload FROM workspace WHERE id=1", [], |row| {
                        row.get(0)
                    })
                    .optional()
                    .map_err(error)?;
                payload
                    .map(|payload| parse_workspace(&payload))
                    .transpose()?
            } else {
                None
            };
            let transaction = connection
                .transaction_with_behavior(TransactionBehavior::Immediate)
                .map_err(error)?;
            transaction
                .execute_batch(include_str!("schema.sql"))
                .map_err(error)?;
            if let Some(workspace) = snapshot {
                write_workspace(&transaction, &workspace, &[])?;
            }
            if legacy {
                transaction
                    .execute_batch("DROP TABLE workspace;")
                    .map_err(error)?;
            }
            transaction
                .pragma_update(None, "user_version", VERSION)
                .map_err(error)?;
            transaction.commit().map_err(error)?;
            checkpoint(&connection)?;
        }
        Ok(Self { connection })
    }

    pub fn load(&self) -> Result<Option<String>, String> {
        let workspace = read_workspace(&self.connection)?;
        workspace
            .map(|workspace| {
                let valid = parse_workspace(&workspace.to_string())?;
                serde_json::to_string(&valid).map_err(error)
            })
            .transpose()
    }

    pub fn revision(&self) -> Result<u64, String> {
        read_revision(&self.connection)
    }

    pub fn snapshot(&self) -> Result<Snapshot, String> {
        let transaction = self.connection.unchecked_transaction().map_err(error)?;
        let payload = self.load()?;
        let revision = self.revision()?;
        transaction.commit().map_err(error)?;
        Ok(Snapshot { payload, revision })
    }

    pub fn save(&mut self, payload: &str, expected_revision: u64) -> Result<u64, String> {
        let workspace = parse_workspace(payload)?;
        let transaction = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(error)?;
        require_revision(&transaction, expected_revision)?;
        let old = read_workspace(&transaction)?;
        if let Some(old) = &old {
            if old["deviceId"] != workspace["deviceId"] {
                return Err("Clear local data before changing the workspace device".into());
            }
            let old_revision = old["consent"]["revision"]
                .as_u64()
                .ok_or("Invalid stored consent")?;
            let revision = workspace["consent"]["revision"]
                .as_u64()
                .ok_or("Invalid consent")?;
            if revision < old_revision
                || (old["consent"] != workspace["consent"] && revision <= old_revision)
            {
                return Err("Consent changes require a newer revision".into());
            }
        }
        let existing: HashMap<&str, &Value> = old
            .as_ref()
            .and_then(|old| old["events"].as_array())
            .into_iter()
            .flatten()
            .map(|event| (event["id"].as_str().unwrap(), event))
            .collect();
        let mut queued = Vec::new();
        for event in workspace["events"].as_array().unwrap() {
            if let Some(previous) = existing.get(event["id"].as_str().unwrap()) {
                if !same_event(previous, event) {
                    return Err("Event IDs are immutable; use a correction".into());
                }
            } else {
                if event["source"] != "manual"
                    && (workspace["consent"]["capture"] != true
                        || event["consentRevision"] != workspace["consent"]["revision"])
                {
                    return Err("New observations require current capture consent".into());
                }
                if workspace["consent"]["sync"] == true {
                    queued.push(event);
                }
            }
        }
        write_workspace(&transaction, &workspace, &queued)?;
        transaction
            .execute("UPDATE store_clock SET revision=revision+1 WHERE id=1", [])
            .map_err(error)?;
        transaction.commit().map_err(error)?;
        Ok(expected_revision + 1)
    }

    pub fn clear(&mut self, expected_revision: u64) -> Result<u64, String> {
        let transaction = self
            .connection
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(error)?;
        require_revision(&transaction, expected_revision)?;
        transaction.execute_batch("DELETE FROM outbox; DELETE FROM rules; DELETE FROM corrections; DELETE FROM events; DELETE FROM allowed_apps; DELETE FROM categories; DELETE FROM consent; DELETE FROM app_state;").map_err(error)?;
        transaction
            .execute("UPDATE store_clock SET revision=revision+1 WHERE id=1", [])
            .map_err(error)?;
        transaction.commit().map_err(error)?;
        checkpoint(&self.connection)?;
        Ok(expected_revision + 1)
    }
}

fn read_revision(connection: &Connection) -> Result<u64, String> {
    connection
        .query_row("SELECT revision FROM store_clock WHERE id=1", [], |row| {
            row.get(0)
        })
        .map_err(error)
}
fn require_revision(connection: &Connection, expected: u64) -> Result<(), String> {
    if expected >= 9_007_199_254_740_991 || read_revision(connection)? != expected {
        return Err("Local data changed in another window. Reload before saving.".into());
    }
    Ok(())
}

fn checkpoint(connection: &Connection) -> Result<(), String> {
    let busy: i64 = connection
        .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| row.get(0))
        .map_err(error)?;
    if busy != 0 {
        return Err("Local changes committed; WAL cleanup awaits another reader closing".into());
    }
    Ok(())
}

fn same_event(a: &Value, b: &Value) -> bool {
    let mut a = a.clone();
    let mut b = b.clone();
    let confidence_a = a.as_object_mut().unwrap().remove("confidence");
    let confidence_b = b.as_object_mut().unwrap().remove("confidence");
    a == b
        && confidence_a.as_ref().and_then(Value::as_f64)
            == confidence_b.as_ref().and_then(Value::as_f64)
}

fn records(connection: &Connection, query: &str) -> Result<Vec<Value>, String> {
    let mut statement = connection.prepare(query).map_err(error)?;
    let rows = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(error)?;
    rows.map(|row| serde_json::from_str(&row.map_err(error)?).map_err(error))
        .collect()
}

fn read_workspace(connection: &Connection) -> Result<Option<Value>, String> {
    let device: Option<String> = connection
        .query_row("SELECT device_id FROM app_state WHERE id=1", [], |row| {
            row.get(0)
        })
        .optional()
        .map_err(error)?;
    let Some(device) = device else {
        return Ok(None);
    };
    let consent: (bool, bool, u64) = connection
        .query_row(
            "SELECT capture,sync,revision FROM consent WHERE id=1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(error)?;
    let allowed_apps = records(
        connection,
        "SELECT json_quote(app_id) FROM allowed_apps ORDER BY ordinal",
    )?;
    let categories = records(
        connection,
        "SELECT json_object('id',id,'name',name,'color',color) FROM categories ORDER BY ordinal,id",
    )?;
    let events = records(connection, "SELECT json_patch(json_patch(json_object('schemaVersion',1,'id',id,'deviceId',device_id,'start',start,'end',end,'timezone',timezone,'source',source,'evidence',evidence,'categoryId',category_id,'consentRevision',consent_revision,'secondary',json(CASE secondary WHEN 1 THEN 'true' ELSE 'false' END)),CASE WHEN app_id IS NULL THEN '{}' ELSE json_object('appId',app_id) END),CASE WHEN confidence IS NULL THEN '{}' ELSE json_object('confidence',confidence) END) FROM events ORDER BY ordinal,id")?;
    let corrections = records(connection, "SELECT json_object('id',id,'start',start,'end',end,'operation',operation,'categoryId',category_id,'revision',revision) FROM corrections ORDER BY ordinal,id")?;
    let rules = records(connection, "SELECT json_object('id',id,'appId',app_id,'categoryId',category_id,'effectiveFrom',effective_from,'revision',revision) FROM rules ORDER BY ordinal,id")?;
    Ok(Some(
        json!({"schemaVersion":1,"deviceId":device,"categories":categories,"events":events,"corrections":corrections,"rules":rules,"consent":{"capture":consent.0,"sync":consent.1,"revision":consent.2,"allowedApps":allowed_apps}}),
    ))
}

fn write_workspace(
    connection: &Connection,
    workspace: &Value,
    queued: &[&Value],
) -> Result<(), String> {
    let mut timed_events = workspace["events"].clone();
    for event in timed_events.as_array_mut().unwrap() {
        event["_startMs"] = json!(epoch_ms(event["start"].as_str().unwrap())?);
        event["_endMs"] = json!(epoch_ms(event["end"].as_str().unwrap())?);
    }
    connection.execute("INSERT INTO app_state(id,device_id,schema_version) VALUES(1,?1,1) ON CONFLICT(id) DO UPDATE SET device_id=excluded.device_id", params![workspace["deviceId"].as_str()]).map_err(error)?;
    let consent = &workspace["consent"];
    connection.execute("INSERT INTO consent(id,capture,sync,revision) VALUES(1,?1,?2,?3) ON CONFLICT(id) DO UPDATE SET capture=excluded.capture,sync=excluded.sync,revision=excluded.revision", params![consent["capture"].as_bool(),consent["sync"].as_bool(),consent["revision"].as_u64()]).map_err(error)?;
    connection
        .execute("DELETE FROM allowed_apps", [])
        .map_err(error)?;
    connection
        .execute(
            "INSERT INTO allowed_apps(app_id,ordinal) SELECT value,key FROM json_each(?1)",
            params![consent["allowedApps"].to_string()],
        )
        .map_err(error)?;
    connection.execute("INSERT INTO categories(id,name,color,ordinal) SELECT json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.color'),key FROM json_each(?1) WHERE 1 ON CONFLICT(id) DO UPDATE SET name=excluded.name,color=excluded.color,ordinal=excluded.ordinal", params![workspace["categories"].to_string()]).map_err(error)?;
    connection.execute("DELETE FROM rules", []).map_err(error)?;
    connection
        .execute("DELETE FROM corrections", [])
        .map_err(error)?;
    connection.execute("DELETE FROM events WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?1))", params![workspace["events"].to_string()]).map_err(error)?;
    // One prepared insert per collection, in the caller's transaction; no per-event commits.
    connection.execute("INSERT INTO events(id,device_id,start,end,start_ms,end_ms,timezone,source,evidence,category_id,app_id,consent_revision,confidence,secondary,ordinal) SELECT json_extract(value,'$.id'),json_extract(value,'$.deviceId'),json_extract(value,'$.start'),json_extract(value,'$.end'),json_extract(value,'$._startMs'),json_extract(value,'$._endMs'),json_extract(value,'$.timezone'),json_extract(value,'$.source'),json_extract(value,'$.evidence'),json_extract(value,'$.categoryId'),json_extract(value,'$.appId'),json_extract(value,'$.consentRevision'),json_extract(value,'$.confidence'),json_extract(value,'$.secondary'),key FROM json_each(?1) WHERE 1 ON CONFLICT(id) DO UPDATE SET ordinal=excluded.ordinal", params![timed_events.to_string()]).map_err(error)?;
    connection.execute("INSERT INTO corrections(id,start,end,operation,category_id,revision,ordinal) SELECT json_extract(value,'$.id'),json_extract(value,'$.start'),json_extract(value,'$.end'),json_extract(value,'$.operation'),json_extract(value,'$.categoryId'),json_extract(value,'$.revision'),key FROM json_each(?1)", params![workspace["corrections"].to_string()]).map_err(error)?;
    connection.execute("INSERT INTO rules(id,app_id,category_id,effective_from,revision,ordinal) SELECT json_extract(value,'$.id'),json_extract(value,'$.appId'),json_extract(value,'$.categoryId'),json_extract(value,'$.effectiveFrom'),json_extract(value,'$.revision'),key FROM json_each(?1)", params![workspace["rules"].to_string()]).map_err(error)?;
    connection.execute("DELETE FROM categories WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?1))", params![workspace["categories"].to_string()]).map_err(error)?;
    if consent["sync"] != true {
        connection
            .execute("DELETE FROM outbox", [])
            .map_err(error)?;
    }
    for event in queued {
        // No anonymous event becomes uploadable. Explicit account-bound import is future sync work.
        connection.execute("INSERT INTO outbox(device_id,event_id,payload) VALUES(?1,?2,?3) ON CONFLICT(device_id,event_id) DO NOTHING", params![workspace["deviceId"].as_str(),event["id"].as_str(),event.to_string()]).map_err(error)?;
    }
    Ok(())
}
