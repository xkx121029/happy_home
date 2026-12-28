use crate::db::{exec_sql, get_settings, get_str, query_one, query_rows, settings_str, SqlVal};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::{ROLE_ADMIN_ONLY, ROLE_ANY, ROLE_CONTENT};
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{JsonBody, P};
use crate::plugins as runtime;
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/plugins", P), get(list_plugins).post(install_plugin))
        .route(&format!("{}/plugins/market", P), get(market))
        .route(&format!("{}/plugins/comment-captcha/challenge", P), get(captcha_challenge))
        .route(&format!("{}/plugins/{{id}}/actions/{{actionId}}", P), post(run_plugin_action))
        .route(&format!("{}/plugins/{{id}}", P), get(get_plugin).put(update_plugin).delete(uninstall_plugin))
}

fn installed_rows(db: &rusqlite::Connection) -> Vec<Map<String, Value>> {
    query_rows(db, "SELECT * FROM plugins ORDER BY installed_at DESC", &[]).unwrap_or_default()
}

fn find_row(db: &rusqlite::Connection, id: &str) -> Option<Map<String, Value>> {
    query_one(db, "SELECT * FROM plugins WHERE id = ?", &[SqlVal::text(id)]).ok().flatten()
}

fn merge_row(db: &rusqlite::Connection, row: &Map<String, Value>) -> Value {
    let id = get_str(row, "id").unwrap_or_default();
    let meta = runtime::catalog_by_id(&id);
    let mut merged = match meta {
        Some(m) => runtime::to_catalog_item(m).as_object().cloned().unwrap_or_default(),
        None => {
            let mut m = Map::new();
            m.insert("id".to_string(), json!(id));
            m.insert("name".to_string(), json!(get_str(row, "name").unwrap_or_default()));
            m.insert("settings".to_string(), json!([]));
            m.insert("actions".to_string(), json!([]));
            m
        }
    };
    merged.insert("version".to_string(), json!(meta.map(|m| m["version"].clone()).unwrap_or_else(|| json!(get_str(row, "version").unwrap_or_default()))));
    merged.insert("installedVersion".to_string(), json!(get_str(row, "version").unwrap_or_default()));
    merged.insert("installed".to_string(), json!(true));
    merged.insert("enabled".to_string(), json!(row.get("enabled").and_then(|v| v.as_i64()) == Some(1)));
    merged.insert("installedAt".to_string(), json!(get_str(row, "installed_at").unwrap_or_default()));
    merged.insert("updatedAt".to_string(), json!(get_str(row, "updated_at").unwrap_or_default()));
    merged.insert("config".to_string(), json!(runtime::read_config_with_defaults(db, &id)));
    merged.insert("known".to_string(), json!(meta.is_some()));
    Value::Object(merged)
}

async fn list_plugins(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "plugins:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let is_public = ident.is_public();
    let rows: Vec<Map<String, Value>> = installed_rows(&db).into_iter()
        .filter(|row| {
            if !is_public { return true; }
            if row.get("enabled").and_then(|v| v.as_i64()) != Some(1) { return false; }
            let id = get_str(row, "id").unwrap_or_default();
            runtime::catalog_by_id(&id)
                .and_then(|m| m.get("surfaces"))
                .and_then(|v| v.as_array())
                .map(|arr| arr.iter().any(|s| s.as_str() == Some("public")))
                .unwrap_or(false)
        })
        .collect();
    let data: Vec<Value> = rows.iter().map(|row| {
        let merged = merge_row(&db, row);
        if !is_public {
            return merged;
        }
        json!({
            "id": merged["id"],
            "name": merged["name"],
            "version": merged["version"],
            "enabled": true,
            "config": merged["config"],
        })
    }).collect();
    let count = data.len();
    let mut payload = json!({ "data": data, "count": count });
    if !is_public {
        payload["categories"] = runtime::catalog_categories().clone();
    }
    ok(payload)
}

async fn market(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let source_url = {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "plugins:read", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
            return resp;
        }
        let settings = get_settings(&db);
        settings_str(&settings, "pluginMarketSource").unwrap_or("").trim().to_string()
    };
    let (status, message, remote_plugins) = runtime::load_remote_catalog(&state, &source_url).await;

    let db = state.db.lock().unwrap();
    let rows = installed_rows(&db);
    let installed_by_id: HashMap<String, Map<String, Value>> = rows.into_iter()
        .filter_map(|r| get_str(&r, "id").map(|id| (id, r)))
        .collect();
    let remote_by_id: HashMap<String, Value> = remote_plugins.iter()
        .filter_map(|p| p.get("id").and_then(|v| v.as_str()).map(|id| (id.to_string(), p.clone())))
        .collect();

    let builtin: Vec<Value> = runtime::catalog_plugins().iter().map(|plugin| {
        let mut item = runtime::to_catalog_item(plugin).as_object().cloned().unwrap_or_default();
        let id = plugin["id"].as_str().unwrap_or("");
        let row = installed_by_id.get(id);
        let remote = remote_by_id.get(id);
        let enabled = row.and_then(|r| r.get("enabled").and_then(|v| v.as_i64())) == Some(1);
        let installed_version = row.and_then(|r| get_str(r, "version"));
        let latest_version = remote.and_then(|r| r.get("version").and_then(|v| v.as_str()));
        let update_available = match (&installed_version, latest_version) {
            (Some(cur), Some(lat)) => runtime::is_newer_version(lat, cur),
            _ => false,
        };
        item.insert("installable".to_string(), json!(true));
        item.insert("installed".to_string(), json!(row.is_some()));
        item.insert("enabled".to_string(), json!(enabled));
        item.insert("installedVersion".to_string(), json!(installed_version));
        item.insert("updateAvailable".to_string(), json!(update_available));
        item.insert("latestVersion".to_string(), json!(latest_version));
        Value::Object(item)
    }).collect();

    let extra: Vec<Value> = remote_plugins.iter()
        .filter(|item| item.get("id").and_then(|v| v.as_str()).map(|id| runtime::catalog_by_id(id).is_none()).unwrap_or(false))
        .map(|item| {
            let mut m = item.as_object().cloned().unwrap_or_default();
            for (k, v) in [
                ("surfaces", json!([])), ("server", json!(false)), ("tags", json!([])),
                ("settings", json!([])), ("actions", json!([])), ("installable", json!(false)),
                ("installed", json!(false)), ("enabled", json!(false)),
            ] {
                m.insert(k.to_string(), v);
            }
            Value::Object(m)
        })
        .collect();

    let all_plugins = [builtin, extra].concat();
    ok(json!({
        "data": {
            "categories": runtime::catalog_categories(),
            "plugins": all_plugins,
            "source": { "url": source_url, "status": status, "message": message, "count": remote_plugins.len() },
        }
    }))
}

