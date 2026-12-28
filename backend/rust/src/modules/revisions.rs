use crate::db::{exec_sql, get_settings, get_str, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::ROLE_CONTENT;
use crate::common::response::{fail, ok};
use crate::common::revision::snapshot_revision;
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use serde_json::{json, Value};
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/posts/{{id}}/revisions", P), get(list_revisions))
        .route(&format!("{}/revisions/{{id}}", P), get(get_revision).delete(delete_revision))
        .route(&format!("{}/revisions/{{id}}/restore", P), post(restore_revision))
}

async fn list_revisions(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "revisions:read", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    if query_one(&db, "SELECT id FROM posts WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten().is_none()
    {
        return fail(StatusCode::NOT_FOUND, "文章不存在");
    }
    let revisions = query_rows(
        &db,
        "SELECT id, post_id, title, excerpt, author, created_at,
                length(content) AS content_length
         FROM revisions WHERE post_id = ?
         ORDER BY created_at DESC",
        &[SqlVal::text(&id)],
    )
    .unwrap_or_default();
    let count = revisions.len();
    ok(json!({ "data": revisions, "count": count }))
}

async fn get_revision(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "revisions:read", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(revision) = query_one(&db, "SELECT * FROM revisions WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "修订版本不存在"); };
    let post_id = get_str(&revision, "post_id").unwrap_or_default();
    let current = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&post_id)])
        .ok().flatten().map(Value::Object).unwrap_or(Value::Null);
    ok(json!({ "data": revision, "current": current }))
}

async fn restore_revision(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
    JsonBody(_body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "revisions:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(revision) = query_one(&db, "SELECT * FROM revisions WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "修订版本不存在"); };
    let post_id = get_str(&revision, "post_id").unwrap_or_default();
    let Some(post) = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&post_id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "原文章已不存在，无法回滚"); };
    let settings = get_settings(&db);
    snapshot_revision(&db, &post, &settings, &uuid_v4());
    let _ = exec_sql(
        &db,
        "UPDATE posts SET title = ?, content = ?, excerpt = ?, updated_at = datetime(\"now\") WHERE id = ?",
        &[
            SqlVal::from_json_opt(revision.get("title")),
            SqlVal::from_json_opt(revision.get("content")),
            SqlVal::from_json_opt(revision.get("excerpt")),
            SqlVal::text(&post_id),
        ],
    );
    let restored = query_one(&db, "SELECT * FROM posts WHERE id = ?", &[SqlVal::text(&post_id)])
        .ok().flatten();
    ok(json!({ "message": "已回滚到该版本", "data": restored }))
}

async fn delete_revision(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "revisions:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(revision) = query_one(&db, "SELECT * FROM revisions WHERE id = ?", &[SqlVal::text(&id)])
        .ok().flatten() else { return fail(StatusCode::NOT_FOUND, "修订版本不存在"); };
    let _ = exec_sql(&db, "DELETE FROM revisions WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "修订版本已删除", "data": revision }))
}
