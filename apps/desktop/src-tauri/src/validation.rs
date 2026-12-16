use serde_json::Value;
use std::collections::HashSet;

fn fields(value: &Value, allowed: &[&str]) -> Result<(), String> {
    let object = value.as_object().ok_or("Expected an object")?;
    if object.len() != allowed.len() || object.keys().any(|key| !allowed.contains(&key.as_str())) {
        return Err("Unexpected or missing fields".into());
    }
    Ok(())
}
fn text<'a>(value: &'a Value, key: &str) -> Result<&'a str, String> {
    value[key].as_str().ok_or_else(|| format!("Invalid {key}"))
}
fn valid_id(value: &Value, key: &str) -> Result<(), String> {
    let id = text(value, key)?;
    let parsed = uuid::Uuid::parse_str(id).map_err(|_| format!("Invalid {key}"))?;
    if !parsed.hyphenated().to_string().eq_ignore_ascii_case(id) {
        return Err(format!("Invalid {key}"));
    }
    let bytes = id.as_bytes();
    if id != "00000000-0000-0000-0000-000000000000"
        && id != "ffffffff-ffff-ffff-ffff-ffffffffffff"
        && (!(b'1'..=b'8').contains(&bytes[14])
            || !b"89ab".contains(&bytes[19].to_ascii_lowercase()))
    {
        return Err(format!("Invalid {key}"));
    }
    Ok(())
}
fn array<'a>(value: &'a Value, key: &str, max: usize) -> Result<&'a Vec<Value>, String> {
    let result = value[key]
        .as_array()
        .ok_or_else(|| format!("Invalid {key}"))?;
    if result.len() > max {
        return Err("Record limit exceeded".into());
    }
    let mut ids = HashSet::new();
    for item in result {
        valid_id(item, "id")?;
        if !ids.insert(text(item, "id")?) {
            return Err("Duplicate ID".into());
        }
    }
    Ok(result)
}
pub fn epoch_ms(value: &str) -> Result<i64, String> {
    let bytes = value.as_bytes();
    if !value.is_ascii() || bytes.len() < 20 || bytes[10] != b'T' || bytes[17] >= b'6' {
        return Err("Invalid timestamp".into());
    }
    let offset = if value.ends_with('Z') {
        bytes.len() - 1
    } else {
        let offset = bytes.len() - 6;
        if !b"+-".contains(&bytes[offset]) || bytes[offset + 3] != b':' {
            return Err("Invalid timestamp offset".into());
        }
        offset
    };
    if offset != 19
        && (bytes[19] != b'.' || offset <= 20 || !bytes[20..offset].iter().all(u8::is_ascii_digit))
    {
        return Err("Invalid timestamp fraction".into());
    }
    chrono::DateTime::parse_from_rfc3339(value)
        .map(|date| date.timestamp_millis())
        .map_err(|_| "Invalid timestamp".into())
}
fn interval(value: &Value) -> Result<(), String> {
    let duration = epoch_ms(text(value, "end")?)? - epoch_ms(text(value, "start")?)?;
    if duration <= 0 || duration > 604_800_000 {
        return Err("Invalid interval".into());
    }
    Ok(())
}
fn integer(value: &Value) -> Option<u64> {
    value
        .as_u64()
        .filter(|number| *number <= 9_007_199_254_740_991)
}

