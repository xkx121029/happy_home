use crate::db::{get_settings, update_settings};
use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::{ROLE_ADMIN_ONLY, ROLE_ANY};
use crate::common::response::ok;
use crate::common::setting_keys::pick_settings;
use crate::modules::{JsonBody, P};
use crate::state::AppState;
use axum::extract::{Extension, State};
use axum::response::Response;
use axum::routing::get;
use axum::Router;
use serde_json::{json, Value};
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/settings", P), get(get_settings_handler).put(put_settings))
}

async fn get_settings_handler(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "settings:read", AccessOptions::public(ROLE_ANY)) {
        return resp;
    }
    let all = get_settings(&db);
    let picked = pick_settings(&all, ident.is_admin(), ident.is_public());
    ok(json!({ "data": Value::Object(picked) }))
}

async fn put_settings(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "settings:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    if let Some(obj) = body.as_object() {
        if let Err(e) = update_settings(&db, obj) {
            eprintln!("Failed to serialize setting: {}", e);
        }
    }
    let settings = get_settings(&db);
    ok(json!({ "message": "设置更新成功", "data": Value::Object(settings) }))
}
