use crate::db::{exec_sql, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::ROLE_CONTENT;
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{get, put};
use axum::Router;
use serde_json::{json, Map, Value};
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/menus", P), get(list_menus).post(create_menu))
        .route(&format!("{}/menus/{{id}}", P), put(update_menu).delete(delete_menu))
}

fn parse_items(raw: &str) -> Value {
    serde_json::from_str::<Value>(raw).unwrap_or(json!([]))
}

fn with_items(mut row: Map<String, Value>) -> Map<String, Value> {
    let items = row.get("items").and_then(|v| v.as_str()).unwrap_or("");
    let parsed = parse_items(items);
    row.insert("items".to_string(), parsed);
    row
}

async fn list_menus(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "menus:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let menus: Vec<Value> = query_rows(&db, "SELECT * FROM menus ORDER BY created_at DESC", &[])
        .unwrap_or_default().into_iter().map(|r| Value::Object(with_items(r))).collect();
    let count = menus.len();
    ok(json!({ "data": menus, "count": count }))
}

async fn create_menu(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "menus:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let title = body.get("title").and_then(|v| v.as_str()).unwrap_or("");
    if title.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请输入菜单标题");
    }
    let location = body.get("location").and_then(|v| v.as_str()).unwrap_or("header");
    let items = body.get("items").cloned().unwrap_or(json!([]));
    let new_id = uuid_v4();
    let _ = exec_sql(
        &db,
        "INSERT INTO menus (id, title, location, items) VALUES (?, ?, ?, ?)",
        &[SqlVal::text(&new_id), SqlVal::text(title), SqlVal::text(location), SqlVal::text(items.to_string())],
    );
    let row = query_one(&db, "SELECT * FROM menus WHERE id = ?", &[SqlVal::text(&new_id)])
        .ok().flatten().map(with_items);
    ok_status(json!({ "message": "菜单创建成功", "data": row }), StatusCode::CREATED)
}

async fn update_menu(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "menus:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    if query_one(&db, "SELECT * FROM menus WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten().is_none() {
        return fail(StatusCode::NOT_FOUND, "菜单不存在");
    }
    let items_value = body.get("items")
        .map(|v| SqlVal::text(v.to_string()))
        .unwrap_or(SqlVal::Null);
    let _ = exec_sql(
        &db,
        "UPDATE menus SET title = COALESCE(?, title), location = COALESCE(?, location), items = COALESCE(?, items), updated_at = datetime(\"now\") WHERE id = ?",
        &[
            SqlVal::from_json_opt(body.get("title")),
            SqlVal::from_json_opt(body.get("location")),
            items_value,
            SqlVal::text(&id),
        ],
    );
    let row = query_one(&db, "SELECT * FROM menus WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten().map(with_items);
    ok(json!({ "message": "菜单更新成功", "data": row }))
}

async fn delete_menu(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "menus:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(menu) = query_one(&db, "SELECT * FROM menus WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "菜单不存在"); };
    let _ = exec_sql(&db, "DELETE FROM menus WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "菜单删除成功", "data": Value::Object(with_items(menu)) }))
}
