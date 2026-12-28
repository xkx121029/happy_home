use crate::common::auth::{check_access, AccessOptions, Identity};
use crate::common::permissions::ROLE_ANY;
use crate::common::response::{fail, ok};
use crate::modules::{client_ip, JsonBody, P};
use crate::state::AppState;
use axum::extract::{ConnectInfo, Extension, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use axum::routing::{get, post};
use axum::Router;
use rand::Rng;
use serde_json::{json, Value};
use std::net::SocketAddr;
use std::sync::Arc;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/analytics/stats", P), get(stats))
        .route(&format!("{}/analytics/track", P), post(track))
}

async fn stats(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "analytics:read", AccessOptions::roles(ROLE_ANY)) {
        return resp;
    }
    let mut rng = rand::thread_rng();
    let now = chrono::Utc::now();
    let mut daily = Vec::new();
    for i in (0..=6).rev() {
        let date = (now - chrono::Duration::days(i)).format("%Y-%m-%d").to_string();
        daily.push(json!({ "date": date, "count": rng.gen_range(50..250) }));
    }
    let today = daily[6]["count"].as_i64().unwrap_or(0);
    let week: i64 = daily.iter().filter_map(|d| d["count"].as_i64()).sum();
    let month = week * 4;
    let trend = rng.gen_range(-10..10);
    ok(json!({
        "data": {
            "today": today,
            "week": week,
            "month": month,
            "total": week * 15,
            "trend": trend,
            "dailyData": daily,
        }
    }))
}

async fn track(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    JsonBody(body): JsonBody,
) -> Response {
    let ip = client_ip(&headers, Some(addr));
    if !state.rate.check_comment_rate(&format!("analytics:ip:{}", ip)).0 {
        return fail(StatusCode::TOO_MANY_REQUESTS, "上报过于频繁，请稍后再试");
    }
    println!("Analytics track: {:?} {}", body.get("type"), body.get("data").unwrap_or(&Value::Null));
    ok(json!({ "message": "数据已记录" }))
}
