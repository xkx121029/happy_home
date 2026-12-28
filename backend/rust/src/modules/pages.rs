use crate::db::{exec_sql, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, identity_username, AccessOptions, Identity};
use crate::common::permissions::ROLE_CONTENT;
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, Query, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::get;
use axum::Router;
use regex::Regex;
use serde_json::json;
use std::collections::HashMap;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/pages", P), get(list_pages).post(create_page))
        .route(&format!("{}/pages/{{id}}", P), get(get_page).put(update_page).delete(delete_page))
}

fn default_slug(title: &str) -> String {
    let re = Regex::new(r"[^a-z0-9\u4e00-\u9fa5]+").unwrap();
    re.replace_all(&title.to_lowercase(), "-").to_string()
}

async fn list_pages(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "pages:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let mut conditions = Vec::new();
    let mut params = Vec::new();
    if ident.is_public() {
        conditions.push("status = 'published'".to_string());
    } else if let Some(status) = q.get("status") {
        conditions.push("status = ?".to_string());
        params.push(SqlVal::text(status));
    }
    if let Some(search) = q.get("search") {
        conditions.push("(title LIKE ? OR slug LIKE ?)".to_string());
        let like = format!("%{}%", search);
        params.push(SqlVal::text(&like));
        params.push(SqlVal::text(&like));
    }
    let mut sql = "SELECT * FROM pages".to_string();
    if !conditions.is_empty() {
        sql.push_str(" WHERE ");
        sql.push_str(&conditions.join(" AND "));
    }
    sql.push_str(" ORDER BY created_at DESC");
    let pages = query_rows(&db, &sql, &params).unwrap_or_default();
    let count = pages.len();
    ok(json!({ "data": pages, "count": count }))
}

async fn get_page(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(key): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "pages:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let sql = if ident.is_public() {
        "SELECT * FROM pages WHERE (id = ? OR slug = ?) AND status = 'published'"
    } else {
        "SELECT * FROM pages WHERE id = ? OR slug = ?"
    };
    let page = query_one(&db, sql, &[SqlVal::text(&key), SqlVal::text(&key)]).ok().flatten();
    let Some(page) = page else { return fail(StatusCode::NOT_FOUND, "页面不存在"); };
    ok(json!({ "data": page }))
}

async fn create_page(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "pages:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let title = body.get("title").and_then(|v| v.as_str()).unwrap_or("");
    let content = body.get("content").and_then(|v| v.as_str()).unwrap_or("");
    if title.is_empty() || content.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请填写标题和内容");
    }
    let slug = body.get("slug").and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| default_slug(title));
    let status = body.get("status").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("draft");
    let new_id = uuid_v4();
    let author = identity_username(&ident);
    let _ = exec_sql(
        &db,
        "INSERT INTO pages (id, title, content, slug, status, author) VALUES (?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&new_id), SqlVal::text(title), SqlVal::text(content),
            SqlVal::text(&slug), SqlVal::text(status), SqlVal::text(&author),
        ],
    );
    let page = query_one(&db, "SELECT * FROM pages WHERE id = ?", &[SqlVal::text(&new_id)]).ok().flatten();
    ok_status(json!({ "message": "页面创建成功", "data": page }), StatusCode::CREATED)
}

async fn update_page(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "pages:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    if query_one(&db, "SELECT * FROM pages WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten().is_none() {
        return fail(StatusCode::NOT_FOUND, "页面不存在");
    }
    let _ = exec_sql(
        &db,
        "UPDATE pages SET title = COALESCE(?, title), content = COALESCE(?, content), slug = COALESCE(?, slug), status = COALESCE(?, status), updated_at = datetime(\"now\") WHERE id = ?",
        &[
            SqlVal::from_json_opt(body.get("title")),
            SqlVal::from_json_opt(body.get("content")),
            SqlVal::from_json_opt(body.get("slug")),
            SqlVal::from_json_opt(body.get("status")),
            SqlVal::text(&id),
        ],
    );
    let updated = query_one(&db, "SELECT * FROM pages WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten();
    ok(json!({ "message": "页面更新成功", "data": updated }))
}

async fn delete_page(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "pages:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(page) = query_one(&db, "SELECT * FROM pages WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten()
        else { return fail(StatusCode::NOT_FOUND, "页面不存在"); };
    let _ = exec_sql(&db, "DELETE FROM pages WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "页面删除成功", "data": page }))
}
