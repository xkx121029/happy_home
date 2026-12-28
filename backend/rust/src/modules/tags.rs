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
use regex::Regex;
use serde_json::json;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/tags", P), get(list_tags).post(create_tag))
        .route(&format!("{}/tags/{{id}}", P), put(update_tag).delete(delete_tag))
}

fn default_slug(name: &str) -> String {
    let re = Regex::new(r"[^a-z0-9\u4e00-\u9fa5]+").unwrap();
    re.replace_all(&name.to_lowercase(), "-").to_string()
}

async fn list_tags(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "tags:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let tags = query_rows(&db, "SELECT * FROM tags ORDER BY created_at DESC", &[]).unwrap_or_default();
    let count = tags.len();
    ok(json!({ "data": tags, "count": count }))
}

async fn create_tag(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "tags:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let name = body.get("name").and_then(|v| v.as_str()).unwrap_or("");
    if name.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请输入标签名称");
    }
    let slug = body.get("slug").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
        .map(|s| s.to_string()).unwrap_or_else(|| default_slug(name));
    let new_id = uuid_v4();
    let _ = exec_sql(
        &db,
        "INSERT INTO tags (id, name, slug) VALUES (?, ?, ?)",
        &[SqlVal::text(&new_id), SqlVal::text(name), SqlVal::text(&slug)],
    );
    let row = query_one(&db, "SELECT * FROM tags WHERE id = ?", &[SqlVal::text(&new_id)]).ok().flatten();
    ok_status(json!({ "message": "标签创建成功", "data": row }), StatusCode::CREATED)
}

async fn update_tag(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "tags:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    if query_one(&db, "SELECT * FROM tags WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten().is_none() {
        return fail(StatusCode::NOT_FOUND, "标签不存在");
    }
    let _ = exec_sql(
        &db,
        "UPDATE tags SET name = COALESCE(?, name), slug = COALESCE(?, slug) WHERE id = ?",
        &[SqlVal::from_json_opt(body.get("name")), SqlVal::from_json_opt(body.get("slug")), SqlVal::text(&id)],
    );
    let updated = query_one(&db, "SELECT * FROM tags WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten();
    ok(json!({ "message": "标签更新成功", "data": updated }))
}

async fn delete_tag(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "tags:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(tag) = query_one(&db, "SELECT * FROM tags WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten()
        else { return fail(StatusCode::NOT_FOUND, "标签不存在"); };
    let _ = exec_sql(&db, "DELETE FROM tags WHERE id = ?", &[SqlVal::text(&id)]);
    let _ = exec_sql(&db, "DELETE FROM post_tags WHERE tag_id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "标签删除成功", "data": tag }))
}
