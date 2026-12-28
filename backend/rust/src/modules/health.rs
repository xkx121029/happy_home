use crate::db::now_iso;
use crate::common::response::ok;
use crate::state::AppState;
use axum::response::Response;
use axum::routing::get;
use axum::Router;
use serde_json::json;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/health", get(health))
}

async fn health() -> Response {
    ok(json!({ "message": "API 运行正常", "timestamp": now_iso() }))
}