async fn install_plugin(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "plugins:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let id = body.get("id").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    let Some(meta) = runtime::catalog_by_id(&id) else {
        return fail(StatusCode::NOT_FOUND, "插件不在内置目录中，本版本只能安装随程序发布的插件");
    };
    if find_row(&db, &id).is_some() {
        return fail(StatusCode::CONFLICT, "该插件已经安装");
    }
    let name = meta["name"].as_str().unwrap_or("");
    let version = meta["version"].as_str().unwrap_or("1.0.0");
    let _ = exec_sql(
        &db,
        "INSERT INTO plugins (id, name, version, source, enabled, config) VALUES (?, ?, ?, ?, 1, ?)",
        &[SqlVal::text(&id), SqlVal::text(name), SqlVal::text(version), SqlVal::text("builtin"), SqlVal::text("{}")],
    );
    let data = find_row(&db, &id).map(|r| merge_row(&db, &r));
    ok_status(json!({ "message": format!("「{}」已安装并启用", name), "data": data }), StatusCode::CREATED)
}

async fn get_plugin(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "plugins:read", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let Some(row) = find_row(&db, &id) else { return fail(StatusCode::NOT_FOUND, "插件未安装"); };
    ok(json!({ "data": merge_row(&db, &row) }))
}

async fn update_plugin(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "plugins:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    if find_row(&db, &id).is_none() { return fail(StatusCode::NOT_FOUND, "插件未安装"); }
    let meta = runtime::catalog_by_id(&id);
    if let Some(enabled) = body.get("enabled").and_then(|v| v.as_bool()) {
        let _ = exec_sql(
            &db,
            "UPDATE plugins SET enabled = ?, updated_at = datetime('now') WHERE id = ?",
            &[SqlVal::int(if enabled { 1 } else { 0 }), SqlVal::text(&id)],
        );
    }
    if let Some(config) = body.get("config") {
        let current = runtime::read_config_with_defaults(&db, &id);
        let sanitized = runtime::sanitize_config(meta, config);
        let mut next = current;
        for (k, v) in sanitized {
            next.insert(k, v);
        }
        let _ = exec_sql(
            &db,
            "UPDATE plugins SET config = ?, updated_at = datetime('now') WHERE id = ?",
            &[SqlVal::text(serde_json::to_string(&next).unwrap_or_else(|_| "{}".to_string())), SqlVal::text(&id)],
        );
    }
    let updated = find_row(&db, &id).map(|r| merge_row(&db, &r)).unwrap_or(Value::Null);
    let name = updated.get("name").and_then(|v| v.as_str()).unwrap_or("");
    let message = if body.get("enabled").and_then(|v| v.as_bool()).is_none() {
        "插件配置已保存".to_string()
    } else {
        let enabled = body.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
        format!("「{}」已{}", name, if enabled { "启用" } else { "停用" })
    };
    ok(json!({ "message": message, "data": updated }))
}

async fn uninstall_plugin(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "plugins:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let Some(row) = find_row(&db, &id) else { return fail(StatusCode::NOT_FOUND, "插件未安装"); };
    let _ = exec_sql(&db, "DELETE FROM plugins WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": format!("「{}」已卸载，配置一并删除", get_str(&row, "name").unwrap_or_default()), "data": { "id": id } }))
}

async fn run_plugin_action(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path((id, action_id)): Path<(String, String)>,
    JsonBody(_body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "plugins:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let Some(row) = find_row(&db, &id) else { return fail(StatusCode::NOT_FOUND, "插件未安装"); };
    if row.get("enabled").and_then(|v| v.as_i64()) != Some(1) {
        return fail(StatusCode::BAD_REQUEST, "插件未启用，请先启用再执行");
    }
    let meta = runtime::catalog_by_id(&id);
    let has_action = meta
        .and_then(|m| m.get("actions"))
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().any(|a| a["id"].as_str() == Some(action_id.as_str())))
        .unwrap_or(false);
    if !has_action {
        return fail(StatusCode::NOT_FOUND, "该插件没有这个动作");
    }
    drop(db);
    match runtime::run_action(&state, &id, &action_id) {
        Ok(data) => ok(json!({ "message": "执行完成", "data": data })),
        Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, if e.is_empty() { "执行失败" } else { &e }),
    }
}

async fn captcha_challenge(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "comments:write", AccessOptions::public(ROLE_ANY)) {
        return resp;
    }
    if !runtime::is_plugin_enabled(&db, "comment-captcha") {
        return fail(StatusCode::NOT_FOUND, "插件未启用");
    }
    drop(db);
    ok(json!({ "data": runtime::issue_challenge(&state) }))
}