fn event_fields(value: &Value) -> Result<(), String> {
    let required = [
        "schemaVersion",
        "id",
        "deviceId",
        "start",
        "end",
        "timezone",
        "source",
        "evidence",
        "categoryId",
        "consentRevision",
        "secondary",
    ];
    let object = value.as_object().ok_or("Expected an event")?;
    if required.iter().any(|key| !object.contains_key(*key))
        || object.keys().any(|key| {
            !required.contains(&key.as_str()) && !["appId", "confidence"].contains(&key.as_str())
        })
    {
        return Err("Unexpected or missing event fields".into());
    }
    Ok(())
}
pub fn parse_workspace(payload: &str) -> Result<Value, String> {
    if payload.len() > 20_000_000 {
        return Err("Workspace too large".into());
    }
    let mut value: Value = serde_json::from_str(payload).map_err(|_| "Invalid JSON")?;
    if !value.is_object() {
        return Err("Expected a workspace object".into());
    }
    // Match TypeScript's string trimming and default secondary flag.
    if let Some(categories) = value["categories"].as_array_mut() {
        for category in categories {
            if let Some(name) = category["name"].as_str() {
                category["name"] = Value::String(name.trim().to_owned());
            }
        }
    }
    if let Some(events) = value["events"].as_array_mut() {
        for event in events {
            if let Some(app) = event["appId"].as_str() {
                event["appId"] = Value::String(app.trim().to_owned());
            }
            if let Some(object) = event.as_object_mut() {
                object.entry("secondary").or_insert(Value::Bool(false));
            }
        }
    }
    fields(
        &value,
        &[
            "schemaVersion",
            "deviceId",
            "categories",
            "events",
            "corrections",
            "rules",
            "consent",
        ],
    )?;
    if value["schemaVersion"] != 1 {
        return Err("Unsupported schema".into());
    }
    valid_id(&value, "deviceId")?;
    fields(
        &value["consent"],
        &["capture", "sync", "allowedApps", "revision"],
    )?;
    let capture = value["consent"]["capture"]
        .as_bool()
        .ok_or("Invalid capture consent")?;
    let sync = value["consent"]["sync"]
        .as_bool()
        .ok_or("Invalid sync consent")?;
    let consent_revision =
        integer(&value["consent"]["revision"]).ok_or("Invalid consent revision")?;
    if (capture || sync) && consent_revision == 0 {
        return Err("Enabled sources require consent".into());
    }
    let apps = value["consent"]["allowedApps"]
        .as_array()
        .ok_or("Invalid allowlist")?;
    if apps.len() > 500 {
        return Err("Allowlist too large".into());
    }
    let mut allowed_apps = HashSet::new();
    for app in apps {
        let app = app.as_str().ok_or("Invalid app ID")?;
        if app.is_empty() || app.chars().count() > 120 || !allowed_apps.insert(app) {
            return Err("Invalid or duplicate app ID".into());
        }
    }
    let categories = array(&value, "categories", 200)?;
    let category_ids: HashSet<&str> = categories
        .iter()
        .map(|item| item["id"].as_str().unwrap())
        .collect();
    for item in categories {
        fields(item, &["id", "name", "color"])?;
        let name = text(item, "name")?;
        if name.trim().is_empty() || name.chars().count() > 60 {
            return Err("Invalid category name".into());
        }
        let color = text(item, "color")?;
        if color.len() != 7
            || !color.starts_with('#')
            || !color[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
        {
            return Err("Invalid colour".into());
        }
    }
    let mut timezone_cache = HashSet::new();
    for key in ["events", "corrections"] {
        let mut revisions = HashSet::new();
        for item in array(&value, key, 50_000)? {
            interval(item)?;
            if !item["categoryId"].is_null() && !category_ids.contains(text(item, "categoryId")?) {
                return Err("Unknown category".into());
            }
            if key == "events" {
                event_fields(item)?;
                if item["schemaVersion"] != 1
                    || item["deviceId"] != value["deviceId"]
                    || item["secondary"].as_bool().is_none()
                {
                    return Err("Invalid event".into());
                }
                let source = text(item, "source")?;
                let evidence = text(item, "evidence")?;
                if !["manual", "desktop", "browser", "calendar", "health"].contains(&source)
                    || !["confirmed", "observed", "planned", "estimated"].contains(&evidence)
                {
                    return Err("Invalid source or evidence".into());
                }
                let revision =
                    integer(&item["consentRevision"]).ok_or("Invalid consent revision")?;
                if revision > consent_revision || (source != "manual" && revision == 0) {
                    return Err("Invalid event consent revision".into());
                }
                if source == "manual" && (evidence != "confirmed" || item.get("appId").is_some()) {
                    return Err("Invalid manual event".into());
                }
                if source == "desktop" && (evidence != "observed" || item.get("appId").is_none()) {
                    return Err("Desktop observations require an app".into());
                }
                if let Some(app) = item.get("appId") {
                    let app = app.as_str().ok_or("Invalid app ID")?;
                    if app.is_empty() || app.chars().count() > 120 || !allowed_apps.contains(app) {
                        return Err("App is outside the allowlist".into());
                    }
                }
                if let Some(confidence) = item.get("confidence") {
                    let score = confidence.as_f64().ok_or("Invalid confidence")?;
                    if !score.is_finite() || !(0.0..=1.0).contains(&score) {
                        return Err("Invalid confidence".into());
                    }
                }
                let timezone = text(item, "timezone")?;
                if timezone.len() > 100 {
                    return Err("Invalid timezone".into());
                }
                if !timezone_cache.contains(timezone) {
                    if !chrono_tz::TZ_VARIANTS
                        .iter()
                        .any(|zone| zone.name().eq_ignore_ascii_case(timezone))
                    {
                        return Err("Invalid timezone".into());
                    }
                    timezone_cache.insert(timezone);
                }
            } else {
                fields(
                    item,
                    &["id", "start", "end", "operation", "categoryId", "revision"],
                )?;
                let operation = text(item, "operation")?;
                if !["classify", "suppress"].contains(&operation) {
                    return Err("Invalid correction".into());
                }
                if operation == "suppress" && !item["categoryId"].is_null() {
                    return Err("Suppression cannot assign a category".into());
                }
                let revision = integer(&item["revision"]).ok_or("Invalid revision")?;
                if revision == 0 || !revisions.insert(revision) {
                    return Err("Invalid revision".into());
                }
            }
        }
    }
    for rule in array(&value, "rules", 1000)? {
        fields(
            rule,
            &["id", "appId", "categoryId", "effectiveFrom", "revision"],
        )?;
        if !category_ids.contains(text(rule, "categoryId")?)
            || !allowed_apps.contains(text(rule, "appId")?)
        {
            return Err("Invalid mapping reference".into());
        }
        if integer(&rule["revision"]).unwrap_or(0) == 0 {
            return Err("Invalid mapping revision".into());
        }
        epoch_ms(text(rule, "effectiveFrom")?)?;
    }
    Ok(value)
}
