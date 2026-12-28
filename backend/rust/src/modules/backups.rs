use crate::db::reload_database;
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::backup_files as bf;
use crate::common::permissions::ROLE_ADMIN_ONLY;
use crate::common::response::{fail, ok, ok_status};
use crate::modules::P;
use crate::state::AppState;
use axum::body::Body;
use axum::extract::{Extension, Path, State};
use axum::http::{header, StatusCode};
use axum::response::Response;
use axum::routing::{delete, get, post};
use axum::Router;
use rusqlite::Connection;
use serde_json::json;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/backups", P), get(list_backups).post(create_backup))
        .route(&format!("{}/backups/{{id}}/download", P), get(download_backup))
        .route(&format!("{}/backups/{{id}}/restore", P), post(restore_backup))
        .route(&format!("{}/backups/{{id}}", P), delete(delete_backup))
}

async fn list_backups(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "backups:read", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    drop(db);
    let backups = bf::list_backups(&state.config);
    let count = backups.len();
    ok(json!({ "data": backups, "count": count }))
}

async fn create_backup(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "backups:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    drop(db);
    if !state.config.db_path.exists() {
        return fail(StatusCode::BAD_REQUEST, "数据库文件不存在，无法备份");
    }
    match bf::create_backup(&state.config, "manual") {
        Ok(data) => ok_status(json!({ "message": "备份创建成功", "data": data }), StatusCode::CREATED),
        Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, e),
    }
}

async fn download_backup(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "backups:read", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    drop(db);
    let Some(path) = bf::resolve_backup_path(&state.config, &id) else {
        return fail(StatusCode::NOT_FOUND, "备份不存在");
    };
    let bytes = match std::fs::read(&path) {
        Ok(b) => b,
        Err(_) => return fail(StatusCode::NOT_FOUND, "备份不存在"),
    };
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/octet-stream")
        .header(header::CONTENT_DISPOSITION, format!("attachment; filename=\"{}\"", id))
        .body(Body::from(bytes))
        .unwrap()
}

async fn delete_backup(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "backups:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    drop(db);
    let Some(path) = bf::resolve_backup_path(&state.config, &id) else {
        return fail(StatusCode::NOT_FOUND, "备份不存在");
    };
    if std::fs::remove_file(path).is_err() {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, "服务器错误");
    }
    ok(json!({ "message": "备份已删除" }))
}

async fn restore_backup(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    Path(id): Path<String>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "backups:restore", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    drop(db);
    let Some(path) = bf::resolve_backup_path(&state.config, &id) else {
        return fail(StatusCode::NOT_FOUND, "备份不存在");
    };
    let safety = match bf::create_backup(&state.config, "auto") {
        Ok(b) => b,
        Err(e) => return fail(StatusCode::INTERNAL_SERVER_ERROR, format!("恢复失败：{}", e)),
    };
    // 先释放当前数据库连接，避免 Windows 上文件被占用导致覆盖失败
    {
        let mut guard = state.db.lock().unwrap();
        *guard = Connection::open_in_memory().unwrap();
    }
    if let Err(e) = std::fs::copy(&path, &state.config.db_path) {
        return fail(StatusCode::INTERNAL_SERVER_ERROR, format!("恢复失败：{}", e));
    }
    match reload_database(&state.config.db_path) {
        Ok(reloaded) => {
            *state.db.lock().unwrap() = reloaded;
            ok(json!({
                "message": format!("已从备份恢复，恢复前的数据已自动保存为 {}", safety["name"]),
                "data": { "safetyBackup": safety["name"] },
            }))
        }
        Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, format!("恢复失败：{}", e)),
    }
}
