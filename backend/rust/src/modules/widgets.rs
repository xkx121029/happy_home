use crate::db::{exec_sql, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::ROLE_CONTENT;
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, Query, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{get, put};
use axum::Router;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/widgets", P), get(list_widgets).post(create_widget))
        .route(&format!("{}/widgets/{{id}}", P), put(update_widget).delete(delete_widget))
}

fn parse_config(raw: &str) -> Value {
    serde_json::from_str::<Value>(raw).unwrap_or(json!({}))
}

fn with_widget_fields(mut row: Map<String, Value>) -> Map<String, Value> {
    let enabled = row.get("enabled").and_then(|v| v.as_i64()) == Some(1);
    row.insert("enabled".to_string(), json!(enabled));
    let cfg = row.get("config").and_then(|v| v.as_str()).unwrap_or("");
    row.insert("config".to_string(), parse_config(cfg));
    row
}

async fn list_widgets(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "widgets:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let mut conditions = Vec::new();
    let mut params = Vec::new();
    if let Some(location) = q.get("location") {
        conditions.push("location = ?".to_string());
        params.push(SqlVal::text(location));
    }
    if ident.is_public() {
        conditions.push("enabled = 1".to_string());
    }
    let mut sql = "SELECT * FROM widgets".to_string();
    if !conditions.is_empty() {
        sql.push_str(" WHERE ");
        sql.push_str(&conditions.join(" AND "));
    }
    sql.push_str(" ORDER BY order_num ASC");
    let widgets: Vec<Value> = query_rows(&db, &sql, &params)
        .unwrap_or_default().into_iter().map(|r| Value::Object(with_widget_fields(r))).collect();
    let count = widgets.len();
    ok(json!({ "data": widgets, "count": count }))
}

async fn create_widget(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "widgets:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let wtype = body.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if wtype.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请选择部件类型");
    }
    let name = body.get("name").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or(wtype);
    let location = body.get("location").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("sidebar");
    let config = body.get("config").cloned().unwrap_or(json!({}));
    let max_order = query_rows(&db, "SELECT MAX(order_num) as max_order FROM widgets WHERE location = ?", &[SqlVal::text(location)])
        .ok().and_then(|mut r| r.pop())
        .and_then(|r| r.get("max_order").and_then(crate::db::as_i64))
        .unwrap_or(0);
    let new_id = uuid_v4();
    let _ = exec_sql(
        &db,
        "INSERT INTO widgets (id, name, type, location, order_num, config) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&new_id), SqlVal::text(name), SqlVal::text(wtype),
            SqlVal::text(location), SqlVal::int(max_order + 1), SqlVal::text(config.to_string()),
        ],
    );
    let row = query_one(&db, "SELECT * FROM widgets WHERE id = ?", &[SqlVal::text(&new_id)])
        .ok().flatten().map(with_widget_fields);
    ok_status(json!({ "message": "部件创建成功", "data": row }), StatusCode::CREATED)
}

async fn update_widget(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "widgets:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    if query_one(&db, "SELECT * FROM widgets WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten().is_none() {
        return fail(StatusCode::NOT_FOUND, "部件不存在");
    }
    let enabled_val = body.get("enabled")
        .map(|v| SqlVal::int(if v.as_bool().unwrap_or(false) { 1 } else { 0 }))
        .unwrap_or(SqlVal::Null);
    let config_val = body.get("config")
        .map(|v| SqlVal::text(v.to_string()))
        .unwrap_or(SqlVal::Null);
    let order_val = body.get("order_num").and_then(crate::db::as_i64)
        .map(SqlVal::int).unwrap_or(SqlVal::Null);
    let _ = exec_sql(
        &db,
        "UPDATE widgets SET name = COALESCE(?, name), enabled = COALESCE(?, enabled), config = COALESCE(?, config), location = COALESCE(?, location), order_num = COALESCE(?, order_num) WHERE id = ?",
        &[
            SqlVal::from_json_opt(body.get("name")),
            enabled_val,
            config_val,
            SqlVal::from_json_opt(body.get("location")),
            order_val,
            SqlVal::text(&id),
        ],
    );
    let row = query_one(&db, "SELECT * FROM widgets WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten().map(with_widget_fields);
    ok(json!({ "message": "部件更新成功", "data": row }))
}

async fn delete_widget(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "widgets:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(widget) = query_one(&db, "SELECT * FROM widgets WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "部件不存在"); };
    let _ = exec_sql(&db, "DELETE FROM widgets WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "部件删除成功", "data": widget }))
}
