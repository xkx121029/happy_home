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
use regex::Regex;
use serde_json::json;
use std::collections::HashMap;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/categories", P), get(list_categories).post(create_category))
        .route(&format!("{}/categories/{{id}}", P), put(update_category).delete(delete_category))
}

fn default_slug(name: &str) -> String {
    let re = Regex::new(r"[^a-z0-9\u4e00-\u9fa5]+").unwrap();
    re.replace_all(&name.to_lowercase(), "-").to_string()
}

async fn list_categories(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "categories:read", AccessOptions::public(ROLE_CONTENT)) {
        return resp;
    }
    let status_clause = if ident.is_public() { " AND p.status = 'published'" } else { "" };
    let cols = format!("c.id, c.name, c.slug, c.description, c.parent, c.created_at, (SELECT COUNT(*) FROM posts p WHERE p.category = c.name{status_clause}) AS count");
    let categories = if q.get("usedOnly").map(|s| s.as_str()) == Some("1") {
        query_rows(
            &db,
            &format!("SELECT {cols} FROM categories c WHERE c.name IN (SELECT DISTINCT category FROM posts WHERE status = 'published' AND category IS NOT NULL AND category != '') ORDER BY c.created_at DESC"),
            &[],
        )
        .unwrap_or_default()
    } else {
        query_rows(&db, &format!("SELECT {cols} FROM categories c ORDER BY c.created_at DESC"), &[]).unwrap_or_default()
    };
    let count = categories.len();
    ok(json!({ "data": categories, "count": count }))
}

async fn create_category(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "categories:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let name = body.get("name").and_then(|v| v.as_str()).unwrap_or("");
    if name.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请输入分类名称");
    }
    let slug = body.get("slug").and_then(|v| v.as_str()).filter(|s| !s.is_empty())
        .map(|s| s.to_string()).unwrap_or_else(|| default_slug(name));
    let description = body.get("description").and_then(|v| v.as_str()).unwrap_or("");
    let parent = body.get("parent").and_then(|v| v.as_str()).unwrap_or("");
    let new_id = uuid_v4();
    let _ = exec_sql(
        &db,
        "INSERT INTO categories (id, name, slug, description, parent) VALUES (?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&new_id), SqlVal::text(name), SqlVal::text(&slug),
            SqlVal::text(description), SqlVal::from_str_opt(if parent.is_empty() { None } else { Some(parent) }),
        ],
    );
    let row = query_one(&db, "SELECT * FROM categories WHERE id = ?", &[SqlVal::text(&new_id)]).ok().flatten();
    ok_status(json!({ "message": "分类创建成功", "data": row }), StatusCode::CREATED)
}

async fn update_category(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "categories:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let existing = query_one(&db, "SELECT * FROM categories WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten();
    let Some(existing) = existing else { return fail(StatusCode::NOT_FOUND, "分类不存在"); };
    let parent = body.get("parent").and_then(|v| v.as_str()).unwrap_or("");
    let _ = exec_sql(
        &db,
        "UPDATE categories SET name = COALESCE(?, name), slug = COALESCE(?, slug), description = COALESCE(?, description), parent = ? WHERE id = ?",
        &[
            SqlVal::from_json_opt(body.get("name")),
            SqlVal::from_json_opt(body.get("slug")),
            SqlVal::from_json_opt(body.get("description")),
            SqlVal::from_str_opt(if parent.is_empty() { None } else { Some(parent) }),
            SqlVal::text(&id),
        ],
    );
    let new_name = body.get("name").and_then(|v| v.as_str()).unwrap_or("");
    let old_name = existing.get("name").and_then(|v| v.as_str()).unwrap_or("");
    if !new_name.is_empty() && new_name != old_name {
        let _ = exec_sql(&db, "UPDATE posts SET category = ? WHERE category = ?", &[SqlVal::text(new_name), SqlVal::text(old_name)]);
    }
    let updated = query_one(&db, "SELECT * FROM categories WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten();
    ok(json!({ "message": "分类更新成功", "data": updated }))
}

async fn delete_category(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "categories:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(category) = query_one(&db, "SELECT * FROM categories WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "分类不存在"); };
    if query_one(&db, "SELECT id FROM categories WHERE parent = ?", &[SqlVal::text(&id)])
        .ok().flatten().is_some()
    {
        return fail(StatusCode::BAD_REQUEST, "请先删除子分类");
    }
    let _ = exec_sql(&db, "DELETE FROM categories WHERE id = ?", &[SqlVal::text(&id)]);
    let _ = exec_sql(&db, "DELETE FROM post_categories WHERE category_id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "分类删除成功", "data": category }))
}
