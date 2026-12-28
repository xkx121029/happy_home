use crate::db::{exec_sql, query_one, query_rows, uuid_v4, SqlVal};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::ROLE_CONTENT;
use crate::common::response::{fail, ok, ok_status};
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::{delete, get};
use axum::Router;
use serde_json::json;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/media", P), get(list_media).post(create_media))
        .route(&format!("{}/media/{{id}}", P), delete(delete_media))
}

async fn list_media(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "media:read", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let media = query_rows(&db, "SELECT * FROM media ORDER BY uploaded_at DESC", &[]).unwrap_or_default();
    let count = media.len();
    ok(json!({ "data": media, "count": count }))
}

async fn create_media(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "media:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let name = body.get("name").and_then(|v| v.as_str()).unwrap_or("");
    let url = body.get("url").and_then(|v| v.as_str()).unwrap_or("");
    if name.is_empty() || url.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请提供文件名和URL");
    }
    let size = body.get("size").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("未知");
    let mtype = body.get("type").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or("image/jpeg");
    let new_id = uuid_v4();
    let _ = exec_sql(
        &db,
        "INSERT INTO media (id, name, url, size, type) VALUES (?, ?, ?, ?, ?)",
        &[
            SqlVal::text(&new_id), SqlVal::text(name), SqlVal::text(url),
            SqlVal::text(size), SqlVal::text(mtype),
        ],
    );
    let row = query_one(&db, "SELECT * FROM media WHERE id = ?", &[SqlVal::text(&new_id)]).ok().flatten();
    ok_status(json!({ "message": "媒体文件上传成功", "data": row }), StatusCode::CREATED)
}

async fn delete_media(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "media:write", AccessOptions::roles(ROLE_CONTENT)) {
        return resp;
    }
    let Some(media) = query_one(&db, "SELECT * FROM media WHERE id = ?", &[SqlVal::text(&id)]).ok().flatten()
        else { return fail(StatusCode::NOT_FOUND, "媒体文件不存在"); };
    let _ = exec_sql(&db, "DELETE FROM media WHERE id = ?", &[SqlVal::text(&id)]);
    ok(json!({ "message": "媒体文件删除成功", "data": media }))
}
